/**
 * Route policy regression tests — PROBOTICA-SEC-IR-001-R01 M07.
 * Run with: node --test apps/web/__tests__/route-policy.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ROUTE_POLICIES, SITEMAP_STATIC_PATHS, ROBOTS_DISALLOW, NON_SITEMAP_CLASSES } from '../lib/content/route-policy.ts';

describe('SITEMAP_STATIC_PATHS', () => {
  it('never includes authenticated application routes', () => {
    const bad = SITEMAP_STATIC_PATHS.filter((p) =>
      ['/workspace', '/workspaces', '/control-center', '/workflows', '/account'].some((auth) => p === auth || p.startsWith(auth + '/'))
    );
    assert.deepEqual(bad, [], `Authenticated routes in sitemap: ${bad.join(', ')}`);
  });

  it('never includes auth flow routes', () => {
    const bad = SITEMAP_STATIC_PATHS.filter((p) => p === '/login' || p === '/signup');
    assert.deepEqual(bad, []);
  });

  it('never includes API routes', () => {
    const bad = SITEMAP_STATIC_PATHS.filter((p) => p.startsWith('/api'));
    assert.deepEqual(bad, []);
  });

  it('includes core public marketing paths', () => {
    for (const path of ['/', '/about', '/pricing', '/solutions', '/knowledge', '/bots']) {
      assert.ok(SITEMAP_STATIC_PATHS.includes(path), `Missing public path: ${path}`);
    }
  });
});

describe('ROBOTS_DISALLOW', () => {
  it('disallows workspace routes', () => {
    assert.ok(ROBOTS_DISALLOW.some((p) => p === '/workspace/'), 'Missing /workspace/');
    assert.ok(ROBOTS_DISALLOW.some((p) => p === '/workspaces/'), 'Missing /workspaces/');
  });

  it('disallows control-center', () => {
    assert.ok(ROBOTS_DISALLOW.some((p) => p === '/control-center/'), 'Missing /control-center/');
  });

  it('disallows API routes', () => {
    assert.ok(ROBOTS_DISALLOW.some((p) => p.startsWith('/api')), 'Missing /api disallow');
  });

  it('disallows auth flows', () => {
    assert.ok(ROBOTS_DISALLOW.some((p) => p === '/login/'), 'Missing /login/');
    assert.ok(ROBOTS_DISALLOW.some((p) => p === '/signup/'), 'Missing /signup/');
  });
});

describe('ROUTE_POLICIES', () => {
  it('every pattern is unique', () => {
    const patterns = ROUTE_POLICIES.map((p) => p.pattern);
    const unique = new Set(patterns);
    assert.equal(unique.size, patterns.length, 'Duplicate patterns found');
  });

  it('/bots is PUBLIC_INDEXABLE', () => {
    const policy = ROUTE_POLICIES.find((p) => p.pattern === '/bots');
    assert.ok(policy, 'Missing /bots policy');
    assert.equal(policy?.class, 'PUBLIC_INDEXABLE');
  });

  it('/workspace is AUTHENTICATED_APP', () => {
    const policy = ROUTE_POLICIES.find((p) => p.pattern === '/workspace');
    assert.ok(policy, 'Missing /workspace policy');
    assert.equal(policy?.class, 'AUTHENTICATED_APP');
  });

  it('/api/ai/* is API_SENSITIVE', () => {
    const policy = ROUTE_POLICIES.find((p) => p.pattern === '/api/ai/*');
    assert.ok(policy, 'Missing /api/ai/* policy');
    assert.equal(policy?.class, 'API_SENSITIVE');
  });

  it('every class in NON_SITEMAP_CLASSES is excluded from SITEMAP_STATIC_PATHS', () => {
    for (const p of ROUTE_POLICIES) {
      if (NON_SITEMAP_CLASSES.has(p.class) && !p.pattern.includes('*')) {
        assert.ok(
          !SITEMAP_STATIC_PATHS.includes(p.pattern),
          `${p.pattern} (${p.class}) should not be in sitemap`
        );
      }
    }
  });
});
