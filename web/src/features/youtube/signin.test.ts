import { describe, expect, it } from 'vitest';
import { signInFrom } from './signin';

const at = (address: string) => signInFrom(new URL(address));

describe('can Google sign-in start from this address', () => {
  it.each([
    ['http://localhost:8377/', 'http://localhost:8377/oauth/callback'],
    ['http://localhost/next/#/youtube', 'http://localhost/oauth/callback'],
    ['https://127.0.0.1:8443/', 'https://127.0.0.1:8443/oauth/callback'],
    ['https://radio.example.com/', 'https://radio.example.com/oauth/callback'],
  ])('yes from %s', (address, redirectUri) => {
    expect(at(address)).toMatchObject({ canStart: true, redirectUri });
  });

  it.each([
    'http://onair.local/',
    'https://onair.local/',
    'http://192.168.1.20:8377/',
    'https://192.168.1.20/',
    'http://camps-mac:8377/',
    'http://[::1]:8377/',
    'https://[fe80::1]/',
    'http://radio.example.com/',
  ])('no from %s: open on the Mac', (address) => {
    expect(at(address)).toEqual({
      canStart: false,
      redirectUri: 'http://localhost:8377/oauth/callback',
      macAddress: 'http://localhost:8377/youtube/setup',
    });
  });
});
