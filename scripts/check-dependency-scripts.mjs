import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('node_modules');
const lifecycleHooks = ['preinstall', 'install', 'postinstall'];
const findings = [];

async function inspectPackage(directory) {
  try {
    const pkg = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'));
    const scripts = pkg.scripts ?? {};
    const hooks = lifecycleHooks.filter((hook) => typeof scripts[hook] === 'string');
    if (hooks.length) findings.push({ name: pkg.name, version: pkg.version, hooks: hooks.map((hook) => `${hook}: ${scripts[hook]}`) });
  } catch {
    // Not a package root.
  }
}

async function walkNodeModules(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === '.bin') continue;
    const candidate = path.join(directory, entry.name);
    if (entry.name.startsWith('@')) {
      for (const scoped of await readdir(candidate, { withFileTypes: true })) {
        if (scoped.isDirectory()) await inspectPackage(path.join(candidate, scoped.name));
      }
    } else {
      await inspectPackage(candidate);
    }
  }
}

try {
  await stat(root);
  await walkNodeModules(root);
} catch {
  console.error('node_modules não encontrado. Execute npm ci --ignore-scripts primeiro.');
  process.exit(1);
}

if (findings.length) {
  console.error('Dependências com scripts de ciclo de vida foram encontradas:');
  for (const finding of findings) console.error(`- ${finding.name}@${finding.version}: ${finding.hooks.join(' | ')}`);
  process.exit(1);
}
console.log('OK: nenhuma dependência declara preinstall/install/postinstall.');
