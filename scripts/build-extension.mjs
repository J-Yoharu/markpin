import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));

async function loadLocalEnv(fileName) {
  try {
    const contents = await readFile(path.join(root, fileName), 'utf8');
    for (const rawLine of contents.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const separator = line.indexOf('=');
      if (separator < 1) continue;
      const key = line.slice(0, separator).trim();
      let value = line.slice(separator + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
      process.env[key] ??= value;
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}

await loadLocalEnv('.env');
await loadLocalEnv('.env.local');

const extensionRoot = path.join(root, 'apps', 'extension');
const output = path.join(root, 'dist', 'extension');
const alias = { '@protocol': path.join(root, 'packages', 'protocol', 'src') };
const defaultMarkPinUrl = process.env.MARKPIN_DEFAULT_URL || process.env.VITE_MARKPIN_WEB_URL || 'http://localhost:5173/';
const define = { __MARKPIN_DEFAULT_URL__: JSON.stringify(defaultMarkPinUrl) };

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

await build({
  configFile: false,
  root: extensionRoot,
  publicDir: false,
  plugins: [react()],
  resolve: { alias },
  define,
  build: {
    outDir: output,
    emptyOutDir: false,
    sourcemap: true,
    target: 'chrome116',
    rollupOptions: { input: path.join(extensionRoot, 'sidepanel.html') }
  }
});

async function buildScript(entry, fileName, format) {
  await build({
    configFile: false,
    resolve: { alias },
    define,
    build: {
      outDir: output,
      emptyOutDir: false,
      sourcemap: true,
      minify: 'oxc',
      target: 'chrome116',
      lib: { entry, name: 'MarkPinBundle', formats: [format], fileName: () => fileName }
    }
  });
}

await buildScript(path.join(extensionRoot, 'src/background/index.ts'), 'background.js', 'es');
await buildScript(path.join(extensionRoot, 'src/content/chat-adapter.ts'), 'chat-adapter.js', 'iife');
await buildScript(path.join(extensionRoot, 'src/content/markpin-bridge.ts'), 'markpin-bridge.js', 'iife');

const packageJson = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const webMatch = process.env.MARKPIN_WEB_MATCH || 'https://*.github.io/markpin/*';
const template = await readFile(path.join(extensionRoot, 'manifest.template.json'), 'utf8');
const manifest = template
  .replaceAll('__VERSION__', packageJson.version)
  .replaceAll('__MARKPIN_WEB_MATCH__', webMatch);
await writeFile(path.join(output, 'manifest.json'), manifest);
await cp(path.join(extensionRoot, 'public', 'icons'), path.join(output, 'icons'), { recursive: true });

console.log(`Extension built at ${pathToFileURL(output).href}`);
