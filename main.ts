// Coral Reef Grand Prix — hand-in program (Node 22, standard library only).
//
// The game itself is the static site in game/: a top-down desert-coast
// circuit racer that a desktop browser plays offline — three laps against
// five rival drivers around a lagoon, with drifting, a live timing tower,
// a minimap and synthesised engine sound, all drawn and computed by the
// modules under game/src/. This program's one job is to hand that site in:
// it copies game/ and screenshots/ from beside this file into the output
// directory and writes dossier.json there with the vendored make.fun
// library, exactly as the bounty asks.
//
// Play it locally first: `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The gate's own caps, mirrored so a local run refuses anything the sealed
// scorer would refuse: at most 4 screenshots of 256 KiB each, at most 993
// files and directories and 48 MiB under game/, no path over 1,000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with
  // the cap it is over, and exit 1. The grader keeps a run's output from the
  // entrant, so a local run (above) is where this is read before submitting.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusal report ------------------------------------------------
// When buildDossier refuses the hand-in it names only the first problem.
// The helpers below walk the same ground and list every refusal at once, so
// a maker can fix the whole list in one pass instead of one run per fault.
// They read directory listings and each screenshot's first bytes only.

function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, first: DossierError): string {
  const lines = dossierRefusals(dir, root, caps);
  if (lines.length === 0) lines.push(`dossier: ${first.message}`);
  return lines.join('\n');
}

function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const isDirectory = (path: string): boolean => {
    try { return lstatSync(path).isDirectory(); } catch { return false; }
  };

  // The game tree: count entries, sum bytes, watch path lengths and links.
  const treeDir = join(dir, root);
  if (!isDirectory(treeDir)) {
    found.push(`dossier: ${root}/ is missing or not a directory (it holds the static site, its index.html at its root)`);
  } else {
    let entries = 0;
    let totalBytes = 0;
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      let listing;
      try {
        listing = readdirSync(rel === '' ? treeDir : join(treeDir, rel), { withFileTypes: true });
      } catch {
        found.push(`dossier: ${root}/${rel === '' ? '' : rel + '/'} cannot be read`);
        continue;
      }
      for (const e of listing) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
          found.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
        }
        entries++;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) totalBytes += st.size;
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
      }
    }
    if (caps.game_max_files !== undefined && entries > caps.game_max_files) {
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(caps.game_max_files)})`);
    }
    if (caps.game_max_bytes !== undefined && totalBytes > caps.game_max_bytes) {
      found.push(`dossier cap: ${root}/ holds ${n(totalBytes)} bytes of files (max ${n(caps.game_max_bytes)})`);
    }
    const indexPath = join(treeDir, 'index.html');
    try {
      const st = lstatSync(indexPath);
      if (!st.isFile()) found.push('dossier: game/index.html is not a regular file');
      else if (st.size > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${n(st.size)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
    } catch {
      found.push('dossier: game/index.html is missing');
    }
  }

  // The screenshots: count, size, and that each is a whole PNG or JPEG.
  const shotsDir = join(dir, 'screenshots');
  if (isDirectory(shotsDir)) {
    const names = readdirSync(shotsDir).filter((name) => !name.startsWith('.'));
    const maxShots = caps.screenshots?.max ?? DOSSIER_MAX_IMAGES;
    if (names.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(names.length)} images (max ${n(maxShots)})`);
    for (const name of names) {
      const path = join(shotsDir, name);
      const st = lstatSync(path);
      if (!st.isFile()) { found.push(`dossier: screenshots/${name} is not a regular file`); continue; }
      const maxBytes = caps.screenshots?.max_bytes ?? 262144;
      if (st.size > maxBytes) found.push(`dossier cap: screenshots/${name} is ${n(st.size)} bytes (max ${n(maxBytes)})`);
      const fd = openSync(path, 'r');
      const head = Buffer.alloc(8);
      readSync(fd, head, 0, 8, 0);
      closeSync(fd);
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) found.push(`dossier: screenshots/${name} is not a PNG or JPEG image`);
    }
  }

  // The dossier itself has a size cap the library enforces as it writes.
  void DOSSIER_MAX_BYTES;
  return found;
}
