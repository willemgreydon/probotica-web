import type { MetadataRoute } from 'next';
import { ROBOTS_DISALLOW } from '@/lib/content/route-policy';

/**
 * robots.txt (PB-019, PROBOTICA-SEC-IR-001-R01 M03.03).
 *
 * Disallow list is derived from route-policy.ts — AUTHENTICATED_APP, AUTH_FLOW
 * and API routes are excluded from crawling.
 * robots.txt is not access control; server-side auth guards confidential data.
 */
const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://probotica.at';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ROBOTS_DISALLOW,
      },
      {
        userAgent: 'meta-externalagent',
        disallow: '/',
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
