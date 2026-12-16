# Compliance notes

This is a prototype with demo data. It is **not** certified for HIPAA, SOC 2 or anything else, and must not hold real patient data.

## Controls implemented
- Role permissions checked in the data layer; field-level limits on medical history and insurance.
- Audit events on patient, chart, schedule, claim, eligibility and audit log reads and writes. SQLite triggers block updates and deletes.
- Signed, HTTP-only session cookie with a 30 minute idle timeout and a 12 hour limit.
- Search text is not written to the audit log. The source has no console logging of patient data.
- Response headers: frame blocking, no sniffing, no referrer, camera, microphone and location off.
- AI drafts are stored with input, prompt version, reviewer and decision time, and need a person to accept them.

## Known gaps
- Demo sign-in has no passwords, MFA or SSO.
- Anyone with database access can drop the triggers. There is no off-site or tamper-evident copy of the audit log.
- No encryption at rest is configured.
- Files under `/imaging` are served without sign-in. They are public sample images.
- Audit rows hold some clinical detail (for example tooth and condition), so the log itself needs protecting.
- Sessions cannot be revoked server side before they expire.
- No rate limiting, Content-Security-Policy, backup, retention or breach procedures.
- A real deployment needs a business associate agreement with every vendor.
