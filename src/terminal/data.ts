import { experiences } from '../components/Experience';
import { projects } from '../components/Archive';

export type Experience = (typeof experiences)[number] & { slug: string; hash: string };
export type Project = (typeof projects)[number];

export const LINKS = {
  github: 'https://github.com/Digital-Ibraheem',
  linkedin: 'https://www.linkedin.com/in/ibraheemd',
  email: 'ibraheemd101@gmail.com',
  phone: '(650) 334-6175',
  phoneHref: 'tel:+16503346175',
};

const slugify = (s: string) => s.split(' ')[0].replace(/[^a-z0-9]/g, '');

// Stable fake commit hash per company, so `git log` looks the same every visit.
const hashOf = (s: string) => {
  let h = 0x811c9dc5;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  let h2 = Math.imul(h ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  return (h.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 40);
};

export const EXPERIENCES: Experience[] = experiences.map((e) => ({
  ...e,
  slug: slugify(e.company),
  hash: hashOf(e.company),
}));

export const PROJECTS: Project[] = projects;

export const BIO =
  'computer science student @ carleton university. currently @ shopify. previously @ tesla, delty (yc x25), kinaxis, solink & ether technologies.';

export const FOCUS = 'i like infrastructure for systems operating at large scale. building things and learning along the way.';

// ---------- virtual filesystem ----------

export type FileKind =
  | { kind: 'about' }
  | { kind: 'contact' }
  | { kind: 'secrets' }
  | { kind: 'experience'; slug: string }
  | { kind: 'project'; id: string };

export type FsNode =
  | { type: 'dir'; name: string; children: Record<string, FsNode> }
  | { type: 'file'; name: string; file: FileKind; size: number };

const file = (name: string, f: FileKind, size = 1024): FsNode => ({ type: 'file', name, file: f, size });

export const ROOT: FsNode = {
  type: 'dir',
  name: '~',
  children: {
    'about.md': file('about.md', { kind: 'about' }, 412),
    'contact.md': file('contact.md', { kind: 'contact' }, 128),
    '.secrets': file('.secrets', { kind: 'secrets' }, 42),
    experience: {
      type: 'dir',
      name: 'experience',
      children: Object.fromEntries(
        EXPERIENCES.map((e) => [`${e.slug}.md`, file(`${e.slug}.md`, { kind: 'experience', slug: e.slug }, 300 + e.description.length * 4)]),
      ),
    },
    projects: {
      type: 'dir',
      name: 'projects',
      children: Object.fromEntries(
        PROJECTS.map((p) => [`${p.id}.md`, file(`${p.id}.md`, { kind: 'project', id: p.id }, 400 + p.description.length * 5)]),
      ),
    },
  },
};

/** Resolve `arg` relative to `cwd` (both as segment arrays under ~). Returns null if invalid. */
export function resolvePath(cwd: string[], arg = ''): string[] | null {
  let parts: string[];
  if (!arg) return [...cwd];
  if (arg === '~') return [];
  if (arg.startsWith('~/')) parts = arg.slice(2).split('/');
  else if (arg.startsWith('/')) parts = arg.slice(1).split('/');
  else parts = [...cwd, ...arg.split('/')];
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return out;
}

export function getNode(path: string[]): FsNode | null {
  let node: FsNode = ROOT;
  for (const seg of path) {
    if (node.type !== 'dir') return null;
    // Be forgiving: `cat projects/modcentral` works without `.md`.
    const next: FsNode | undefined = node.children[seg] ?? node.children[`${seg}.md`];
    if (!next) return null;
    node = next;
  }
  return node;
}

export const displayPath = (path: string[]) => (path.length ? `~/${path.join('/')}` : '~');
