import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const noBrowser = process.argv.includes('--no-browser');
const forceRebuild = process.argv.includes('--rebuild');

function ensureBuilt() {
  const apiEntry = path.join(root, 'backend', 'dist', 'server.js');
  const webBuildId = path.join(root, 'frontend', '.next', 'BUILD_ID');

  if (forceRebuild || !fs.existsSync(apiEntry)) {
    console.log('[1/4] Building backend API...');
    const res = spawnSync(
      process.execPath,
      [path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.json'],
      { cwd: path.join(root, 'backend'), stdio: 'inherit' },
    );
    if (res.status !== 0) process.exit(res.status ?? 1);
  }

  if (forceRebuild || !fs.existsSync(webBuildId)) {
    console.log('[2/4] Building Next.js storefront...');
    const res = spawnSync(
      process.execPath,
      [
        path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next'),
        'build',
        '--webpack',
      ],
      { cwd: path.join(root, 'frontend'), stdio: 'inherit' },
    );
    if (res.status !== 0) process.exit(res.status ?? 1);
  }
}

async function waitForUrl(url, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Wait and retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function openBrowser(url) {
  if (noBrowser) return;
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

async function main() {
  ensureBuilt();

  const cachedMongod = path.join(
    root,
    'node_modules',
    '.cache',
    'mongodb-memory-server',
    'mongod-x64-win32-7.0.24.exe',
  );

  console.log('[3/4] Starting API server & in-memory database...');
  const apiProc = spawn(process.execPath, [path.join(root, 'backend', 'dist', 'server.js')], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      USE_IN_MEMORY_DB: process.env.USE_IN_MEMORY_DB || 'true',
      ...(fs.existsSync(cachedMongod) ? { MONGOMS_SYSTEM_BINARY: cachedMongod } : {}),
      PORT: '4000',
      LOG_LEVEL: process.env.LOG_LEVEL || 'warn',
    },
    stdio: 'inherit',
  });

  let webProc = null;
  let stopping = false;

  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    console.log('\nStopping Maison Lumiere servers...');
    if (webProc && !webProc.killed) webProc.kill();
    if (!apiProc.killed) apiProc.kill();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  apiProc.on('exit', (code) => {
    if (!stopping) {
      console.error(`Backend exited unexpectedly (code ${code ?? 1})`);
      if (webProc && !webProc.killed) webProc.kill();
      process.exit(code ?? 1);
    }
  });

  await waitForUrl('http://127.0.0.1:4000/ready');

  console.log('[4/4] Starting Next.js storefront...');
  webProc = spawn(
    process.execPath,
    [path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', '3000'],
    {
      cwd: path.join(root, 'frontend'),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        API_URL: 'http://127.0.0.1:4000',
      },
      stdio: 'inherit',
    },
  );

  webProc.on('exit', (code) => {
    if (!stopping) {
      console.error(`Frontend exited unexpectedly (code ${code ?? 1})`);
      if (!apiProc.killed) apiProc.kill();
      process.exit(code ?? 1);
    }
  });

  await waitForUrl('http://localhost:3000');

  console.log('');
  console.log('===============================================================');
  console.log('  Maison Lumiere is LIVE!');
  console.log('  Storefront : http://localhost:3000');
  console.log('  API Health : http://localhost:4000/health');
  console.log('  Customer   : customer@maisonlumiere.example / CustomerLuxury2026!');
  console.log('  Admin      : admin@maisonlumiere.example / AdminLuxury2026!');
  console.log('  Press Ctrl+C or close this window to stop.');
  console.log('===============================================================');
  console.log('');

  openBrowser('http://localhost:3000');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
