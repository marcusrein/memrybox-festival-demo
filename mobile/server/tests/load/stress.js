/**
 * k6 Stress Test
 *
 * Pushes the API beyond normal load to find breaking points.
 * Run with: k6 run tests/load/stress.js
 *
 * WARNING: This test generates significant load. Only run against
 * staging environments or with proper monitoring in place.
 *
 * Environment variables:
 *   API_URL - Base URL for API (default: https://api.memrybox.co/api)
 *   TEST_USER_ADDRESS - Test user identifier
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { BASE_URL, scenarios, getAuthHeaders } from './config.js';

// Custom metrics for stress testing
const errorRate = new Rate('error_rate');
const healthCheckDuration = new Trend('health_check_duration');
const apiCalls = new Counter('api_calls');

export const options = {
  scenarios: {
    stress: scenarios.stress,
  },
  thresholds: {
    error_rate: ['rate<0.1'], // Allow up to 10% errors under stress
    health_check_duration: ['p(95)<3000'], // Allow longer times under stress
  },
};

const headers = getAuthHeaders();

export default function () {
  // Health check - most critical endpoint
  const healthRes = http.get(`${BASE_URL}/health`);
  healthCheckDuration.add(healthRes.timings.duration);
  apiCalls.add(1);

  const healthOk = check(healthRes, {
    'health returns 2xx': (r) => r.status >= 200 && r.status < 300,
  });
  errorRate.add(!healthOk);

  // User data endpoint - simulates authenticated request
  const userRes = http.get(`${BASE_URL}/mobile/user-data`, { headers });
  apiCalls.add(1);

  const userOk = check(userRes, {
    'user-data returns expected status': (r) => [200, 401, 429].includes(r.status),
  });
  errorRate.add(!userOk);

  // Shared boxes - another common endpoint
  const sharedRes = http.get(`${BASE_URL}/mobile/shared-with-me`, { headers });
  apiCalls.add(1);

  const sharedOk = check(sharedRes, {
    'shared-with-me returns expected status': (r) => [200, 401, 429].includes(r.status),
  });
  errorRate.add(!sharedOk);

  // Rate limit detection
  if (userRes.status === 429 || sharedRes.status === 429) {
    console.log(`Rate limited at VU ${__VU}, iteration ${__ITER}`);
  }

  // Variable sleep to simulate real user behavior
  sleep(Math.random() * 2 + 0.5);
}

export function handleSummary(data) {
  const summary = {
    timestamp: new Date().toISOString(),
    testType: 'stress',
    totalRequests: data.metrics.api_calls?.values?.count || 0,
    avgHealthCheckTime: data.metrics.health_check_duration?.values?.avg || 0,
    p95HealthCheckTime: data.metrics.health_check_duration?.values?.['p(95)'] || 0,
    maxHealthCheckTime: data.metrics.health_check_duration?.values?.max || 0,
    errorRate: data.metrics.error_rate?.values?.rate || 0,
    http: {
      avgDuration: data.metrics.http_req_duration?.values?.avg || 0,
      p95Duration: data.metrics.http_req_duration?.values?.['p(95)'] || 0,
      p99Duration: data.metrics.http_req_duration?.values?.['p(99)'] || 0,
      maxDuration: data.metrics.http_req_duration?.values?.max || 0,
    },
  };

  console.log('\n========== Stress Test Summary ==========');
  console.log(`Timestamp: ${summary.timestamp}`);
  console.log(`Total API calls: ${summary.totalRequests}`);
  console.log(`\nHealth Check Performance:`);
  console.log(`  Avg: ${summary.avgHealthCheckTime.toFixed(2)}ms`);
  console.log(`  P95: ${summary.p95HealthCheckTime.toFixed(2)}ms`);
  console.log(`  Max: ${summary.maxHealthCheckTime.toFixed(2)}ms`);
  console.log(`\nOverall HTTP Performance:`);
  console.log(`  Avg: ${summary.http.avgDuration.toFixed(2)}ms`);
  console.log(`  P95: ${summary.http.p95Duration.toFixed(2)}ms`);
  console.log(`  P99: ${summary.http.p99Duration.toFixed(2)}ms`);
  console.log(`  Max: ${summary.http.maxDuration.toFixed(2)}ms`);
  console.log(`\nError rate: ${(summary.errorRate * 100).toFixed(2)}%`);
  console.log('==========================================\n');

  return {
    'stress-test-results.json': JSON.stringify(summary, null, 2),
    stdout: textSummary(data, { indent: '  ' }),
  };
}

// Simple text summary helper
function textSummary(data) {
  return `
Stress Test Complete
====================
Requests: ${data.metrics.http_reqs?.values?.count || 0}
Errors: ${((data.metrics.error_rate?.values?.rate || 0) * 100).toFixed(2)}%
Avg Duration: ${(data.metrics.http_req_duration?.values?.avg || 0).toFixed(2)}ms
`;
}
