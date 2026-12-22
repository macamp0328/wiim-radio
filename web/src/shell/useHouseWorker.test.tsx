import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnAirSample } from '../api';
import { useHouseWorker } from './useHouseWorker';

function Page() {
  useHouseWorker();
  return null;
}

const register = vi.fn(() => Promise.resolve());

function open(set: 'house' | 'hosted', secure = true) {
  Object.defineProperty(window, 'isSecureContext', { value: secure, configurable: true });
  render(
    <OnAirSample set={set}>
      <Page />
    </OnAirSample>,
  );
}

describe('the offline page of the Mac (/sw.js)', () => {
  beforeEach(() => {
    register.mockClear();
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'serviceWorker');
    Reflect.deleteProperty(window, 'isSecureContext');
  });

  it('is asked for in the house, on a secure page', () => {
    open('house');
    expect(register).toHaveBeenCalledExactlyOnceWith('/sw.js');
  });

  it('is not asked for on a hosted site, which has none', () => {
    open('hosted');
    expect(register).not.toHaveBeenCalled();
  });

  it('is not asked for over plain http, where a browser allows none', () => {
    open('house', false);
    expect(register).not.toHaveBeenCalled();
  });

  it('does without it where the browser refuses', () => {
    register.mockImplementationOnce(() => Promise.reject(new Error('refused')));
    expect(() => open('house')).not.toThrow();
  });
});
