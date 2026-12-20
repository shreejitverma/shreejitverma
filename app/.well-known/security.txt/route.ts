import { buildSecurityTxt } from '@/app/lib/security-txt';

// Rendered at build time, so Expires counts from the deploy (see security-txt.ts).
export const dynamic = 'force-static';

export function GET() {
  return new Response(buildSecurityTxt(new Date()), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
