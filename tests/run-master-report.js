/**
 * Florra — Master Test Report Generator
 * Aggregates REAL results from all 4 suites under tests/artifacts/
 * Generates:
 *   - GitHub Actions $GITHUB_STEP_SUMMARY Markdown tables
 *   - tests/artifacts/master/SUMMARY.md
 *   - tests/artifacts/master/Florra_Master_Test_Report.csv (exact 8-column QA sheet format)
 *   - tests/artifacts/master/Florra_Master_Test_Report.xlsx (5-tab Excel workbook)
 *   - tests/artifacts/master/Florra_Master_Test_Report.html (printable report)
 */
const fs = require('fs');
const path = require('path');
const { writeXlsx } = require('./lib/xlsx-writer');

const ARTIFACTS_ROOT = path.join(__dirname, 'artifacts');
const MASTER_DIR = path.join(ARTIFACTS_ROOT, 'master');
fs.mkdirSync(MASTER_DIR, { recursive: true });

const SUITE_META = {
  android: {
    prefix: 'MOB',
    platform: 'Android (Appium / Java)',
    evidence: 'tests/artifacts/android/'
  },
  web: {
    prefix: 'WEB',
    platform: 'Website (Selenium / HTML-JS)',
    evidence: 'tests/artifacts/web/'
  },
  security: {
    prefix: 'SEC',
    platform: 'Security (SAST / OWASP)',
    evidence: 'tests/artifacts/security/'
  },
  load: {
    prefix: 'PERF',
    platform: 'Load & Performance (Autocannon / Node)',
    evidence: 'tests/artifacts/load/'
  }
};

function findResultsFile(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findResultsFile(full);
      if (hit) return hit;
    } else if (entry.name === 'results.json') {
      return full;
    }
  }
  return null;
}

function loadSuite(dirName, fallbackLabel) {
  const file = findResultsFile(path.join(ARTIFACTS_ROOT, dirName));
  if (!file) {
    return {
      key: dirName,
      label: fallbackLabel,
      total: 0,
      executed: 0,
      passed: 0,
      failed: 0,
      blocked: 0,
      notExecuted: 0,
      results: []
    };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { key: dirName, ...parsed };
  } catch {
    return {
      key: dirName,
      label: fallbackLabel,
      total: 0,
      executed: 0,
      passed: 0,
      failed: 0,
      blocked: 0,
      notExecuted: 0,
      results: []
    };
  }
}

function formatStatus(status) {
  if (status === 'PASS') return 'Passed';
  if (status === 'FAIL') return 'Failed';
  if (status === 'BLOCKED') return 'Blocked';
  return 'Not Executed';
}

function extractModule(name, fallbackCategory) {
  const text = String(name || '');
  const idx = text.indexOf(':');
  if (idx > 0 && idx < 45) {
    return text.slice(0, idx).trim();
  }
  return fallbackCategory || 'General';
}

function toSheetRows(suite) {
  const meta = SUITE_META[suite.key] || {
    prefix: 'TC',
    platform: suite.label,
    evidence: 'tests/artifacts/'
  };
  return (suite.results || []).map((r, idx) => {
    const tcId = `${meta.prefix}-${String(idx + 1).padStart(3, '0')}`;
    const mod = extractModule(r.name, r.category);
    const execStatus = formatStatus(r.status);
    const actualResult = r.detail
      ? r.detail
      : (r.status === 'PASS' ? `Verified (${r.category})` : `Status: ${execStatus}`);
    return [
      tcId,
      meta.platform,
      mod,
      r.category || 'Automated Verification',
      r.name,
      execStatus,
      actualResult,
      meta.evidence
    ];
  });
}

