import { describe, expect, it } from 'vitest';
import { isCrossSiteForm } from '../../src/lib/origin.ts';

const SITE = 'https://www.letsgatherbiblestudy.com';

function form(origin: string | null, { method = 'POST', type = 'application/x-www-form-urlencoded', host = 'www.letsgatherbiblestudy.com' } = {}) {
  const headers = new Headers({ 'content-type': type, host });
  if (origin) headers.set('origin', origin);
  // Behind HCode the app sees its own address as http://, which must not matter.
  return new Request('http://www.letsgatherbiblestudy.com/admin/login', { method, headers, body: method === 'GET' ? undefined : 'a=1' });
}

describe('cross-site form check', () => {
  it('accepts forms posted from the site itself', () => {
    expect(isCrossSiteForm(form(SITE), SITE)).toBe(false);
    expect(isCrossSiteForm(form(SITE, { type: 'multipart/form-data; boundary=x' }), SITE)).toBe(false);
    // The same host the form was sent to, such as a local copy of the site.
    expect(isCrossSiteForm(form('http://127.0.0.1:4322', { host: '127.0.0.1:4322' }), undefined)).toBe(false);
    // The public address even when the proxy changes the Host header.
    expect(isCrossSiteForm(form(SITE, { host: 'app-internal:4321' }), SITE)).toBe(false);
  });

  it('refuses forms posted from other sites, or without an origin', () => {
    expect(isCrossSiteForm(form('https://evil.example'), SITE)).toBe(true);
    expect(isCrossSiteForm(form('https://www.letsgatherbiblestudy.com.evil.example'), SITE)).toBe(true);
    expect(isCrossSiteForm(form('https://letsgatherbiblestudy.com'), SITE)).toBe(true);
    expect(isCrossSiteForm(form('null'), SITE)).toBe(true);
    expect(isCrossSiteForm(form(null), SITE)).toBe(true);
    expect(isCrossSiteForm(form('https://evil.example', { type: 'TEXT/PLAIN' }), SITE)).toBe(true);
    expect(isCrossSiteForm(form('https://evil.example', { host: '' }), undefined)).toBe(true);
  });

  it('leaves reading pages and non-form requests alone', () => {
    expect(isCrossSiteForm(form('https://evil.example', { method: 'GET' }), SITE)).toBe(false);
    expect(isCrossSiteForm(form('https://evil.example', { type: 'application/json' }), SITE)).toBe(false);
  });
});
