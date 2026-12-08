import { describe, expect, it } from 'vitest';
import { readServerEnv } from './env';

describe('readServerEnv', () => {
  it('defaults BACKEND_URL to the local API so builds need no env file', () => {
    expect(readServerEnv({})).toEqual({
      BACKEND_URL: 'http://localhost:3000',
      SITE_URL: 'http://localhost:3001',
    });
    expect(readServerEnv({ BACKEND_URL: '' }).BACKEND_URL).toBe(
      'http://localhost:3000',
    );
  });

  it('strips trailing slashes', () => {
    expect(
      readServerEnv({ BACKEND_URL: 'https://api.example.com//' }).BACKEND_URL,
    ).toBe('https://api.example.com');
  });

  it('rejects a malformed or non-http URL', () => {
    expect(() => readServerEnv({ BACKEND_URL: 'localhost:3000' })).toThrow();
    expect(() => readServerEnv({ BACKEND_URL: 'ftp://example.com' })).toThrow();
  });

  it('defaults SITE_URL to the local app and strips trailing slashes', () => {
    expect(readServerEnv({ SITE_URL: '' }).SITE_URL).toBe(
      'http://localhost:3001',
    );
    expect(
      readServerEnv({ SITE_URL: 'https://travel.example.com/' }).SITE_URL,
    ).toBe('https://travel.example.com');
  });

  it('rejects a malformed or non-http SITE_URL', () => {
    expect(() => readServerEnv({ SITE_URL: 'travel.example.com' })).toThrow();
    expect(() => readServerEnv({ SITE_URL: 'ftp://example.com' })).toThrow();
  });
});
