// HELIOGRAPH — make.fun entry runner (Node 22, standard library only)
// 将静态游戏目录 game/ 与真实浏览器渲染截图 screenshots/ 复制到输出目录，
// 并使用官方未修改的 vendor/makefun-game.ts 生成确定性的 dossier.json。

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyStaticTree(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  cpSync(join(ROOT_DIR, 'game'), join(OUTPUT_DIR, 'game'), { recursive: true });

  const shotsDest = join(OUTPUT_DIR, 'screenshots');
  mkdirSync(shotsDest, { recursive: true });
  const shotsSrc = join(ROOT_DIR, 'screenshots');
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, shotsDest, { recursive: true });
  }
}

function emitDossier(): void {
  try {
    const dossierBytes = buildDossier(OUTPUT_DIR, CAPS);
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`HELIOGRAPH main.ts: buildDossier refused (${err.limit ?? 'rule'}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

copyStaticTree();
emitDossier();
