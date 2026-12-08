import '@testing-library/jest-dom/vitest';

Object.defineProperty(window, 'innerWidth', {
  writable: true,
  configurable: true,
  value: 1440,
});

