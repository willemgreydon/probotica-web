/**
 * Security regression tests — PROBOTICA-SEC-IR-001-R01 M10.01.03.
 * Run with: node --test apps/web/__tests__/security.test.ts
 *
 * Tests pure logic only — no live AI inference, no network calls.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import {
  ROUTE_POLICIES,
  ROBOTS_DISALLOW,
  SITEMAP_STATIC_PATHS,
} from '../lib/content/route-policy.ts';

// Mirror of InputSchema in app/api/ai/_lib/ai-handler.ts — same constraints, no Next.js dependency.
const InputSchema = z.object({ input: z.string().trim().min(1).max(6000) });

// ── AI request validation ─────────────────────────────────────────────────────

describe('InputSchema — AI endpoint payload validation', () => {
  it('rejects empty body (missing input field)', () => {
    const r = InputSchema.safeParse({});
    assert.ok(!r.success, 'Empty body must fail validation');
  });

  it('rejects empty string input', () => {
    const r = InputSchema.safeParse({ input: '' });
    assert.ok(!r.success, 'Empty string must fail');
  });

  it('rejects whitespace-only input (after trim)', () => {
    const r = InputSchema.safeParse({ input: '   ' });
    assert.ok(!r.success, 'Whitespace-only must fail (min(1) after trim)');
  });

  it('rejects oversized input (> 6000 chars)', () => {
    const r = InputSchema.safeParse({ input: 'x'.repeat(6001) });
    assert.ok(!r.success, 'Oversized payload must be rejected');
  });

  it('accepts at exactly the size limit (6000 chars)', () => {
    const r = InputSchema.safeParse({ input: 'x'.repeat(6000) });
    assert.ok(r.success, '6000-char input must be accepted');
  });

  it('rejects non-string input field', () => {
    const r = InputSchema.safeParse({ input: 42 });
    assert.ok(!r.success, 'Numeric input must fail type check');
  });

  it('rejects null input', () => {
    const r = InputSchema.safeParse({ input: null });
    assert.ok(!r.success, 'null input must fail');
  });

  it('accepts well-formed request', () => {
    const r = InputSchema.safeParse({ input: 'Analyse this business process.' });
    assert.ok(r.success, 'Valid input must pass');
  });

  it('trims surrounding whitespace from valid input', () => {
    const r = InputSchema.safeParse({ input: '  hello  ' });
    assert.ok(r.success);
    if (r.success) assert.equal(r.data.input, 'hello');
  });
});

// ── Route policy — security classifications ───────────────────────────────────

describe('API_SENSITIVE route classification', () => {
  const sensitivePatterns = ['/api/ai/*', '/api/bots/test', '/api/workflows/run'];

  for (const pattern of sensitivePatterns) {
    it(`${pattern} is classified API_SENSITIVE`, () => {
      const policy = ROUTE_POLICIES.find((p) => p.pattern === pattern);
      assert.ok(policy, `Missing policy for ${pattern}`);
      assert.equal(policy?.class, 'API_SENSITIVE', `${pattern} must be API_SENSITIVE`);
    });
  }

  it('all API_SENSITIVE routes are in ROBOTS_DISALLOW', () => {
    const sensitiveBases = ROUTE_POLICIES
      .filter((p) => p.class === 'API_SENSITIVE')
      .map((p) => p.pattern.replace(/\/\*$/, ''));

    for (const base of sensitiveBases) {
      const disallowed = ROBOTS_DISALLOW.some((d) =>
        d === `${base}/` || (base.endsWith('/') && d.startsWith(base))
      );
      assert.ok(disallowed, `API_SENSITIVE route ${base} must have a robots.txt Disallow entry`);
    }
  });

  it('no API_SENSITIVE route appears in sitemap', () => {
    for (const p of ROUTE_POLICIES) {
      if (p.class === 'API_SENSITIVE') {
        assert.ok(
          !SITEMAP_STATIC_PATHS.includes(p.pattern),
          `API_SENSITIVE route ${p.pattern} must not be in sitemap`,
        );
      }
    }
  });
});

// ── AUTHENTICATED_APP isolation ───────────────────────────────────────────────

describe('Authenticated route isolation', () => {
  const authPaths = ['/workspace', '/workspaces', '/control-center', '/workflows', '/account'];

  for (const path of authPaths) {
    it(`${path} is AUTHENTICATED_APP`, () => {
      const policy = ROUTE_POLICIES.find((p) => p.pattern === path);
      assert.ok(policy, `Missing policy for ${path}`);
      assert.equal(policy?.class, 'AUTHENTICATED_APP');
    });

    it(`${path} is disallowed in robots.txt`, () => {
      const disallowed = ROBOTS_DISALLOW.some((d) => d === `${path}/` || d.startsWith(path));
      assert.ok(disallowed, `${path} must appear in ROBOTS_DISALLOW`);
    });

    it(`${path} is NOT in sitemap`, () => {
      assert.ok(!SITEMAP_STATIC_PATHS.includes(path), `${path} must not be in sitemap`);
    });
  }
});

// ── Public bot pages ──────────────────────────────────────────────────────────

describe('Bot pages — public indexability', () => {
  it('/bots is PUBLIC_INDEXABLE', () => {
    const policy = ROUTE_POLICIES.find((p) => p.pattern === '/bots');
    assert.ok(policy);
    assert.equal(policy?.class, 'PUBLIC_INDEXABLE');
  });

  it('/bots/* is PUBLIC_INDEXABLE', () => {
    const policy = ROUTE_POLICIES.find((p) => p.pattern === '/bots/*');
    assert.ok(policy);
    assert.equal(policy?.class, 'PUBLIC_INDEXABLE');
  });

  it('/bots is NOT in ROBOTS_DISALLOW', () => {
    assert.ok(!ROBOTS_DISALLOW.some((d) => d.startsWith('/bots')), '/bots must not be disallowed');
  });
});

// ── Cache isolation invariant ─────────────────────────────────────────────────

describe('Cache-Control policy — API routes must not be publicly cached', () => {
  // All API_SENSITIVE and API_PUBLIC patterns must never produce CDN-cached responses.
  // This test checks the policy registry — actual Cache-Control headers are set by
  // the route handlers (no-store) and are verified end-to-end in Vercel analytics.
  it('API_SENSITIVE and API_PUBLIC routes all start with /api/', () => {
    const apiPolicies = ROUTE_POLICIES.filter(
      (p) => p.class === 'API_SENSITIVE' || p.class === 'API_PUBLIC',
    );
    for (const p of apiPolicies) {
      assert.ok(p.pattern.startsWith('/api/'), `Non-/api/ route classified as API: ${p.pattern}`);
    }
  });
});

// ── Robots / sitemap consistency ──────────────────────────────────────────────

describe('Robots and sitemap consistency', () => {
  it('no entry in ROBOTS_DISALLOW is also in SITEMAP_STATIC_PATHS', () => {
    for (const disallowed of ROBOTS_DISALLOW) {
      const base = disallowed.replace(/\/$/, '');
      assert.ok(
        !SITEMAP_STATIC_PATHS.includes(base),
        `${base} is both disallowed and in sitemap`,
      );
    }
  });

  it('ROBOTS_DISALLOW contains no duplicates', () => {
    const unique = new Set(ROBOTS_DISALLOW);
    assert.equal(unique.size, ROBOTS_DISALLOW.length, 'Duplicate disallow entries found');
  });

  it('every ROBOTS_DISALLOW entry has a trailing slash (normalized prefix form)', () => {
    for (const entry of ROBOTS_DISALLOW) {
      assert.ok(entry.endsWith('/'), `ROBOTS_DISALLOW entry missing trailing slash: ${entry}`);
    }
  });

  it('SITEMAP_STATIC_PATHS contains no duplicates', () => {
    const unique = new Set(SITEMAP_STATIC_PATHS);
    assert.equal(unique.size, SITEMAP_STATIC_PATHS.length, 'Duplicate sitemap entries found');
  });
});
