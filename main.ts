// WORDLOOM hand-in (Node 22, standard library only): the game is this
// directory's game/ folder — plain static files a desktop browser loads
// offline — and this program hands it in. It copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json, the
// summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps for this bounty (from the kit's competition rules).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`WORDLOOM: dossier.json written (${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('WORDLOOM: no dossier.json written — buildDossier refuses this entry:');
  for (const line of listRefusals(out, caps)) console.error(`  ${line}`);
  console.error(`(buildDossier stopped at: ${err.message})`);
  process.exitCode = 1;
}

// Every cap problem in `dir`, in plain words, so a failed local run tells
// the maker exactly what to fix before submitting. Reads directory listings
// and each screenshot's first bytes only.
function listRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  let gameEntries = 0;
  let gameBytes = 0;
  try {
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const abs = rel === '' ? gameDir : join(gameDir, rel);
      for (const entry of readdirSync(abs, { withFileTypes: true })) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
          found.push(`dossier cap: game/${path} is over ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)} bytes as a path`);
        }
        gameEntries++;
        const full = join(gameDir, path);
        if (entry.isDirectory()) stack.push(path);
        else if (entry.isFile()) gameBytes += lstatSync(full).size;
        else found.push(`dossier: game/${path} is a link or special file, not a plain file`);
      }
    }
  } catch {
    found.push('dossier: game/ is missing or cannot be read');
  }
  if (gameEntries > caps.game_max_files) {
    found.push(`dossier cap: game/ has ${fmt(gameEntries)} files and directories (max ${fmt(caps.game_max_files)})`);
  }
  if (gameBytes > caps.game_max_bytes) {
    found.push(`dossier cap: game/ files total ${fmt(gameBytes)} bytes (max ${fmt(caps.game_max_bytes)})`);
  }
  const indexPath = join(gameDir, 'index.html');
  try {
    const size = lstatSync(indexPath).size;
    if (size > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is ${fmt(size)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  } catch {
    found.push('dossier: game/index.html is missing');
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${maxShots})`);
    }
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name} has a name outside letters, digits and . _ -`);
      }
      const full = join(shotsDir, name);
      const size = lstatSync(full).size;
      if (size > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = readFileSync(full).subarray(0, 8);
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  } catch {
    found.push('dossier: screenshots/ is missing or cannot be read');
  }

  if (found.length === 0) found.push('dossier: buildDossier refused, but no cap problem was found here');
  return found;
}
