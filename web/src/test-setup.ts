import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom loads no pictures, so it has no decode() either: here a loaded picture is ready at once.
HTMLImageElement.prototype.decode = () => Promise.resolve();

// A test's browser says nothing about what it is like to hold (`theme/testMedia.ts` says what a test
// wants it to say), so the page's words are a phone's, as it is designed for one. vitest's jsdom can
// otherwise answer as a computer does.
Reflect.deleteProperty(window, 'matchMedia');

afterEach(() => {
  cleanup();
  window.location.hash = '';
});
