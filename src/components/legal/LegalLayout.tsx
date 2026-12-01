import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { JetBrains_Mono } from "next/font/google";
import { Ticket, TriangleAlert } from "lucide-react";

/**
 * Shared layout for the Privacy Policy and Terms of Service pages.
 * Server component: no client JavaScript needed.
 *
 * Writing conventions inside the text strings:
 *   **bold**               bold text
 *   [PLACEHOLDER]          highlighted so you can spot blanks to fill in
 *   <<Label|/path>>        an internal link
 *
 * Crowd photo (same as the footer and homepage): public/images/footer-crowd.jpg
 */

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
});

export type Block =
  | { k: "p"; t: string }
  | { k: "c"; items: [string, string][] }
  | { k: "ul"; items: string[] }
  | { k: "callout"; n: string; t: string }
  | { k: "table"; head: string[]; rows: string[][] };

export type Section = { n?: string; id: string; title: string; blocks: Block[] };

type Props = {
  title: string;
  intro: string;
  effective: string;
  updated: string;
  keyPointsTitle: string;
  keyPoints: { topic: string; text: string }[];
  sections: Section[];
  other: { href: string; label: string }[];
  /** Shows a reminder to fill the highlighted brackets. Set false at launch. */
  draftNotice?: boolean;
};

const css = `
.legal-ticket{
  --notch:16px;
  --stub:30%;
  --stubH:56px;
  --div:
    radial-gradient(circle var(--notch) at var(--stub) 0, transparent calc(var(--notch) - 1px), #000 var(--notch)),
    radial-gradient(circle var(--notch) at var(--stub) 100%, transparent calc(var(--notch) - 1px), #000 var(--notch));
  --mk:
    radial-gradient(circle at 50% 0, transparent 3px, #000 3.5px),
    radial-gradient(circle at 50% 100%, transparent 3px, #000 3.5px),
    radial-gradient(circle at 0 50%, transparent 3px, #000 3.5px),
    radial-gradient(circle at 100% 50%, transparent 3px, #000 3.5px),
    radial-gradient(circle 16px at 0 0, transparent 15px, #000 16px),
    radial-gradient(circle 16px at 100% 0, transparent 15px, #000 16px),
    radial-gradient(circle 16px at 0 100%, transparent 15px, #000 16px),
    radial-gradient(circle 16px at 100% 100%, transparent 15px, #000 16px),
    var(--div);
  -webkit-mask-image: var(--mk);
  mask-image: var(--mk);
  -webkit-mask-size: 13px 100%, 13px 100%, 100% 13px, 100% 13px, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%;
  mask-size: 13px 100%, 13px 100%, 100% 13px, 100% 13px, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%;
  -webkit-mask-repeat: repeat-x, repeat-x, repeat-y, repeat-y, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  mask-repeat: repeat-x, repeat-x, repeat-y, repeat-y, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  -webkit-mask-position: 0 0;
  mask-position: 0 0;
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
}
@media (max-width:767px){
  .legal-ticket{
    --div:
      radial-gradient(circle var(--notch) at 0 var(--stubH), transparent calc(var(--notch) - 1px), #000 var(--notch)),
      radial-gradient(circle var(--notch) at 100% var(--stubH), transparent calc(var(--notch) - 1px), #000 var(--notch));
  }
}
.legal-grain{position:relative;isolation:isolate}
.legal-grain::before{
  content:"";position:absolute;inset:0;pointer-events:none;opacity:.35;mix-blend-mode:multiply;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
}
.legal-photo{
  background:
    radial-gradient(60% 50% at 25% 10%, rgba(255,255,255,.18), transparent 70%),
    radial-gradient(40% 40% at 80% 5%, rgba(255,255,255,.12), transparent 70%),
    url("/images/footer-crowd.jpg") center / cover no-repeat,
    #0b0b0b;
  filter:grayscale(1) contrast(1.15) brightness(.55);
}
`;

