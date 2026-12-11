import { spawn } from 'child_process';
import path from 'path';

const rootDir = path.resolve(import.meta.dirname, '..');
const tsxBin = path.join(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

const apiProc = spawn(process.execPath, [tsxBin, 'server/index.ts'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, API_PORT: process.env.API_PORT || '3001' },
});

const viteProc = spawn(process.execPath, [viteBin, '--port=3000', '--host=0.0.0.0'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: process.env,
});

function shutdown() {
  apiProc.kill();
  viteProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

apiProc.on('exit', (code) => {
  if (code !== null && code !== 0) {
    viteProc.kill();
    process.exit(code);
  }
});

viteProc.on('exit', (code) => {
  apiProc.kill();
  process.exit(code ?? 0);
});
