import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distRoot = path.join(root, 'dist');

async function buildTarget(target) {
  const outDir = path.join(distRoot, target);
  await mkdir(path.join(outDir, 'popup'), { recursive: true });
  await mkdir(path.join(outDir, 'icons'), { recursive: true });
  await mkdir(path.join(outDir, 'fonts'), { recursive: true });

  await Promise.all([
    esbuild.build({
      entryPoints: [path.join(root, 'src', 'background', 'index.ts')],
      outfile: path.join(outDir, 'background.js'),
      bundle: true,
      format: 'esm',
      target: ['es2022'],
      platform: 'browser',
      sourcemap: true,
      logLevel: 'info',
    }),
    esbuild.build({
      entryPoints: [path.join(root, 'src', 'popup', 'popup.ts')],
      outfile: path.join(outDir, 'popup', 'popup.js'),
      bundle: true,
      format: 'esm',
      target: ['es2022'],
      platform: 'browser',
      sourcemap: true,
      logLevel: 'info',
    }),
  ]);

  await Promise.all([
    cp(
      path.join(root, 'manifests', `manifest.${target}.json`),
      path.join(outDir, 'manifest.json'),
    ),
    cp(
      path.join(root, 'src', 'popup', 'popup.html'),
      path.join(outDir, 'popup', 'popup.html'),
    ),
    cp(
      path.join(root, 'src', 'popup', 'popup.css'),
      path.join(outDir, 'popup', 'popup.css'),
    ),
    cp(path.join(root, 'public', 'icons'), path.join(outDir, 'icons'), {
      recursive: true,
    }),
    cp(path.join(root, 'public', 'fonts'), path.join(outDir, 'fonts'), {
      recursive: true,
    }),
  ]);

  console.log(`Built ${target} MV3 bundle -> ${outDir}`);
}

await rm(distRoot, { recursive: true, force: true });
await buildTarget('chrome');
await buildTarget('firefox');