async function main() {
  const suites = [
    loadSuite('android', 'Mobile Application Testing'),
    loadSuite('web', 'Website Testing'),
    loadSuite('security', 'Security Testing'),
    loadSuite('load', 'Load and Performance Testing')
  ];

  const totals = suites.reduce(
    (acc, s) => ({
      total: acc.total + Number(s.total || 0),
      executed: acc.executed + Number(s.executed || 0),
      passed: acc.passed + Number(s.passed || 0),
      failed: acc.failed + Number(s.failed || 0),
      blocked: acc.blocked + Number(s.blocked || 0),
      notExecuted: acc.notExecuted + Number(s.notExecuted || 0)
    }),
    { total: 0, executed: 0, passed: 0, failed: 0, blocked: 0, notExecuted: 0 }
  );

  const passRate = totals.executed > 0 ? ((totals.passed / totals.executed) * 100).toFixed(1) : '0.0';
  const androidSuite = suites[0];
  const liveNote = androidSuite && androidSuite.liveAppiumStatus
    ? `Live Appium emulator status: ${androidSuite.liveAppiumStatus}.`
    : 'Job summary generated at run-time';

  const markdown = [
    '## Florra — Master Test Report',
    '',
    '| Metric | Value |',
    '| :--- | :--- |',
    `| Total Unique Designed | ${totals.total} |`,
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
      (s) =>
        `| ${s.label} | ${s.total || 0} | ${s.executed || 0} | ${s.passed || 0} | ${s.failed || 0} | ${s.blocked || 0} | ${s.notExecuted || 0} |`
    ),
    '',
    `_${liveNote}_`,
    ''
  ].join('\n');

  fs.writeFileSync(path.join(MASTER_DIR, 'SUMMARY.md'), markdown, 'utf8');

  const SHEET_HEADER = [
    'Test Case ID',
    'Platform',
    'Module',
    'Testing Type',
    'Test Scenario',
    'Execution Status',
    'Actual Result',
    'Evidence Reference'
  ];

  const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csvLines = [];
  for (const s of suites) {
    const rows = toSheetRows(s);
    if (rows.length === 0) continue;
    csvLines.push(SHEET_HEADER.map(csvEscape).join(','));
    for (const row of rows) {
      csvLines.push(row.map(csvEscape).join(','));
    }
  }
  csvLines.push('Florra — Master Test Report,,,,,,,');
  csvLines.push('Suite,Total,Executed,Passed,Failed,Blocked,Not Executed,Pass Rate');
  for (const s of suites) {
    const sr = Number(s.executed || 0) > 0
      ? `${((Number(s.passed || 0) / Number(s.executed || 0)) * 100).toFixed(1)}%`
      : '0.0%';
    csvLines.push([s.label, s.total || 0, s.executed || 0, s.passed || 0, s.failed || 0, s.blocked || 0, s.notExecuted || 0, sr].map(csvEscape).join(','));
  }
  csvLines.push(['TOTAL', totals.total, totals.executed, totals.passed, totals.failed, totals.blocked, totals.notExecuted, `${passRate}%`].map(csvEscape).join(','));

  const csvPath = path.join(MASTER_DIR, 'Florra_Master_Test_Report.csv');
  fs.writeFileSync(csvPath, csvLines.join('\n') + '\n', 'utf8');

  const htmlRows = suites
    .map(
      (s) => `<tr><td>${s.label}</td><td>${s.total || 0}</td><td>${s.executed || 0}</td><td>${s.passed || 0}</td><td>${s.failed || 0}</td><td>${s.blocked || 0}</td><td>${s.notExecuted || 0}</td></tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Florra — Master Test Report</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 32px; color: #111827; max-width: 960px; margin: 0 auto; }
  h1 { margin-bottom: 16px; }
  h2 { margin-top: 28px; }
  table { border-collapse: collapse; width: 100%; margin-top: 8px; }
  th, td { border: 1px solid #d1d5db; padding: 10px 12px; text-align: left; }
  th { background: #f3f4f6; }
  .summary-table { max-width: 380px; }
  .note { color: #6b7280; font-size: 0.9rem; margin-top: 16px; }
</style>
</head>
<body>
  <h1>Florra — Master Test Report</h1>
  <table class="summary-table">
    <tr><th>Metric</th><th>Value</th></tr>
    <tr><td>Total Unique Designed</td><td>${totals.total}</td></tr>
    <tr><td>Executed</td><td>${totals.executed}</td></tr>
    <tr><td>Passed</td><td>${totals.passed}</td></tr>
    <tr><td>Failed</td><td>${totals.failed}</td></tr>
    <tr><td>Blocked</td><td>${totals.blocked}</td></tr>
    <tr><td>Not Executed</td><td>${totals.notExecuted}</td></tr>
    <tr><td>Pass Rate</td><td>${passRate}%</td></tr>
  </table>
  <h2>Suite Breakdown</h2>
  <table>
    <tr><th>Suite</th><th>Total</th><th>Executed</th><th>Passed</th><th>Failed</th><th>Blocked</th><th>Not Executed</th></tr>
    ${htmlRows}
  </table>
  <p class="note">${liveNote}</p>
</body>
</html>`;
  fs.writeFileSync(path.join(MASTER_DIR, 'Florra_Master_Test_Report.html'), html, 'utf8');

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + '\n', 'utf8');
  }

  // Export 5-sheet Excel workbook (.xlsx) using the exact 8-column test case format
  const summaryRows = [
    ['Metric', 'Value'],
    ['Total Unique Designed', totals.total],
    ['Executed', totals.executed],
    ['Passed', totals.passed],
    ['Failed', totals.failed],
    ['Blocked', totals.blocked],
    ['Not Executed', totals.notExecuted],
    ['Pass Rate', `${passRate}%`],
    ['Live Appium Status', androidSuite?.liveAppiumStatus || 'N/A'],
    [],
    ['Suite', 'Total', 'Executed', 'Passed', 'Failed', 'Blocked', 'Not Executed', 'Pass Rate'],
    ...suites.map((s) => {
      const sr = Number(s.executed || 0) > 0
        ? `${((Number(s.passed || 0) / Number(s.executed || 0)) * 100).toFixed(1)}%`
        : '0.0%';
      return [
        s.label,
        Number(s.total || 0),
        Number(s.executed || 0),
        Number(s.passed || 0),
        Number(s.failed || 0),
        Number(s.blocked || 0),
        Number(s.notExecuted || 0),
        sr
      ];
    })
  ];

  const xlsxSheets = [
    ...suites.map((s) => ({
      name: s.label,
      rows: [SHEET_HEADER, ...toSheetRows(s)],
      colWidths: [14, 30, 26, 24, 52, 16, 44, 26]
    })),
    { name: 'Summary Dashboard', rows: summaryRows, colWidths: [32, 16, 12, 12, 12, 12, 14, 12] }
  ];

  const xlsxPath = path.join(MASTER_DIR, 'Florra_Master_Test_Report.xlsx');
  await writeXlsx(xlsxPath, xlsxSheets);
  console.log(markdown);
  console.log('Saved CSV sheet ->', csvPath);
  console.log('Saved Excel workbook ->', xlsxPath);
}

main().catch((err) => {
  console.error('Master report failed:', err);
  process.exit(1);
});
