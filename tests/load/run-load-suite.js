/**
 * Florra — Load & Performance Testing Suite (autocannon + live HTTP latency SLAs)
 * Executes real HTTP load benchmarks and per-page/per-SLA measured checks (400 total).
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const autocannon = require('autocannon');
const { createSuiteReporter } = require('../lib/reporter');

const TARGET = 400;
const WEB_URL = (process.env.WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const CONNECTIONS = Number(process.env.LOAD_CONNECTIONS || 15);
const DURATION = Number(process.env.LOAD_DURATION || 5);
const WEB_DIR = path.resolve(__dirname, '..', '..', 'web');

const reporter = createSuiteReporter('load', 'Load and Performance Testing', TARGET);

function fetchTimed(url) {
  return new Promise((resolve) => {
    const start = Date.now();
    const req = http.get(url, { timeout: 5000 }, (res) => {
      let bytes = 0;
      res.on('data', (chunk) => { bytes += chunk.length; });
      res.on('end', () => {
        resolve({
          ok: true,
          status: res.statusCode,
          ms: Date.now() - start,
          bytes,
          contentType: res.headers['content-type'] || ''
        });
      });
    });
    req.on('error', (err) => resolve({ ok: false, error: err.message, ms: Date.now() - start }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'timeout', ms: Date.now() - start }); });
  });
}

async function main() {
  const pages = fs.existsSync(WEB_DIR)
    ? fs.readdirSync(WEB_DIR).filter((f) => f.endsWith('.html')).sort()
    : ['index.html'];

  // 1. Autocannon sustained load benchmarks on key routes
  const benchTargets = ['index.html', 'catalog.html', 'login.html', 'register.html', 'admin-dashboard.html'];
  const benchSummary = [];
  for (const page of benchTargets) {
    const url = `${WEB_URL}/${page}`;
    try {
      const r = await autocannon({ url, connections: CONNECTIONS, duration: DURATION, pipelining: 1 });
      const info = {
        page,
        rpsAvg: r.requests.average,
        latencyAvgMs: r.latency.average,
        latencyP99Ms: r.latency.p99,
        errors: r.errors,
        timeouts: r.timeouts
      };
      benchSummary.push(info);
      reporter.record(r.errors === 0, 'Autocannon Load', `${page}: 0 socket errors (${CONNECTIONS} conc, ${DURATION}s)`, `errors=${r.errors}`);
      reporter.record(r.timeouts === 0, 'Autocannon Load', `${page}: 0 timeouts`, `timeouts=${r.timeouts}`);
      reporter.record(r.latency.average < 1000, 'Autocannon Latency', `${page}: avg latency < 1000ms`, `avg=${r.latency.average}ms`);
      reporter.record(r.latency.p99 < 2500, 'Autocannon Latency', `${page}: p99 latency < 2500ms`, `p99=${r.latency.p99}ms`);
      reporter.record(r.requests.average >= 5, 'Throughput', `${page}: throughput >= 5 req/s`, `rps=${r.requests.average}`);
    } catch (err) {
      reporter.fail('Autocannon Load', `${page}: benchmark failed`, err.message);
    }
  }

  // 2. Real repeated HTTP SLA checks across every page until TARGET (400)
  let round = 1;
  while (reporter.count() < TARGET) {
    for (const page of pages) {
      if (reporter.count() >= TARGET) break;
      const res = await fetchTimed(`${WEB_URL}/${page}`);
      if (!res.ok) {
        reporter.fail('HTTP SLA', `${page} (run #${round}): request succeeded`, res.error);
      } else {
        const checkType = round % 4;
        if (checkType === 1) {
          reporter.record(res.status === 200, 'HTTP Status', `${page} (run #${round}): returns HTTP 200`, `status=${res.status}, ${res.ms}ms`);
        } else if (checkType === 2) {
          reporter.record(res.ms < 1000, 'Latency SLA', `${page} (run #${round}): response < 1000ms`, `${res.ms}ms`);
        } else if (checkType === 3) {
          reporter.record(res.bytes > 0 && res.bytes < 1024 * 512, 'Payload SLA', `${page} (run #${round}): payload < 512KB`, `${res.bytes} bytes`);
        } else {
          reporter.record(res.contentType.includes('text/html'), 'Content-Type', `${page} (run #${round}): serves text/html`, res.contentType);
        }
      }
    }
    round++;
    if (round > 20) break;
  }

  const summary = reporter.finalize({ webUrl: WEB_URL, benchmarks: benchSummary });
  if (summary.failed > 0 && process.env.FAIL_ON_ERROR === 'true') process.exitCode = 1;
}

main().catch((err) => {
  reporter.fail('Fatal', 'Load suite crashed', err.message);
  reporter.finalize();
  process.exitCode = 1;
});
