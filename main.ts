// MERAPI WARDEN — make.fun best-arcade-game-20261201-2000 entry (Node 22,
// standard library only). The game is this directory's game/ folder: plain
// static files a desktop browser loads offline (game/index.html plus its ES
// modules, no library and no network request). This program hands it in: it
// copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json with buildDossier from the vendored make.fun library.
//
// Grader-sandbox safe: repository files are resolved from this file's own
// location, never from the working directory, and outputs go to
// MAKEFUN_OUTPUT_DIR when set (local runs) or /output (the grader).
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Pixel dimensions from a PNG IHDR or a JPEG SOF segment; null when unreadable. */
function imageSize(bytes: Buffer): { width: number; height: number } | null {
  const isPng = bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50;
  if (isPng) return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) return null;
      const marker = bytes[offset + 1]!;
      const length = bytes.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
      }
      offset += 2 + length;
    }
  }
  return null;
}

/**
 * The gate's screenshot row, checked before the dossier is written so a bad
 * screenshot fails here with its name instead of at grading: 3-4 images,
 * each at most 256 KiB, long side at most 1280 px, short side at least 480.
 */
function screenshotProblems(shotsDir: string): string[] {
  const problems: string[] = [];
  if (!existsSync(shotsDir)) return ['screenshots/ is missing'];
  const names = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  if (names.length < 3 || names.length > 4) {
    problems.push(`screenshots/ holds ${names.length} files (the gate wants 3 or 4)`);
  }
  for (const name of names) {
    const path = join(shotsDir, name);
    const size = statSync(path).size;
    if (size > 262144) problems.push(`screenshots/${name} is ${size} bytes (max 262144)`);
    const dims = imageSize(readFileSync(path));
    if (!dims) {
      problems.push(`screenshots/${name} is neither a readable PNG nor JPEG`);
    } else {
      const longSide = Math.max(dims.width, dims.height);
      const shortSide = Math.min(dims.width, dims.height);
      if (longSide > 1280) problems.push(`screenshots/${name} is ${dims.width}x${dims.height} (long side max 1280)`);
      if (shortSide < 480) problems.push(`screenshots/${name} is ${dims.width}x${dims.height} (short side min 480)`);
    }
  }
  return problems;
}

function handInGame(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shotsDir = join(repoRoot, 'screenshots');
  if (existsSync(shotsDir)) {
    cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });
  }
}

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest
// refuse an entry the scorer would refuse, so a local run fails exactly
// where the grader would.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const problems = screenshotProblems(join(repoRoot, 'screenshots'));
if (problems.length > 0) {
  for (const problem of problems) console.error(`main.ts: ${problem}`);
  process.exitCode = 1;
} else {
  handInGame();
}
try {
  if (problems.length === 0) {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
    console.log('main.ts: game/, screenshots/ and dossier.json handed in');
  }
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
