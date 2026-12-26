/**
 * Cross-platform Appium runner for CI (avoids POSIX /usr/bin/sh syntax issues).
 * 1. Prints `adb devices` for diagnostics
 * 2. Starts Appium server on 127.0.0.1:4723
 * 3. Waits for /status to respond
 * 4. Runs android/run-android-suite.js (real live Appium + 400 contract checks)
 * 5. Always shuts down Appium in finally
 */
const { spawn, execSync } = require('child_process');
const http = require('http');
const path = require('path');

const APPIUM_HOST = process.env.APPIUM_HOST || '127.0.0.1';
const APPIUM_PORT = Number(process.env.APPIUM_PORT || 4723);

function checkStatus() {
  return new Promise((resolve) => {
    const req = http.get({ hostname: APPIUM_HOST, port: APPIUM_PORT, path: '/status', timeout: 2000 }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

async function waitForAppium(timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkStatus()) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function main() {
  try {
    console.log('--- adb devices ---');
    console.log(execSync('adb devices', { encoding: 'utf8' }));
  } catch (err) {
    console.log('adb devices failed:', err.message);
  }

  console.log(`Starting Appium on ${APPIUM_HOST}:${APPIUM_PORT}...`);
  const appiumCmd = process.platform === 'win32' ? 'appium.cmd' : 'appium';
  const appium = spawn(appiumCmd, ['--address', APPIUM_HOST, '--port', String(APPIUM_PORT)], {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32'
  });

  const logs = [];
  appium.stdout.on('data', (d) => logs.push(d.toString()));
  appium.stderr.on('data', (d) => logs.push(d.toString()));

  let exitCode = 0;
  try {
    const ready = await waitForAppium(30000);
    console.log(`Appium ready: ${ready}`);

    const suiteScript = path.join(__dirname, 'run-android-suite.js');
    exitCode = await new Promise((resolve) => {
      const child = spawn(process.execPath, [suiteScript], {
        stdio: 'inherit',
        env: { ...process.env, APPIUM_HOST, APPIUM_PORT: String(APPIUM_PORT) }
      });
      child.on('close', (code) => resolve(code ?? 0));
      child.on('error', (err) => {
        console.error('Failed to spawn run-android-suite.js:', err);
        resolve(1);
      });
    });
  } finally {
    try {
      if (process.platform === 'win32' && appium.pid) {
        execSync(`taskkill /T /F /PID ${appium.pid}`, { stdio: 'ignore' });
      } else {
        appium.kill('SIGTERM');
      }
    } catch {
      // ignore
    }
    const fs = require('fs');
    const outDir = path.join(__dirname, '..', 'artifacts', 'android');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'appium.log'), logs.join(''), 'utf8');
  }

  process.exitCode = exitCode;
}

main().catch((err) => {
  console.error('run-with-appium fatal error:', err);
  process.exit(1);
});
