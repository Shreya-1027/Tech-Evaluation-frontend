import { spawn } from 'child_process';
import path from 'path';

const rootDir = path.resolve(import.meta.dirname, '..');
const tsxBin = path.join(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const proc = spawn(process.execPath, [tsxBin, 'server/index.ts'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production' },
});

proc.on('exit', (code) => process.exit(code ?? 0));
