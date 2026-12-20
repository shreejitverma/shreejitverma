// security.txt (RFC 9116, https://www.rfc-editor.org/rfc/rfc9116): where to
// report a vulnerability in this site. Reports go to GitHub private
// vulnerability reporting on the site's repository, so no personal address
// is published here.

import { SITE_URL } from '@/app/lib/profile';

export const SECURITY_TXT_PATH = '/.well-known/security.txt';
export const VULNERABILITY_REPORT_URL =
  'https://github.com/shreejitverma/shreejitverma/security/advisories/new';

// RFC 9116 section 2.5.5 recommends an Expires value less than a year ahead.
// The route is rendered at build time and the site deploys on every push to
// main, so 180 days keeps the file valid between deploys with a wide margin.
export const SECURITY_TXT_VALIDITY_DAYS = 180;

const DAY_MS = 24 * 60 * 60 * 1000;

export function buildSecurityTxt(now: Date): string {
  const expires = new Date(now.getTime() + SECURITY_TXT_VALIDITY_DAYS * DAY_MS);
  expires.setUTCMilliseconds(0);
  return [
    `Contact: ${VULNERABILITY_REPORT_URL}`,
    `Expires: ${expires.toISOString().replace('.000Z', 'Z')}`,
    'Preferred-Languages: en',
    `Canonical: ${SITE_URL}${SECURITY_TXT_PATH}`,
    '',
  ].join('\n');
}
