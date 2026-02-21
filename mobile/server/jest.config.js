export default {
  preset: null,
  testEnvironment: 'node',
  transform: {},
  testMatch: [
    '<rootDir>/test/**/*.test.js'
  ],
  collectCoverageFrom: [
    'services/**/*.js',
    'routes/**/*.js',
    '*.js',
    '!test/**',
    '!coverage/**',
    '!node_modules/**'
  ],
  setupFilesAfterEnv: ['<rootDir>/test/setup.js'],
  testTimeout: 120000,
  moduleFileExtensions: ['js', 'json', 'node'],
  testEnvironmentOptions: {
    node: {
      experimental: {
        vm: true
      }
    }
  }
};