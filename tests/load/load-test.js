/**
 * Florra Load Test (autocannon)
 * Runs HTTP throughput & latency benchmarks against the web frontend and optional API URL.
 *
 * Environment variables:
 *   WEB_URL=http://127.0.0.1:3000
 *   API_URL=http://127.0.0.1:8001   (optional; skipped if unreachable)
 *   LOAD_CONNECTIONS=20
 *   LOAD_DURATION=10
 */
const fs = require('fs');
const path = require('path');
const autocannon = require('autocannon');

const REPORT_DIR = path.join(__dirname, '..', 'test-artifacts', 'load');
fs.mkdirSync(REPORT_DIR, { recursive: true });

const WEB_URL = (process.env.WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const CONNECTIONS = Number(process.env.LOAD_CONNECTIONS || 20);
const DURATION = Number(process.env.LOAD_DURATION || 10);

async function runTarget(name, url) {
  console.log(`Running load test: ${name} (${url}) — ${CONNECTIONS} connections, ${DURATION}s`);
  const result = await autocannon({
    url,
    connections: CONNECTIONS,
    duration: DURATION,
    pipelining: 1
  });
  return {
    name,
    url,
    requestsTotal: result.requests.total,
    requestsPerSecAvg: result.requests.average,
    latencyAvgMs: result.latency.average,
    latencyP99Ms: result.latency.p99,
    errors: result.errors,
    timeouts: result.timeouts,
    non2xx: result.non2xx
  };
}

async function main() {
  const reports = [];
  reports.push(await runTarget('Web Home', `${WEB_URL}/index.html`));
  reports.push(await runTarget('Web Catalog', `${WEB_URL}/catalog.html`));

  if (process.env.API_URL) {
    const apiBase = process.env.API_URL.replace(/\/$/, '');
    reports.push(await runTarget('Django Products API', `${apiBase}/api/products/`));
  }

  const outPath = path.join(REPORT_DIR, 'results.json');
  fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), reports }, null, 2));
  console.log('\nLoad Test Report saved to:', outPath);
  console.table(reports);
}

main().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
