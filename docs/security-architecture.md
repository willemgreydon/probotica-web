# Security Architecture — ProBotica

**Last updated:** 2026-12-08  
**Incident reference:** PROBOTICA-SEC-IR-001-R01

## Overview

ProBotica is a Next.js application deployed on Vercel. This document describes the
security controls in place, their scope, and their known limitations.

## Defense Layers

```
Internet → Vercel CDN / Firewall → Edge Middleware → Next.js App → OpenAI API
```

### Layer 1 — Vercel Firewall (CDN edge)

| Control | State | Rule |
|---------|-------|------|
| Bot Protection | **Challenge** | Managed rule `bot-protection` |
| shapbot mitigation | **Deny** | Custom rule `block-shapbot` |
| AI endpoint rate limit | **30 req/60s/IP → challenge** | Custom rule `rate-limit-ai-endpoints` |
| Workflow rate limit | **10 req/60s/IP → challenge** | Custom rule `rate-limit-workflows` |
| AI Bots | Allow | Managed rule `ai-bots` (preserves AEO discovery) |
| OWASP | Off (not subscribed) | Upgrade required for OWASP coverage |

Manage rules:
```bash
vercel --scope willemgreydons-projects firewall rules list --project probotica-web-web
vercel --scope willemgreydons-projects firewall status --project probotica-web-web
```

### Layer 2 — Edge Middleware (`apps/web/middleware.ts`)

- Adds security response headers on every request (`X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`).
- Rejects AI/bot API calls with a cross-origin `Origin` header that does not match `host`.
  This is a secondary control — the Vercel Firewall is the primary rate-limit layer.

### Layer 3 — Application (Next.js routes)

- **AI routes** (`/api/ai/*`): Zod input validation, 6 000 character input cap,
  error boundary, demo fallback when `OPENAI_API_KEY` is absent.
- **Bot test route** (`/api/bots/test`): Zod validation, 8 000 character input cap,
  model allowlist, 15 s timeout, demo fallback.
- **Workflow route** (`/api/workflows/run`): Zod validation, 405 on GET.

## Route Classification

The canonical route registry lives in `apps/web/lib/content/route-policy.ts`.
Every route has an explicit `RouteClass` that drives:

- Sitemap inclusion (`apps/web/app/sitemap.ts`)
- robots.txt crawl policy (`apps/web/app/robots.ts`)

### Route classes

| Class | Sitemap | Crawlable | Auth required |
|-------|---------|-----------|---------------|
| `PUBLIC_INDEXABLE` | Yes | Yes | No |
| `PUBLIC_NON_INDEXABLE` | No | Yes | No |
| `AUTHENTICATED_APP` | No | No | Yes (client-enforced) |
| `AUTH_FLOW` | No | No | — |
| `API_PUBLIC` | No | No | No |
| `API_SENSITIVE` | No | No | No (Vercel Firewall rate-limited) |
| `SYSTEM` | No | No | — |

## Authentication

ProBotica currently uses **client-side mock authentication** (localStorage, `probotica-auth`).
There is **no server-side session validation**.

Implications:
- All `(app)/` routes render server-side without an auth gate.
- The application is effectively a public demo with a client-side login UX.
- No confidential user data or secrets are stored server-side.
- The OpenAI API key is a server-side secret injected via Vercel env vars —
  it is not exposed to the client.

**When real user data or billing is introduced**, server-side auth (NextAuth, Clerk, Supabase Auth)
must gate every `(app)/` route via middleware or `auth()` in server components.
See `docs/runbook-incident-response.md` for the upgrade trigger criteria.

## Rendering & Caching

| Route | Rendering | Cache TTL |
|-------|-----------|-----------|
| `/bots/[slug]` | Static (ISR) | 86 400 s (1 day) |
| `/knowledge/*` | Static (SSG) | Build |
| `/api/ai/*` | Edge function | no-store |
| `/api/bots/test` | Server function | no-store |

The bot catalog is deterministic (generated from code, no external data source)
and contains no user-specific content — it is safe to cache at the CDN layer.

## Known Gaps

| Gap | Risk | Owner action |
|-----|------|--------------|
| No OWASP managed rules | Medium | Requires Vercel paid plan upgrade |
| Client-side auth only | High (escalates when real data is added) | Server auth migration (PB-031) |
| No spend hard limit | Low (no auto-pause) | Set Vercel spend notifications manually |
| Bot rate limit is per-IP | Medium | IP rotation bypasses it; Vercel JA4 fingerprinting available as upgrade |

## Checklist for New Routes

Before merging a PR that adds a route:
- [ ] Is the route in `apps/web/lib/content/route-policy.ts`?
- [ ] Is the route class correct (public vs authenticated)?
- [ ] Should it appear in the sitemap?
- [ ] Can automated traffic trigger expensive work?
- [ ] Does it call an AI/paid API? → add it to `rate-limit-ai-endpoints` conditions
- [ ] Does it handle user data? → verify server-side auth guard
- [ ] Is it safe to cache? → set appropriate `Cache-Control`
