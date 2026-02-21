// k6 configuration for MemryBox API load testing

export const BASE_URL = __ENV.API_URL || 'https://api.memrybox.co/api';
export const TEST_USER_ADDRESS = __ENV.TEST_USER_ADDRESS || 'load-test-user-001';

// Performance thresholds
export const thresholds = {
  // 95th percentile response time < 2s
  http_req_duration: ['p(95)<2000'],
  // Error rate < 5%
  http_req_failed: ['rate<0.05'],
  // 99% of requests complete < 5s
  'http_req_duration{scenario:default}': ['p(99)<5000'],
};

// Test scenarios
export const scenarios = {
  // Smoke test: minimal load to verify system works
  smoke: {
    executor: 'constant-vus',
    vus: 1,
    duration: '30s',
  },
  // Load test: normal expected traffic
  load: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '2m', target: 10 }, // Ramp up to 10 users
      { duration: '5m', target: 10 }, // Hold at 10 users
      { duration: '2m', target: 0 },  // Ramp down
    ],
  },
  // Stress test: find the breaking point
  stress: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '2m', target: 20 },  // Ramp to 20
      { duration: '5m', target: 50 },  // Push to 50
      { duration: '2m', target: 100 }, // Push to 100
      { duration: '5m', target: 100 }, // Hold at 100
      { duration: '5m', target: 0 },   // Ramp down
    ],
  },
};

// Helper to create auth headers
export function getAuthHeaders(token) {
  return {
    'Content-Type': 'application/json',
    'X-User-Address': TEST_USER_ADDRESS,
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
  };
}
