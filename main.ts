/*
 * Skyfall Isles — make-minecraft-01 hand-in (Node 22+, standard library only).
 *
 * The game itself is the static site in ./game (index.html plus ES modules); it
 * loads nothing from the network. This program is the courier the grader runs:
 *
 *   1. inspect the repository's game/ tree, screenshots/ and shots.json against
 *      the gate's limits and against the modules this particular game needs;
 *   2. rebuild <output>/game and <output>/screenshots from scratch, so a second
 *      run over the same commit produces the same bytes;
 *   3. render <output>/dossier.json with the vendored make.fun library;
 *   4. read that dossier back and check it: schema, size, cover, and that every
 *      embedded screenshot is the file we staged, byte for byte;
 *   5. print a short build summary.
 *
 * Locally:
 *   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath as pathFromModuleUrl } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = pathFromModuleUrl(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const EXIT_FAILURE = 1;

/** The scorer's numbers (reference/gate.json), kept here so a local run refuses what the gate refuses. */
const GATE = {
  textBytes: 163_840,
  shotCount: 4,
  shotBytes: 262_144,
  shotLongSide: 1_280,
  shotShortSide: 480,
  gameEntries: 993,
  gameBytes: 48 * 1024 * 1024,
  pathBytes: 1_000,
  indexBytes: 1024 * 1024,
  dossierBytes: 1_572_864,
} as const;

/** Modules Skyfall Isles is made of; a hand-in missing one would be an incomplete game. */
const ESSENTIAL_MODULES = [
  'index.html',
  'style.css',
  'src/main.js',
  'src/world.js',
  'src/player.js',
  'src/entities.js',
  'src/render.js',
  'src/hud.js',
  'src/screens.js',
  'src/game.js',
  'src/audio.js',
  'src/input.js',
  'src/shots.js',
  'src/config.js',
  'src/random.js',
] as const;

interface TreeFile {
  rel: string;
  bytes: number;
}

interface TreeReport {
  entries: number;
  fileBytes: number;
  files: TreeFile[];
  problems: string[];
}

interface Shot {
  name: string;
  bytes: number;
  media: 'image/png' | 'image/jpeg';
  digest: string;
}

const problems: string[] = [];
const mb = (n: number): string => `${(n / (1024 * 1024)).toFixed(2)} MiB`;
const count = (n: number): string => n.toLocaleString('en-US');

/** Walk a tree iteratively: plain files and directories only, no links, every path measured in UTF-8 bytes. */
function inspectTree(base: string, label: string): TreeReport {
  const report: TreeReport = { entries: 0, fileBytes: 0, files: [], problems: [] };
  const start = fs.statSync(base, { throwIfNoEntry: false });
  if (!start || !start.isDirectory()) {
    report.problems.push(`${label}/ is missing or is not a directory`);
    return report;
  }
  const pending = [''];
  while (pending.length > 0) {
    const relDir = pending.pop() as string;
    const absDir = relDir === '' ? base : path.join(base, relDir);
    let listing: fs.Dirent[];
    try {
      listing = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      report.problems.push(`${label}/${relDir || ''} could not be read`);
      continue;
    }
    for (const item of listing) {
      const rel = relDir === '' ? item.name : `${relDir}/${item.name}`;
      const abs = path.join(base, rel);
      const relBytes = Buffer.byteLength(rel);
      if (relBytes > GATE.pathBytes) {
        report.problems.push(`${label}/${rel} is a ${count(relBytes)}-byte path (limit ${count(GATE.pathBytes)})`);
      }
      report.entries += 1;
      const stat = fs.lstatSync(abs);
      if (stat.isSymbolicLink() || !(stat.isFile() || stat.isDirectory())) {
        report.problems.push(`${label}/${rel} is a link or special file; only plain files and folders are allowed`);
      } else if (stat.isDirectory()) {
        pending.push(rel);
      } else {
        report.fileBytes += stat.size;
        report.files.push({ rel, bytes: stat.size });
      }
    }
  }
  return report;
}

