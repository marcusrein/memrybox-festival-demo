# MemryBox Monitoring Routine

Quick reference for using Sentry and PostHog to improve the app.

---

## Daily (2 minutes)

### Sentry - Check for errors
1. Open https://memrybox.sentry.io/issues/
2. Filter by "Last 24 hours"
3. Look for:
   - New errors (red "New" badge)
   - Errors with multiple users affected
   - Errors on critical paths (scan, upload, share)

**Action:** Fix any error affecting 3+ users immediately.

---

## After Each Deploy

### Sentry - Watch for regressions
1. Open Sentry Issues
2. Filter: "First seen: Last hour"
3. If new errors appear right after deploy → rollback or hotfix

---

## Weekly (15 minutes)

### PostHog - Review funnels
Open https://us.posthog.com/ → Insights → Funnels

**Funnel 1: Onboarding**
```
Events in order:
1. $pageview (screen = "login")
2. user_signed_up
3. memrybox_create_started
4. memrybox_create_completed
```
Target: 50%+ completion

**Funnel 2: Scanning**
```
Events in order:
1. scan_started
2. scan_success
```
Target: 70%+ success rate

**Funnel 3: Sharing**
```
Events in order:
1. share_initiated
2. share_completed
```
Target: 80%+ completion

### What to do with funnel data
| Drop-off point | Likely issue | Fix |
|----------------|--------------|-----|
| Login → Sign up | Auth friction | Simplify login options |
| Create started → completed | 5-photo capture confusing | Add better guidance |
| Scan started → success | Object detection issues | Improve tips/lighting guidance |
| Share initiated → completed | Email input friction | Pre-fill or suggest contacts |

---

## Monthly (30 minutes)

### PostHog - Deep dive
1. **User Paths:** Insights → User Paths
   - Where do users go after home?
   - Where do they drop off?

2. **Event breakdown:** Insights → Trends
   - `scan_failed` by `reason` property
   - `memory_uploaded` by `media_type`

3. **Retention:** Insights → Retention
   - Are users coming back?
   - What % return after 1 week?

### Sentry - Cleanup
1. Resolve old issues that are fixed
2. Ignore issues that aren't actionable (browser extensions, etc.)
3. Review "Unresolved" count - should trend down

---

## Alert Setup (One-time)

### Sentry Alerts
Settings → Alerts → Create Alert Rule

**Alert 1: New production errors**
- When: A new issue is created
- Environment: production
- Notify: Slack or email

**Alert 2: Error spike**
- When: Number of events > 50 in 1 hour
- Notify: Slack or email

### PostHog Alerts (optional)
Actions → New Action → set up webhook for key events

---

## Key Metrics to Track

| Metric | Where | Target |
|--------|-------|--------|
| Error rate | Sentry | < 1% of sessions |
| Onboarding completion | PostHog Funnel | > 50% |
| Scan success rate | PostHog Funnel | > 70% |
| Share completion | PostHog Funnel | > 80% |
| Weekly active users | PostHog Trends | Growing |
| Avg response time | k6 / Railway | < 200ms |

---

## Quick Commands

```bash
# Run load test
cd mobile/server && npm run test:load:smoke

# Verify database backup
cd mobile/server && npm run verify:backup

# Check API health
curl https://api.memrybox.co/api/health | jq .
```

---

## Links

- Sentry Dashboard: https://memrybox.sentry.io/
- PostHog Dashboard: https://us.posthog.com/
- Railway Dashboard: https://railway.app/
- Vercel Dashboard: https://vercel.com/

---

*Last updated: January 2026*
