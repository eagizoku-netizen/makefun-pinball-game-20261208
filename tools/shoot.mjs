// Comet Lane — screenshot driver: serves game/ on localhost, drives the desktop
// Chromium headless shell over CDP, opens each ?shot= scene from shots.json,
// waits for window.__shotReady, and saves the unedited render as a JPEG.
// Usage: node tools/shoot.mjs   (run from the repository root)
// Node 22's built-in WebSocket client is used; no dependency is installed.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const shots = JSON.parse(readFileSync(join(repo, 'shots.json'), 'utf8'));
const chrome = join(
  homedir(),
  '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
);
const PORT = 8080;
const DEBUG_PORT = 9333;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(url, tries = 50) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // Not up yet.
    }
    await sleep(200);
  }
  throw new Error(`never came up: ${url}`);
}

async function main() {
  const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: repo, stdio: 'pipe' });
  const browser = spawn(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${DEBUG_PORT}`,
      '--user-data-dir=/tmp/comet-lane-profile',
      '--window-size=1280,720',
      'about:blank',
    ],
    { stdio: 'pipe' },
  );
  try {
    await waitFor(`http://127.0.0.1:${PORT}/`);
    await waitFor(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
    const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
    const page = targets.find((t) => t.type === 'page');
    if (!page) throw new Error('no page target found');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });
    let nextId = 1;
    const pending = new Map();
    const events = [];
    ws.onmessage = (message) => {
      const data = JSON.parse(message.data);
      if (data.id && pending.has(data.id)) {
        const { resolve, reject } = pending.get(data.id);
        pending.delete(data.id);
        if (data.error) reject(new Error(JSON.stringify(data.error)));
        else resolve(data.result);
      } else if (data.method) {
        events.push(data);
      }
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

    for (const shot of shots) {
      const url = `http://127.0.0.1:${PORT}/index.html${shot.query}`;
      events.length = 0;
      await send('Page.navigate', { url });
      let ready = false;
      for (let i = 0; i < 100; i += 1) {
        await sleep(200);
        const result = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
        if (result.result.value) {
          ready = true;
          break;
        }
      }
      const exceptions = events.filter((e) => e.method === 'Runtime.exceptionThrown');
      if (exceptions.length > 0) console.error(`shot ${shot.name}: exceptions:`, JSON.stringify(exceptions).slice(0, 500));
      if (!ready) throw new Error(`shot ${shot.name} never became ready`);
      const shotResult = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
      writeFileSync(join(repo, 'screenshots', shot.name), Buffer.from(shotResult.data, 'base64'));
      console.log(`saved screenshots/${shot.name}`);
    }
    ws.close();
  } finally {
    browser.kill();
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
