/**
 * k6 Health Check Test
 *
 * Smoke test to verify the API is responsive and healthy.
 * Run with: k6 run tests/load/health.js
 *
 * Environment variables:
 *   API_URL - Base URL for API (default: https://api.memrybox.co/api)
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, thresholds } from './config.js';

export const options = {
  thresholds,
  scenarios: {
    default: {
      executor: 'constant-vus',
      vus: 5,
      duration: '1m',
    },
  },
};

export default function () {
  // Test health endpoint
  const healthRes = http.get(`${BASE_URL}/health`);

  check(healthRes, {
    'health status is 200': (r) => r.status === 200,
    'health response has status field': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.status !== undefined;
      } catch {
        return false;
      }
    },
    'database is healthy': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.checks?.database?.status === 'healthy';
      } catch {
        return false;
      }
    },
    'response time < 500ms': (r) => r.timings.duration < 500,
  });

  sleep(1);
}

export function handleSummary(data) {
  console.log('\n========== Health Check Summary ==========');
  console.log(`Total requests: ${data.metrics.http_reqs.values.count}`);
  console.log(`Avg response time: ${data.metrics.http_req_duration.values.avg.toFixed(2)}ms`);
  console.log(`95th percentile: ${data.metrics.http_req_duration.values['p(95)'].toFixed(2)}ms`);
  console.log(`Error rate: ${(data.metrics.http_req_failed.values.rate * 100).toFixed(2)}%`);
  console.log('==========================================\n');

  return {
    stdout: JSON.stringify(data.metrics, null, 2),
  };
}
