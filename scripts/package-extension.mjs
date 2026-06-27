import { mkdir, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const output = path.join(root, 'dist', 'markpin-companion-beta.zip');
await mkdir(path.dirname(output), { recursive: true });
await rm(output, { force: true });
await exec('zip', ['-qr', output, '.', '-x', '*.map'], { cwd: path.join(root, 'dist', 'extension') });
console.log(output);
