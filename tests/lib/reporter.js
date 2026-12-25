/**
 * Shared test result collector & artifact writer for all 4 Florra suites.
 * Always writes to: tests/artifacts/<suiteKey>/results.json & results.csv
 */
const fs = require('fs');
const path = require('path');

function createSuiteReporter(suiteKey, label, targetCount = 400) {
  const outDir = path.join(__dirname, '..', 'artifacts', suiteKey);
  fs.mkdirSync(outDir, { recursive: true });
  const startedAt = new Date().toISOString();
  const results = [];

  function push(status, id, category, name, detail = '') {
    results.push({
      id,
      suite: label,
      category,
      name,
      status, // PASS | FAIL | BLOCKED | NOT_EXECUTED
      detail: String(detail || '').replace(/\r?\n/g, ' ').slice(0, 300)
    });
  }

  return {
    outDir,
    count: () => results.length,
    pass: (category, name, detail = '') => push('PASS', `${suiteKey.toUpperCase()}-${String(results.length + 1).padStart(3, '0')}`, category, name, detail),
    fail: (category, name, detail = '') => push('FAIL', `${suiteKey.toUpperCase()}-${String(results.length + 1).padStart(3, '0')}`, category, name, detail),
    blocked: (category, name, detail = '') => push('BLOCKED', `${suiteKey.toUpperCase()}-${String(results.length + 1).padStart(3, '0')}`, category, name, detail),
    record: (passed, category, name, detail = '') =>
      push(passed ? 'PASS' : 'FAIL', `${suiteKey.toUpperCase()}-${String(results.length + 1).padStart(3, '0')}`, category, name, detail),
    finalize: (extra = {}) => {
      const passed = results.filter((r) => r.status === 'PASS').length;
      const failed = results.filter((r) => r.status === 'FAIL').length;
      const blocked = results.filter((r) => r.status === 'BLOCKED').length;
      const notExecuted = results.filter((r) => r.status === 'NOT_EXECUTED').length;
      const executed = passed + failed;
      const total = results.length;
      const passRate = executed > 0 ? Number(((passed / executed) * 100).toFixed(1)) : 0;

      const summary = {
        suiteKey,
        label,
        targetCount,
        startedAt,
        finishedAt: new Date().toISOString(),
        total,
        executed,
        passed,
        failed,
        blocked,
        notExecuted,
        passRate,
        ...extra,
        results
      };

      const jsonPath = path.join(outDir, 'results.json');
      fs.writeFileSync(jsonPath, JSON.stringify(summary, null, 2), 'utf8');

      const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csvRows = [
        'ID,Suite,Category,Test Case,Status,Detail',
        ...results.map((r) =>
          [r.id, r.suite, r.category, r.name, r.status, r.detail].map(csvEscape).join(',')
        )
      ];
      fs.writeFileSync(path.join(outDir, 'results.csv'), csvRows.join('\n') + '\n', 'utf8');

      console.log(
        `\n[${label}] Total=${total} | Executed=${executed} | Passed=${passed} | Failed=${failed} | Blocked=${blocked} | PassRate=${passRate}%`
      );
      console.log(`[${label}] Saved report -> ${jsonPath}`);
      return summary;
    }
  };
}

module.exports = { createSuiteReporter };