/** Check the game tree against the gate, then against Skyfall Isles' own module manifest. */
function verifyGame(): TreeReport {
  const tree = inspectTree(path.join(repoDir, 'game'), 'game');
  problems.push(...tree.problems);
  if (tree.entries > GATE.gameEntries) {
    problems.push(`game/ holds ${count(tree.entries)} files and folders (limit ${count(GATE.gameEntries)})`);
  }
  if (tree.fileBytes > GATE.gameBytes) {
    problems.push(`game/ files total ${mb(tree.fileBytes)} (limit ${mb(GATE.gameBytes)})`);
  }
  const index = tree.files.find((f) => f.rel === 'index.html');
  if (!index) problems.push('game/index.html is missing or is not a regular file at the root');
  else if (index.bytes > GATE.indexBytes) problems.push(`game/index.html is ${count(index.bytes)} bytes (limit ${count(GATE.indexBytes)})`);
  const present = new Set(tree.files.map((f) => f.rel));
  for (const module of ESSENTIAL_MODULES) {
    if (!present.has(module)) problems.push(`game/${module} is missing from this build`);
  }
  const sources = tree.files.filter((f) => /\.(html|css|m?js)$/.test(f.rel) && f.rel !== 'index.html');
  const empty = sources.filter((f) => f.bytes === 0);
  if (empty.length > 0) problems.push(`empty source file(s) in game/: ${empty.map((f) => f.rel).join(', ')}`);
  return tree;
}

/** The first bytes tell a whole PNG or JPEG apart from anything else. */
function imageKind(head: Buffer): 'image/png' | 'image/jpeg' | null {
  const png = head.length >= 8 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  const jpeg = head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  if (png) return 'image/png';
  if (jpeg) return 'image/jpeg';
  return null;
}

/** Width and height from a JPEG's SOF marker, or null when the segments do not lead to one. */
function jpegSize(buf: Buffer): { width: number; height: number } | null {
  let at = 2;
  while (at + 9 < buf.length) {
    if (buf[at] !== 0xff) return null;
    const marker = buf[at + 1] as number;
    const length = buf.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(at + 5), width: buf.readUInt16BE(at + 7) };
    }
    at += 2 + length;
  }
  return null;
}

