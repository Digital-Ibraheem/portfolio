import React, { useEffect, useState } from 'react';
import { EXPERIENCES, LINKS, PROJECTS, displayPath, getNode, resolvePath, type FsNode } from './data';
import { Run, fx, type SecretId, type TermApi } from './context';
import {
  About, Contact, Cow, GitLog, GitShow, Help, Htop, Ls, Man, Neofetch, ProjectCard, Projects, SecretFound, Secrets, Train, Tree,
} from './outputs';

export interface Env {
  cwd: string[];
  api: TermApi;
  /** Mark a secret found; returns the new total if it was newly found. */
  unlock: (id: SecretId) => number | null;
}

export interface Result {
  out?: React.ReactNode;
  cwd?: string[];
  clear?: boolean;
}

type Handler = (args: string[], env: Env, raw: string) => Result | void;

interface Command {
  run: Handler;
  hidden?: boolean;
}

const Err: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="text-white/50">{children}</div>;
const Dim: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="text-white/40">{children}</div>;

const withSecret = (env: Env, id: SecretId, node: React.ReactNode): React.ReactNode => {
  const n = env.unlock(id);
  return (
    <>
      {node}
      {n !== null && <SecretFound n={n} />}
    </>
  );
};

const renderFile = (node: FsNode & { type: 'file' }): React.ReactNode => {
  const f = node.file;
  switch (f.kind) {
    case 'about': return <About />;
    case 'contact': return <Contact />;
    case 'secrets': return <Secrets />;
    case 'experience': {
      const e = EXPERIENCES.find((x) => x.slug === f.slug)!;
      return <GitShow e={e} />;
    }
    case 'project': {
      const p = PROJECTS.find((x) => x.id === f.id)!;
      return <ProjectCard p={p} />;
    }
  }
};

const splitFlags = (args: string[]) => ({
  flags: args.filter((a) => a.startsWith('-')).join(''),
  rest: args.filter((a) => !a.startsWith('-')),
});

/* ---------- self-running easter-egg outputs ---------- */

const RmRf: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const files = [
    'about.md', 'contact.md', ...EXPERIENCES.map((e) => `experience/${e.slug}.md`),
    ...PROJECTS.map((p) => `projects/${p.id}.md`), 'experience/', 'projects/', '/usr/bin/coffee', '/etc/motivation', '/dev/stars',
  ];
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n < files.length) {
      const t = setTimeout(() => setN(n + 1), 55);
      return () => clearTimeout(t);
    }
    fx('fall');
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [n, files.length, onDone]);
  return (
    <div className="text-white/60">
      {files.slice(0, n).map((f) => <div key={f}>removed '{f}'</div>)}
      {n >= files.length && <div className="mt-2 text-white">kernel panic — not syncing: no portfolio found. rebooting…</div>}
    </div>
  );
};

const HireMe: React.FC = () => {
  const steps = ['verifying credentials', 'checking references', 'running background check', 'negotiating snacks'];
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n > steps.length) return;
    const t = setTimeout(() => {
      setN(n + 1);
      if (n === steps.length) fx('burst');
    }, 420);
    return () => clearTimeout(t);
  }, [n, steps.length]);
  return (
    <div>
      <div className="text-white/40">[sudo] password for visitor: ••••••••••</div>
      {steps.slice(0, n).map((s) => <div key={s} className="text-white/60">{s}… <span className="text-white">done</span></div>)}
      {n > steps.length && (
        <div className="mt-2">
          <span className="text-white font-bold">permission granted.</span>{' '}
          <span className="text-white/60">next step: </span>
          <a className="term-link" href={LINKS.linkedin} target="_blank" rel="noopener noreferrer">reach out on linkedin</a>
        </div>
      )}
    </div>
  );
};

const Ping: React.FC<{ host: string }> = ({ host }) => {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= 4) return;
    const t = setTimeout(() => setN(n + 1), 550);
    return () => clearTimeout(t);
  }, [n]);
  const replies = ['hire_me=true', 'ttl=∞', 'interns=1', 'status=available'];
  return (
    <div className="text-white/60">
      <div>PING {host}: 56 data bytes</div>
      {replies.slice(0, n).map((r, i) => (
        <div key={i}>64 bytes from {host}: icmp_seq={i} {r} time={(8 + i * 1.7).toFixed(1)} ms</div>
      ))}
      {n >= 4 && <div className="mt-1 text-white/40">--- {host} ping statistics --- 4 packets sent, 4 received, 0% loss, 100% interest</div>}
    </div>
  );
};

