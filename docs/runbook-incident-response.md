# Incident Response Runbook — ProBotica

**Last updated:** 2026-12-08  
**Reference:** PROBOTICA-SEC-IR-001-R01

## Traffic Anomaly Response

### 1. Assess the alert

```bash
# Check current firewall state
vercel --scope willemgreydons-projects firewall status --project probotica-web-web

# Check current rules
vercel --scope willemgreydons-projects firewall rules list --project probotica-web-web

# Check recent runtime errors
vercel --scope willemgreydons-projects logs probotica-web-web --since 1h
```

### 2. Identify traffic pattern

Look for:
- User-Agent patterns (check Vercel Analytics → Firewall → Bot traffic)
- Repeated routes — a crawler will fetch many different URLs systematically
- Request rate per IP — normal users rarely exceed 10 req/min
- Geographic clustering

### 3. Immediate mitigation options (escalating)

| Level | Action | Command |
|-------|--------|---------|
| 1 | Log only | `vercel firewall rules add "log-suspect" --action log ...` |
| 2 | Challenge | `vercel firewall rules add "challenge-suspect" --action challenge ...` |
| 3 | Deny specific UA | `vercel firewall rules add "deny-ua" --action deny --condition '{"type":"user_agent","op":"sub","value":"<botname>"}'` |
| 4 | Attack Challenge Mode | `vercel --scope willemgreydons-projects update-attack-challenge-mode --project probotica-web-web` |

**Always stage first, review with `vercel firewall diff`, then publish.**

### 4. Publish changes

```bash
vercel --scope willemgreydons-projects firewall diff --project probotica-web-web
vercel --scope willemgreydons-projects firewall publish --project probotica-web-web
```

### 5. Rollback firewall changes

```bash
# Revert to last good configuration — removes all custom rules staged since last publish
vercel --scope willemgreydons-projects firewall discard --project probotica-web-web
```

To roll back a **published** rule, remove it and republish:
```bash
vercel --scope willemgreydons-projects firewall rules remove <rule-name> --project probotica-web-web
vercel --scope willemgreydons-projects firewall publish --project probotica-web-web
```

### 6. Rollback deployment

```bash
# Roll back to previous production deployment
vercel --scope willemgreydons-projects rollback --project probotica-web-web
```

Production deployment at time of PROBOTICA-SEC-IR-001:
`https://probotica-web-ckr9d7q1t-willemgreydons-projects.vercel.app`

## Authentication Upgrade Trigger Criteria

The current mock auth (localStorage) must be replaced with server-side auth **before**:
- Real user data (PII, payment, health) is collected
- Paid features gate on user identity
- Multi-tenant isolation is required
- Any API endpoint returns user-specific data

Upgrade path: NextAuth.js or Clerk → middleware.ts auth guard → remove mock AuthProvider.

## Monthly Review Checklist

- [ ] Review Vercel Firewall → Overview for rule effectiveness and false positives
- [ ] Check Bot Traffic for new unidentified crawlers
- [ ] Review AI endpoint invocation counts in Vercel Functions tab
- [ ] Review any newly added routes for missing entries in `route-policy.ts`
- [ ] Check if `ROBOTS_DISALLOW` covers new authenticated routes
- [ ] Review Vercel spend dashboard for cost anomalies
- [ ] Run `pnpm test` to verify route policy regression tests still pass
