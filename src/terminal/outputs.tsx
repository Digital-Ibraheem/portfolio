import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BIO, FOCUS, EXPERIENCES, LINKS, PROJECTS, ROOT, displayPath, type Experience, type FsNode, type Project } from './data';
import { Run, SECRET_COUNT, SECRET_HINTS, type SecretId, useTerm } from './context';

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------ */
/* hero: headline that decodes out of glyph noise                      */
/* ------------------------------------------------------------------ */

const GLYPHS = '!<>-_\\/[]{}—=+*^?#░▒▓';

const Scramble: React.FC<{ text: string; className?: string; delay?: number; speed?: number }> = ({
  text,
  className,
  delay = 0,
  speed = 38,
}) => {
  const [out, setOut] = useState(() => (reduced() ? text : text.replace(/./g, ' ')));
  useEffect(() => {
    if (reduced()) return;
    let frame = 0;
    let id: number;
    const start = performance.now() + delay;
    const tick = () => {
      const t = performance.now() - start;
      if (t >= 0) {
        frame++;
        const resolved = Math.floor(t / speed);
        setOut(
          text
            .split('')
            .map((c, i) => {
              if (i < resolved) return c;
              if (i < resolved + 6) return GLYPHS[(i * 7 + frame) % GLYPHS.length];
              return ' ';
            })
            .join(''),
        );
        if (resolved > text.length) return;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [text, delay, speed]);
  return <span className={className}>{out}</span>;
};

export const Hero: React.FC = () => {
  const { isTouch } = useTerm();
  return (
    <div className="pt-4 pb-6 sm:pt-8 sm:pb-8">
      <h1 className="font-headline font-bold text-white leading-[0.95] tracking-[-0.045em] text-[2.6rem] sm:text-[4.25rem] whitespace-pre-wrap break-words">
        <Scramble text="ibraheem_dawod." />
        <span className="cursor-blink font-label font-normal">_</span>
      </h1>
      <p className="term-fade mt-4 max-w-[34rem] font-body italic font-light text-[15px] sm:text-[17px] leading-relaxed text-secondary" style={{ animationDelay: '700ms' }}>
        {BIO} {FOCUS}
      </p>
      <p className="term-fade mt-6 text-white/40" style={{ animationDelay: '1000ms' }}>
        {isTouch ? 'tap a button above to look around.' : 'use the buttons above, or type '}
        {!isTouch && <><Run cmd="help" /> if you know your way around a shell.</>}
      </p>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* boot log                                                            */
/* ------------------------------------------------------------------ */

const bootLines = (): { tag: 'ok' | 'warn' | 'info'; text: string; note?: string }[] => [
  { tag: 'info', text: 'ibraheem.sh 2026.11 — booting kernel' },
  { tag: 'ok', text: 'mounted /dev/carleton', note: 'computer science' },
  ...[...EXPERIENCES].reverse().map((e) => ({
    tag: 'ok' as const,
    text: e.current ? `started ${e.slug}.service` : `loaded module ${e.slug}.ko`,
    note: `${e.period} · ${e.location}`,
  })),
  { tag: 'ok', text: 'reached target portfolio.target' },
];

export const Boot: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const lines = bootLines();
  const [n, setN] = useState(0);
  const doneRef = useRef(false);
  useEffect(() => {
    const finish = () => {
      if (doneRef.current) return;
      doneRef.current = true;
      onDone();
    };
    if (n >= lines.length) {
      const t = setTimeout(finish, 380);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setN((x) => x + 1), n === 0 ? 260 : 70 + Math.random() * 90);
    const skip = () => finish();
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, [n, lines.length, onDone]);

  return (
    <div className="py-2 text-[12px] sm:text-[13px]">
      {lines.slice(0, n).map((l, i) => (
        <div key={i} className="flex gap-3 whitespace-pre">
          <span className={l.tag === 'warn' ? 'text-white' : l.tag === 'info' ? 'text-white/30' : 'text-white/55'}>
            {l.tag === 'info' ? '        ' : l.tag === 'ok' ? '[  ok  ]' : '[ warn ]'}
          </span>
          <span className={l.tag === 'info' ? 'text-white/50' : 'text-white/80'}>{l.text}</span>
          {l.note && <span className="hidden sm:inline text-white/25 truncate">— {l.note}</span>}
        </div>
      ))}
      <div className="mt-3 text-white/20">press any key to skip</div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* help                                                                */
/* ------------------------------------------------------------------ */

const HELP: [string, [string, string][]][] = [
  ['explore', [['ls', 'list files'], ['cd projects', 'change directory'], ['cat about.md', 'read a file'], ['tree', 'everything at once'], ['open <name>', 'open a project or link']]],
  ['about', [['whoami', 'the short version'], ['neofetch', 'system info'], ['man ibraheem', 'the manual'], ['contact', 'say hi']]],
  ['career', [['git log', 'experience as commits'], ['git show tesla', 'inspect one commit'], ['htop', 'what’s running now']]],
  ['system', [['clear', 'clear screen  (ctrl+l)'], ['history', 'previous commands'], ['exit', 'close the shell']]],
];

export const Help: React.FC = () => (
  <div className="py-1">
    <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
      {HELP.map(([group, cmds]) => (
        <div key={group}>
          <div className="text-white/30 mb-1">{group}</div>
          {cmds.map(([c, d]) => (
            <div key={c} className="flex gap-3">
              <span className="w-[8.5rem] shrink-0">
                {c.includes('<') ? <span className="text-white/80">{c}</span> : <Run cmd={c} />}
              </span>
              <span className="text-white/35 truncate">{d}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
    <div className="mt-4 text-white/30">
      tab completes · ↑↓ history · → accepts suggestion · {SECRET_COUNT} secrets are hidden in here.
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* files                                                               */
/* ------------------------------------------------------------------ */

export const About: React.FC = () => (
  <div className="py-2 max-w-[38rem]">
    <div className="text-white/30"># about.md</div>
    <h2 className="mt-2 font-headline text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-white">hi, i'm ibraheem.</h2>
    <p className="mt-3 font-body italic text-[15px] sm:text-base leading-relaxed text-secondary">{BIO}</p>
    <p className="mt-3 font-body italic text-[15px] sm:text-base leading-relaxed text-secondary">{FOCUS}</p>
    <div className="mt-4 text-white/40">
      next: <Run cmd="git log" /> · <Run cmd="ls projects" /> · <Run cmd="contact" />
    </div>
  </div>
);

const Copy: React.FC<{ text: string }> = ({ text }) => {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        });
      }}
      className="ml-3 text-[11px] text-white/30 hover:text-white transition-colors"
    >
      {done ? 'copied ✓' : 'copy'}
    </button>
  );
};

export const Contact: React.FC = () => (
  <div className="py-1">
    <div className="text-white/30"># contact.md</div>
    <div className="mt-2 grid grid-cols-[5.5rem_1fr] gap-y-1.5 items-baseline">
      <span className="text-white/40">email</span>
      <span>
        <a className="term-link text-white" href={`mailto:${LINKS.email}`}>{LINKS.email}</a>
        <Copy text={LINKS.email} />
      </span>
      <span className="text-white/40">phone</span>
      <span>
        <a className="term-link text-white" href={LINKS.phoneHref}>{LINKS.phone}</a>
        <Copy text={LINKS.phone} />
      </span>
      <span className="text-white/40">github</span>
      <a className="term-link" href={LINKS.github} target="_blank" rel="noopener noreferrer">github.com/Digital-Ibraheem</a>
      <span className="text-white/40">linkedin</span>
      <a className="term-link" href={LINKS.linkedin} target="_blank" rel="noopener noreferrer">linkedin.com/in/ibraheemd</a>
    </div>
  </div>
);

export const Secrets: React.FC = () => {
  const { found } = useTerm();
  return (
    <div className="py-1">
      <div className="text-white/30"># .secrets — {found.length}/{SECRET_COUNT} found</div>
      <div className="mt-2">
        {(Object.keys(SECRET_HINTS) as SecretId[]).map((id) => (
          <div key={id} className="flex gap-3">
            <span className={found.includes(id) ? 'text-white' : 'text-white/25'}>{found.includes(id) ? '✦' : '·'}</span>
            <span className={found.includes(id) ? 'text-white/80' : 'text-white/40'}>
              {found.includes(id) ? id : SECRET_HINTS[id]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* ls / tree                                                           */
/* ------------------------------------------------------------------ */

const childPath = (base: string[], name: string) => displayPath([...base, name]).replace(/^~\//, '');

export const Ls: React.FC<{ node: FsNode & { type: 'dir' }; path: string[]; all?: boolean; long?: boolean }> = ({
  node,
  path,
  all,
  long,
}) => {
  const { cwd } = useTerm();
  const entries = Object.values(node.children)
    .filter((c) => all || !c.name.startsWith('.'))
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
  // Commands need paths relative to where the user will be when they click.
  const rel = (name: string) => {
    const full = [...path, name];
    const sameRoot = cwd.every((c, i) => full[i] === c);
    return sameRoot ? full.slice(cwd.length).join('/') : `~/${full.join('/')}`;
  };
  const item = (c: FsNode) =>
    c.type === 'dir' ? (
      <Run cmd={`cd ${rel(c.name)} && ls`} className="font-bold text-white">{c.name}/</Run>
    ) : (
      <Run cmd={`cat ${rel(c.name)}`} className="text-white/75">{c.name}</Run>
    );

  if (long) {
    return (
      <div className="py-1 whitespace-pre">
        <div className="text-white/30">total {entries.length}</div>
        {entries.map((c) => (
          <div key={c.name} className="flex gap-3">
            <span className="text-white/30">{c.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--'}</span>
            <span className="text-white/40 hidden sm:inline">ibraheem</span>
            <span className="text-white/40 w-12 text-right">{c.type === 'dir' ? '—' : `${(c.size / 1024).toFixed(1)}k`}</span>
            <span className="text-white/30 hidden sm:inline">nov 2026</span>
            {item(c)}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="py-1 flex flex-wrap gap-x-7 gap-y-1">
      {entries.map((c) => (
        <span key={c.name}>{item(c)}</span>
      ))}
    </div>
  );
};

export const Tree: React.FC = () => {
  const render = (node: FsNode, path: string[], prefix: string): React.ReactNode[] => {
    if (node.type !== 'dir') return [];
    const kids = Object.values(node.children).filter((c) => !c.name.startsWith('.'));
    return kids.flatMap((c, i) => {
      const last = i === kids.length - 1;
      const line = (
        <div key={[...path, c.name].join('/')} className="whitespace-pre">
          <span className="text-white/25">{prefix}{last ? '└── ' : '├── '}</span>
          {c.type === 'dir' ? (
            <Run cmd={`cd ~/${childPath(path, c.name)} && ls`} className="font-bold text-white">{c.name}/</Run>
          ) : (
            <Run cmd={`cat ~/${childPath(path, c.name)}`} className="text-white/75">{c.name}</Run>
          )}
        </div>
      );
      return [line, ...render(c, [...path, c.name], prefix + (last ? '    ' : '│   '))];
    });
  };
  return (
    <div className="py-1">
      <div className="text-white">~</div>
      {render(ROOT, [], '')}
      <div className="mt-2 text-white/30">2 directories, {EXPERIENCES.length + PROJECTS.length + 2} files</div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* projects: ascii-dithered screenshots that resolve on hover          */
/* ------------------------------------------------------------------ */

const RAMP = ' .·:-=+*#%@';

export const Dither: React.FC<{ src: string; alt: string; cols?: number }> = ({ src, alt, cols = 96 }) => {
  const { isTouch } = useTerm();
  const [ascii, setAscii] = useState<string[] | null>(null);
  const [aspect, setAspect] = useState(16 / 9);
  const [failed, setFailed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [rowsShown, setRowsShown] = useState(0);
  const [box, setBox] = useState({ w: 0 });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const ratio = img.naturalWidth / img.naturalHeight;
      setAspect(ratio);
      const rows = Math.round(cols / ratio / 2);
      const c = document.createElement('canvas');
      c.width = cols;
      c.height = rows;
      const g = c.getContext('2d');
      if (!g) return setFailed(true);
      g.drawImage(img, 0, 0, cols, rows);
      try {
        const d = g.getImageData(0, 0, cols, rows).data;
        const lum = new Float32Array(cols * rows);
        for (let i = 0; i < lum.length; i++) lum[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
        // auto-levels: stretch the 3rd–97th percentile so dark UIs still read
        const sorted = Array.from(lum).sort((a, b) => a - b);
        const lo = sorted[Math.floor(sorted.length * 0.03)];
        const hi = Math.max(lo + 0.05, sorted[Math.floor(sorted.length * 0.97)]);
        const out: string[] = [];
        for (let y = 0; y < rows; y++) {
          let line = '';
          for (let x = 0; x < cols; x++) {
            const l = Math.min(1, Math.max(0, (lum[y * cols + x] - lo) / (hi - lo)));
            line += RAMP[Math.round(Math.pow(l, 0.8) * (RAMP.length - 1))];
          }
          out.push(line);
        }
        setAscii(out);
      } catch {
        setFailed(true); // cross-origin image without CORS; just show it
      }
    };
    img.onerror = () => setFailed(true);
    img.src = src;
  }, [src, cols]);

  // scanline reveal of the ascii render
  useEffect(() => {
    if (!ascii) return;
    if (reduced()) return setRowsShown(ascii.length);
    let r = 0;
    const id = setInterval(() => {
      r += 2;
      setRowsShown(r);
      if (r >= ascii.length) clearInterval(id);
    }, 16);
    return () => clearInterval(id);
  }, [ascii]);

  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const rows = ascii?.length ?? 1;
  const h = box.w / aspect;
  const fontSize = box.w / (cols * 0.6);

  return (
    <div className="max-w-[40rem]">
      <div
        ref={ref}
        className="group relative w-full overflow-hidden rounded-md border border-white/10 bg-black/40 cursor-crosshair select-none"
        style={{ aspectRatio: String(aspect) }}
        onMouseEnter={() => !isTouch && setRevealed(true)}
        onMouseLeave={() => !isTouch && setRevealed(false)}
        onClick={(e) => {
          e.stopPropagation();
          setRevealed((r) => !r);
        }}
      >
        {ascii && !failed && (
          <pre
            aria-hidden
            className="absolute inset-0 m-0 font-label text-white/70 transition-opacity duration-500"
            style={{ fontSize, lineHeight: `${h / rows}px`, letterSpacing: 0, opacity: revealed ? 0 : 1 }}
          >
            {ascii.slice(0, rowsShown).join('\n')}
          </pre>
        )}
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover transition-all duration-700"
          style={{
            opacity: failed || revealed ? 1 : 0,
            filter: failed || revealed ? 'blur(0) grayscale(0)' : 'blur(6px) grayscale(1)',
            transform: failed || revealed ? 'scale(1)' : 'scale(1.03)',
          }}
        />
      </div>
      {!failed && (
        <div className="mt-1 text-[11px] text-white/25">
          {revealed ? 'rendered.' : isTouch ? 'tap to render →' : 'hover to render →'}
        </div>
      )}
    </div>
  );
};

const Title: React.FC<{ text: string }> = ({ text }) => (
  <h2 className="font-headline text-[1.75rem] sm:text-[2.5rem] font-bold tracking-[-0.04em] leading-none text-white break-words">
    {text}
  </h2>
);

export const ProjectCard: React.FC<{ p: Project }> = ({ p }) => (
  <div className="py-2">
    <div className="text-white/30"># projects/{p.id}.md</div>
    <div className="mt-3">
      <Title text={p.title} />
    </div>
    <p className="mt-3 max-w-[36rem] font-body italic text-[15px] sm:text-base leading-relaxed text-secondary">{p.description}</p>
    <div className="mt-3 mb-4 flex flex-wrap gap-x-5 gap-y-1">
      {p.demo && (
        <a className="term-link" href={p.demo} target="_blank" rel="noopener noreferrer">↗ live demo</a>
      )}
      {p.source && (
        <a className="term-link" href={p.source} target="_blank" rel="noopener noreferrer">↗ source</a>
      )}
    </div>
    <Dither src={p.image} alt={p.title} />
  </div>
);

export const Projects: React.FC = () => {
  const { run } = useTerm();
  return (
    <div className="py-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-8 max-w-[52rem]">
        {PROJECTS.map((p, i) => (
          <article key={p.id} className="group">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                run(`cat ~/projects/${p.id}.md`);
              }}
              className="block w-full overflow-hidden rounded-lg border border-white/10 bg-black/40 aspect-[16/10] transition-colors duration-300 group-hover:border-white/35"
              title={`open ${p.title}`}
            >
              <img
                src={p.image}
                alt={p.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top grayscale-[0.85] brightness-[0.8] transition-all duration-700 ease-out group-hover:grayscale-0 group-hover:brightness-100 group-hover:scale-[1.03]"
              />
            </button>
            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="text-[10.5px] text-white/25">[{String(i + 1).padStart(2, '0')}]</span>
              <h3 className="font-headline text-lg sm:text-xl font-bold tracking-[-0.03em] text-white leading-tight break-words">
                <Run cmd={`cat ~/projects/${p.id}.md`} className="!no-underline hover:!underline">{p.title}</Run>
              </h3>
            </div>
            <p className="mt-1.5 font-body italic text-[14px] leading-relaxed text-secondary/90">{p.description}</p>
            <div className="mt-2 flex gap-4 text-[11.5px]">
              {p.demo && <a className="term-link text-white/60" href={p.demo} target="_blank" rel="noopener noreferrer">↗ live</a>}
              {p.source && <a className="term-link text-white/60" href={p.source} target="_blank" rel="noopener noreferrer">↗ source</a>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

const Logo: React.FC<{ e: Experience; size?: string }> = ({ e, size = 'h-9 w-9' }) => (
  <div
    className={`${size} shrink-0 rounded-lg overflow-hidden border ${e.current ? 'border-white/35' : 'border-white/10'} ${
      e.fillLogo ? '' : 'bg-white flex items-center justify-center'
    }`}
  >
    <img src={e.logo} alt={e.company} className={e.fillLogo ? 'h-full w-full object-cover' : 'h-[70%] w-[70%] object-contain'} />
  </div>
);

/* ------------------------------------------------------------------ */
/* git                                                                 */
/* ------------------------------------------------------------------ */

export const GitLog: React.FC<{ oneline?: boolean }> = ({ oneline }) => {
  const { run } = useTerm();
  return (
  <div className="py-1">
    {EXPERIENCES.map((e, i) => {
      const last = i === EXPERIENCES.length - 1;
      return (
        <div key={e.slug} className="flex">
          <div className="w-5 shrink-0 flex flex-col items-center">
            <span className={`mt-[0.45em] h-[7px] w-[7px] rounded-full ${e.current ? 'bg-white shadow-[0_0_10px_2px_rgba(255,255,255,0.55)]' : 'border border-white/60'}`} />
            {!last && <span className="w-px flex-1 bg-white/15" />}
          </div>
          <div className={`pl-2 min-w-0 flex gap-3.5 ${oneline ? 'pb-1' : 'pb-5'}`}>
            {!oneline && <button type="button" onClick={(ev) => { ev.stopPropagation(); run(`git show ${e.slug}`); }} className="mt-0.5"><Logo e={e} /></button>}
            <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <Run cmd={`git show ${e.slug}`} className="text-white/40">{e.hash.slice(0, 7)}</Run>
              {e.current && <span className="text-white">(HEAD -&gt; main)</span>}
              {last && <span className="text-white/50">(tag: v0.1)</span>}
              <Run cmd={`git show ${e.slug}`} className="text-white font-bold">{e.company}</Run>
              <span className="text-white/50">— {e.role}</span>
            </div>
            {!oneline && (
              <>
                <div className="text-white/30">{e.period} · {e.location}</div>
                <div className="font-body italic text-secondary text-[14px] sm:text-[15px] leading-relaxed">{e.description}</div>
              </>
            )}
            </div>
          </div>
        </div>
      );
    })}
    <div className="text-white/30">click a company to <Run cmd="git show shopify">git show</Run> it.</div>
  </div>
  );
};

export const GitShow: React.FC<{ e: Experience }> = ({ e }) => (
  <div className="py-2">
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <div className="text-white/80">commit {e.hash}{e.current && <span className="text-white"> (HEAD -&gt; main)</span>}</div>
        <div className="mt-1 grid grid-cols-[4.5rem_1fr] text-white/50">
          <span>author</span><span>ibraheem dawod</span>
          <span>date</span><span>{e.period}</span>
          <span>where</span><span>{e.location}</span>
        </div>
      </div>
      <div className={`shrink-0 h-12 w-12 sm:h-14 sm:w-14 rounded-lg overflow-hidden border border-white/15 ${e.fillLogo ? '' : 'bg-white flex items-center justify-center'}`}>
        <img src={e.logo} alt={e.company} className={e.fillLogo ? 'h-full w-full object-cover' : `${e.logoClass} object-contain scale-75`} />
      </div>
    </div>
    <div className="mt-4 pl-4 sm:pl-6">
      <Title text={e.company} />
      <div className="mt-1 font-headline text-white/50 text-base sm:text-lg tracking-tight">{e.role}</div>
      <p className="mt-3 max-w-[34rem] font-body italic text-[15px] sm:text-base leading-relaxed text-secondary">{e.description}</p>
    </div>
    <div className="mt-4 text-white/30">
      {(() => {
        const i = EXPERIENCES.findIndex((x) => x.slug === e.slug);
        const prev = EXPERIENCES[i + 1];
        const next = EXPERIENCES[i - 1];
        return (
          <>
            {prev && <>← <Run cmd={`git show ${prev.slug}`}>{prev.slug}</Run></>}
            {prev && next && <span className="mx-3">·</span>}
            {next && <><Run cmd={`git show ${next.slug}`}>{next.slug}</Run> →</>}
          </>
        );
      })()}
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* neofetch                                                            */
/* ------------------------------------------------------------------ */

const LOGO = [
  '          .    *      .  ',
  '    *     _.-----._      ',
  '       .-\'         \'-.  ·',
  '  .   /               \\  ',
  '     ;      i_d.       ; ',
  '  ·  |                 | ',
  '     ;                 ;*',
  '   *  \\               /  ',
  '       \'-._       _.-\'   ',
  '   .       \'-----\'     · ',
  '        ·        .       ',
];

export const Neofetch: React.FC = () => {
  const cur = EXPERIENCES.find((e) => e.current) ?? EXPERIENCES[0];
  const rows: [string, React.ReactNode][] = [
    ['os', 'carleton university — b.cs'],
    ['host', `${cur.company} — ${cur.role}`],
    ['kernel', `${cur.slug}-${new Date().getFullYear()}.${cur.period.match(/^\w+/)?.[0] ?? ''}`],
    ['uptime', `${EXPERIENCES.length} roles, 2 countries`],
    ['packages', <span key="p">{PROJECTS.length} (<Run cmd="ls projects">projects</Run>) · 1 on pypi</span>],
    ['shell', 'typescript · python · rust'],
    ['stack', 'react · fastapi · docker · llms'],
    ['locale', `${cur.location}`],
  ];
  return (
    <div className="py-2 flex flex-col sm:flex-row gap-4 sm:gap-8">
      <pre className="m-0 text-white/70 leading-[1.35] text-[12px] sm:text-[13px]">{LOGO.join('\n')}</pre>
      <div>
        <div><span className="text-white font-bold">ibraheem</span><span className="text-white/40">@</span><span className="text-white font-bold">dawod</span></div>
        <div className="text-white/20">──────────────</div>
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-3">
            <span className="w-[5.5rem] shrink-0 text-white/40">{k}</span>
            <span className="text-white/85">{v}</span>
          </div>
        ))}
        <div className="mt-3 flex gap-0">
          {['#0e0e0e', '#2a2a2a', '#474747', '#6b6b6b', '#9a9a9a', '#c6c6c7', '#e6e6e6', '#ffffff'].map((c) => (
            <span key={c} className="h-3 w-6" style={{ background: c }} />
          ))}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* htop                                                                */
/* ------------------------------------------------------------------ */

const PROCS = [
  { cmd: 'shopify --team=optimizations', base: 58 },
  { cmd: 'carleton --degree=cs --year=4', base: 22 },
  { cmd: 'agent-budget-guard --maintain', base: 8 },
  { cmd: 'side-projects --ship', base: 6 },
];

const Bar: React.FC<{ v: number; w?: number }> = ({ v, w = 22 }) => {
  const n = Math.round((v / 100) * w);
  return (
    <span>
      <span className="text-white/30">[</span>
      <span className="text-white/85">{'|'.repeat(n)}</span>
      <span className="text-white/10">{'·'.repeat(w - n)}</span>
      <span className="text-white/30">]</span>
    </span>
  );
};

export const Htop: React.FC = () => {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (reduced()) return;
    const id = setInterval(() => setT((x) => x + 1), 900);
    return () => clearInterval(id);
  }, []);
  const jitter = (base: number, k: number) => Math.max(0.1, base + Math.sin(t * 1.3 + k * 2.1) * base * 0.18 + Math.cos(t * 0.7 + k) * 1.5);
  const procs = PROCS.map((p, i) => ({ ...p, cpu: jitter(p.base, i) }));
  const cores = [0, 1, 2, 3].map((k) => Math.min(99, 35 + 40 * Math.abs(Math.sin(t * 0.6 + k * 1.7))));
  return (
    <div className="py-1 whitespace-pre overflow-x-auto">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
        {cores.map((c, i) => (
          <div key={i}><span className="text-white/40">{i}</span> <Bar v={c} /> <span className="text-white/50">{c.toFixed(1).padStart(4)}%</span></div>
        ))}
      </div>
      <div className="mt-1 text-white/40">tasks: {PROCS.length} running · load avg: 0.82 0.74 0.69</div>
      <div className="mt-2 bg-white/90 text-black px-1">  PID USER       CPU%  COMMAND</div>
      {procs.map((p, i) => (
        <div key={p.cmd} className={i === 0 ? 'text-white' : 'text-white/70'}>
          {String(i + 1).padStart(5)} ibraheem  {p.cpu.toFixed(1).padStart(5)}  {p.cmd}
        </div>
      ))}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* man page                                                            */
/* ------------------------------------------------------------------ */

const Section: React.FC<{ h: string; children: React.ReactNode }> = ({ h, children }) => (
  <div className="mt-3">
    <div className="font-bold text-white">{h}</div>
    <div className="pl-6 sm:pl-8 text-white/70">{children}</div>
  </div>
);

export const Man: React.FC = () => (
  <div className="py-1 max-w-[42rem]">
    <div className="flex justify-between text-white/40"><span>IBRAHEEM(1)</span><span className="hidden sm:inline">user commands</span><span>IBRAHEEM(1)</span></div>
    <Section h="NAME">ibraheem — software engineer, infrastructure & large-scale systems</Section>
    <Section h="SYNOPSIS">
      ibraheem [<span className="underline">--ship</span>] [<span className="underline">--learn</span>] [<span className="underline">--repeat</span>]
    </Section>
    <Section h="DESCRIPTION"><span className="font-body italic text-secondary">{BIO} {FOCUS}</span></Section>
    <Section h="EXPERIENCE">
      {EXPERIENCES.map((e) => (
        <div key={e.slug}>
          <Run cmd={`git show ${e.slug}`} className="text-white">--{e.slug}</Run>
          <span className="text-white/40">  {e.period}</span>
        </div>
      ))}
    </Section>
    <Section h="PROJECTS">
      {PROJECTS.map((p) => (
        <span key={p.id} className="mr-4 inline-block"><Run cmd={`cat ~/projects/${p.id}.md`}>{p.id}</Run></span>
      ))}
    </Section>
    <Section h="SEE ALSO">
      <a className="term-link" href={LINKS.github} target="_blank" rel="noopener noreferrer">github(1)</a>,{' '}
      <a className="term-link" href={LINKS.linkedin} target="_blank" rel="noopener noreferrer">linkedin(1)</a>
    </Section>
  </div>
);

/* ------------------------------------------------------------------ */
/* easter eggs                                                         */
/* ------------------------------------------------------------------ */

const TRAIN = [
  '                    °  o  O  °  o',
  '          ______  O',
  '   ______|  ()  |_[]_____________    _____________________',
  '  |  ibraheem.sh |    |          |  |                     |',
  '  |______________|____|__________|  |   internships: 6    |',
  ' _|___________________________|__|__|_____________________|_',
  '   (◎)(◎)       (◎)(◎)     (◎)(◎)       (◎)(◎)    (◎)(◎)',
];

export const Train: React.FC = () => (
  <div className="relative h-[8.5em] overflow-hidden text-[10px] sm:text-[12px]">
    <pre className="term-train absolute m-0 text-white/80 leading-[1.15]">{TRAIN.join('\n')}</pre>
  </div>
);

export const Cow: React.FC<{ text: string }> = ({ text }) => {
  const line = '_'.repeat(text.length + 2);
  const dash = '-'.repeat(text.length + 2);
  return (
    <pre className="m-0 py-1 text-white/80 leading-[1.3]">
      {` ${line}\n< ${text} >\n ${dash}\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||`}
    </pre>
  );
};

export const SecretFound: React.FC<{ n: number }> = ({ n }) => (
  <div className="mt-2 text-white">
    ✦ secret found <span className="text-white/40">({n}/{SECRET_COUNT})</span>
    {n === SECRET_COUNT && <span className="text-white/60"> — all of them. you’re hired. (kidding. unless?)</span>}
  </div>
);
