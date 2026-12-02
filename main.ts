// MELTWORD — a word game entry for make.fun (Node 22, standard library only).
//
// The game itself lives in game/ next to this file: plain static files a desktop
// browser loads offline (game/index.html plus its ES modules, no library, no
// network requests). This program is only the hand-in step: it stages game/ and
// screenshots/ into the output directory and writes dossier.json there, the
// summary the judge reads, using the vendored make.fun library.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Inside the grader's container the output directory is /output instead.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

// Where this file sits, and where the staged entry goes.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Stage the entry: the whole game folder, then the screenshots beside it.
mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The scorer's own caps (see the kit's reference/gate.json). text_max_bytes is the
// only one that changes how many bytes the dossier holds; the rest mirror refusals
// the scorer itself would make — too many screenshots, or one too large; too many
// files under game/, or too many bytes in total, or a path under game/ longer than
// 1000 bytes. game/ is counted next to /output's own 1000-entry cap, its
// screenshots/ folder and dossier.json.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first refusal it meets. List every refusal instead,
  // each with the path and the cap it breaks, then exit 1. The grader keeps a run's
  // output, so a local run (see the header) is where you read this before submitting.
  console.error(buildRefusalReport(outDir, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in spirit in every make.fun game and app kit's main.ts ----

// A number with thousands separators, for readable cap messages.
function pretty(n: number): string {
  return n.toLocaleString('en-US');
}

// True when `path` exists and is a directory; false for anything else, including a missing path.
function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

// The entries of one directory. On failure, record why and hand back an empty list.
function readEntries(path: string, label: string, problems: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${label} cannot be read`);
    return [];
  }
}

// One of the caps that applies to the staged tree (`game` or `app`), looked up by name.
function treeCap(caps: DossierCaps, root: 'game' | 'app', kind: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined {
  return (caps as unknown as Record<string, number | undefined>)[`${root}_${kind}`];
}

/**
 * Every refusal buildDossier would make of the staged tree `dir` under `caps`,
 * one line each — buildDossier itself stops at the first. A line is either a cap
 * (`dossier cap:`) naming the path over it and what was measured, a count or a
 * byte total, or another rule a file breaks (`dossier:`). `root` is the directory
 * the kit hands in, game or app. Only directory listings and each screenshot's
 * first 8 bytes are read.
 */
function collectRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const problems: string[] = [];
  checkTree(dir, root, caps, problems);
  checkShots(dir, caps, problems);
  return problems;
}

// The staged tree under `root`: walk it the way buildDossier walks it, counting
// every file, directory and link as an entry and summing the files' sizes.
function checkTree(dir: string, root: 'game' | 'app', caps: DossierCaps, problems: string[]): void {
  const treeRoot = join(dir, root);
  const entryCap = treeCap(caps, root, 'max_files') ?? Infinity;
  const bytesCap = treeCap(caps, root, 'max_bytes') ?? Infinity;
  const pathCap = treeCap(caps, root, 'path_max_bytes') ?? GAME_PATH_MAX_BYTES;

  if (!isDir(treeRoot)) {
    problems.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
    return;
  }

  const files: { path: string; bytes: number }[] = [];
  const dirs: string[] = [];
  const overlong: string[] = [];
  const perTop = new Map<string, number>();
  let entryCount = 0;

  // Depth-first walk, one directory at a time. `rel` is the path below the tree
  // root, '' for the root itself; every entry is counted, and entries below the
  // root are also tallied under their top-level folder for the over-cap message.
  const pending = [''];
  while (pending.length > 0) {
    const rel = pending.pop()!;
    const shown = rel === '' ? `${root}/` : `${root}/${rel}/`;
    const entries = readEntries(rel === '' ? treeRoot : join(treeRoot, rel), shown, problems);
    for (const entry of entries) {
      const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const pathLen = Buffer.byteLength(relPath);
      if (pathLen > pathCap) {
        overlong.push(`dossier cap: ${root}/${relPath} is a path of ${pretty(pathLen)} bytes (max ${pretty(pathCap)})`);
      }
      entryCount++;
      const top = relPath.split('/')[0]!;
      const st = lstatSync(join(treeRoot, relPath));
      if (st.isDirectory()) {
        dirs.push(relPath);
        pending.push(relPath);
      } else if (st.isFile()) {
        files.push({ path: relPath, bytes: st.size });
      } else {
        problems.push(`dossier: ${root}/${relPath} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
      }
      if (rel !== '') perTop.set(top, (perTop.get(top) ?? 0) + 1);
    }
  }

  problems.push(...overlong.slice(0, 5));
  if (overlong.length > 5) {
    problems.push(`dossier cap: ... and ${pretty(overlong.length - 5)} more paths under ${root}/ over ${pretty(pathCap)} bytes`);
  }
  if (entryCount > entryCap) {
    const busiest = [...perTop].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([top, count]) => `${root}/${top}/ (${pretty(count)})`);
    problems.push(`dossier cap: ${root}/ has ${pretty(entryCount)} files and directories (max ${pretty(entryCap)})${busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : ''}`);
  }
  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  if (totalBytes > bytesCap) {
    const biggest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
      .map((f) => `${root}/${f.path} (${pretty(f.bytes)} bytes)`);
    problems.push(`dossier cap: ${root}/'s files come to ${pretty(totalBytes)} bytes (max ${pretty(bytesCap)}); the largest: ${biggest.join(', ')}`);
  }

  // The page itself: it must exist at the tree's root, be a file, and fit the cap.
  const index = files.find((f) => f.path === 'index.html');
  if (dirs.includes('index.html')) {
    problems.push(`dossier: ${root}/index.html is a directory, not the page`);
  } else if (index === undefined) {
    problems.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: ${root}/index.html is ${pretty(index.bytes)} bytes (max ${pretty(INDEX_HTML_MAX_BYTES)})`);
  }
}

// screenshots/: the plain files whose names do not start with '.', in name order,
// as buildDossier reads them. The first by name is the cover.
function checkShots(dir: string, caps: DossierCaps, problems: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return;
  }

  const shots = readEntries(shotsDir, 'screenshots/', problems)
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) {
    problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  }
  if (shots.length > maxShots) {
    problems.push(`dossier cap: screenshots/ has ${pretty(shots.length)} files (max ${pretty(maxShots)}): ${shots.join(', ')}`);
  }

  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      problems.push(`dossier cap: screenshots/${name} is ${pretty(bytes)} bytes (max ${pretty(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal found, then buildDossier's own words. */
function buildRefusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = collectRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
