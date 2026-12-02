import React, { createContext, useContext } from 'react';

export type SecretId =
  | 'sudo'
  | 'rm'
  | 'vim'
  | 'sl'
  | 'cowsay'
  | 'warp'
  | 'exit'
  | 'coffee'
  | 'ping'
  | 'konami';

export const SECRET_COUNT = 10;

export const SECRET_HINTS: Record<SecretId, string> = {
  sudo: 'with great power comes great permissions',
  rm: 'the most dangerous command in unix',
  vim: 'an editor you can never leave',
  sl: 'a common typo, rewarded',
  cowsay: 'moo.',
  warp: 'stars, but faster',
  exit: 'leaving so soon?',
  coffee: 'make something warm',
  ping: 'is anyone at google listening?',
  konami: '↑ ↑ ↓ ↓ ← → ← → b a',
};

export interface TermApi {
  cwd: string[];
  setCwd: (p: string[]) => void;
  /** Type a command into the prompt (animated) and run it. */
  run: (cmd: string) => void;
  clear: () => void;
  navigate: (to: string) => void;
  unlock: (id: SecretId) => void;
  found: SecretId[];
  history: string[];
  minimize: () => void;
  reboot: () => void;
  isTouch: boolean;
}

export const TermContext = createContext<TermApi | null>(null);

export const useTerm = () => {
  const ctx = useContext(TermContext);
  if (!ctx) throw new Error('useTerm outside TermContext');
  return ctx;
};

/** A clickable token that runs a command, like a hyperlink in a modern terminal. */
export const Run: React.FC<{ cmd: string; children?: React.ReactNode; className?: string; title?: string }> = ({
  cmd,
  children,
  className = '',
  title,
}) => {
  const { run } = useTerm();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        run(cmd);
      }}
      title={title ?? `run: ${cmd}`}
      className={`term-link ${className}`}
    >
      {children ?? cmd}
    </button>
  );
};

export const fx = (type: 'pulse' | 'warp' | 'fall' | 'burst', x?: number, y?: number) =>
  window.dispatchEvent(new CustomEvent('starfield', { detail: { type, x, y } }));
