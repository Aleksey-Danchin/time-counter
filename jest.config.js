/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testPathIgnorePatterns: ['/node_modules/', '/.expo/'],
  moduleNameMapper: {
    '^\\$app/(.*)$': '<rootDir>/src/app/$1',
    '^\\$components/(.*)$': '<rootDir>/src/components/$1',
    '^\\$lib/(.*)$': '<rootDir>/src/lib/$1',
    '^\\$db/(.*)$': '<rootDir>/src/db/$1',
    '^\\$store/(.*)$': '<rootDir>/src/store/$1',
  },
};
