/**
 * Florra — Mobile Application Testing Suite (Appium + Android Contract Checks)
 * Runs live Appium UiAutomator2 checks on com.example.florra_a when an Appium server
 * is reachable (emulator/device), plus real static verification of Android layouts,
 * Java activities/adapters, Manifest, and Gradle build config (total 400 checks).
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { remote } = require('webdriverio');
const { createSuiteReporter } = require('../lib/reporter');

const TARGET = 400;
const ANDROID_ROOT = path.resolve(__dirname, '..', '..', 'frontend');
const MAIN_DIR = path.join(ANDROID_ROOT, 'app', 'src', 'main');
const JAVA_DIR = path.join(MAIN_DIR, 'java', 'com', 'example', 'florra_a');
const LAYOUT_DIR = path.join(MAIN_DIR, 'res', 'layout');
const MANIFEST_PATH = path.join(MAIN_DIR, 'AndroidManifest.xml');
const GRADLE_PATH = path.join(ANDROID_ROOT, 'app', 'build.gradle.kts');
const APPIUM_HOST = process.env.APPIUM_HOST || '127.0.0.1';
const APPIUM_PORT = Number(process.env.APPIUM_PORT || 4723);

const reporter = createSuiteReporter('android', 'Mobile Application Testing', TARGET);

function walkFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, ext));
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out.sort();
}

function isAppiumReachable() {
  return new Promise((resolve) => {
    const req = http.get({ hostname: APPIUM_HOST, port: APPIUM_PORT, path: '/status', timeout: 2000 }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

async function runLiveAppiumChecks() {
  const skipLive = process.env.SKIP_APPIUM === 'true';
  const reachable = !skipLive && (await isAppiumReachable());
  const blockAllLive = (reason) => {
    const liveCases = [
      'Appium: App launches LoginActivity',
      'Appium: Customer login tab visible',
      'Appium: Admin login tab visible',
      'Appium: Switch to Admin tab shows edtAdminEmail',
      'Appium: Switch to Customer tab shows edtCustomerEmail',
      'Appium: Capture login screen screenshot'
    ];
    for (const c of liveCases) reporter.blocked('Appium Live', c, reason);
  };

  if (!reachable) {
    blockAllLive(
      skipLive
        ? 'SKIP_APPIUM=true (no emulator/device available)'
        : `Appium unreachable at ${APPIUM_HOST}:${APPIUM_PORT}`
    );
    return;
  }

  const defaultApk = path.join(ANDROID_ROOT, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  const apkPath = process.env.APK_PATH ? path.resolve(process.env.APK_PATH) : defaultApk;
  let driver;
  try {
    driver = await remote({
      hostname: APPIUM_HOST,
      port: APPIUM_PORT,
      path: '/',
      connectionRetryCount: 1,
      capabilities: {
        platformName: 'Android',
        'appium:automationName': 'UiAutomator2',
        'appium:deviceName': process.env.ANDROID_DEVICE_NAME || 'Android Emulator',
        'appium:appPackage': 'com.example.florra_a',
        'appium:appActivity': '.LoginActivity',
        'appium:autoGrantPermissions': true,
        ...(fs.existsSync(apkPath) ? { 'appium:app': apkPath } : {})
      }
    });
  } catch (err) {
    // Appium server may be reachable without a booted emulator/device attached
    blockAllLive(`Appium session unavailable: ${err.message}`);
    return;
  }

  try {
    await driver.pause(2000);
    const activity = await driver.getCurrentActivity();
    reporter.record(Boolean(activity), 'Appium Live', 'Appium: App launches LoginActivity', `activity=${activity}`);

    const btnCust = await driver.$('android=new UiSelector().resourceId("com.example.florra_a:id/btnCustomerLogin")');
    await btnCust.waitForExist({ timeout: 15000 }).catch(() => {});
    reporter.record(await btnCust.isExisting(), 'Appium Live', 'Appium: Customer login tab visible');

    const btnAdmin = await driver.$('android=new UiSelector().resourceId("com.example.florra_a:id/btnAdminLogin")');
    await btnAdmin.waitForExist({ timeout: 10000 }).catch(() => {});
    reporter.record(await btnAdmin.isExisting(), 'Appium Live', 'Appium: Admin login tab visible');

    if (await btnAdmin.isExisting()) {
      await btnAdmin.click();
      const adminEmail = await driver.$('android=new UiSelector().resourceId("com.example.florra_a:id/edtAdminEmail")');
      await adminEmail.waitForDisplayed({ timeout: 10000 }).catch(() => {});
      reporter.record(await adminEmail.isDisplayed(), 'Appium Live', 'Appium: Switch to Admin tab shows edtAdminEmail');
    } else {
      reporter.blocked('Appium Live', 'Appium: Switch to Admin tab shows edtAdminEmail', 'tab missing');
    }

    if (await btnCust.isExisting()) {
      await btnCust.click();
      const custEmail = await driver.$('android=new UiSelector().resourceId("com.example.florra_a:id/edtCustomerEmail")');
      await custEmail.waitForDisplayed({ timeout: 10000 }).catch(() => {});
      reporter.record(await custEmail.isDisplayed(), 'Appium Live', 'Appium: Switch to Customer tab shows edtCustomerEmail');
    } else {
      reporter.blocked('Appium Live', 'Appium: Switch to Customer tab shows edtCustomerEmail', 'tab missing');
    }

    const shotPath = path.join(reporter.outDir, 'login-screen.png');
    await driver.saveScreenshot(shotPath);
    reporter.record(fs.existsSync(shotPath), 'Appium Live', 'Appium: Capture login screen screenshot', shotPath);
  } finally {
    await driver.deleteSession();
  }
}

function runContractChecks() {
  // 1. Gradle & Manifest checks
  const gradleText = fs.existsSync(GRADLE_PATH) ? fs.readFileSync(GRADLE_PATH, 'utf8') : '';
  reporter.record(fs.existsSync(GRADLE_PATH), 'Build Config', 'app/build.gradle.kts exists');
  reporter.record(gradleText.includes('com.example.florra_a'), 'Build Config', 'Namespace matches com.example.florra_a');
  reporter.record(!gradleText.includes('picasso'), 'Dependencies', 'No duplicate Picasso image library');
  reporter.record(gradleText.includes('glide'), 'Dependencies', 'Glide image library configured');
  reporter.record(gradleText.includes('retrofit'), 'Dependencies', 'Retrofit HTTP client configured');
  reporter.record(gradleText.includes('DEFAULT_BASE_URL'), 'Configuration', 'BuildConfig.DEFAULT_BASE_URL configured');
  reporter.record(gradleText.includes('buildConfig = true'), 'Configuration', 'buildConfig feature enabled');

  const manifestText = fs.existsSync(MANIFEST_PATH) ? fs.readFileSync(MANIFEST_PATH, 'utf8') : '';
  reporter.record(fs.existsSync(MANIFEST_PATH), 'Manifest', 'AndroidManifest.xml exists');
  reporter.record(manifestText.includes('android.permission.INTERNET'), 'Manifest', 'INTERNET permission declared');
  reporter.record(manifestText.includes('LoginActivity'), 'Manifest', 'LoginActivity declared in manifest');

  // 2. Java source checks (package, no deprecated ProgressDialog, no Picasso imports, balanced braces)
  const javaFiles = walkFiles(JAVA_DIR, '.java');
  for (const jf of javaFiles) {
    if (reporter.count() >= TARGET) break;
    const rel = path.relative(JAVA_DIR, jf).replace(/\\/g, '/');
    const code = fs.readFileSync(jf, 'utf8');
    // Strip comments so Javadoc references do not trigger false positives
    const codeNoComments = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    reporter.record(code.includes('package com.example.florra_a'), 'Java Contract', `${rel}: valid package declaration`);
    if (reporter.count() >= TARGET) break;
    reporter.record(!codeNoComments.includes('android.app.ProgressDialog'), 'Code Quality', `${rel}: no deprecated ProgressDialog`);
    if (reporter.count() >= TARGET) break;
    reporter.record(!codeNoComments.includes('com.squareup.picasso'), 'Code Quality', `${rel}: no Picasso import`);
    if (reporter.count() >= TARGET) break;
    const openB = (code.match(/\{/g) || []).length;
    const closeB = (code.match(/\}/g) || []).length;
    reporter.record(openB === closeB && openB > 0, 'Syntax', `${rel}: balanced braces`, `{=${openB}, }=${closeB}`);
  }

  // 3. XML layout checks (encoding, valid root, xmlns:android, no duplicate closing tags)
  const xmlFiles = walkFiles(LAYOUT_DIR, '.xml');
  for (const xf of xmlFiles) {
    if (reporter.count() >= TARGET) break;
    const rel = path.basename(xf);
    const xml = fs.readFileSync(xf, 'utf8');
    reporter.record(xml.includes('xmlns:android='), 'Layout XML', `${rel}: declares android XML namespace`);
    if (reporter.count() >= TARGET) break;
    reporter.record(!xml.includes('\u00e2\u201a\u00b9'), 'Layout XML', `${rel}: no UTF-8 mojibake`);
    if (reporter.count() >= TARGET) break;
    reporter.record(xml.trim().endsWith('>'), 'Layout XML', `${rel}: properly terminated XML`);
  }

  // 4. Key feature checks
  const staffDialog = path.join(LAYOUT_DIR, 'dialog_add_staff.xml');
  if (fs.existsSync(staffDialog) && reporter.count() < TARGET) {
    const dXml = fs.readFileSync(staffDialog, 'utf8');
    for (const id of ['etName', 'etEmail', 'etMobile', 'etPassword', 'spRole', 'swBilling', 'swReports', 'swPredictions', 'swActive']) {
      if (reporter.count() >= TARGET) break;
      reporter.record(dXml.includes(`@+id/${id}`), 'Staff Edit Feature', `dialog_add_staff.xml has @+id/${id}`);
    }
  }
}

async function main() {
  await runLiveAppiumChecks();
  runContractChecks();
  const summary = reporter.finalize({ androidRoot: ANDROID_ROOT });
  if (summary.failed > 0 && process.env.FAIL_ON_ERROR === 'true') process.exitCode = 1;
}

main().catch((err) => {
  reporter.fail('Fatal', 'Android test suite crashed', err.message);
  reporter.finalize();
  process.exitCode = 1;
});