/* ---------- registry ---------- */

const gitShow = (slug: string | undefined): Result => {
  const e = EXPERIENCES.find((x) => x.slug === slug || x.hash.startsWith(slug ?? '#'));
  if (!e) return { out: <Err>fatal: ambiguous argument '{slug ?? ''}'. try <Run cmd="git log" />.</Err> };
  return { out: <GitShow e={e} /> };
};

export const COMMANDS: Record<string, Command> = {
  help: { run: () => ({ out: <Help /> }) },

  ls: {
    run: (args, { cwd }) => {
      const { flags, rest } = splitFlags(args);
      const path = resolvePath(cwd, rest[0]);
      const node = path && getNode(path);
      if (!path || !node) return { out: <Err>ls: {rest[0]}: no such file or directory</Err> };
      if (node.type === 'file') return { out: <div>{node.name}</div> };
      return { out: <Ls node={node} path={path} all={flags.includes('a')} long={flags.includes('l')} /> };
    },
  },
  ll: { hidden: true, run: (args, env) => COMMANDS.ls.run(['-la', ...args], env, '') },

  cd: {
    run: (args, { cwd }) => {
      if (!args[0]) return { cwd: [] };
      const path = resolvePath(cwd, args[0]);
      const node = path && getNode(path);
      if (!path || !node) return { out: <Err>cd: no such file or directory: {args[0]}</Err> };
      if (node.type !== 'dir') return { out: <Err>cd: not a directory: {args[0]}</Err> };
      // normalize "projects.md"-style lookups back to real names
      return { cwd: path };
    },
  },

  pwd: { run: (_, { cwd }) => ({ out: <div>/home/ibraheem{cwd.length ? '/' + cwd.join('/') : ''}</div> }) },

  cat: {
    run: (args, { cwd }) => {
      if (!args[0]) return { out: <Err>usage: cat &lt;file&gt; — try <Run cmd="cat about.md" /></Err> };
      const path = resolvePath(cwd, args[0]);
      const node = path && getNode(path);
      if (!node) return { out: <Err>cat: {args[0]}: no such file or directory</Err> };
      if (node.type === 'dir') return { out: <Err>cat: {args[0]}: is a directory — try <Run cmd={`ls ${args[0]}`} /></Err> };
      return { out: renderFile(node) };
    },
  },
  less: { hidden: true, run: (a, e, r) => COMMANDS.cat.run(a, e, r) },
  bat: { hidden: true, run: (a, e, r) => COMMANDS.cat.run(a, e, r) },

  tree: { run: () => ({ out: <Tree /> }) },

  open: {
    run: (args) => {
      const t = (args[0] ?? '').replace(/\.md$/, '').replace(/^.*\//, '');
      const p = PROJECTS.find((x) => x.id === t);
      const url = t === 'github' ? LINKS.github : t === 'linkedin' ? LINKS.linkedin : p ? p.demo ?? p.source : null;
      if (!url) {
        return {
          out: (
            <Err>
              open: what? try <Run cmd="open github" />, <Run cmd="open linkedin" />, or a project like{' '}
              <Run cmd={`open ${PROJECTS[0].id}`} />
            </Err>
          ),
        };
      }
      window.open(url, '_blank', 'noopener,noreferrer');
      return { out: <Dim>opening {url.replace(/^https?:\/\//, '')} ↗</Dim> };
    },
  },

  whoami: { run: () => ({ out: <About /> }) },
  about: { hidden: true, run: () => ({ out: <About /> }) },
  neofetch: { run: () => ({ out: <Neofetch /> }) },
  fastfetch: { hidden: true, run: () => ({ out: <Neofetch /> }) },
  contact: { run: () => ({ out: <Contact /> }) },
  projects: { run: () => ({ out: <Projects /> }) },
  experience: { hidden: true, run: () => ({ out: <GitLog /> }) },

  man: {
    run: (args) => {
      if (!args[0]) return { out: <Err>what manual page do you want? try <Run cmd="man ibraheem" /></Err> };
      if (/^(ibraheem|ibraheem_dawod|dawod|me)$/.test(args[0])) return { out: <Man /> };
      return { out: <Err>no manual entry for {args[0]}. there is only one manual that matters: <Run cmd="man ibraheem" /></Err> };
    },
  },

  git: {
    run: (args) => {
      const [sub, ...rest] = args;
      if (sub === 'log') return { out: <GitLog oneline={rest.includes('--oneline')} /> };
      if (sub === 'show') return gitShow(rest[0]);
      if (sub === 'status') {
        return {
          out: (
            <div className="text-white/70">
              <div>on branch main</div>
              <div>your branch is up to date with 'origin/main'.</div>
              <div className="mt-1 text-white/40">nothing to commit, working tree clean.</div>
            </div>
          ),
        };
      }
      if (sub === 'blame') return { out: <Dim>every line: ibraheem dawod. no one else to blame.</Dim> };
      if (sub === 'push') return { out: <Dim>everything up-to-date. (it’s already deployed — you’re looking at it.)</Dim> };
      return { out: <Err>git: '{sub ?? ''}' is not a git command. try <Run cmd="git log" /> or <Run cmd="git status" /></Err> };
    },
  },

  htop: { run: () => ({ out: <Htop /> }) },
  top: { hidden: true, run: () => ({ out: <Htop /> }) },

  clear: { run: () => ({ clear: true }) },

  history: {
    run: (_, { api }) => ({
      out: (
        <div>
          {api.history.map((h, i) => (
            <div key={i}>
              <span className="mr-3 text-white/30">{String(i + 1).padStart(5)}</span>
              <Run cmd={h} className="text-white/75" />
            </div>
          ))}
        </div>
      ),
    }),
  },

  echo: { run: (_a, _e, raw) => ({ out: <div className="whitespace-pre-wrap">{raw.replace(/^echo\s*/, '').replace(/^["']|["']$/g, '')}</div> }) },

  date: {
    run: () => ({
      out: <div>{new Date().toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'full', timeStyle: 'short' }).toLowerCase()} — ottawa</div>,
    }),
  },

  uname: { run: () => ({ out: <div>ibraheem.sh 2026.11 carleton-cs arm64 caffeine/linux</div> }) },


  /* ---------- secrets ---------- */

  exit: {
    run: (_, env) => {
      setTimeout(() => env.api.minimize(), 300);
      return { out: withSecret(env, 'exit', <Dim>logout. (the stars are still here though.)</Dim>) };
    },
  },
  logout: { hidden: true, run: (a, e, r) => COMMANDS.exit.run(a, e, r) },

  sudo: {
    hidden: true,
    run: (args, env) => {
      if (args[0] === 'hire') return { out: withSecret(env, 'sudo', <HireMe />) };
      if (args[0] === 'rm') return COMMANDS.rm.run(args.slice(1), env, args.join(' '));
      return {
        out: withSecret(
          env,
          'sudo',
          <div className="text-white/60">
            <div>[sudo] password for visitor: ••••••••</div>
            <div>visitor is not in the sudoers file. this incident will be reported.</div>
            <div className="text-white/30">(hint: there is exactly one thing you can sudo here. <Run cmd="sudo hire ibraheem">try it.</Run>)</div>
          </div>,
        ),
      };
    },
  },

  rm: {
    hidden: true,
    run: (args, env) => {
      const { flags, rest } = splitFlags(args);
      if (flags.includes('r') && rest.some((r) => ['/', '~', '*', '/*', '~/', '.'].includes(r))) {
        return { out: withSecret(env, 'rm', <RmRf onDone={env.api.reboot} />) };
      }
      return { out: <Err>rm: {rest[0] ?? ''}: permission denied. (this portfolio is read-only. mostly.)</Err> };
    },
  },

  vim: {
    hidden: true,
    run: (_a, env) => ({
      out: withSecret(
        env,
        'vim',
        <div className="text-white/60">
          <div>~</div><div>~</div><div>~      VIM - Vi IMproved</div><div>~      you are now trapped. forever.</div><div>~</div>
          <div className="text-white/40">-- INSERT -- (just kidding, you’re free. this time.)</div>
        </div>,
      ),
    }),
  },
  vi: { hidden: true, run: (a, e, r) => COMMANDS.vim.run(a, e, r) },
  nvim: { hidden: true, run: (a, e, r) => COMMANDS.vim.run(a, e, r) },
  nano: { hidden: true, run: (a, e, r) => COMMANDS.vim.run(a, e, r) },
  emacs: { hidden: true, run: (_a, env) => ({ out: withSecret(env, 'vim', <Dim>emacs is a great operating system. it just lacks a good editor.</Dim>) }) },
  ':q': { hidden: true, run: () => ({ out: <Dim>you’re not in vim. but i respect the reflex.</Dim> }) },
  ':wq': { hidden: true, run: () => ({ out: <Dim>you’re not in vim. but i respect the reflex.</Dim> }) },

  sl: { hidden: true, run: (_a, env) => ({ out: withSecret(env, 'sl', <Train />) }) },

  cowsay: {
    hidden: true,
    run: (_a, env, raw) => ({ out: withSecret(env, 'cowsay', <Cow text={raw.replace(/^cowsay\s*/, '') || 'hire ibraheem. moo.'} />) }),
  },

  warp: {
    hidden: true,
    run: (_a, env) => {
      fx('warp');
      return { out: withSecret(env, 'warp', <Dim>engaging hyperdrive… ✦ ✧ ✦</Dim>) };
    },
  },
  hyperspace: { hidden: true, run: (a, e, r) => COMMANDS.warp.run(a, e, r) },

  make: {
    hidden: true,
    run: (args, env) => {
      if (args.join(' ').includes('coffee')) {
        return {
          out: withSecret(
            env,
            'coffee',
            <div className="text-white/60">
              <pre className="m-0 leading-[1.2] text-white/70">{'   ( (\n    ) )\n  ........\n  |      |]\n  \\      /\n   `----\''}</pre>
              <div className="mt-1">brewing… done. that’s how every internship started.</div>
            </div>,
          ),
        };
      }
      return { out: <Err>make: *** no rule to make target '{args[0] ?? ''}'. stop. (try making something warm.)</Err> };
    },
  },

  ping: {
    hidden: true,
    run: (args, env) => {
      const host = args.find((a) => !a.startsWith('-')) ?? 'google.com';
      return { out: /google/.test(host) ? withSecret(env, 'ping', <Ping host={host} />) : <Ping host={host} /> };
    },
  },

  secrets: { hidden: true, run: () => ({ out: <Secrets /> }) },
};

export const VISIBLE_COMMANDS = Object.keys(COMMANDS).filter((c) => !COMMANDS[c].hidden && !c.startsWith(':'));

/** Common full commands, used for fish-style ghost suggestions. */
export const SUGGESTIONS = [
  'help', 'ls', 'ls -la', 'ls projects', 'ls experience', 'cd projects', 'cd experience', 'cd ..', 'cat about.md', 'cat contact.md',
  'tree', 'whoami', 'neofetch', 'man ibraheem', 'contact', 'projects', 'git log', 'git log --oneline', 'git status',
  ...EXPERIENCES.map((e) => `git show ${e.slug}`),
  ...PROJECTS.map((p) => `cat projects/${p.id}.md`),
  ...PROJECTS.map((p) => `open ${p.id}`),
  'open github', 'open linkedin', 'htop', 'history', 'clear', 'exit',
];

const lev = (a: string, b: string) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // transpositions count as one edit (gti → git)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
};

export function runCommand(line: string, env: Env): Result {
  const raw = line.trim();
  const [name, ...args] = raw.split(/\s+/);
  const cmd = COMMANDS[name] ?? COMMANDS[name.toLowerCase()];
  if (cmd) return (cmd.run(args, env, raw) as Result | undefined) ?? {};

  // Typed a path? treat like zsh's AUTO_CD / open file.
  const path = resolvePath(env.cwd, name);
  const node = path && getNode(path);
  if (node?.type === 'dir') return { cwd: path! };
  if (node?.type === 'file') return { out: renderFile(node) };

  const best = VISIBLE_COMMANDS.map((c) => [c, lev(name.toLowerCase(), c)] as const).sort((a, b) => a[1] - b[1])[0];
  const fixed = best && best[1] <= 2 ? [best[0], ...args].join(' ') : null;
  return {
    out: (
      <Err>
        zsh: command not found: {name}
        {fixed && (
          <>
            {' '}— did you mean <Run cmd={fixed} />?
          </>
        )}
        {!fixed && (
          <>
            {' '}— try <Run cmd="help" />
          </>
        )}
      </Err>
    ),
  };
}

export { displayPath };
