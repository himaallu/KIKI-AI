// Kiki's memory as a graph: you in the middle, topics around you (People, Plans, Goal…),
// and the people/things you've mentioned on the outside. Dashed lines connect things that
// belong together ("Boss" ↔ "Office"). Click any node to see what Kiki remembers about it.
import { useEffect, useMemo, useRef, useState } from 'react';

const short = (s, n = 16) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function buildGraph(data) {
  const hubs = [];
  const { person, groups, words } = data;
  if (person.target) {
    hubs.push({
      id: 'hub:lang',
      kind: 'lang',
      label: `Learning ${person.target}`,
      emoji: '🗣️',
      color: '#008069',
      leaves: person.mother ? [{ id: 'leaf:mother', kind: 'lang', label: `Speaks ${person.mother}` }] : [],
    });
  }
  if (person.goal) {
    hubs.push({ id: 'hub:goal', kind: 'goal', label: 'Goal', emoji: '🎯', color: '#00A884', leaves: [{ id: 'leaf:goal', kind: 'goal', label: person.goal }] });
  }
  for (const g of groups) {
    const shown = g.entities.slice(0, 6);
    const leaves = shown.map((e) => ({ id: `ent:${e.key}`, kind: 'entity', entityKey: e.key, label: e.name, count: e.facts.length }));
    if (g.entities.length > shown.length) leaves.push({ id: `more:${g.key}`, kind: 'group', groupKey: g.key, label: `+${g.entities.length - shown.length} more` });
    hubs.push({ id: `hub:${g.key}`, kind: 'group', groupKey: g.key, label: g.label, emoji: g.emoji, color: g.color, leaves });
  }
  const wordLeaves = [...words.canSay.slice(0, 3).map((w) => `★ ${w}`), ...words.understands.slice(0, 2)];
  if (wordLeaves.length) {
    hubs.push({
      id: 'hub:words',
      kind: 'words',
      label: 'Words',
      emoji: '⭐',
      color: '#C49A1A',
      leaves: wordLeaves.slice(0, 4).map((w, i) => ({ id: `word:${i}`, kind: 'words', label: w })),
    });
  }
  return hubs;
}

function layout(hubs, links, w, h) {
  const cx = w / 2;
  const cy = h / 2;
  const rx2 = Math.max(80, w / 2 - (w < 480 ? 86 : 104)); // room for outer labels
  const ry2 = Math.max(80, h / 2 - 34);
  const rx1 = rx2 * (w < 480 ? 0.56 : 0.5);
  const ry1 = ry2 * (w < 480 ? 0.56 : 0.5);
  const weights = hubs.map((hb) => Math.max(1.3, hb.leaves.length));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let angle = -Math.PI / 2 - (Math.PI * weights[0]) / total; // first hub straight up
  const nodes = [];
  const edges = [];
  hubs.forEach((hub, i) => {
    const span = (2 * Math.PI * weights[i]) / total;
    const mid = angle + span / 2;
    angle += span;
    const hx = cx + rx1 * Math.cos(mid);
    const hy = cy + ry1 * Math.sin(mid);
    nodes.push({ ...hub, type: 'hub', x: hx, y: hy, angle: mid, hubId: hub.id });
    edges.push({ id: `e:me:${hub.id}`, from: 'me', to: hub.id, x1: cx, y1: cy, x2: hx, y2: hy, color: hub.color, kind: 'spoke' });
    const n = hub.leaves.length;
    const usable = span * (n > 1 ? 0.78 : 0);
    hub.leaves.forEach((leaf, j) => {
      const a = n > 1 ? mid - usable / 2 + (usable * j) / (n - 1) : mid;
      const lx = cx + rx2 * Math.cos(a);
      const ly = cy + ry2 * Math.sin(a);
      nodes.push({ ...leaf, type: 'leaf', x: lx, y: ly, angle: a, color: hub.color, hubId: hub.id });
      edges.push({ id: `e:${hub.id}:${leaf.id}`, from: hub.id, to: leaf.id, x1: hx, y1: hy, x2: lx, y2: ly, color: hub.color, kind: 'branch' });
    });
  });
  const byEntity = new Map(nodes.filter((nd) => nd.entityKey).map((nd) => [nd.entityKey, nd]));
  const cross = links
    .map((l) => ({ a: byEntity.get(l.from), b: byEntity.get(l.to), why: l.why }))
    .filter((l) => l.a && l.b)
    .map(({ a, b, why }) => {
      // Curve through a point pulled towards the middle, so links don't run along the rim.
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const qx = cx + (mx - cx) * 0.35;
      const qy = cy + (my - cy) * 0.35;
      return { id: `x:${a.id}:${b.id}`, from: a.id, to: b.id, d: `M${a.x},${a.y} Q${qx},${qy} ${b.x},${b.y}`, why };
    });
  return { nodes, edges, cross, cx, cy };
}

