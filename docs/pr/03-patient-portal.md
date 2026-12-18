# PR 3: patient portal bot

**Built:** public `/portal`, knowledge-base answers, verification by last name and birth date into a signed 30-minute cookie, own-visit lookup only, appointment requests, escalation with transcript to a staff Inbox, emergency guidance, rate limits.

**Verified:** 15 unit tests (token tampering and expiry, ownership, injection and cross-patient attempts, rate limit), 3 Playwright tests including axe.

**Limits:** verification is weak by design and the rate limiter is in memory. The bot gives no clinical advice and points to the practice phone and emergency services.