/** Turns **bold**, [PLACEHOLDER] and <<Label|/path>> in a string into React nodes. */
function inline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|<<[^>|]+\|[^>]+>>|\[[^\]]+\])/g);
  return parts.map((p, i) => {
    if (p.startsWith("**")) {
      return (
        <strong key={i} className="font-semibold">
          {p.slice(2, -2)}
        </strong>
      );
    }
    if (p.startsWith("<<")) {
      const [label, href] = p.slice(2, -2).split("|");
      return (
        <Link
          key={i}
          href={href}
          className="font-medium text-[#9ee04a] underline underline-offset-4 hover:text-[#b2ee62]"
        >
          {label}
        </Link>
      );
    }
    if (p.startsWith("[") && p.endsWith("]")) {
      return (
        <span key={i} className="rounded-sm bg-[#9ee04a]/25 px-1">
          {p}
        </span>
      );
    }
    return <Fragment key={i}>{p}</Fragment>;
  });
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-4 [&_strong]:text-white">
      {blocks.map((b, i) => {
        switch (b.k) {
          case "p":
            return (
              <p key={i} className="text-[15px] leading-relaxed text-white/80">
                {inline(b.t)}
              </p>
            );

          case "c":
            return (
              <div key={i} className="space-y-3">
                {b.items.map(([n, t]) => (
                  <div key={n} className="grid grid-cols-[3.25rem_1fr] gap-x-2">
                    <span className={`${mono.className} pt-[3px] text-xs font-bold text-[#9ee04a]`}>{n}</span>
                    <p className="text-[15px] leading-relaxed text-white/80">{inline(t)}</p>
                  </div>
                ))}
              </div>
            );

          case "ul":
            return (
              <ul key={i} className="space-y-2 pl-[3.25rem]">
                {b.items.map((t, j) => (
                  <li key={j} className="relative text-[15px] leading-relaxed text-white/80">
                    <span className="absolute -left-4 top-[0.6em] h-1.5 w-1.5 bg-[#9ee04a]" aria-hidden="true" />
                    {inline(t)}
                  </li>
                ))}
              </ul>
            );

          case "callout":
            return (
              <div key={i} className="border-l-4 border-[#9ee04a] bg-[#9ee04a]/10 p-4">
                <span className={`${mono.className} text-xs font-bold text-[#9ee04a]`}>{b.n}</span>
                <p className="mt-1 text-[15px] font-medium leading-relaxed text-white">{inline(b.t)}</p>
              </div>
            );

          case "table":
            return (
              <div key={i}>
                {/* Wide screens: a normal table */}
                <div className="hidden overflow-hidden border border-white/15 md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="bg-white/5">
                        {b.head.map((h) => (
                          <th
                            key={h}
                            scope="col"
                            className={`${mono.className} px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-[#9ee04a]`}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {b.rows.map((r, ri) => (
                        <tr key={ri} className="border-t border-white/10 align-top">
                          {r.map((c, ci) =>
                            ci === 0 ? (
                              <th key={ci} scope="row" className="w-1/4 px-4 py-3 text-left font-semibold text-white">
                                {inline(c)}
                              </th>
                            ) : (
                              <td key={ci} className="px-4 py-3 leading-relaxed text-white/80">
                                {inline(c)}
                              </td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Phones: one card per row, so nothing scrolls sideways */}
                <div className="space-y-3 md:hidden">
                  {b.rows.map((r, ri) => (
                    <div key={ri} className="border border-white/15 bg-white/[0.04] p-4">
                      <p className="font-semibold text-white">{inline(r[0])}</p>
                      <dl className="mt-2 space-y-2">
                        {r.slice(1).map((c, ci) => (
                          <div key={ci}>
                            <dt className={`${mono.className} text-[10px] font-bold uppercase tracking-wider text-white/50`}>
                              {b.head[ci + 1]}
                            </dt>
                            <dd className="text-sm leading-relaxed text-white/80">{inline(c)}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>
              </div>
            );
        }
      })}
    </div>
  );
}

function Toc({ items }: { items: { id: string; label: string }[] }) {
  return (
    <ol className="space-y-1.5">
      {items.map((it) => (
        <li key={it.id}>
          <a
            href={`#${it.id}`}
            className={`${mono.className} block py-1 text-[12px] leading-snug text-white/70 transition-colors hover:text-[#9ee04a]`}
          >
            {it.label}
          </a>
        </li>
      ))}
    </ol>
  );
}

export function LegalLayout({
  title,
  intro,
  effective,
  updated,
  keyPointsTitle,
  keyPoints,
  sections,
  other,
  draftNotice = true,
}: Props) {
  const toc = [
    { id: "summary", label: keyPointsTitle },
    ...sections.map((s) => ({ id: s.id, label: `${s.n ? s.n + ". " : ""}${s.title}` })),
  ];

  return (
    <main className="min-h-screen bg-[#070707] text-white selection:bg-[#9ee04a] selection:text-black">
      <style dangerouslySetInnerHTML={{ __html: css }} />

      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div className="legal-photo absolute inset-0 -z-20" aria-hidden="true" />
        <div
          className="absolute inset-0 -z-10 bg-gradient-to-b from-black/60 via-black/40 to-[#070707]"
          aria-hidden="true"
        />
        <div className="mx-auto max-w-6xl px-4 pb-10 pt-24 sm:px-6 sm:pb-14 sm:pt-28">
          <span
            className={`${mono.className} inline-block border border-white/20 bg-black/60 px-3 py-1.5 text-[10px] uppercase tracking-widest text-white sm:text-[11px]`}
          >
            Legal
          </span>
          <h1
            className={`${mono.className} mt-4 text-[2rem] font-extrabold uppercase leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl`}
          >
            {title}
            <span className="text-[#9ee04a]">.</span>
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/70 sm:text-base">{intro}</p>
          <div className={`${mono.className} mt-5 flex flex-wrap gap-2 text-[11px] uppercase tracking-wider`}>
            <span className="border border-white/20 bg-black/60 px-2.5 py-1">Effective: {inline(effective)}</span>
            <span className="border border-white/20 bg-black/60 px-2.5 py-1">Updated: {inline(updated)}</span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      
        <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
          {/* Contents: sticky list on large screens, folded list on phones */}
          <aside className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto">
            <details className="border border-white/15 bg-white/[0.04] lg:hidden">
              <summary
                className={`${mono.className} flex min-h-[48px] cursor-pointer items-center px-4 text-xs font-bold uppercase tracking-wider`}
              >
                Jump to a section
              </summary>
              <nav aria-label="On this page" className="border-t border-white/10 px-4 py-3">
                <Toc items={toc} />
              </nav>
            </details>
            <nav aria-label="On this page" className="hidden lg:block">
              <p className={`${mono.className} mb-3 text-[11px] font-bold uppercase tracking-widest text-[#9ee04a]`}>
                On this page
              </p>
              <Toc items={toc} />
            </nav>
          </aside>

          <div className="min-w-0 space-y-12">
            {/* Key points ticket */}
            <section id="summary" className="scroll-mt-24">
              <div className="legal-ticket grid md:grid-cols-[30%_1fr]">
                <div className="legal-grain flex h-[56px] items-center justify-center gap-3 bg-[#9ee04a] px-4 text-[#0b0b0b] md:h-auto md:flex-col md:py-8">
                  <Ticket className="h-6 w-6 md:h-14 md:w-14" strokeWidth={1.75} aria-hidden="true" />
                  <h2
                    className={`${mono.className} text-sm font-extrabold uppercase tracking-[0.1em] md:text-center md:text-base`}
                  >
                    {keyPointsTitle}
                  </h2>
                </div>
                <div className="legal-grain border-t border-dashed border-black/50 bg-[#cbc6c5] p-5 text-[#0b0b0b] sm:p-6 md:border-l md:border-t-0">
                  <dl className="space-y-3.5">
                    {keyPoints.map((row) => (
                      <div key={row.topic} className="grid gap-1 sm:grid-cols-[8.5rem_1fr] sm:gap-4">
                        <dt className={`${mono.className} text-[11px] font-bold uppercase tracking-wider text-black/70`}>
                          {row.topic}
                        </dt>
                        <dd className="text-[14px] leading-relaxed">{inline(row.text)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </section>

            {sections.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-24">
                <h2
                  className={`${mono.className} mb-5 flex items-baseline gap-3 border-b border-dashed border-white/20 pb-3 text-lg font-extrabold uppercase tracking-tight sm:text-xl`}
                >
                  {s.n && <span className="text-[#9ee04a]">{s.n}.</span>}
                  <span>{s.title}</span>
                </h2>
                <Blocks blocks={s.blocks} />
              </section>
            ))}

            {/* Related */}
            <section className="border-t border-dashed border-white/20 pt-8">
              <p className={`${mono.className} mb-3 text-[11px] font-bold uppercase tracking-widest text-white/60`}>
                Related
              </p>
              <div className="flex flex-wrap gap-3">
                {other.map((o) => (
                  <Link
                    key={o.href}
                    href={o.href}
                    className={`${mono.className} inline-flex min-h-[44px] items-center border border-[#9ee04a]/60 px-4 text-xs font-bold uppercase tracking-wider text-[#9ee04a] transition-colors hover:bg-[#9ee04a] hover:text-black`}
                  >
                    {o.label}
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}