export default function MemoryGraph({ data, selectedId, onSelect, height }) {
  const box = useRef(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(300, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const h = height || Math.round(w < 480 ? w * 1.25 : Math.min(560, Math.max(340, w * 0.68)));
  const hubs = useMemo(() => buildGraph(data), [data]);
  const g = useMemo(() => layout(hubs, data.links || [], w, h), [hubs, data.links, w, h]);
  const [hoverId, setHoverId] = useState(null);
  const active = hoverId || selectedId;

  // What lights up when a node is active: its hub, its leaves, and anything linked to it.
  const lit = useMemo(() => {
    if (!active) return null;
    const set = new Set([active]);
    const node = g.nodes.find((n) => n.id === active);
    if (active === 'me') g.nodes.filter((n) => n.type === 'hub').forEach((n) => set.add(n.id));
    if (node?.type === 'hub') {
      set.add('me');
      g.nodes.filter((n) => n.hubId === node.id).forEach((n) => set.add(n.id));
    }
    if (node?.type === 'leaf') set.add(node.hubId);
    g.cross.forEach((c) => {
      if (c.from === active) set.add(c.to);
      if (c.to === active) set.add(c.from);
    });
    return set;
  }, [active, g]);
  const dim = (id) => (lit && !lit.has(id) ? 0.22 : 1);
  const edgeOn = (e) => !lit || (lit.has(e.from) && lit.has(e.to));

  const small = w < 480;
  const name = data.person.name || 'You';

  return (
    <div ref={box} className="w-full select-none">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        width="100%"
        height={h}
        role="img"
        aria-label={`Kiki's memory map of ${name}`}
        onClick={(e) => e.target === e.currentTarget && onSelect?.(null)}
      >
        {g.edges.map((e, i) => (
          <line
            key={e.id}
            className="edge-fade"
            style={{ animationDelay: `${i * 25}ms`, transition: 'opacity .2s' }}
            x1={e.x1}
            y1={e.y1}
            x2={e.x2}
            y2={e.y2}
            stroke={e.color}
            strokeOpacity={edgeOn(e) ? (e.kind === 'spoke' ? 0.55 : 0.4) : 0.08}
            strokeWidth={e.kind === 'spoke' ? 2.5 : 1.5}
          />
        ))}
        {g.cross.map((c) => (
          <path
            key={c.id}
            d={c.d}
            fill="none"
            stroke="#8696A0"
            strokeWidth={1.6}
            strokeDasharray="5 4"
            strokeOpacity={edgeOn(c) ? 0.85 : 0.12}
            className="edge-fade"
            style={{ transition: 'opacity .2s' }}
          />
        ))}

        {/* You, in the middle */}
        <g
          className="node-pop cursor-pointer"
          onClick={() => onSelect?.(null)}
          onMouseEnter={() => setHoverId('me')}
          onMouseLeave={() => setHoverId(null)}
          style={{ opacity: dim('me'), transition: 'opacity .2s' }}
        >
          <circle cx={g.cx} cy={g.cy} r={small ? 26 : 32} fill="#00A884" stroke="#fff" strokeWidth={4} />
          <text x={g.cx} y={g.cy + (small ? 7 : 8)} textAnchor="middle" fontSize={small ? 20 : 24} fontWeight="700" fill="#fff">
            {name.charAt(0).toUpperCase()}
          </text>
          <text x={g.cx} y={g.cy + (small ? 44 : 52)} textAnchor="middle" fontSize={small ? 12 : 13} fontWeight="600" fill="#111B21" stroke="#fff" strokeWidth={4} paintOrder="stroke">
            {short(name, 18)}
          </text>
        </g>

        {g.nodes.map((n, i) => {
          const isHub = n.type === 'hub';
          const selected = n.id === selectedId;
          const cos = Math.cos(n.angle);
          const sin = Math.sin(n.angle);
          const anchor = isHub ? 'middle' : cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle';
          const r = isHub ? (small ? 16 : 19) : 5 + Math.min(n.count || 1, 4) * 1.4;
          const lx = isHub ? n.x : n.x + (anchor === 'start' ? r + 6 : anchor === 'end' ? -(r + 6) : 0);
          const ly = isHub ? n.y + r + 14 : anchor === 'middle' ? n.y + (sin > 0 ? r + 14 : -(r + 6)) : n.y + 4;
          return (
            <g
              key={n.id}
              className="node-pop cursor-pointer"
              style={{ animationDelay: `${120 + i * 35}ms`, opacity: dim(n.id), transition: 'opacity .2s' }}
              onClick={(e) => {
                e.stopPropagation();
                onSelect?.(selected ? null : n);
              }}
              onMouseEnter={() => setHoverId(n.id)}
              onMouseLeave={() => setHoverId(null)}
              role="button"
              tabIndex={0}
              aria-label={n.label}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.(n)}
            >
              {selected && <circle cx={n.x} cy={n.y} r={r + 6} fill={n.color} fillOpacity={0.18} />}
              <circle
                cx={n.x}
                cy={n.y}
                r={r}
                fill={isHub ? n.color : '#fff'}
                stroke={isHub ? '#fff' : n.color}
                strokeWidth={isHub ? 3 : 2.2}
              />
              {isHub && (
                <text x={n.x} y={n.y + 5} textAnchor="middle" fontSize={small ? 13 : 15}>
                  {n.emoji}
                </text>
              )}
              <text
                x={lx}
                y={ly}
                textAnchor={anchor}
                fontSize={isHub ? (small ? 11.5 : 12.5) : small ? 11 : 12}
                fontWeight={isHub ? 700 : 500}
                fill={isHub ? n.color : '#3B4A54'}
                stroke="#fff"
                strokeWidth={4}
                paintOrder="stroke"
              >
                {short(n.label, isHub ? (small ? 12 : 18) : small ? 10 : 20)}
                {!isHub && n.count > 1 ? ` · ${n.count}` : ''}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
