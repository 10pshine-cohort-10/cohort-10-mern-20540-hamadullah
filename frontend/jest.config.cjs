/**
 * Jest runs in Node. ts-jest converts our .ts/.tsx files to CommonJS, and CSS imports
 * are replaced by an empty module. Packages in node_modules are not converted:
 * ESM-only packages such as react-router are loaded by Node's own require(esm).
 * @type {import('jest').Config}
 */
module.exports = {
  testEnvironment: '<rootDir>/src/test/jsdom-environment.cjs',
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setup.ts'],
  // A test can wait for several things in turn, each up to 3 seconds (see src/test/setup.ts),
  // so Jest's own 5 second limit per test is raised to match.
  testTimeout: 20_000,
  moduleNameMapper: {
    '\\.css$': '<rootDir>/src/test/style-stub.ts',
  },
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.jest.json', diagnostics: false }],
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/main.tsx',
    '!src/test/**',
    '!src/**/*.test.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.types.ts',
  ],
  coverageReporters: ['text', 'lcov'],
  coverageDirectory: 'coverage',
};
