/**
 * Florra Android E2E Test Suite (Appium + WebdriverIO)
 * Targets the actual Android app package: com.example.florra_a
 *
 * Prerequisites:
 *   - Running Appium server (default: http://127.0.0.1:4723)
 *   - Connected Android device or emulator with APK installed
 *
 * Environment variables:
 *   APPIUM_HOST=127.0.0.1
 *   APPIUM_PORT=4723
 *   APP_PACKAGE=com.example.florra_a
 *   APP_ACTIVITY=.LoginActivity
 *   APK_PATH=../frontend/app/build/outputs/apk/debug/app-debug.apk
 */
const fs = require('fs');
const path = require('path');
const { remote } = require('webdriverio');

const REPORT_DIR = path.join(__dirname, '..', 'test-artifacts', 'android');
fs.mkdirSync(REPORT_DIR, { recursive: true });

const defaultApk = path.resolve(__dirname, '..', 'frontend', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const apkPath = process.env.APK_PATH ? path.resolve(process.env.APK_PATH) : defaultApk;

const capabilities = {
  platformName: 'Android',
  'appium:automationName': 'UiAutomator2',
  'appium:deviceName': process.env.ANDROID_DEVICE_NAME || 'Android Emulator',
  'appium:appPackage': process.env.APP_PACKAGE || 'com.example.florra_a',
  'appium:appActivity': process.env.APP_ACTIVITY || '.LoginActivity',
  'appium:autoGrantPermissions': true,
  'appium:noReset': false,
  ...(fs.existsSync(apkPath) ? { 'appium:app': apkPath } : {})
};

async function main() {
  const results = [];
  const startedAt = new Date().toISOString();
  const record = (name, passed, detail = '') => {
    results.push({ name, passed, detail });
    console.log(`${passed ? 'PASS' : 'FAIL'} - ${name}${detail ? ` (${detail})` : ''}`);
  };

  const driver = await remote({
    hostname: process.env.APPIUM_HOST || '127.0.0.1',
    port: Number(process.env.APPIUM_PORT || 4723),
    path: '/',
    capabilities
  });

  try {
    // 1. App launches on LoginActivity
    const currentActivity = await driver.getCurrentActivity();
    record('Android: App launches cleanly', Boolean(currentActivity), currentActivity);

    // 2. Customer / Admin login tab buttons exist
    const customerBtn = await driver.$('android=new UiSelector().resourceId("com.example.florra_a:id/btnCustomerLogin")');
    record('Android: Customer login tab visible', await customerBtn.isExisting());

    const adminBtn = await driver.$('android=new UiSelector().resourceId("com.example.florra_a:id/btnAdminLogin")');
    record('Android: Admin login tab visible', await adminBtn.isExisting());

    // 3. Switch to Admin tab and back
    if (await adminBtn.isExisting()) {
      await adminBtn.click();
      const adminEmail = await driver.$('android=new UiSelector().resourceId("com.example.florra_a:id/edtAdminEmail")');
      record('Android: Admin email input visible after tab switch', await adminEmail.isDisplayed());
    }

    if (await customerBtn.isExisting()) {
      await customerBtn.click();
      const custEmail = await driver.$('android=new UiSelector().resourceId("com.example.florra_a:id/edtCustomerEmail")');
      record('Android: Customer email input visible after tab switch', await custEmail.isDisplayed());
    }

    // 4. Screenshot artifact
    const screenshotPath = path.join(REPORT_DIR, 'login-screen.png');
    await driver.saveScreenshot(screenshotPath);
    record('Android: Screenshot captured', fs.existsSync(screenshotPath), screenshotPath);
  } finally {
    await driver.deleteSession();
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  const summary = {
    suite: 'florra-android-appium',
    startedAt,
    finishedAt: new Date().toISOString(),
    total: results.length,
    passed,
    failed,
    results
  };

  fs.writeFileSync(path.join(REPORT_DIR, 'results.json'), JSON.stringify(summary, null, 2));
  console.log(`\nAndroid E2E Summary: ${passed}/${results.length} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('Fatal Android E2E error:', err);
  process.exit(1);
});
