// Draws a Story as a finished, editorial case study page.
// The same component renders inside Vera (with sources and gaps) and, later, the exported web page (without them).
import type { Persona, Source } from "@/lib/analysis";
import type { Line, Section, Story } from "@/lib/story";
import type { Theme } from "@/lib/themes";

export type Picture = { src: string; width: number; height: number; name: string };
type Frame = "phone" | "browser" | "card";

const frameOf = (p: Picture): Frame =>
  p.height / p.width >= 1.6 ? "phone" : p.width / p.height >= 1.25 ? "browser" : "card";
const pad = (n: number) => String(n).padStart(2, "0");
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

export default function StoryPage({
  story,
  theme,
  pictures,
  showSources = false,
  inApp = false,
  onGap,
}: {
  story: Story;
  theme: Theme;
  pictures: Map<string, Picture>; // by item alias (M1…)
  showSources?: boolean;
  inApp?: boolean; // gaps and source chips only show inside Vera
  onGap?: (section: Section) => void;
}) {
  const serif = theme.key === "sand";
  const shown = story.sections.filter((s) => inApp || s.kind !== "gap");
  let n = 0;
  const numbered = new Map(shown.filter((s) => s.kind !== "gap").map((s) => [s.id, ++n]));
  const total = n;
  const cover = story.cover.map((a) => pictures.get(a)).filter((p): p is Picture => Boolean(p));
  const meta = [
    ["Role", story.meta.role],
    ["Team", story.meta.team],
    ["Timeline", story.meta.timeline],
    ["Tools", story.meta.tools.join(", ")],
  ].filter(([, v]) => v);

  return (
    <div className={`vs${serif ? " vs-serif" : ""}${inApp ? " vs-app" : ""}`} style={vars(theme)}>
      <style>{CSS}</style>

      {/* Hero */}
      <header className="vs-hero">
        <div className="vs-wrap">
          <div className="vs-topline">
            <span>Case study</span>
            <span>{story.meta.timeline}</span>
          </div>
          <h1 className="vs-title">{story.title}</h1>
          {story.tagline && (
            <p className="vs-tagline">
              <LineText line={story.tagline} showSources={showSources} />
            </p>
          )}
          {meta.length > 0 && (
            <dl className="vs-meta">
              {meta.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {cover.length > 0 && (
          <div className="vs-wrap">
            <Stage pictures={cover} hero />
          </div>
        )}
      </header>

      {shown.map((s) =>
        s.kind === "gap" ? (
          <Gap key={s.id} section={s} onGap={onGap} />
        ) : (
          <section key={s.id} id={`s-${s.id}`} className={`vs-sec vs-${s.topic}`}>
            <div className="vs-wrap">
              <div className="vs-head">
                <p className="vs-num">
                  {pad(numbered.get(s.id) ?? 0)}
                  <span>/{pad(total)}</span> {s.label}
                </p>
                <div>
                  <h2>{s.headline || s.label}</h2>
                  {s.lines.length > 0 && (
                    <p className={s.topic === "problem" ? "vs-statement" : "vs-body"}>
                      {s.lines.map((l, i) => (
                        <span key={l.id}>
                          {i > 0 && " "}
                          <LineText line={l} showSources={showSources} />
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              </div>

              {s.metrics.length > 0 && (
                <div className="vs-metrics">
                  {s.metrics.map((m, i) => (
                    <div key={i} className="vs-metric">
                      <p className={`vs-value${m.value.length > 6 ? " vs-long" : ""}`}>{m.value}</p>
                      <p className="vs-mlabel">
                        {m.label}
                        {showSources && <Chips sources={m.sources} />}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {s.personas.length > 0 && (
                <div className="vs-personas">
                  {s.personas.map((p) => (
                    <PersonaCard key={p.name} persona={p} showSources={showSources} />
                  ))}
                </div>
              )}

              {s.stages.length > 0 && (
                <ol className="vs-stages">
                  {s.stages.map((st, i, all) => (
                    <li key={i} style={{ gridColumn: `span ${span(i, all.length)}` }}>
                      <span className="vs-fn">{pad(i + 1)}</span>
                      <h3>{st.name}</h3>
                      <p>
                        {st.what}
                        {showSources && <Chips sources={st.sources} />}
                      </p>
                    </li>
                  ))}
                </ol>
              )}

              {s.competitors.length > 0 && (
                <ul className="vs-competitors">
                  {s.competitors.map((c) => (
                    <li key={c.name}>
                      <span className="vs-cname">{c.name}</span>
                      <span className="vs-cnote">
                        {c.note}
                        {showSources && <Chips sources={c.sources} />}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {s.screens.length > 0 && (
                <Stage pictures={s.screens.map((a) => pictures.get(a)).filter((p): p is Picture => Boolean(p))} />
              )}
            </div>
          </section>
        ),
      )}

      <footer className="vs-foot">
        <div className="vs-wrap">
          <span>{story.title}</span>
          <span>{story.meta.timeline}</span>
        </div>
      </footer>
    </div>
  );
}

/* ---------- Pieces ---------- */

function LineText({ line, showSources }: { line: Line; showSources: boolean }) {
  return (
    <>
      {line.text}
      {showSources && <Chips sources={line.sources} />}
    </>
  );
}

function Chips({ sources }: { sources: Source[] }) {
  return (
    <>
      {sources.slice(0, 3).map((s, i) => (
        <sup key={i} className="vs-src" title={`${s.item}${s.where ? ` · ${s.where}` : ""}`}>
          {s.item}
          {s.where && /page \d+/.test(s.where) ? ` · p${s.where.match(/\d+/)![0]}` : ""}
        </sup>
      ))}
    </>
  );
}

function PersonaCard({ persona: p, showSources }: { persona: Persona; showSources: boolean }) {
  return (
    <article className="vs-persona">
      <div className="vs-who">
        <span className="vs-avatar" aria-hidden>
          {initials(p.name)}
        </span>
        <div>
          <h3>{p.name}</h3>
          {p.label && <p className="vs-plabel">{p.label}</p>}
        </div>
      </div>
      {p.quote && <blockquote>“{p.quote.replace(/^[“"]|[”"]$/g, "")}”</blockquote>}
      {p.about && <p className="vs-about">{p.about}</p>}
      {(p.goals.length > 0 || p.frustrations.length > 0) && (
        <div className="vs-pcols">
          {p.goals.length > 0 && (
            <div>
              <p className="vs-small">Goals</p>
              <ul>{p.goals.map((g) => <li key={g}>{g}</li>)}</ul>
            </div>
          )}
          {p.frustrations.length > 0 && (
            <div>
              <p className="vs-small">Frustrations</p>
              <ul>{p.frustrations.map((g) => <li key={g}>{g}</li>)}</ul>
            </div>
          )}
        </div>
      )}
      {showSources && (
        <p className="vs-psrc">
          <Chips sources={p.sources} />
        </p>
      )}
    </article>
  );
}

/** Screens on a soft stage: phones side by side (the middle one raised), windows and cards on their own. */
function Stage({ pictures, hero }: { pictures: Picture[]; hero?: boolean }) {
  if (!pictures.length) return null;
  const phones = pictures.filter((p) => frameOf(p) === "phone");
  const others = pictures.filter((p) => frameOf(p) !== "phone");
  return (
    <div className={`vs-figs${hero ? " vs-cover" : ""}`}>
      {phones.length > 0 && (
        <div className={`vs-stage vs-phones vs-n${Math.min(phones.length, 3)}`}>
          {phones.slice(0, 3).map((p, i) => (
            <div key={i} className="vs-phone">
              <span className="vs-island" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt={p.name} width={p.width} height={p.height} />
            </div>
          ))}
        </div>
      )}
      {others.map((p, i) => (
        <div key={i} className="vs-stage">
          {frameOf(p) === "browser" ? (
            <div className="vs-browser">
              <div className="vs-bar">
                <i />
                <i />
                <i />
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt={p.name} width={p.width} height={p.height} />
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="vs-card" src={p.src} alt={p.name} width={p.width} height={p.height} />
          )}
        </div>
      ))}
    </div>
  );
}

function Gap({ section, onGap }: { section: Section; onGap?: (s: Section) => void }) {
  return (
    <section className="vs-sec vs-gapsec">
      <div className="vs-wrap">
        <div className="vs-gap">
          <p className="vs-gapk">
            <span>Missing</span> {section.label}
          </p>
          <p className="vs-gapq">“{section.gap?.question}”</p>
          <p className="vs-gapw">{section.gap?.why}</p>
          <button type="button" className="vs-gapb" onClick={() => onGap?.(section)} disabled={!onGap}>
            ✦ Tell Vera more
          </button>
        </div>
      </div>
    </section>
  );
}

// Balanced rows on a 6-column grid: 3 → one row, 4 → 2 × 2, 5 → 3 then 2
const span = (i: number, n: number) => (n === 1 ? 6 : n === 2 || n === 4 ? 3 : n === 5 && i >= 3 ? 3 : 2);

function vars(t: Theme): React.CSSProperties {
  return {
    "--bg": t.bg,
    "--fg": t.fg,
    "--muted": t.muted,
    "--line": t.line,
    "--s0": t.stage[0],
    "--s1": t.stage[1],
    "--frame": t.frame,
    "--accent": t.palette[1],
    "--accent2": t.palette[2],
    "--soft": t.palette[3],
  } as React.CSSProperties;
}

const CSS = `
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Inter+Tight:wght@500;600;700&family=Instrument+Serif:ital@0;1&display=swap");
.vs { background: var(--bg); color: var(--fg); font: 18px/1.65 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; --display: "Inter Tight", Inter, sans-serif; }
.vs.vs-serif { --display: "Instrument Serif", "Iowan Old Style", Georgia, serif; }
.vs * { box-sizing: border-box; }
.vs :where(h1, h2, h3, p, dl, dd, ul, ol, blockquote, figure) { margin: 0; padding: 0; }
.vs :where(ul, ol) { list-style: none; }
.vs-wrap { max-width: 1180px; margin: 0 auto; padding: 0 clamp(20px, 5vw, 56px); }

/* Hero */
.vs-hero { padding: clamp(40px, 7vw, 88px) 0 clamp(40px, 6vw, 72px); }
.vs-topline { display: flex; justify-content: space-between; padding-bottom: 18px; border-bottom: 1px solid var(--line); font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.vs-title { margin-top: clamp(28px, 5vw, 56px); font-family: var(--display); font-weight: 600; font-size: clamp(52px, 9vw, 120px); line-height: .95; letter-spacing: -.045em; }
.vs-serif .vs-title { font-weight: 400; letter-spacing: -.03em; }
.vs-tagline { margin-top: clamp(18px, 2.4vw, 28px); max-width: 760px; font-size: clamp(20px, 2.1vw, 26px); line-height: 1.45; color: var(--muted); }
.vs-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 24px; margin-top: clamp(40px, 5.5vw, 72px); padding-top: 22px; border-top: 1px solid var(--line); }
.vs-meta dt { font-size: 12px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.vs-meta dd { margin-top: 6px; font-size: 16px; line-height: 1.45; }

/* Sections */
.vs-sec { padding: clamp(56px, 8vw, 112px) 0; border-top: 1px solid var(--line); }
.vs-head { display: grid; grid-template-columns: minmax(150px, 260px) 1fr; gap: clamp(20px, 4vw, 56px); }
.vs-num { font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); padding-top: 12px; }
.vs-num span { opacity: .5; margin-right: 6px; }
.vs h2 { font-family: var(--display); font-weight: 600; font-size: clamp(32px, 4vw, 52px); line-height: 1.04; letter-spacing: -.03em; max-width: 820px; }
.vs-serif h2 { font-weight: 400; letter-spacing: -.015em; }
.vs-body { margin-top: 26px; max-width: 720px; font-size: 19px; line-height: 1.7; }
.vs-statement { margin-top: 26px; max-width: 800px; font-family: var(--display); font-size: clamp(22px, 2.4vw, 30px); line-height: 1.35; letter-spacing: -.01em; color: var(--fg); }
.vs-src { display: inline-block; margin-left: 5px; padding: 1px 6px; border: 1px solid var(--line); border-radius: 99px; font: 500 10.5px/1.5 Inter, sans-serif; letter-spacing: 0; color: var(--muted); vertical-align: 3px; white-space: nowrap; }
.vs-statement .vs-src { vertical-align: 8px; }

/* Numbers */
.vs-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-top: clamp(36px, 5vw, 56px); }
.vs-metric { padding: 28px; border-radius: 26px; background: linear-gradient(160deg, var(--s0), var(--s1)); }
.vs-value { font-family: var(--display); font-weight: 600; font-size: clamp(44px, 5vw, 68px); line-height: 1; letter-spacing: -.04em; }
.vs-serif .vs-value { font-weight: 400; }
.vs-value.vs-long { font-size: clamp(36px, 3.6vw, 52px); }
.vs-mlabel { margin-top: 14px; font-size: 15px; line-height: 1.5; color: var(--muted); }

/* Personas */
.vs-personas { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; margin-top: clamp(36px, 5vw, 56px); }
.vs-persona { padding: clamp(24px, 3vw, 36px); border: 1px solid var(--line); border-radius: 28px; }
.vs-who { display: flex; align-items: center; gap: 16px; }
.vs-avatar { display: flex; width: 56px; height: 56px; flex: none; align-items: center; justify-content: center; border-radius: 99px; background: var(--accent); color: #fff; font: 600 18px/1 Inter, sans-serif; }
.vs-who h3 { font-size: 20px; font-weight: 600; letter-spacing: -.01em; }
.vs-plabel { margin-top: 2px; font-size: 14px; color: var(--muted); }
.vs-persona blockquote { margin-top: 22px; font-family: var(--display); font-size: 24px; line-height: 1.3; letter-spacing: -.01em; }
.vs-serif .vs-persona blockquote { font-style: italic; font-size: 28px; }
.vs-about { margin-top: 14px; font-size: 16px; color: var(--muted); }
.vs-pcols { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--line); }
.vs-small { font-size: 12px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.vs-pcols li { margin-top: 8px; font-size: 15px; line-height: 1.5; }
.vs-psrc { margin-top: 14px; }

/* Process */
.vs-stages { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px; margin-top: clamp(36px, 5vw, 56px); }
.vs-stages li { padding: clamp(22px, 2.6vw, 30px); border-radius: 26px; background: linear-gradient(160deg, var(--s0), var(--s1)); }
.vs-fn { font-size: 13px; color: var(--muted); }
.vs-stages h3 { margin-top: 10px; font-family: var(--display); font-weight: 600; font-size: 24px; letter-spacing: -.02em; }
.vs-serif .vs-stages h3 { font-weight: 400; font-size: 28px; }
.vs-stages p { margin-top: 10px; font-size: 16px; line-height: 1.55; }

/* Competitors */
.vs-competitors { margin-top: clamp(36px, 5vw, 56px); border-top: 1px solid var(--line); }
.vs-competitors li { display: grid; grid-template-columns: minmax(150px, 260px) 1fr; gap: clamp(20px, 4vw, 56px); padding: 22px 0; border-bottom: 1px solid var(--line); }
.vs-cname { font-family: var(--display); font-weight: 600; font-size: 22px; letter-spacing: -.015em; }
.vs-serif .vs-cname { font-weight: 400; font-size: 26px; }
.vs-cnote { font-size: 17px; line-height: 1.6; color: var(--muted); }

/* Screens */
.vs-figs { display: grid; gap: 16px; margin-top: clamp(36px, 5vw, 64px); }
.vs-cover { margin-top: clamp(36px, 5vw, 56px); }
.vs-stage { display: flex; justify-content: center; align-items: center; gap: clamp(16px, 3.5vw, 44px); padding: clamp(28px, 6vw, 80px); border-radius: clamp(22px, 3vw, 36px); background: linear-gradient(160deg, var(--s0), var(--s1)); overflow: hidden; }
.vs-cover .vs-stage { padding-top: clamp(40px, 7vw, 96px); padding-bottom: clamp(40px, 7vw, 96px); }
.vs-stage img { display: block; width: 100%; height: auto; }
.vs-phone { position: relative; width: min(290px, 30%); min-width: 130px; padding: 9px; border-radius: 46px; background: var(--frame); box-shadow: 0 40px 80px -30px rgba(20, 16, 10, .45); }
.vs-phone img { border-radius: 38px; }
.vs-island { position: absolute; top: 19px; left: 50%; width: 28%; height: 22px; margin-left: -14%; border-radius: 99px; background: var(--frame); z-index: 1; }
.vs-phones.vs-n1 .vs-phone { width: min(320px, 58%); }
.vs-phones.vs-n3 .vs-phone:nth-child(1) { transform: translateY(8%) rotate(-4deg); }
.vs-phones.vs-n3 .vs-phone:nth-child(2) { transform: translateY(-4%); z-index: 1; }
.vs-phones.vs-n3 .vs-phone:nth-child(3) { transform: translateY(8%) rotate(4deg); }
.vs-phones.vs-n2 .vs-phone:nth-child(1) { transform: translateY(-4%); }
.vs-phones.vs-n2 .vs-phone:nth-child(2) { transform: translateY(6%); }
.vs-browser { width: 100%; max-width: 1000px; overflow: hidden; border-radius: 14px; background: #fff; box-shadow: 0 40px 80px -36px rgba(20, 16, 10, .4); }
.vs-bar { display: flex; gap: 7px; padding: 12px 16px; background: #f1f1ef; }
.vs-bar i { width: 11px; height: 11px; border-radius: 99px; background: #d6d6d2; }
.vs-card { max-width: 860px; border-radius: 18px; box-shadow: 0 40px 80px -36px rgba(20, 16, 10, .4); }

/* Gaps (only inside Vera) */
.vs-gapsec { padding: clamp(28px, 4vw, 48px) 0; }
.vs-gap { max-width: 900px; margin-left: auto; padding: clamp(24px, 3vw, 36px); border: 2px dashed color-mix(in srgb, #e0a100 45%, transparent); border-radius: 28px; background: color-mix(in srgb, #f2c14e 14%, transparent); }
.vs-gapk { font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
.vs-gapk span { margin-right: 6px; padding: 2px 8px; border-radius: 99px; background: #f2c14e; color: #1b1a18; font-weight: 600; letter-spacing: .06em; }
.vs-gapq { margin-top: 14px; font-family: var(--display); font-size: clamp(22px, 2.4vw, 30px); line-height: 1.3; letter-spacing: -.01em; }
.vs-gapw { margin-top: 8px; font-size: 16px; color: var(--muted); }
.vs-gapb { margin-top: 20px; height: 44px; padding: 0 20px; border: 0; border-radius: 99px; background: var(--fg); color: var(--bg); font: 500 15px/1 Inter, sans-serif; cursor: pointer; }
.vs-gapb:disabled { cursor: default; opacity: .85; }

.vs-foot { padding: 40px 0 56px; border-top: 1px solid var(--line); font-size: 14px; color: var(--muted); }
.vs-foot .vs-wrap { display: flex; justify-content: space-between; }

@media (max-width: 760px) {
  .vs-head, .vs-competitors li { grid-template-columns: 1fr; gap: 10px; }
  .vs-num { padding-top: 0; }
  .vs-stages { grid-template-columns: 1fr; }
  .vs-stages li { grid-column: auto !important; }
  .vs-pcols { grid-template-columns: 1fr; }
  .vs-phone { width: 44%; }
}
`;
