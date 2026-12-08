/**
 * Route classification SSOT — PROBOTICA-SEC-IR-001-R01, M03.01.
 *
 * Every route in this application has an explicit policy that governs:
 * - sitemap inclusion
 * - robots.txt crawlability
 * - authentication requirement
 * - rate-limit sensitivity
 *
 * When adding a new route, add an entry here first.
 */

export type RouteClass =
  | 'PUBLIC_INDEXABLE'       // sitemap: yes, crawl: yes, auth: no
  | 'PUBLIC_NON_INDEXABLE'   // sitemap: no,  crawl: yes, auth: no
  | 'AUTHENTICATED_APP'      // sitemap: no,  crawl: no,  auth: yes (client-enforced)
  | 'AUTH_FLOW'              // sitemap: no,  crawl: no,  auth: n/a (login/signup)
  | 'API_PUBLIC'             // sitemap: no,  crawl: no,  auth: no,  rate: standard
  | 'API_SENSITIVE'          // sitemap: no,  crawl: no,  auth: no,  rate: strict (AI/bots)
  | 'SYSTEM';                // sitemap: no,  crawl: no

export interface RoutePolicy {
  /** Exact path or prefix pattern (prefix: ends with /*). */
  pattern: string;
  class: RouteClass;
  /** Human-readable note — the why, not what. */
  note?: string;
}

/** Canonical route registry. Order does not imply precedence. */
export const ROUTE_POLICIES: RoutePolicy[] = [
  // ── Marketing / public ────────────────────────────────────────────────────
  { pattern: '/',                        class: 'PUBLIC_INDEXABLE' },
  { pattern: '/about',                   class: 'PUBLIC_INDEXABLE' },
  { pattern: '/contact',                 class: 'PUBLIC_INDEXABLE' },
  { pattern: '/pricing',                 class: 'PUBLIC_INDEXABLE' },
  { pattern: '/faq',                     class: 'PUBLIC_INDEXABLE' },
  { pattern: '/shop',                    class: 'PUBLIC_INDEXABLE' },
  { pattern: '/studio',                  class: 'PUBLIC_INDEXABLE' },
  { pattern: '/solutions',               class: 'PUBLIC_INDEXABLE' },
  { pattern: '/solutions/*',             class: 'PUBLIC_INDEXABLE' },
  { pattern: '/industries',              class: 'PUBLIC_INDEXABLE' },
  { pattern: '/industries/*',            class: 'PUBLIC_INDEXABLE' },
  // Legal — public but low-value index pages
  { pattern: '/privacy',                 class: 'PUBLIC_NON_INDEXABLE' },
  { pattern: '/terms',                   class: 'PUBLIC_NON_INDEXABLE' },
  { pattern: '/imprint',                 class: 'PUBLIC_NON_INDEXABLE' },

  // ── Knowledge Universe ────────────────────────────────────────────────────
  { pattern: '/knowledge',               class: 'PUBLIC_INDEXABLE' },
  { pattern: '/knowledge/*',             class: 'PUBLIC_INDEXABLE' },

  // ── Bot catalog — primary SEO surface ─────────────────────────────────────
  { pattern: '/bots',                    class: 'PUBLIC_INDEXABLE' },
  { pattern: '/bots/*',                  class: 'PUBLIC_INDEXABLE', note: 'Individual bot detail pages — high AEO value' },

  // ── App product pages (public rendering, not personalized) ───────────────
  { pattern: '/marketplace',             class: 'PUBLIC_NON_INDEXABLE', note: 'Public content but AppShell; promote to INDEXABLE when standalone' },
  { pattern: '/scenarios',               class: 'PUBLIC_NON_INDEXABLE', note: 'Worked examples; promote to INDEXABLE when standalone marketing page' },
  { pattern: '/categories/*',            class: 'PUBLIC_NON_INDEXABLE' },

  // ── Authenticated application ─────────────────────────────────────────────
  { pattern: '/workspace',               class: 'AUTHENTICATED_APP' },
  { pattern: '/workspace/*',             class: 'AUTHENTICATED_APP' },
  { pattern: '/workspaces',              class: 'AUTHENTICATED_APP' },
  { pattern: '/control-center',          class: 'AUTHENTICATED_APP' },
  { pattern: '/workflows',               class: 'AUTHENTICATED_APP' },
  { pattern: '/workflows/*',             class: 'AUTHENTICATED_APP' },
  { pattern: '/account',                 class: 'AUTHENTICATED_APP' },

  // ── Auth flows ─────────────────────────────────────────────────────────────
  { pattern: '/login',                   class: 'AUTH_FLOW' },
  { pattern: '/signup',                  class: 'AUTH_FLOW' },

  // ── API ───────────────────────────────────────────────────────────────────
  { pattern: '/api/bots/metadata',       class: 'API_PUBLIC' },
  { pattern: '/api/bots/test',           class: 'API_SENSITIVE', note: 'Triggers live OpenAI inference' },
  { pattern: '/api/ai/*',                class: 'API_SENSITIVE', note: 'Triggers live OpenAI inference' },
  { pattern: '/api/workflows/run',       class: 'API_SENSITIVE', note: 'Multi-step AI workflow execution' },

  // ── System ────────────────────────────────────────────────────────────────
  { pattern: '/sitemap.xml',             class: 'SYSTEM' },
  { pattern: '/robots.txt',             class: 'SYSTEM' },
  { pattern: '/opengraph-image',         class: 'SYSTEM' },
];

/** All patterns that must NOT appear in the sitemap. */
export const NON_SITEMAP_CLASSES = new Set<RouteClass>([
  'PUBLIC_NON_INDEXABLE',
  'AUTHENTICATED_APP',
  'AUTH_FLOW',
  'API_PUBLIC',
  'API_SENSITIVE',
  'SYSTEM',
]);

/** All prefixes that robots.txt should disallow — normalized to trailing-slash prefix form. */
export const ROBOTS_DISALLOW: string[] = [...new Set(
  ROUTE_POLICIES
    .filter((p) => p.class === 'AUTHENTICATED_APP' || p.class === 'AUTH_FLOW' || p.class === 'API_PUBLIC' || p.class === 'API_SENSITIVE')
    .map((p) => {
      const base = p.pattern.replace(/\/\*$/, '');
      return base.endsWith('/') ? base : `${base}/`;
    }),
)];

/** Explicit paths that belong in the sitemap (excludes dynamic slug routes). */
export const SITEMAP_STATIC_PATHS: string[] = ROUTE_POLICIES
  .filter((p) => p.class === 'PUBLIC_INDEXABLE' && !p.pattern.includes('*'))
  .map((p) => p.pattern);
