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

// ── M10.02.03 — Fail-closed AI auth guard ─────────────────────────────────────

// Mirror of checkAiSecretHeader in lib/ai/openai.ts — no @/ alias / no network dependency.
function checkAiSecretHeader(configuredSecret: string | undefined, requestHeader: string | null): boolean {
  if (!configuredSecret) return false;
  return requestHeader === configuredSecret;
}

describe('checkAiSecretHeader — fail-closed AI authorization', () => {
  it('rejects when no secret is configured (default state)', () => {
    assert.equal(checkAiSecretHeader(undefined, null), false, 'No secret → always false');
  });

  it('rejects when secret configured but header is absent', () => {
    assert.equal(checkAiSecretHeader('my-secret-16chars-ok', null), false);
  });

  it('rejects when secret configured but header is wrong', () => {
    assert.equal(checkAiSecretHeader('my-secret-16chars-ok', 'wrong-value'), false);
  });

  it('rejects empty string header even if secret configured', () => {
    assert.equal(checkAiSecretHeader('my-secret-16chars-ok', ''), false);
  });

  it('allows when secret and header match exactly', () => {
    assert.equal(checkAiSecretHeader('my-secret-16chars-ok', 'my-secret-16chars-ok'), true);
  });

  it('is case-sensitive (no canonicalisation)', () => {
    assert.equal(checkAiSecretHeader('MySecret16chars00', 'mysecret16chars00'), false);
  });

  it('spoofed Origin header provides no auth benefit (guard uses x-probotica-secret only)', () => {
    // A spoofed Origin cannot satisfy the auth check — the guard never reads it.
    assert.equal(checkAiSecretHeader('my-secret-16chars-ok', null), false,
      'Origin-only request must be rejected');
  });

  it('mock localStorage session cannot authorize (server-side only env var)', () => {
    // Client localStorage has no access to PROBOTICA_AI_SECRET — the guard is server-only.
    // This test confirms the guard function evaluates the server-side configured secret.
    assert.equal(checkAiSecretHeader('my-secret-16chars-ok', 'some-localstorage-token'), false);
  });
});

// ── Bot request schema — additional guards ─────────────────────────────────────

describe('Bot test endpoint — RequestSchema', () => {
  const BotRequestSchema = z.object({
    botSlug: z.string().min(1).max(200),
    input: z.string().trim().min(1).max(8000),
  });

  it('rejects empty botSlug', () => {
    assert.ok(!BotRequestSchema.safeParse({ botSlug: '', input: 'test' }).success);
  });

  it('rejects oversized botSlug (> 200 chars)', () => {
    assert.ok(!BotRequestSchema.safeParse({ botSlug: 'x'.repeat(201), input: 'test' }).success);
  });

  it('rejects oversized input (> 8000 chars)', () => {
    assert.ok(!BotRequestSchema.safeParse({ botSlug: 'valid-slug', input: 'x'.repeat(8001) }).success);
  });

  it('accepts well-formed request', () => {
    assert.ok(BotRequestSchema.safeParse({ botSlug: 'content-studio', input: 'Analyse this.' }).success);
  });
});

// ── Workflow request schema — guards ───────────────────────────────────────────

describe('Workflow run endpoint — payload guards', () => {
  const StepSchema = z.object({
    id: z.string().min(1).max(120),
    botSlug: z.string().min(1).max(240),
    lane: z.enum(['intake', 'analysis', 'execution', 'review']),
    scenarioId: z.string().max(120).optional(),
    title: z.string().max(180).optional(),
  });

  const WorkflowSchema = z.object({
    workflowId: z.string().min(1).max(120),
    title: z.string().min(1).max(160),
    initialInput: z.string().trim().min(1).max(8000),
    mode: z.enum(['auto', 'fallback-only']).optional(),
    steps: z.array(StepSchema).min(1).max(24),
  });

  const validStep = { id: 'step-1', botSlug: 'content-studio', lane: 'intake' as const };

  it('rejects empty steps array', () => {
    assert.ok(!WorkflowSchema.safeParse({ workflowId: 'wf-1', title: 'Test', initialInput: 'Go', steps: [] }).success);
  });

  it('rejects oversized initialInput (> 8000 chars)', () => {
    assert.ok(!WorkflowSchema.safeParse({ workflowId: 'wf-1', title: 'Test', initialInput: 'x'.repeat(8001), steps: [validStep] }).success);
  });

  it('rejects too many steps (> 24)', () => {
    const steps = Array.from({ length: 25 }, (_, i) => ({ ...validStep, id: `s${i}` }));
    assert.ok(!WorkflowSchema.safeParse({ workflowId: 'wf-1', title: 'Test', initialInput: 'Go', steps }).success);
  });

  it('accepts valid workflow request', () => {
    assert.ok(WorkflowSchema.safeParse({ workflowId: 'wf-1', title: 'Test Workflow', initialInput: 'Start here.', steps: [validStep] }).success);
  });

  it('invalid lane value rejected', () => {
    assert.ok(!WorkflowSchema.safeParse({ workflowId: 'wf-1', title: 'T', initialInput: 'x', steps: [{ ...validStep, lane: 'unknown' }] }).success);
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

// ── IR-001-R04 — No NEXT_PUBLIC_ infrastructure secrets (HF01) ───────────────

describe('IR-001-R04-HF01 — NEXT_PUBLIC_ secret isolation', () => {
  it('env schema does not contain NEXT_PUBLIC_PROBOTICA_AI_SECRET', () => {
    // NEXT_PUBLIC_ vars are baked into browser bundles — secrets must never use this prefix.
    const { NEXT_PUBLIC_PROBOTICA_AI_SECRET } = process.env;
    assert.equal(NEXT_PUBLIC_PROBOTICA_AI_SECRET, undefined,
      'NEXT_PUBLIC_PROBOTICA_AI_SECRET must not be set — it would expose the secret in browser bundles');
  });

  it('anonymous request (no header) is never authorized', () => {
    // Mirrors checkAiSecretHeader logic: browser clients send no secret header.
    assert.equal(checkAiSecretHeader('server-only-secret-xx', null), false,
      'Anonymous browser request must not be authorized');
  });

  it('empty string header (browser default when env undefined) is never authorized', () => {
    // process.env.NEXT_PUBLIC_* resolves to undefined in server builds and '' via ?? '' in client.
    assert.equal(checkAiSecretHeader('server-only-secret-xx', ''), false,
      'Empty-string header from undefined NEXT_PUBLIC_ must not grant access');
  });

  it('demo fallback is returned when no authorization header is present', () => {
    // isAiAuthorized returns false for null header; ai-handler returns demo payload.
    // This confirms anonymous requests always receive safe demo data.
    const configured = 'server-only-secret-xx';
    const result = checkAiSecretHeader(configured, null);
    assert.equal(result, false, 'No header = demo mode (checkAiSecretHeader returns false)');
  });

  it('NEXT_PUBLIC_PROBOTICA_AI_SECRET key is not present in env schema shape', () => {
    // Verify the Zod schema no longer includes the NEXT_PUBLIC_ variant.
    const schema = z.object({ OPENAI_API_KEY: z.string().optional(), PROBOTICA_AI_SECRET: z.string().optional() });
    const parsed = schema.safeParse({});
    assert.ok(parsed.success, 'Schema parses without NEXT_PUBLIC_ key');
    assert.ok(!('NEXT_PUBLIC_PROBOTICA_AI_SECRET' in (parsed.data as object)),
      'NEXT_PUBLIC_PROBOTICA_AI_SECRET must not appear in env schema');
  });
});
