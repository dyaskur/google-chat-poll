module.exports = {
  transform: {
    '^.+\\.ts?$': 'babel-jest',
  },
  clearMocks: true,
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/__mocks__/**',
    '!src/helpers/interfaces.ts',
  ],
};
