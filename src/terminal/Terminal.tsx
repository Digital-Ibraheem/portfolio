import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { EXPERIENCES, LINKS, PROJECTS, displayPath, getNode, resolvePath } from './data';
import { Briefcase, FolderGit2, Mail, Phone, User } from 'lucide-react';
import { Run, SECRET_COUNT, TermContext, fx, type SecretId, type TermApi } from './context';
import { SUGGESTIONS, VISIBLE_COMMANDS, runCommand, type Env } from './commands';
import { Boot, Hero, SecretFound } from './outputs';
import { trackEvent } from '../lib/analytics';

type Entry = { id: number; cwd: string[] | null; input: string | null; node: React.ReactNode };

const store = {
  get<T>(k: string, fallback: T, session = false): T {
    try {
      const v = (session ? sessionStorage : localStorage).getItem(k);
      return v ? (JSON.parse(v) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(k: string, v: unknown, session = false) {
    try {
      (session ? sessionStorage : localStorage).setItem(k, JSON.stringify(v));
    } catch {}
  },
};

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

const Prompt: React.FC<{ cwd: string[] }> = ({ cwd }) => (
  <span className="shrink-0 select-none whitespace-pre">
    <span className="text-white/35">ibraheem</span>
    <span className="text-white/20"> </span>
    <span className="text-white/70">{displayPath(cwd)}</span>
    <span className="text-white"> ❯ </span>
  </span>
);

const useOttawaClock = () => {
  const fmt = () => new Date().toLocaleTimeString('en-CA', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit', hour12: false });
  const [t, setT] = useState(fmt);
  useEffect(() => {
    const id = setInterval(() => setT(fmt()), 15_000);
    return () => clearInterval(id);
  }, []);
  return t;
};

export const Terminal: React.FC = () => {
  const navigate = useNavigate();
  const isTouch = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, []);

  const [phase, setPhase] = useState<'boot' | 'ready'>(() => (store.get('term_booted', false, true) ? 'ready' : 'boot'));
  const nextId = useRef(1);
  const heroEntry = (): Entry => ({ id: nextId.current++, cwd: null, input: null, node: <Hero /> });
  const [entries, setEntries] = useState<Entry[]>(() => (phase === 'ready' ? [heroEntry()] : []));
  const [cwd, setCwd] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [caret, setCaret] = useState(0);
  const [history, setHistory] = useState<string[]>(() => store.get('term_history', [], true));
  const [histIdx, setHistIdx] = useState<number | null>(null);
  const [found, setFound] = useState<SecretId[]>(() => store.get('term_secrets', []));
  const [minimized, setMinimized] = useState(false);
  const [typing, setTyping] = useState(false);
  const [activeChip, setActiveChip] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLSpanElement>(null);
  const foundRef = useRef(found);
  foundRef.current = found;
  const cwdRef = useRef(cwd);
  cwdRef.current = cwd;
  const lastPulse = useRef(0);
  const konami = useRef<string[]>([]);
  const clock = useOttawaClock();

  const focusInput = useCallback(() => inputRef.current?.focus({ preventScroll: true }), []);

  const push = useCallback((e: Omit<Entry, 'id'>) => setEntries((xs) => [...xs, { ...e, id: nextId.current++ }]), []);

  const unlock = useCallback((id: SecretId): number | null => {
    if (foundRef.current.includes(id)) return null;
    const next = [...foundRef.current, id];
    foundRef.current = next;
    setFound(next);
    store.set('term_secrets', next);
    trackEvent('terminal_secret', { secret: id, total: next.length });
    return next.length;
  }, []);

  const reboot = useCallback(() => {
    setEntries([]);
    setCwd([]);
    setInput('');
    setPhase('boot');
  }, []);

  /* ---------- execution ---------- */

  const execute = useCallback(
    (line: string) => {
      const trimmed = line.trim();
      const startCwd = cwdRef.current;
      setInput('');
      setCaret(0);
      setHistIdx(null);
      if (!trimmed) {
        push({ cwd: startCwd, input: '', node: null });
        return;
      }
      setHistory((h) => {
        const next = h[h.length - 1] === trimmed ? h : [...h, trimmed].slice(-100);
        store.set('term_history', next, true);
        return next;
      });
      trackEvent('terminal_command', { command: trimmed.split(/\s+/)[0].slice(0, 40), full: trimmed.slice(0, 100) });

      // support `a && b` (used by clickable ls entries)
      let cur = startCwd;
      const outs: React.ReactNode[] = [];
      let cleared = false;
      for (const part of trimmed.split('&&')) {
        const res = runCommand(part, { cwd: cur, api: apiRef.current, unlock } as Env);
        if (res.clear) {
          cleared = true;
          outs.length = 0;
          continue;
        }
        if (res.cwd) cur = res.cwd;
        if (res.out) outs.push(<React.Fragment key={outs.length}>{res.out}</React.Fragment>);
      }
      setCwd(cur);
      if (cleared) {
        setEntries([]);
        if (outs.length) push({ cwd: null, input: null, node: outs });
        return;
      }
      push({ cwd: startCwd, input: trimmed, node: outs.length ? outs : null });
    },
    [push, unlock],
  );

  /** Animated typing into the prompt, then run — used by chips and clickable tokens. */
  const typingRef = useRef(false);
  const run = useCallback(
    (cmd: string) => {
      if (typingRef.current) return;
      if (minimized) setMinimized(false);
      typingRef.current = true;
      setTyping(true);
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let i = 0;
      const step = () => {
        i = reducedMotion ? cmd.length : i + 1;
        const v = cmd.slice(0, i);
        setInput(v);
        setCaret(v.length);
        if (i < cmd.length) setTimeout(step, 14 + Math.random() * 18);
        else
          setTimeout(() => {
            typingRef.current = false;
            setTyping(false);
            execute(cmd);
            if (!isTouch) focusInput();
          }, 120);
      };
      step();
    },
    [execute, focusInput, isTouch, minimized],
  );

  const api: TermApi = {
    cwd,
    setCwd,
    run,
    clear: () => setEntries([]),
    navigate,
    unlock: (id) => void unlock(id),
    found,
    history,
    minimize: () => setMinimized(true),
    reboot,
    isTouch,
  };
  const apiRef = useRef(api);
  apiRef.current = api;

  /* ---------- completion ---------- */

  const ghost = useMemo(() => {
    if (!input || caret !== input.length || typing) return '';
    const pool = [...[...history].reverse(), ...SUGGESTIONS];
    const hit = pool.find((h) => h.startsWith(input) && h.length > input.length);
    return hit ? hit.slice(input.length) : '';
  }, [input, caret, history, typing]);

  /** zsh-ish completion. Returns false when there was nothing to complete. */
  const complete = (): boolean => {
    const tokens = input.split(' ');
    const last = tokens[tokens.length - 1];
    let candidates: string[] = [];
    let base = last;
    let prefix = '';

    if (tokens.length === 1) {
      candidates = VISIBLE_COMMANDS.filter((c) => c.startsWith(last)).map((c) => c + ' ');
    } else if (tokens[0] === 'git' && tokens.length === 2) {
      candidates = ['log ', 'show ', 'status '].filter((c) => c.startsWith(last));
    } else if (tokens[0] === 'git' && tokens[1] === 'show') {
      candidates = EXPERIENCES.map((e) => e.slug + ' ').filter((c) => c.startsWith(last));
    } else if (tokens[0] === 'open') {
      candidates = [...PROJECTS.map((p) => p.id), 'github', 'linkedin'].map((c) => c + ' ').filter((c) => c.startsWith(last));
    } else if (tokens[0] === 'man') {
      candidates = ['ibraheem '].filter((c) => c.startsWith(last));
    } else {
      const slash = last.lastIndexOf('/');
      prefix = slash >= 0 ? last.slice(0, slash + 1) : '';
      base = slash >= 0 ? last.slice(slash + 1) : last;
      const dirPath = resolvePath(cwd, prefix || '.');
      const dir = dirPath && getNode(dirPath);
      if (dir?.type === 'dir') {
        const dirsOnly = tokens[0] === 'cd';
        candidates = Object.values(dir.children)
          .filter((c) => (!dirsOnly || c.type === 'dir') && c.name.startsWith(base) && (base.startsWith('.') || !c.name.startsWith('.')))
          .map((c) => (c.type === 'dir' ? c.name + '/' : c.name + ' '));
      }
    }
    if (!candidates.length) return false;
    const cut = (s: string) => (tokens.length === 1 || !prefix ? s : prefix + s);
    if (candidates.length === 1) {
      const v = [...tokens.slice(0, -1), cut(candidates[0])].join(' ');
      setInput(v);
      setCaret(v.length);
      return true;
    }
    // extend to the longest common prefix, otherwise list options
    let common = candidates[0];
    for (const c of candidates) while (!c.startsWith(common)) common = common.slice(0, -1);
    const stripped = tokens.length === 1 ? last : base;
    if (common.length > stripped.length) {
      const v = [...tokens.slice(0, -1), cut(common)].join(' ');
      setInput(v);
      setCaret(v.length);
    } else {
      push({
        cwd,
        input,
        node: (
          <div className="flex flex-wrap gap-x-6 text-white/60">
            {candidates.map((c) => <span key={c}>{c.trim()}</span>)}
          </div>
        ),
      });
    }
    return true;
  };

  /* ---------- keyboard ---------- */

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typing) {
      e.preventDefault();
      return;
    }
    if (e.ctrlKey && e.key === 'l') {
      e.preventDefault();
      setEntries([]);
      return;
    }
    if (e.ctrlKey && e.key === 'c') {
      e.preventDefault();
      push({ cwd, input: input + '^C', node: null });
      setInput('');
      setCaret(0);
      return;
    }
    if (e.ctrlKey && e.key === 'u') {
      e.preventDefault();
      setInput('');
      setCaret(0);
      return;
    }
    switch (e.key) {
      case 'Enter':
        e.preventDefault();
        execute(input);
        break;
      case 'Tab':
        e.preventDefault();
        if (!complete() && ghost) {
          const v = input + ghost;
          setInput(v);
          setCaret(v.length);
        }
        break;
      case 'ArrowRight':
        if (ghost && caret === input.length) {
          e.preventDefault();
          const v = input + ghost;
          setInput(v);
          setCaret(v.length);
        }
        break;
      case 'ArrowUp': {
        e.preventDefault();
        if (!history.length) break;
        const i = histIdx === null ? history.length - 1 : Math.max(0, histIdx - 1);
        setHistIdx(i);
        setInput(history[i]);
        setCaret(history[i].length);
        break;
      }
      case 'ArrowDown': {
        e.preventDefault();
        if (histIdx === null) break;
        const i = histIdx + 1;
        if (i >= history.length) {
          setHistIdx(null);
          setInput('');
          setCaret(0);
        } else {
          setHistIdx(i);
          setInput(history[i]);
          setCaret(history[i].length);
        }
        break;
      }
    }
  };

  // Every keystroke sends a faint ripple through the starfield from the caret.
  const pulse = () => {
    const now = performance.now();
    if (now - lastPulse.current < 90 || !caretRef.current) return;
    lastPulse.current = now;
    const r = caretRef.current.getBoundingClientRect();
    fx('pulse', r.left + r.width / 2, r.top + r.height / 2);
  };

  /* ---------- global keys: konami, restore, focus ---------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (minimized) {
        setMinimized(false);
        return;
      }
      konami.current = [...konami.current, e.key.length === 1 ? e.key.toLowerCase() : e.key].slice(-KONAMI.length);
      if (konami.current.join() === KONAMI.join()) {
        konami.current = [];
        fx('burst');
        const n = unlock('konami');
        setInput('');
        push({
          cwd: null,
          input: null,
          node: (
            <div className="text-white/70">
              ↑↑↓↓←→←→ba — 30 extra lives granted. old school. respect.
              {n !== null && <SecretFound n={n} />}
            </div>
          ),
        });
      }
      // typing anywhere goes to the prompt
      if (phase === 'ready' && document.activeElement !== inputRef.current && e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
        focusInput();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [minimized, phase, unlock, push, focusInput]);

  useEffect(() => {
    if (phase === 'ready' && !isTouch) focusInput();
  }, [phase, isTouch, focusInput]);

  /* ---------- scrolling ---------- */

  // Keep pinned to the bottom while animated output (boot, sudo, ping…) grows,
  // unless the reader has scrolled up.
  const stick = useRef(true);
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    const inner = contentRef.current;
    if (!el || !inner) return;
    const onScroll = () => { stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; };
    el.addEventListener('scroll', onScroll, { passive: true });
    let prev = inner.offsetHeight;
    const ro = new ResizeObserver(() => {
      const h = inner.offsetHeight;
      if (h > prev && stick.current) el.scrollTop = el.scrollHeight;
      prev = h;
    });
    ro.observe(inner);
    return () => { el.removeEventListener('scroll', onScroll); ro.disconnect(); };
  }, [minimized]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      const all = el.querySelectorAll<HTMLElement>('[data-entry]');
      const last = all[all.length - 1];
      if (last && last.offsetHeight > el.clientHeight * 0.75) {
        stick.current = false; // tall output: show its top, don't chase the bottom
        el.scrollTo({ top: last.offsetTop - 12, behavior: 'smooth' });
      } else {
        stick.current = true;
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      }
    });
  }, [entries.length]);

  /* ---------- chips ---------- */

  // Plain-language buttons so nobody has to know a single command.
  // Each one types its real command, which quietly teaches the shell.
  const chips: { label: string; cmd: string; icon: React.ReactNode }[] = [
    { label: 'about', cmd: 'cat ~/about.md', icon: <User size={14} /> },
    { label: 'experience', cmd: 'git log', icon: <Briefcase size={14} /> },
    { label: 'projects', cmd: 'projects', icon: <FolderGit2 size={14} /> },
    { label: 'contact', cmd: 'contact', icon: <Mail size={14} /> },
  ];
  const extras = [
    { label: 'all commands', cmd: 'help' },
  ];

  const current = EXPERIENCES.find((e) => e.current);
  const before = input.slice(0, caret);
  const at = input[caret] ?? '';
  const after = input.slice(caret + 1);

  return (
    <TermContext.Provider value={api}>
      <div className="fixed inset-0 z-10 flex items-center justify-center p-3 sm:p-8 normal-case">
        <AnimatePresence>
          {!minimized && (
            <motion.div
              key="win"
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 160, scale: 0.6, filter: 'blur(6px)' }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="term-window relative flex h-full max-h-[780px] w-full max-w-[960px] flex-col overflow-hidden rounded-xl border border-white/[0.09] bg-[#0c0c0c]/75 shadow-[0_30px_120px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl font-label text-[12.5px] sm:text-[13.5px] leading-[1.7] text-white/85"
              onMouseUp={() => {
                if (!isTouch && !window.getSelection()?.toString()) focusInput();
              }}
            >
              {/* title bar */}
              <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-2.5 select-none">
                <div className="hidden sm:flex gap-1.5">
                  <button aria-label="minimize" onClick={() => setMinimized(true)} className="h-[11px] w-[11px] rounded-full border border-white/20 hover:bg-white/30 transition-colors" />
                  <span className="h-[11px] w-[11px] rounded-full border border-white/15" />
                  <span className="h-[11px] w-[11px] rounded-full border border-white/15" />
                </div>
                <div className="hidden md:block flex-1 truncate text-[11px] text-white/35 pl-2">
                  ibraheem@dawod: {displayPath(cwd)} — zsh
                </div>
                {/* contact is always one glance away */}
                <div className="flex flex-1 md:flex-none items-center justify-center md:justify-end gap-4 text-[11px] sm:text-[11.5px]">
                  <a href={`mailto:${LINKS.email}`} className="flex items-center gap-1.5 text-white/70 hover:text-white transition-colors" onMouseUp={(e) => e.stopPropagation()}>
                    <Mail size={12} className="text-white/40" />
                    {LINKS.email}
                  </a>
                  <a href={LINKS.phoneHref} className="flex items-center gap-1.5 text-white/70 hover:text-white transition-colors" onMouseUp={(e) => e.stopPropagation()}>
                    <Phone size={12} className="text-white/40" />
                    {LINKS.phone}
                  </a>
                </div>
              </div>

              {/* navigation: big, plain buttons up top so nobody needs to know a command */}
              <nav className="term-chips flex items-center gap-2 overflow-x-auto border-b border-white/[0.06] bg-white/[0.02] px-3 sm:px-5 py-2.5 select-none">
                {chips.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveChip(c.label);
                      run(c.cmd);
                    }}
                    onMouseUp={(e) => e.stopPropagation()}
                    disabled={typing || phase !== 'ready'}
                    title={`runs: ${c.cmd}`}
                    className={`shrink-0 flex items-center gap-2 rounded-lg border px-3.5 sm:px-4 py-2 text-[12.5px] sm:text-[13px] font-medium transition-all duration-200 disabled:opacity-40 ${
                      activeChip === c.label
                        ? 'border-white bg-white text-black'
                        : 'border-white/25 bg-white/[0.06] text-white hover:bg-white hover:text-black hover:border-white'
                    }`}
                  >
                    {c.icon}
                    {c.label}
                  </button>
                ))}
                <span className="flex-1 min-w-2" />
                {extras.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveChip(null);
                      run(c.cmd);
                    }}
                    onMouseUp={(e) => e.stopPropagation()}
                    disabled={typing || phase !== 'ready'}
                    title={`runs: ${c.cmd}`}
                    className="shrink-0 rounded-lg px-2.5 py-2 text-[11.5px] text-white/45 hover:text-white hover:bg-white/[0.06] transition-colors disabled:opacity-40"
                  >
                    {c.label}
                  </button>
                ))}
              </nav>

              {/* scrollback */}
              <div ref={scrollRef} className="term-scroll relative flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-7 pt-3 pb-4">
                <div ref={contentRef}>
                {phase === 'boot' && (
                  <Boot
                    onDone={() => {
                      store.set('term_booted', true, true);
                      setEntries([heroEntry()]);
                      setPhase('ready');
                    }}
                  />
                )}
                {phase === 'ready' && (
                  <>
                    {entries.map((e) => (
                      <div key={e.id} data-entry className="term-entry">
                        {e.input !== null && e.cwd && (
                          <div className="flex flex-wrap">
                            <Prompt cwd={e.cwd} />
                            <span className="text-white break-all">{e.input}</span>
                          </div>
                        )}
                        {e.node && <div className="mb-3">{e.node}</div>}
                      </div>
                    ))}
                    {/* live prompt */}
                    <div className="relative flex flex-wrap" onClick={focusInput}>
                      <Prompt cwd={cwd} />
                      <span className="relative whitespace-pre-wrap break-all text-white">
                        {before}
                        <span
                          ref={caretRef}
                          className={`term-caret ${focused || typing ? '' : 'term-caret-idle'}`}
                        >
                          {at || ' '}
                        </span>
                        {at ? after : <span className="text-white/25">{ghost}</span>}
                      </span>
                      <input
                        ref={inputRef}
                        value={input}
                        aria-label="terminal input"
                        autoCapitalize="none"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="go"
                        className="absolute inset-0 h-full w-full opacity-0 text-[16px]"
                        onChange={(e) => {
                          setInput(e.target.value);
                          setCaret(e.target.selectionStart ?? e.target.value.length);
                          setHistIdx(null);
                          setActiveChip(null);
                          pulse();
                        }}
                        onSelect={(e) => setCaret((e.target as HTMLInputElement).selectionStart ?? input.length)}
                        onKeyDown={onKeyDown}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setFocused(false)}
                      />
                    </div>
                  </>
                )}
                </div>
              </div>

              {/* status bar */}
              <div className="flex items-center gap-3 border-t border-white/[0.06] bg-white/[0.02] px-4 py-1.5 text-[10.5px] sm:text-[11px] text-white/40 select-none">
                {current && (
                  <span className="flex items-center gap-1.5">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-60" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
                    </span>
                    <span className="text-white/70">now: {current.slug}</span>
                  </span>
                )}
                <span className="text-white/15">│</span>
                <span className="truncate">{displayPath(cwd)}</span>
                <span className="flex-1" />
                <Run cmd="cat ~/.secrets" className="!no-underline" title="secrets found">
                  ✦ {found.length}/{SECRET_COUNT}
                </Run>
                <span className="text-white/15 hidden sm:inline">│</span>
                <span className="hidden sm:inline">ottawa {clock}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {minimized && (
            <motion.button
              key="pill"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              transition={{ duration: 0.4, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setMinimized(false)}
              className="fixed bottom-8 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-black/50 px-5 py-2 font-label text-[12px] text-white/60 backdrop-blur-md hover:text-white hover:border-white/50 transition-colors"
            >
              ibraheem.sh — click or press any key to restore
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </TermContext.Provider>
  );
};
