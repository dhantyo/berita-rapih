import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchHtml, isChallenge } from '../tools/lib/dom.ts';

const res = (status: number, headers: Record<string, string> = {}) => ({ status, headers: new Headers(headers) });

describe('a bot check instead of the page', () => {
  it('is recognised', () => {
    expect(isChallenge(res(202, { 'x-amzn-waf-action': 'challenge' }), '')).toBe(true); // Tribun's AWS WAF
    expect(isChallenge(res(200, { 'cf-mitigated': 'challenge' }), '<html>Just a moment…</html>')).toBe(true);
    expect(isChallenge(res(200), '   ')).toBe(true);
    // The Sun since 2026-12-05: a JS device check answered with 200 and no telltale header.
    const sun = '<!DOCTYPE html><html><head><title>Verifying Device</title></head><body><div class="text">Verifying your device, please wait</div></body></html>';
    expect(isChallenge(res(200, { 'content-type': 'text/html' }), sun)).toBe(true);
  });
  it('a real page is not one', () => {
    expect(isChallenge(res(200, { 'content-type': 'text/html' }), '<html><body><p>Berita</p></body></html>')).toBe(false);
  });
});

describe('a server error', () => {
  const page = '<html><body><p>Berita</p></body></html>';
  const answers = (...statuses: number[]) => {
    const fetch = vi.fn();
    for (const status of statuses) fetch.mockResolvedValueOnce(new Response(status < 300 ? page : 'oops', { status }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('is asked once more, and a good second answer counts', async () => {
    const fetch = answers(502, 200);
    await expect(fetchHtml('https://example.com/a', 0)).resolves.toMatchObject({ html: page });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('that persists is reported, after one retry only', async () => {
    const fetch = answers(500, 500);
    await expect(fetchHtml('https://example.com/a', 0)).rejects.toThrow(/^HTTP 500 for /);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('a refusal is not retried', async () => {
    const fetch = answers(403);
    await expect(fetchHtml('https://example.com/a', 0)).rejects.toThrow(/^HTTP 403 for /);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
