// Test setup and global configuration
import { jest } from '@jest/globals';

// Set test timeout for integration tests
jest.setTimeout(120000); // 2 minutes for blockchain operations

// Global test configuration
global.TEST_CONFIG = {
  server: {
    url: process.env.SERVER_URL || 'http://localhost:3003',
    contractAddress: process.env.CONTRACT_ADDRESS || '0x2279B7A0a67DB372996a5FaB50D91eAA73d2eBe6'
  },
  timeouts: {
    api: 10000,
    blockchain: 30000,
    storage: 60000,
    integration: 120000
  }
};

// Setup test environment
beforeAll(() => {
  console.log('🧪 Setting up integration test environment');
  console.log(`🌐 Server: ${global.TEST_CONFIG.server.url}`);
  console.log(`🔗 Contract: ${global.TEST_CONFIG.server.contractAddress}`);
});

afterAll(() => {
  console.log('🧹 Cleaning up test environment');
});