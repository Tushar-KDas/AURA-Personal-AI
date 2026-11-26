import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function runCmd(cmd, args, opts = {}) {
  return spawn(cmd, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...opts,
  });
}

async function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Wait and retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const viteProc = runCmd('npx', ['vite', '--port', '5173']);

await esbuild.build({
  entryPoints: [path.join(rootDir, 'src/preload/index.ts')],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
  outfile: path.join(rootDir, 'dist-electron/preload/index.cjs'),
  sourcemap: true,
});

const tscProc = runCmd('npx', ['tsc', '-p', 'tsconfig.main.json']);
await new Promise((resolve, reject) => {
  tscProc.on('exit', (code) => {
    if (code === 0) resolve();
    else reject(new Error(`tsc main failed with code ${code}`));
  });
});

await waitForServer('http://localhost:5173');

const mainEntry = path.join(rootDir, 'dist-electron/main/index.js');
if (!fs.existsSync(mainEntry)) {
  throw new Error(`Missing main entry: ${mainEntry}`);
}

const electronProc = runCmd('npx', ['electron', '.'], {
  env: {
    ...process.env,
    AURA_DEV_SERVER_URL: 'http://localhost:5173',
  },
});

const cleanup = () => {
  viteProc.kill();
  electronProc.kill();
  process.exit(0);
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
electronProc.on('exit', cleanup);
