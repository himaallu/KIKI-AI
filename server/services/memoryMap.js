// The memory map: everything Kiki knows about one person, grouped and linked for the
// "Memory" tab. Facts are grouped by category and by who/what they're about; two subjects are
// linked when a fact about one mentions the other ("Boss" ↔ "Office"), or when the same
// subject turns up in two categories.
import { db, memory } from '../db.js';
import { wordLists } from './words.js';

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

export function buildMemoryMap(user) {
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

  // Group → subject → facts.
  const entities = new Map(); // `${category}:${normalised about}` → entity
  for (const row of rows) {
    const { category, about } = classify(row);
    const key = `${category}:${norm(about)}`;
    if (!entities.has(key)) entities.set(key, { key, name: about, category, facts: [] });
    const call = row.call_id ? callsById.get(row.call_id) : null;
    entities.get(key).facts.push({
      id: row.id,
      fact: row.fact,
      when: row.created_at,
      source: call ? 'call' : 'chat',
      callStartedAt: call?.started_at || null,
    });
  }

  // Links: a fact that names another subject, or the same subject in two categories.
  const list = [...entities.values()];
  const links = [];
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
        addLink(a, b, 'mentions');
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
