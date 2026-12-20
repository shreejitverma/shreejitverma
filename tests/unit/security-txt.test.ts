import { describe, expect, it } from 'vitest';
import { buildSecurityTxt, SECURITY_TXT_PATH } from '@/app/lib/security-txt';

// Field rules from RFC 9116 (https://www.rfc-editor.org/rfc/rfc9116), section 2.5.
const fields = (text: string) =>
  text
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => {
      const at = line.indexOf(': ');
      return [line.slice(0, at), line.slice(at + 2)] as const;
    });

describe('buildSecurityTxt', () => {
  const now = new Date('2026-12-20T11:58:01.226Z');
  const text = buildSecurityTxt(now);

  it('has the required Contact as an https URI and exactly one Expires', () => {
    const parsed = fields(text);
    const contacts = parsed.filter(([name]) => name === 'Contact');
    expect(contacts.length).toBeGreaterThan(0);
    for (const [, value] of contacts) expect(value).toMatch(/^https:\/\//);
    expect(parsed.filter(([name]) => name === 'Expires')).toHaveLength(1);
  });

  it('expires in the future but less than a year after the build, in RFC 3339 form', () => {
    const expires = fields(text).find(([name]) => name === 'Expires')![1];
    expect(expires).toBe('2027-06-18T11:58:01Z');
    const ms = Date.parse(expires) - now.getTime();
    expect(ms).toBeGreaterThan(0);
    expect(ms).toBeLessThan(365 * 24 * 60 * 60 * 1000);
  });

  it('names its own canonical https URL', () => {
    const canonical = fields(text).find(([name]) => name === 'Canonical')![1];
    expect(canonical).toBe(`https://www.shreejitverma.com${SECURITY_TXT_PATH}`);
  });

  it('uses only field names RFC 9116 defines, one per line, ending with a newline', () => {
    const known = new Set(['Acknowledgments', 'Canonical', 'Contact', 'Encryption', 'Expires', 'Hiring', 'Policy', 'Preferred-Languages']);
    for (const [name] of fields(text)) expect(known.has(name), name).toBe(true);
    expect(text.endsWith('\n')).toBe(true);
  });
});
