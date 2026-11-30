// "Kiki's memory": everything you've told Kiki, as a connected map plus the facts behind it.
import { useMemo, useState } from 'react';
import MemoryGraph from '../components/MemoryGraph.jsx';
import { BackIcon } from '../components/Icons.jsx';

function when(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function Stat({ value, label }) {
  return (
    <div className="min-w-0 flex-1 rounded-xl bg-white px-3 py-2.5 shadow-sm">
      <div className="text-xl font-bold tabular-nums leading-tight text-wa-ink">{value}</div>
      <div className="truncate text-[11.5px] text-wa-muted">{label}</div>
    </div>
  );
}

function FactList({ facts }) {
  return (
    <ul className="mt-1.5 space-y-1.5">
      {facts.map((f) => (
        <li key={f.id} className="flex gap-2 text-[14px] leading-snug text-wa-ink">
          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#8696A0]" />
          <span>
            {f.fact}
            <span className="ml-1.5 whitespace-nowrap text-[11.5px] text-wa-muted">
              · {f.source === 'call' ? 'on a call' : 'in chat'} {when(f.callStartedAt || f.when)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function MemoryScreen({ data, error, user, embedded = false, onBack }) {
  const [selected, setSelected] = useState(null); // a graph node
  const entities = useMemo(() => {
    const m = new Map();
    data?.groups.forEach((g) => g.entities.forEach((e) => m.set(e.key, { ...e, group: g })));
    return m;
  }, [data]);
  const linksOf = (key) =>
    (data?.links || [])
      .filter((l) => l.from === key || l.to === key)
      .map((l) => {
        const other = entities.get(l.from === key ? l.to : l.from);
        return other && { ...other, why: l.why };
      })
      .filter(Boolean);

  const name = user?.name || data?.person.name;
  const empty = data && data.stats.facts === 0;

  let detail = null;
  if (data && selected) {
    if (selected.kind === 'entity') {
      const e = entities.get(selected.entityKey);
      if (e) {
        const linked = linksOf(e.key);
        detail = (
          <div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ background: e.group.color }} />
              <h3 className="text-[16px] font-semibold text-wa-ink">{e.name}</h3>
              <span className="text-xs text-wa-muted">
                {e.relation ? `${e.relation} · ` : ''}
                {e.group.emoji} {e.group.label}
              </span>
            </div>
            <FactList facts={e.facts} />
            {linked.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-wa-muted">Connected to</span>
                {linked.map((x) => (
                  <button
                    key={x.key}
                    type="button"
                    onClick={() => setSelected({ id: `ent:${x.key}`, kind: 'entity', entityKey: x.key })}
                    className="rounded-full border border-wa-line bg-wa-panel px-2.5 py-0.5 text-xs font-medium text-wa-ink hover:bg-[#E3E6EA]"
                  >
                    {x.group.emoji} {x.name}
                    {x.why && x.why !== 'same' ? <span className="text-wa-muted"> · {x.why}</span> : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      }
    } else if (selected.kind === 'group') {
      const g = data.groups.find((x) => x.key === selected.groupKey);
      if (g) {
        detail = (
          <div>
            <h3 className="text-[16px] font-semibold" style={{ color: g.color }}>
              {g.emoji} {g.label}
            </h3>
            {g.entities.map((e) => (
              <div key={e.key} className="mt-2.5">
                <div className="text-[14px] font-semibold text-wa-ink">
                  {e.name}
                  {e.relation && <span className="font-normal text-wa-muted"> · {e.relation}</span>}
                </div>
                <FactList facts={e.facts} />
              </div>
            ))}
          </div>
        );
      }
    } else if (selected.kind === 'goal') {
      detail = (
        <div>
          <h3 className="text-[16px] font-semibold text-wa-accent">🎯 Goal</h3>
          <p className="mt-1 text-[14px] text-wa-ink">{data.person.goal}</p>
          <p className="mt-1 text-xs text-wa-muted">Kiki steers practice towards this.</p>
        </div>
      );
    } else if (selected.kind === 'lang') {
      detail = (
        <div>
          <h3 className="text-[16px] font-semibold text-wa-teal">🗣️ Learning {data.person.target}</h3>
          <p className="mt-1 text-[14px] text-wa-ink">
            Speaks {data.person.mother}. Kiki currently mixes in about <b>{data.person.dial}%</b> {data.person.target}
            {data.person.callTime ? ` and calls every day at ${data.person.callTime}` : ''}.
          </p>
        </div>
      );
    }
  }

  return (
    <div className={`flex h-full flex-col bg-wa-panel ${embedded ? '' : 'absolute inset-0 z-10'}`}>
      {!embedded && (
        <header className="flex h-[60px] shrink-0 items-center gap-3 border-l border-wa-line bg-wa-panel px-3 text-wa-ink">
          {onBack && (
            <button type="button" onClick={onBack} className="rounded-full p-2 text-wa-icon hover:bg-black/5 md:hidden" aria-label="Back">
              <BackIcon size={22} />
            </button>
          )}
          <div className="min-w-0">
            <div className="truncate text-[16px] font-semibold leading-tight">Kiki’s memory{name ? ` of ${name}` : ''}</div>
            <div className="truncate text-xs text-wa-muted">What you’ve told Kiki, and how it connects</div>
          </div>
        </header>
      )}

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-3 p-3 md:p-5">
          {error && <p className="rounded-xl bg-white p-4 text-center text-sm text-red-700">Couldn’t load Kiki’s memory. Check the server.</p>}
          {!data && !error && <p className="p-6 text-center text-sm text-wa-muted">Loading…</p>}
          {data && (
            <>
              <div className="flex gap-2">
                <Stat value={data.stats.calls} label="Calls" />
                <Stat value={data.stats.minutes} label="Minutes talked" />
                <Stat value={data.stats.facts} label="Things Kiki remembers" />
                <Stat value={data.stats.canSay} label="Words you can say" />
              </div>

              <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
                <div className="flex items-center justify-between px-4 pt-3">
                  <h2 className="text-[13px] font-semibold uppercase tracking-wide text-wa-muted">Memory map</h2>
                  <span className="text-[11.5px] text-wa-muted">Tap a bubble · dashed lines = connected</span>
                </div>
                <MemoryGraph data={data} selectedId={selected?.id} onSelect={setSelected} />
                {empty && (
                  <p className="px-6 pb-5 text-center text-sm text-wa-muted">
                    Nothing here yet. Talk to Kiki on a call or a voice note, and the people, places and plans you mention
                    will appear here, connected.
                  </p>
                )}
              </section>

              {detail && (
                <section className="rounded-2xl bg-white p-4 shadow-sm" aria-live="polite">
                  {detail}
                  <button type="button" onClick={() => setSelected(null)} className="mt-3 text-xs font-semibold text-wa-teal">
                    Show everything
                  </button>
                </section>
              )}

              {!detail && !empty && (
                <section className="rounded-2xl bg-white p-4 shadow-sm">
                  <h2 className="text-[13px] font-semibold uppercase tracking-wide text-wa-muted">Everything Kiki remembers</h2>
                  {data.groups.map((g) => (
                    <div key={g.key} className="mt-3">
                      <button
                        type="button"
                        onClick={() => setSelected({ id: `hub:${g.key}`, kind: 'group', groupKey: g.key })}
                        className="text-[14px] font-semibold hover:underline"
                        style={{ color: g.color }}
                      >
                        {g.emoji} {g.label}
                      </button>
                      {g.entities.map((e) => (
                        <div key={e.key} className="ml-1 mt-1.5">
                          <div className="text-[13px] font-semibold text-wa-ink">
                            {e.name}
                            {e.relation && <span className="font-normal text-wa-muted"> · {e.relation}</span>}
                          </div>
                          <FactList facts={e.facts} />
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
