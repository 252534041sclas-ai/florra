/**
 * Florra — Master Test Report Generator
 * Reads the real JSON results produced by all 4 test suites (Web, Android, Security, Load),
 * prints a clean Markdown summary (written to $GITHUB_STEP_SUMMARY in CI),
 * and exports a CSV spreadsheet artifact (Florra_Master_Test_Report.csv).
 */
const fs = require('fs');
const path = require('path');

const ARTIFACTS_DIR = path.join(__dirname, '..', 'test-artifacts');
const OUT_DIR = path.join(ARTIFACTS_DIR, 'master');
fs.mkdirSync(OUT_DIR, { recursive: true });

function findResultsJson(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findResultsJson(full);
      if (found) return found;
    } else if (entry.name === 'results.json') {
      return full;
    }
  }
  return null;
}

function readJsonSafe(dirOrFile) {
  try {
    const target = fs.existsSync(dirOrFile) && fs.statSync(dirOrFile).isDirectory()
      ? findResultsJson(dirOrFile)
      : dirOrFile;
    if (!target || !fs.existsSync(target)) return null;
    return JSON.parse(fs.readFileSync(target, 'utf8'));
  } catch {
    return null;
  }
}

function summarizeSuite(name, data, kind) {
  if (!data) {
    return { name, total: 0, executed: 0, passed: 0, failed: 0, blocked: 0, notExecuted: 0, note: 'Report missing' };
  }
  if (kind === 'e2e') {
    const total = Number(data.total || 0);
    const passed = Number(data.passed || 0);
    const failed = Number(data.failed || 0);
    return { name, total, executed: passed + failed, passed, failed, blocked: 0, notExecuted: Math.max(0, total - (passed + failed)) };
  }
  if (kind === 'security') {
    const findings = Array.isArray(data.staticFindings) ? data.staticFindings : [];
    const highOrMed = findings.filter((f) => f.severity === 'high' || f.severity === 'medium').length;
    const total = Math.max(1, findings.length);
    const failed = highOrMed;
    const passed = Math.max(0, total - failed);
    return { name, total, executed: total, passed, failed, blocked: 0, notExecuted: 0 };
  }
  if (kind === 'load') {
    const reports = Array.isArray(data.reports) ? data.reports : [];
    const total = reports.length;
    const failed = reports.filter((r) => Number(r.errors || 0) > 0 || Number(r.timeouts || 0) > 0).length;
    const passed = Math.max(0, total - failed);
    return { name, total, executed: total, passed, failed, blocked: 0, notExecuted: 0 };
  }
  return { name, total: 0, executed: 0, passed: 0, failed: 0, blocked: 0, notExecuted: 0 };
}

function main() {
  const suites = [
    summarizeSuite(
      'Mobile Application Testing (Appium)',
      readJsonSafe(path.join(ARTIFACTS_DIR, 'android')),
      'e2e'
    ),
    summarizeSuite(
      'Website Testing (Selenium)',
      readJsonSafe(path.join(ARTIFACTS_DIR, 'web')),
      'e2e'
    ),
    summarizeSuite(
      'Security Testing',
      readJsonSafe(path.join(ARTIFACTS_DIR, 'security')),
      'security'
    ),
    summarizeSuite(
      'Load and Performance Testing',
      readJsonSafe(path.join(ARTIFACTS_DIR, 'load')),
      'load'
    )
  ];

  const totals = suites.reduce(
    (acc, s) => ({
      total: acc.total + s.total,
      executed: acc.executed + s.executed,
      passed: acc.passed + s.passed,
      failed: acc.failed + s.failed,
      blocked: acc.blocked + s.blocked,
      notExecuted: acc.notExecuted + s.notExecuted
    }),
    { total: 0, executed: 0, passed: 0, failed: 0, blocked: 0, notExecuted: 0 }
  );

  const passRate = totals.executed > 0 ? ((totals.passed / totals.executed) * 100).toFixed(1) : '0.0';

  const markdown = [
    '## Florra — Master Test Report',
    '',
    '| Metric | Value |',
    '| :--- | :--- |',
    `| Total Checks | ${totals.total} |`,
    `| Executed | ${totals.executed} |`,
    `| Passed | ${totals.passed} |`,
    `| Failed | ${totals.failed} |`,
    `| Blocked | ${totals.blocked} |`,
    `| Not Executed | ${totals.notExecuted} |`,
    `| Pass Rate | ${passRate}% |`,
    '',
    '### Suite Breakdown',
    '',
    '| Suite | Total | Executed | Passed | Failed | Blocked | Not Executed |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    ...suites.map(
      (s) => `| ${s.name} | ${s.total} | ${s.executed} | ${s.passed} | ${s.failed} | ${s.blocked} | ${s.notExecuted} |`
    ),
    '',
    '_Generated automatically from actual CI run results._',
    ''
  ].join('\n');

  const mdPath = path.join(OUT_DIR, 'SUMMARY.md');
  fs.writeFileSync(mdPath, markdown, 'utf8');

  const csvLines = [
    'Suite,Total,Executed,Passed,Failed,Blocked,Not Executed',
    ...suites.map((s) => `"${s.name}",${s.total},${s.executed},${s.passed},${s.failed},${s.blocked},${s.notExecuted}`),
    `"TOTAL",${totals.total},${totals.executed},${totals.passed},${totals.failed},${totals.blocked},${totals.notExecuted}`
  ];
  const csvPath = path.join(OUT_DIR, 'Florra_Master_Test_Report.csv');
  fs.writeFileSync(csvPath, csvLines.join('\n') + '\n', 'utf8');

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + '\n', 'utf8');
  }

  console.log(markdown);
  console.log('Saved CSV report to:', csvPath);
}

main();
