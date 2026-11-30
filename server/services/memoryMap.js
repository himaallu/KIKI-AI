// The memory map: everything Kiki knows about one person, grouped and linked for the
// "Memory" tab. Facts are grouped by category and by who/what they're about; two subjects are
// linked when a fact about one mentions the other ("Boss" ↔ "Office"), or when the same
// subject turns up in two categories.
import { config } from '../config.js';
import { db, memory } from '../db.js';
import { wordLists } from './words.js';
import { generateJSON } from './llm.js';
import { dailyLimitReached } from './usage.js';

// The AI's tidy version of the graph, kept until the facts change.
db.exec(`CREATE TABLE IF NOT EXISTS memory_graphs (
  user_id    TEXT PRIMARY KEY,
  facts_sig  TEXT,
  graph_json TEXT,
  created_at TEXT
)`);

const TYPE_TO_GROUP = {
  person: 'people', place: 'places', work: 'work_study', study: 'work_study', food: 'food',
  hobby: 'hobbies', event: 'plans', feeling: 'feelings', other: 'about_me',
};

const GRAPH_SCHEMA = {
  type: 'object',
  properties: {
    entities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          type: { type: 'string', enum: Object.keys(TYPE_TO_GROUP) },
          relation: { type: 'string' },
          fact_ids: { type: 'array', items: { type: 'integer' } },
        },
        required: ['name', 'type', 'relation', 'fact_ids'],
      },
    },
    links: {
      type: 'array',
      items: {
        type: 'object',
        properties: { from: { type: 'string' }, to: { type: 'string' }, label: { type: 'string' } },
        required: ['from', 'to', 'label'],
      },
    },
  },
  required: ['entities', 'links'],
};

const GRAPH_PROMPT = `You organise what a language-practice friend remembers about one person into a small knowledge graph.
You get numbered facts. Return the people, places and things in them as entities, and how they connect.
- name: short and natural. People by their name if known ("Priya", "Anna"), otherwise by role ("Mummy", "Boss").
  Places by place name ("Pune"). Things in 1-3 words ("Glass engraving", "Job interview", "Aloo paratha").
- relation: how it relates to the person, 1-3 words ("Sister", "Customer from Germany", "Hometown", "Favourite food",
  "Tomorrow", "Their work"). Lower-case except names.
- type: person, place, work, study, food, hobby, event (ONLY upcoming plans), feeling, other. Things they did in the
  past (watched a match, went shopping) are hobby or other, not event.
- Never include the person themselves as an entity: they are the centre of the graph. Facts only about them
  ("Is nervous about speaking") go to a feeling/other entity named after the topic ("Speaking English").
- Merge duplicates: Mother / Mummy / Mom / Maa are one entity; "German customer" and "Hans" too if the facts say so.
- Every fact id must belong to at least one entity; a fact can belong to several ("Priya lives in Pune" → Priya and Pune).
- links: only connections the facts state, with a 1-3 word label ("lives in", "wife of", "cooks", "call with").
  Use entity names exactly. Never invent facts. At most 14 entities.`;

const factsSig = (rows) => `${rows.length}:${rows.reduce((m, r) => Math.max(m, r.id), 0)}`;

async function aiGraph(user, rows) {
  if (!rows.length || !config.llm.enabled || dailyLimitReached()) return null;
  const sig = factsSig(rows);
  const saved = db.prepare('SELECT * FROM memory_graphs WHERE user_id = ?').get(user.id);
  if (saved?.facts_sig === sig) {
    try {
      return JSON.parse(saved.graph_json);
    } catch {
      /* rebuild */
    }
  }
  try {
    const about = [user.name, user.mother_tongue && `speaks ${user.mother_tongue}`, user.target_lang && `learning ${user.target_lang}`]
      .filter(Boolean)
      .join(', ');
    const { json } = await generateJSON({
      system: GRAPH_PROMPT,
      messages: [{ role: 'user', text: `Person: ${about || 'unknown'}\nFacts:\n${rows.map((r) => `${r.id}: ${r.fact}`).join('\n')}` }],
      schema: GRAPH_SCHEMA,
      purpose: 'memory map',
      maxTokens: 1200,
      temperature: 0.2,
    });
    if (!Array.isArray(json?.entities) || !json.entities.length) return null;
    db.prepare('INSERT OR REPLACE INTO memory_graphs (user_id, facts_sig, graph_json, created_at) VALUES (?, ?, ?, ?)').run(
      user.id,
      sig,
      JSON.stringify(json),
      new Date().toISOString(),
    );
    return json;
  } catch {
    return null; // keyword grouping instead
  }
}

