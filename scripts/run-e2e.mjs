import { spawn } from 'node:child_process';
import path from 'node:path';

async function waitForUrl(url, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const root = process.cwd();
  const cachedMongod = path.join(
    root,
    'node_modules/.cache/mongodb-memory-server/mongod-x64-win32-7.0.24.exe',
  );
  const apiProc = spawn('node', [path.join(root, 'backend/dist/server.js')], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      USE_IN_MEMORY_DB: 'true',
      MONGOMS_SYSTEM_BINARY: cachedMongod,
      PORT: '4000',
      LOG_LEVEL: 'warn',
    },
    stdio: 'inherit',
  });

  let webProc = null;
  try {
    await waitForUrl('http://127.0.0.1:4000/ready', 45000);
    console.log('Backend API ready on :4000');

    webProc = spawn('npx', ['next', 'start', '-p', '3000'], {
      cwd: path.join(root, 'frontend'),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        API_URL: 'http://127.0.0.1:4000',
      },
      shell: true,
      stdio: 'inherit',
    });

    await waitForUrl('http://localhost:3000', 45000);
    console.log('Frontend Next.js ready on :3000');

    const pwExit = await new Promise((resolve) => {
      const pw = spawn('npx', ['playwright', 'test'], {
        cwd: path.join(root, 'frontend'),
        env: { ...process.env, E2E_BASE_URL: 'http://localhost:3000' },
        shell: true,
        stdio: 'inherit',
      });
      pw.on('exit', (code) => resolve(code ?? 1));
    });

    process.exitCode = pwExit;
  } finally {
    if (webProc) webProc.kill();
    apiProc.kill();
  }
}

void main();
