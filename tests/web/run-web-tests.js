/**
 * Florra Web E2E Test Suite (Selenium WebDriver)
 * Targets the actual static HTML/CSS/JS frontend (florra/web) served on WEB_URL.
 *
 * Run locally:
 *   cd tests && npm install && npm run test:web
 *
 * Environment variables:
 *   WEB_URL=http://127.0.0.1:3000   (default)
 *   HEADLESS=true                   (default: true)
 */
const fs = require('fs');
const path = require('path');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const WEB_URL = (process.env.WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const HEADLESS = process.env.HEADLESS !== 'false';
const REPORT_DIR = path.join(__dirname, '..', 'test-artifacts', 'web');
fs.mkdirSync(REPORT_DIR, { recursive: true });

// Data-driven page matrix covering all actual customer & admin web screens
const PAGES = [
  { name: 'Home', path: '/index.html', expectSelector: '#navbar' },
  { name: 'Catalog', path: '/catalog.html', expectSelector: '#navbar' },
  { name: 'About', path: '/about.html', expectSelector: '#navbar' },
  { name: 'Calculator', path: '/calculator.html', expectSelector: '#navbar' },
  { name: 'Chatbot', path: '/chatbot.html', expectSelector: '#navbar' },
  { name: 'Comparison', path: '/comparison.html', expectSelector: '#navbar' },
  { name: 'Favorites', path: '/favorites.html', expectSelector: '#navbar' },
  { name: 'Help & Support', path: '/help-support.html', expectSelector: '#navbar' },
  { name: 'Login', path: '/login.html', expectSelector: '#login-submit-btn' },
  { name: 'Register', path: '/register.html', expectSelector: 'form' },
  { name: 'Quotations', path: '/quotations.html', expectSelector: '#navbar' },
  { name: 'Quotation Detail', path: '/quotation-detail.html', expectSelector: '#navbar' },
  { name: 'Request Quotation', path: '/request-quotation.html', expectSelector: '#navbar' },
  { name: 'Product Detail', path: '/product-detail.html', expectSelector: '#navbar' },
  { name: 'Scan', path: '/scan.html', expectSelector: '#navbar' },
  { name: 'Account', path: '/account.html', expectSelector: '#navbar' },
  { name: 'Edit Profile', path: '/edit-profile.html', expectSelector: '#navbar' },
  { name: 'Change Password', path: '/change-password.html', expectSelector: '#navbar' },
  { name: 'Notifications', path: '/notifications.html', expectSelector: '#navbar' },
  { name: 'Notification Prefs', path: '/notification-preferences.html', expectSelector: '#navbar' },
  { name: 'Admin Dashboard', path: '/admin-dashboard.html', expectSelector: 'body' },
  { name: 'Admin Catalog', path: '/admin-catalog.html', expectSelector: 'body' },
  { name: 'Admin Add Product', path: '/admin-add-product.html', expectSelector: 'body' },
  { name: 'Admin Inventory', path: '/admin-inventory.html', expectSelector: 'body' },
  { name: 'Admin Enquiries', path: '/admin-enquiries.html', expectSelector: 'body' },
  { name: 'Admin Respond Enquiry', path: '/admin-respond-enquiry.html', expectSelector: 'body' },
  { name: 'Admin Bills', path: '/admin-bills.html', expectSelector: 'body' },
  { name: 'Admin Generate Bill', path: '/admin-generate-bill.html', expectSelector: 'body' },
  { name: 'Admin Customers', path: '/admin-customers.html', expectSelector: 'body' },
  { name: 'Admin Notifications', path: '/admin-notifications.html', expectSelector: 'body' },
  { name: 'Admin Reports', path: '/admin-reports.html', expectSelector: 'body' },
  { name: 'Admin Sales Prediction', path: '/admin-sales-prediction.html', expectSelector: 'body' },
  { name: 'Admin Staff', path: '/admin-staff.html', expectSelector: 'body' },
  { name: 'Admin Account', path: '/admin-account.html', expectSelector: 'body' }
];

// Additional targeted functional assertions
async function runFunctionalChecks(driver, record) {
  // 1. Shared layout.js renders nav links on Home
  await driver.get(`${WEB_URL}/index.html`);
  const navLinks = await driver.findElements(By.css('#navbar .nav-links a'));
  record('Functional: Shared navbar renders >= 4 links', navLinks.length >= 4, `found ${navLinks.length}`);

  // 2. Theme toggle switches data-theme attribute
  const themeBtn = await driver.findElement(By.id('theme-toggle'));
  await themeBtn.click();
  const afterTheme = await driver.executeScript("return document.documentElement.getAttribute('data-theme');");
  record('Functional: Theme toggle activates dark mode', afterTheme === 'dark', `data-theme=${afterTheme}`);
  await themeBtn.click();

  // 3. Login & Register pages have Google/Apple removed as requested
  await driver.get(`${WEB_URL}/login.html`);
  const socialBtns = await driver.findElements(By.css('.btn-social'));
  record('Functional: Login page has no Google/Apple social buttons', socialBtns.length === 0, `found ${socialBtns.length}`);

  await driver.get(`${WEB_URL}/register.html`);
  const regSocialBtns = await driver.findElements(By.css('.btn-social'));
  record('Functional: Register page has no Google/Apple social buttons', regSocialBtns.length === 0, `found ${regSocialBtns.length}`);

  // 4. Footer links exist on Home
  await driver.get(`${WEB_URL}/index.html`);
  const footerLinks = await driver.findElements(By.css('footer a'));
  record('Functional: Footer renders real links', footerLinks.length >= 6, `found ${footerLinks.length}`);
}

async function main() {
  const options = new chrome.Options();
  if (HEADLESS) options.addArguments('--headless=new');
  options.addArguments('--no-sandbox', '--disable-dev-shm-usage', '--window-size=1366,900');

  const driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
  const results = [];
  const startedAt = new Date().toISOString();

  function record(name, passed, detail = '') {
    results.push({ name, passed, detail });
    console.log(`${passed ? 'PASS' : 'FAIL'} - ${name}${detail ? ` (${detail})` : ''}`);
  }

  try {
    for (const page of PAGES) {
      const url = `${WEB_URL}${page.path}`;
      try {
        await driver.get(url);
        await driver.wait(until.elementLocated(By.css(page.expectSelector)), 8000);
        const bodyText = await driver.findElement(By.css('body')).getText();
        const hasMojibake = bodyText.includes('\u00e2\u201a\u00b9');
        record(`Page loads: ${page.name} (${page.path})`, !hasMojibake, hasMojibake ? 'mojibake detected' : 'ok');
      } catch (err) {
        record(`Page loads: ${page.name} (${page.path})`, false, err.message);
      }
    }

    await runFunctionalChecks(driver, record);
  } finally {
    await driver.quit();
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  const summary = {
    suite: 'florra-web-selenium',
    webUrl: WEB_URL,
    startedAt,
    finishedAt: new Date().toISOString(),
    total: results.length,
    passed,
    failed,
    results
  };

  fs.writeFileSync(path.join(REPORT_DIR, 'results.json'), JSON.stringify(summary, null, 2));
  console.log(`\nWeb E2E Summary: ${passed}/${results.length} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('Fatal Web E2E error:', err);
  process.exit(1);
});