export const GROUPS = [
  { key: 'people', label: 'People', emoji: '👨‍👩‍👧', color: '#E9A23B' },
  { key: 'work_study', label: 'Work & study', emoji: '💼', color: '#4F86C6' },
  { key: 'places', label: 'Places', emoji: '📍', color: '#D9534F' },
  { key: 'food', label: 'Food', emoji: '🍛', color: '#E07A3F' },
  { key: 'hobbies', label: 'Hobbies', emoji: '🎨', color: '#9B6BC8' },
  { key: 'plans', label: 'Plans', emoji: '📅', color: '#1FA38A' },
  { key: 'feelings', label: 'Feelings', emoji: '💛', color: '#D4609A' },
  { key: 'about_me', label: 'About you', emoji: '🙂', color: '#6C7A89' },
];

// For facts saved without a category (demo script, older chats): a keyword guess.
// The first matching word also names the subject ("boss" → "Boss").
const GUESS = [
  ['people', /\b(mummy|mumm?a|mom|mother|maa|papa|dad|father|sister|brother|didi|bhai(?:ya)?|wife|husband|son|daughter|friends?|boss|colleagues?|manager|cousin|in-?laws?|mother-in-law|family|grandma|nani|dadi)\b/i],
  ['plans', /\b(interview|tomorrow|next week|weekend|plan(?:s|ning)?|going to|will|exam|meeting|trip|dinner|wedding|birthday)\b/i],
  ['work_study', /\b(office|work|job|customers?|clients?|project|college|school|studies|study|class|course|business|shop)\b/i],
  ['places', /\b(lives?|moved?|from|city|village|pune|mumbai|delhi|bengaluru|bangalore|chennai|hyderabad|kolkata|abroad|canada|usa|uk|dubai|home)\b/i],
  ['food', /\b(food|chai|tea|coffee|biryani|dosa|idli|pani ?puri|samosa|cook(?:ing)?|eat|ate|lunch|breakfast|sweets?)\b/i],
  ['hobbies', /\b(likes?|loves?|enjoys?|hobby|cricket|football|music|songs?|movies?|films?|dance|dancing|engraving|draw(?:ing)?|paint(?:ing)?|reading|books?|gym|yoga|games?)\b/i],
  ['feelings', /\b(nervous|scared|afraid|happy|sad|stressed|worried|excited|tired|angry|tough|bad day|confident|lonely)\b/i],
];

const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

function classify(row) {
  let category = row.category;
  let about = row.about;
  if (!category || !about) {
    for (const [key, re] of GUESS) {
      const m = row.fact.match(re);
      if (m) {
        category ||= key;
        about ||= titleCase(m[1].toLowerCase());
        break;
      }
    }
  }
  category = GROUPS.some((g) => g.key === category) ? category : 'about_me';
  about ||= GROUPS.find((g) => g.key === category).label;
  return { category, about: titleCase(about.trim()) };
}

const norm = (s) => s.toLowerCase().replace(/^(my|his|her|the)\s+/, '').trim();

