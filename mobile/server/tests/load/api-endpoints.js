/**
 * k6 API Endpoints Load Test
 *
 * Tests critical API endpoints under normal load.
 * Run with: k6 run tests/load/api-endpoints.js
 *
 * Environment variables:
 *   API_URL - Base URL for API (default: https://api.memrybox.co/api)
 *   TEST_USER_ADDRESS - Test user identifier
 */

import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { BASE_URL, thresholds, scenarios, getAuthHeaders } from './config.js';

export const options = {
  thresholds,
  scenarios: {
    load: scenarios.load,
  },
};

const headers = getAuthHeaders();

export default function () {
  // Group 1: Health Check (most critical)
  group('Health Check', () => {
    const res = http.get(`${BASE_URL}/health`);
    check(res, {
      'health returns 200': (r) => r.status === 200,
      'health response < 500ms': (r) => r.timings.duration < 500,
    });
  });

  // Group 2: User Data (authenticated endpoint)
  group('User Data', () => {
    const res = http.get(`${BASE_URL}/mobile/user-data`, { headers });
    check(res, {
      'user-data returns expected status': (r) => [200, 401, 404].includes(r.status),
      'user-data response < 1s': (r) => r.timings.duration < 1000,
    });
  });

  // Group 3: Shared MemryBoxes
  group('Shared MemryBoxes', () => {
    const res = http.get(`${BASE_URL}/mobile/shared-with-me`, { headers });
    check(res, {
      'shared-with-me returns expected status': (r) => [200, 401].includes(r.status),
      'shared-with-me response < 1s': (r) => r.timings.duration < 1000,
    });
  });

  // Group 4: Object Detection Endpoint (OPTIONS - check availability)
  group('Object Detection Availability', () => {
    const res = http.options(`${BASE_URL}/object/detect`);
    check(res, {
      'detect endpoint exists': (r) => r.status !== 404,
    });
  });

  // Simulate think time between requests
  sleep(Math.random() * 2 + 0.5);
}

export function handleSummary(data) {
  const summary = {
    timestamp: new Date().toISOString(),
    totalRequests: data.metrics.http_reqs.values.count,
    avgResponseTime: data.metrics.http_req_duration.values.avg,
    p95ResponseTime: data.metrics.http_req_duration.values['p(95)'],
    p99ResponseTime: data.metrics.http_req_duration.values['p(99)'],
    errorRate: data.metrics.http_req_failed.values.rate,
    thresholdsPassed: !data.root_group.checks.some(c => c.fails > 0),
  };

  console.log('\n========== Load Test Summary ==========');
  console.log(`Timestamp: ${summary.timestamp}`);
  console.log(`Total requests: ${summary.totalRequests}`);
  console.log(`Avg response time: ${summary.avgResponseTime.toFixed(2)}ms`);
  console.log(`95th percentile: ${summary.p95ResponseTime.toFixed(2)}ms`);
  console.log(`99th percentile: ${summary.p99ResponseTime.toFixed(2)}ms`);
  console.log(`Error rate: ${(summary.errorRate * 100).toFixed(2)}%`);
  console.log(`All thresholds passed: ${summary.thresholdsPassed}`);
  console.log('=========================================\n');

  return {
    'load-test-results.json': JSON.stringify(summary, null, 2),
  };
}
