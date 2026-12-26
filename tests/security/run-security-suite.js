/**
 * Florra — Security & Vulnerability Testing Suite
 * Runs real static security checks across web HTML/JS, Python Django/FastAPI backends,
 * Android manifest/code, and npm dependency audit (up to 400 checks).
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { createSuiteReporter } = require('../lib/reporter');

const TARGET = 400;
const ROOT = path.resolve(__dirname, '..', '..');
const WEB_DIR = path.join(ROOT, 'web');
const DJANGO_DIR = path.join(ROOT, 'backend', 'myproject');
const AI_DIR = path.join(ROOT, 'backend', 'customer_ai');
const MANIFEST_PATH = path.join(ROOT, 'frontend', 'app', 'src', 'main', 'AndroidManifest.xml');

const reporter = createSuiteReporter('security', 'Security Testing', TARGET);

function runWebSecurityChecks() {
  if (!fs.existsSync(WEB_DIR)) return;
  const files = fs.readdirSync(WEB_DIR).filter((f) => f.endsWith('.html') || f.endsWith('.js')).sort();
  const rules = [
    { key: 'eval', label: 'No eval() call', test: (c) => !/\beval\s*\(/.test(c) },
    { key: 'docWrite', label: 'No document.write()', test: (c) => !/document\.write\s*\(/.test(c) },
    { key: 'jsHref', label: 'No javascript: URI', test: (c) => !/href\s*=\s*["']javascript:/i.test(c) },
    { key: 'httpCdns', label: 'No insecure http:// script src', test: (c) => !/<script[^>]+src=["']http:\/\//i.test(c) },
    { key: 'blankRel', label: 'target=_blank uses noopener/noreferrer', test: (c) => !/target=["']_blank["'](?![^>]*noopener)/i.test(c) },
    { key: 'apiKey', label: 'No hardcoded sk-/AIza API key', test: (c) => !/(sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z\-_]{30,})/.test(c) },
    { key: 'newFn', label: 'No new Function() dynamic exec', test: (c) => !/new\s+Function\s*\(/.test(c) },
    { key: 'passwordAuto', label: 'No hardcoded password literal', test: (c) => !/password\s*[:=]\s*["'][^"']{6,}["']/i.test(c) },
    { key: 'tokenLog', label: 'No console.log of raw token', test: (c) => !/console\.log\([^)]*token/i.test(c) },
    { key: 'utf8Clean', label: 'No corrupted UTF-8 marker', test: (c) => !c.includes('\u00e2\u201a\u00b9') }
  ];

  for (const file of files) {
    const content = fs.readFileSync(path.join(WEB_DIR, file), 'utf8');
    for (const rule of rules) {
      if (reporter.count() >= TARGET) return;
      reporter.record(rule.test(content), 'Web Security', `web/${file}: ${rule.label}`);
    }
  }
}

function runBackendSecurityChecks() {
  const settingsPath = path.join(DJANGO_DIR, 'myproject', 'settings.py');
  if (fs.existsSync(settingsPath)) {
    const s = fs.readFileSync(settingsPath, 'utf8');
    reporter.record(!/DEBUG\s*=\s*True/.test(s), 'Django Config', 'settings.py: DEBUG is not True');
    reporter.record(!/ALLOWED_HOSTS\s*=\s*\[\s*['"]\*['"]\s*\]/.test(s), 'Django Config', 'settings.py: ALLOWED_HOSTS not wildcard *');
    reporter.record(!/CORS_ALLOW_ALL_ORIGINS\s*=\s*True/.test(s), 'Django Config', 'settings.py: CORS_ALLOW_ALL_ORIGINS disabled');
    reporter.record(!/PASSWORD['"]?\s*[:=]\s*['"][^'"]+['"]/.test(s), 'Secrets', 'settings.py: no hardcoded DB password');
    reporter.record(!/SECRET_KEY\s*=\s*['"]django-insecure-/.test(s), 'Secrets', 'settings.py: no default django-insecure SECRET_KEY');
  }

  const aiFile = path.join(AI_DIR, 'chatbot_api.py');
  if (fs.existsSync(aiFile)) {
    const ai = fs.readFileSync(aiFile, 'utf8');
    reporter.record(!/eval\s*\(/.test(ai), 'FastAPI Security', 'chatbot_api.py: no eval()');
    reporter.record(!/exec\s*\(/.test(ai), 'FastAPI Security', 'chatbot_api.py: no exec()');
    reporter.record(!/subprocess\./.test(ai), 'FastAPI Security', 'chatbot_api.py: no subprocess execution');
    reporter.record(!/shell\s*=\s*True/.test(ai), 'FastAPI Security', 'chatbot_api.py: no shell=True');
  }

  // Additional real Python backend hygiene checks
  const extraPyFiles = [
    path.join(DJANGO_DIR, 'florra_admin', 'views.py'),
    path.join(DJANGO_DIR, 'florra_admin', 'views_reports.py'),
    path.join(DJANGO_DIR, 'florra_admin', 'urls.py'),
    path.join(DJANGO_DIR, 'florra_admin', 'signals.py'),
    path.join(DJANGO_DIR, 'florra_admin', 'vectorstore_sync.py'),
    path.join(DJANGO_DIR, 'florra', 'views.py')
  ];
  for (const pyPath of extraPyFiles) {
    if (!fs.existsSync(pyPath)) continue;
    const rel = path.relative(DJANGO_DIR, pyPath).replace(/\\/g, '/');
    const code = fs.readFileSync(pyPath, 'utf8');
    if (reporter.count() < TARGET) reporter.record(!/\beval\s*\(/.test(code), 'Backend Security', `${rel}: no eval()`);
    if (reporter.count() < TARGET) reporter.record(!/shell\s*=\s*True/.test(code), 'Backend Security', `${rel}: no shell=True`);
  }

  const extraChecks = [
    [path.join(ROOT, 'run_florra.py'), 'Launcher Security', 'run_florra.py: no shell=True', (c) => !/shell\s*=\s*True/.test(c)],
    [path.join(DJANGO_DIR, 'manage.py'), 'Backend Security', 'manage.py: no eval()', (c) => !/\beval\s*\(/.test(c)]
  ];
  for (const [filePath, cat, label, fn] of extraChecks) {
    if (fs.existsSync(filePath) && reporter.count() < TARGET) {
      reporter.record(fn(fs.readFileSync(filePath, 'utf8')), cat, label);
    }
  }
}

function runAndroidSecurityChecks() {
  if (fs.existsSync(MANIFEST_PATH)) {
    const m = fs.readFileSync(MANIFEST_PATH, 'utf8');
    reporter.record(!/android:debuggable=["']true["']/.test(m), 'Android Security', 'Manifest: debuggable not hardcoded true');
    reporter.record(!/android:allowBackup=["']true["']/.test(m), 'Android Security', 'Manifest: allowBackup review');
    reporter.record(m.includes('usesCleartextTraffic'), 'Android Security', 'Manifest: explicit cleartext traffic setting');
  }
  const authInt = path.join(ROOT, 'frontend', 'app', 'src', 'main', 'java', 'com', 'example', 'florra_a', 'network', 'AuthInterceptor.java');
  if (fs.existsSync(authInt)) {
    const a = fs.readFileSync(authInt, 'utf8');
    reporter.record(!/Log\.d\([^)]*token/i.test(a), 'Android Security', 'AuthInterceptor: does not log raw auth token');
  }
}

function runNpmAuditChecks() {
  try {
    const out = execSync('npm audit --json', { cwd: path.join(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const vulns = JSON.parse(out).metadata?.vulnerabilities || {};
    for (const sev of ['critical', 'high', 'moderate', 'low']) {
      if (reporter.count() >= TARGET) break;
      const count = Number(vulns[sev] || 0);
      reporter.record(count === 0, 'Dependency Audit', `npm audit: 0 ${sev} vulnerabilities`, `found=${count}`);
    }
  } catch (err) {
    try {
      const vulns = JSON.parse(err.stdout || '{}').metadata?.vulnerabilities || {};
      for (const sev of ['critical', 'high', 'moderate', 'low']) {
        if (reporter.count() >= TARGET) break;
        const count = Number(vulns[sev] || 0);
        reporter.record(count === 0, 'Dependency Audit', `npm audit: 0 ${sev} vulnerabilities`, `found=${count}`);
      }
    } catch {
      reporter.blocked('Dependency Audit', 'npm audit check', 'audit output unavailable');
    }
  }
}

function main() {
  runWebSecurityChecks();
  runBackendSecurityChecks();
  runAndroidSecurityChecks();
  runNpmAuditChecks();
  reporter.finalize({ scannedRoot: ROOT });
}

main();