export async function buildMemoryMap(user) {
  const rows = memory.all(user.id);
  const callRows = db
    .prepare(
      `SELECT c.id, c.started_at, c.ended_at, c.target_words_count,
              (SELECT COUNT(*) FROM messages m WHERE m.call_id = c.id AND m.role = 'user') AS user_lines
       FROM calls c WHERE c.user_id = ? ORDER BY c.id DESC`,
    )
    .all(user.id);
  const callsById = new Map(callRows.map((c) => [c.id, c]));
  const voiceNotes = db
    .prepare("SELECT COUNT(*) AS n FROM messages WHERE user_id = ? AND role = 'user' AND kind = 'chat' AND meta LIKE '%\"voice\":true%'")
    .get(user.id).n;

  const factOut = (row) => {
    const call = row.call_id ? callsById.get(row.call_id) : null;
    return { id: row.id, fact: row.fact, when: row.created_at, source: call ? 'call' : 'chat', callStartedAt: call?.started_at || null };
  };
  const list = [];
  const links = [];
  const graph = await aiGraph(user, rows);
  if (graph) {
    // The AI's graph: named entities with their relation to the person, and labelled links.
    const byId = new Map(rows.map((r) => [r.id, r]));
    const used = new Set();
    const byName = new Map();
    for (const e of graph.entities.slice(0, 16)) {
      const name = String(e.name || '').trim().slice(0, 40);
      const facts = (e.fact_ids || []).filter((id) => byId.has(id)).map((id) => (used.add(id), factOut(byId.get(id))));
      if (!name || !facts.length) continue;
      // The person themself is the centre of the map, not a bubble.
      if ((user.name && norm(name) === norm(user.name)) || /^(self|me|myself|the person|user|you)$/i.test(String(e.relation || '').trim())) continue;
      const category = TYPE_TO_GROUP[e.type] || 'about_me';
      const entity = { key: `${category}:${norm(name)}`, name, relation: String(e.relation || '').trim().slice(0, 40) || null, category, facts };
      if (byName.has(norm(name))) continue;
      byName.set(norm(name), entity);
      list.push(entity);
    }
    // Facts the AI left out still show up, filed by keyword.
    for (const row of rows.filter((r) => !used.has(r.id))) {
      const { category, about } = classify(row);
      const key = `${category}:${norm(about)}`;
      let entity = list.find((x) => x.key === key);
      if (!entity) list.push((entity = { key, name: about, relation: null, category, facts: [] }));
      entity.facts.push(factOut(row));
    }
    const seen = new Set();
    for (const l of graph.links || []) {
      const a = byName.get(norm(String(l.from || '')));
      const b = byName.get(norm(String(l.to || '')));
      const id = a && b && [a.key, b.key].sort().join('|');
      if (!id || a === b || seen.has(id)) continue;
      seen.add(id);
      links.push({ from: a.key, to: b.key, why: String(l.label || '').trim().slice(0, 30) || 'linked' });
    }
  } else {
    // No AI: group by category and subject, link subjects that mention each other.
    const entities = new Map();
    for (const row of rows) {
      const { category, about } = classify(row);
      const key = `${category}:${norm(about)}`;
      if (!entities.has(key)) entities.set(key, { key, name: about, relation: null, category, facts: [] });
      entities.get(key).facts.push(factOut(row));
    }
    list.push(...entities.values());
    const seen = new Set();
    const addLink = (a, b, why) => {
      const id = [a.key, b.key].sort().join('|');
      if (a.key === b.key || seen.has(id)) return;
      seen.add(id);
      links.push({ from: a.key, to: b.key, why });
    };
    for (const a of list) {
      for (const b of list) {
        if (a === b) continue;
        const nameB = norm(b.name);
        if (nameB === norm(a.name)) addLink(a, b, 'same');
        else if (nameB.length >= 3 && a.facts.some((f) => new RegExp(`\\b${nameB.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(f.fact))) {
          addLink(a, b, 'mentioned together');
        }
      }
    }
  }

  const groups = GROUPS.map((g) => ({
    ...g,
    entities: list.filter((e) => e.category === g.key).sort((x, y) => y.facts.length - x.facts.length),
  })).filter((g) => g.entities.length);

  const minutes = Math.round(
    callRows.reduce((sum, c) => (c.ended_at ? sum + Math.max(0, new Date(c.ended_at) - new Date(c.started_at)) : sum), 0) / 60000,
  );
  const w = wordLists(user.id, user.target_lang);

  return {
    person: {
      name: user.name || null,
      mother: user.mother_tongue || null,
      target: user.target_lang || null,
      goal: user.goal || null,
      callTime: user.call_time || null,
      dial: user.dial,
      since: user.created_at || null,
    },
    stats: {
      calls: callRows.filter((c) => c.user_lines > 0).length,
      minutes,
      facts: rows.length,
      canSay: w.counts.canSay,
      understands: w.counts.understands,
      voiceNotes,
    },
    groups,
    links,
    words: { canSay: w.canSay.slice(0, 8).map((x) => x.word), understands: w.understands.slice(0, 8).map((x) => x.word) },
    calls: callRows
      .filter((c) => c.user_lines > 0)
      .map((c) => ({
        id: c.id,
        startedAt: c.started_at,
        minutes: c.ended_at ? Math.max(1, Math.round((new Date(c.ended_at) - new Date(c.started_at)) / 60000)) : null,
        targetWords: c.target_words_count || 0,
        lines: c.user_lines,
      })),
  };
}