/** PNG dimensions live in the IHDR chunk's width and height fields. */
function pngSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Validate the screenshots folder and return its images in name order, the first the cover. */
function verifyScreenshots(): Shot[] {
  const dir = path.join(repoDir, 'screenshots');
  const stat = fs.statSync(dir, { throwIfNoEntry: false });
  if (!stat || !stat.isDirectory()) {
    problems.push('screenshots/ is missing or is not a directory');
    return [];
  }
  const names: string[] = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.isFile() && !item.name.startsWith('.')) names.push(item.name);
  }
  names.sort();
  if (names.length < 3 || names.length > GATE.shotCount) {
    problems.push(`screenshots/ holds ${names.length} images; this bounty wants 3 or 4`);
  }
  const shots: Shot[] = [];
  for (const name of names) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: names are 1-128 letters, digits, dot, underscore or dash, not starting with dot or dash`);
    }
    const abs = path.join(dir, name);
    const bytes = fs.readFileSync(abs);
    if (bytes.byteLength > GATE.shotBytes) {
      problems.push(`screenshots/${name} is ${count(bytes.byteLength)} bytes (limit ${count(GATE.shotBytes)})`);
    }
    const media = imageKind(bytes.subarray(0, 8));
    if (media === null) {
      problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
      continue;
    }
    if (name === names[0]) {
      // The gate only measures the cover's box loosely, but the cover is what the judge reads first.
      const size = media === 'image/png' ? pngSize(bytes) : jpegSize(bytes);
      if (size === null) problems.push(`screenshots/${name}: the ${media === 'image/png' ? 'IHDR' : 'SOF'} size could not be read`);
      else if (Math.max(size.width, size.height) > GATE.shotLongSide || Math.min(size.width, size.height) < GATE.shotShortSide) {
        problems.push(`screenshots/${name} is ${size.width}x${size.height}; the long side must be <= ${GATE.shotLongSide} and the short side >= ${GATE.shotShortSide}`);
      }
    }
    shots.push({
      name,
      bytes: bytes.byteLength,
      media,
      digest: createHash('sha256').update(bytes).digest('hex'),
    });
  }
  return shots;
}

/** shots.json names the staged scenes; every file in screenshots/ should be one of them. */
function verifyShotPlan(shots: Shot[]): string[] {
  const planPath = path.join(repoDir, 'shots.json');
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  } catch (cause) {
    problems.push(`shots.json is missing or is not valid JSON: ${cause instanceof Error ? cause.message : String(cause)}`);
    return [];
  }
  if (!Array.isArray(raw)) {
    problems.push('shots.json should be an array of {name, query} scene entries');
    return [];
  }
  const scenes: string[] = [];
  const staged = new Set(shots.map((s) => s.name));
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      problems.push('shots.json has an entry that is not an object');
      continue;
    }
    const row = entry as { name?: unknown; query?: unknown };
    if (typeof row.name !== 'string' || typeof row.query !== 'string') {
      problems.push('shots.json entries need a string name and a string query');
      continue;
    }
    if (!row.query.includes('shot=')) problems.push(`shots.json: ${row.name} names no staged ?shot= scene`);
    if (!staged.has(row.name)) problems.push(`shots.json: ${row.name} is not in screenshots/`);
    scenes.push(row.name);
  }
  for (const shot of shots) {
    if (!scenes.includes(shot.name)) problems.push(`screenshots/${shot.name} has no scene in shots.json`);
  }
  return scenes;
}

/** Replace a staged folder with a clean copy of its source. */
function restage(source: string, target: string): void {
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(source, target, { recursive: true });
}

/** Read the dossier back and verify it describes exactly what was staged. */
function auditDossier(bytes: Buffer, shots: Shot[], game: TreeReport): void {
  if (bytes.byteLength > GATE.dossierBytes) {
    problems.push(`dossier.json is ${count(bytes.byteLength)} bytes (limit ${count(GATE.dossierBytes)})`);
  }
  let doc: {
    schema?: unknown;
    cover?: unknown;
    images?: unknown;
    text?: unknown;
  };
  try {
    doc = JSON.parse(bytes.toString('utf8')) as typeof doc;
  } catch (cause) {
    problems.push(`dossier.json does not parse: ${cause instanceof Error ? cause.message : String(cause)}`);
    return;
  }
  if (doc.schema !== 'makefun/dossier/v1') problems.push(`dossier.json schema is ${String(doc.schema)}, expected makefun/dossier/v1`);
  if (doc.cover !== 0) problems.push(`dossier.json cover is ${String(doc.cover)}, expected 0 (the first screenshot by name)`);
  if (!Array.isArray(doc.images)) {
    problems.push('dossier.json has no images array');
    return;
  }
  if (doc.images.length !== shots.length) {
    problems.push(`dossier.json embeds ${doc.images.length} images, screenshots/ holds ${shots.length}`);
  }
  const byName = new Map(shots.map((s) => [s.name, s]));
  doc.images.forEach((item, index) => {
    const image = item as { name?: unknown; base64?: unknown; media_type?: unknown; sha256?: unknown };
    const expected = typeof image.name === 'string' ? byName.get(image.name) : undefined;
    if (expected === undefined) {
      problems.push(`dossier.json image ${index} names ${String(image.name)}, which is not a staged screenshot`);
      return;
    }
    if (image.media_type !== expected.media) problems.push(`dossier.json image ${image.name} says ${String(image.media_type)}, staged as ${expected.media}`);
    if (image.sha256 !== expected.digest) {
      problems.push(`dossier.json image ${image.name} digest ${String(image.sha256)} does not match the staged file`);
    }
    const decoded = typeof image.base64 === 'string' ? Buffer.from(image.base64, 'base64') : Buffer.alloc(0);
    if (decoded.byteLength !== expected.bytes || createHash('sha256').update(decoded).digest('hex') !== expected.digest) {
      problems.push(`dossier.json image ${image.name} does not round-trip to the staged bytes`);
    }
  });
  if (typeof doc.text !== 'string') {
    problems.push('dossier.json has no text block');
    return;
  }
  const textBytes = Buffer.byteLength(doc.text);
  if (textBytes > GATE.textBytes) problems.push(`dossier.json text is ${count(textBytes)} bytes (limit ${count(GATE.textBytes)})`);
  if (!doc.text.startsWith('## Game')) problems.push('dossier.json text does not open with the Game block');
  if (!doc.text.includes('### game/index.html')) problems.push('dossier.json text does not show game/index.html');
  const missing = game.files.filter((f) => /\.(html|css|m?js)$/.test(f.rel) && !doc.text.includes(`### game/${f.rel}`));
  if (missing.length > 0) problems.push(`dossier.json text omits source(s): ${missing.map((f) => f.rel).join(', ')}`);
  const shotNames = shots.map((s) => s.name).join(', ');
  console.log(`  dossier.json  ${count(bytes.byteLength)} bytes · sha256 ${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}…`);
  console.log(`  images        ${shots.length} (${shotNames})`);
}

/** The staged dossier's own text begins with the Game totals; return those lines for the summary. */
function dossierHeadline(bytes: Buffer): string[] {
  try {
    const text = (JSON.parse(bytes.toString('utf8')) as { text?: unknown }).text;
    if (typeof text !== 'string') return [];
    return text
      .split('\n')
      .slice(2, 7)
      .filter((line) => /^(Source files|Vendored files|Assets|Totals):/.test(line))
      .map((line) => `  ${line}`);
  } catch {
    return [];
  }
}

// ---- run ------------------------------------------------------------------

console.log('Skyfall Isles — make-minecraft-01 hand-in');

const game = verifyGame();
const shots = verifyScreenshots();
const scenes = verifyShotPlan(shots);

if (problems.length > 0) {
  console.error(`no dossier written; ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exitCode = EXIT_FAILURE;
} else {
  const limits: DossierCaps = {
    text_max_bytes: GATE.textBytes,
    screenshots: { max: GATE.shotCount, max_bytes: GATE.shotBytes },
    game_max_files: GATE.gameEntries,
    game_max_bytes: GATE.gameBytes,
    game_path_max_bytes: GATE.pathBytes,
  };
  try {
    fs.mkdirSync(outputDir, { recursive: true });
    restage(path.join(repoDir, 'game'), path.join(outputDir, 'game'));
    restage(path.join(repoDir, 'screenshots'), path.join(outputDir, 'screenshots'));
    const dossier = Buffer.from(buildDossier(outputDir, limits));
    fs.writeFileSync(path.join(outputDir, 'dossier.json'), dossier);
    console.log(`  staged into   ${outputDir}`);
    console.log(`  game/         ${game.files.length} files · ${count(game.fileBytes)} bytes`);
    console.log(`  scenes        ${scenes.length} staged in shots.json`);
    auditDossier(dossier, shots, game);
    for (const line of dossierHeadline(dossier)) console.log(line);
    if (problems.length > 0) {
      console.error(`the dossier is written but failed ${problems.length} self-check(s):`);
      for (const problem of problems) console.error(`  - ${problem}`);
      process.exitCode = EXIT_FAILURE;
    } else {
      console.log('  ok            dossier is complete and matches game/ and screenshots/');
    }
  } catch (cause) {
    if (cause instanceof DossierError) {
      console.error(`no dossier written: buildDossier refused the entry: ${cause.message}`);
    } else {
      console.error(`no dossier written: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
    process.exitCode = EXIT_FAILURE;
  }
}
