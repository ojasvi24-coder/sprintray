# Compliance notes

This is a prototype with demo data. It is **not** certified for HIPAA, SOC 2 or anything else, and must not hold real patient data.

## Controls implemented
- Auth.js credentials sign-in with bcrypt password hashes. 30 minute idle timeout and 12 hour limit.
- Role permissions checked in the server data layer, plus 403 on whole sections at the proxy. Field-level limits on medical history, insurance and clinical notes. The role is re-read from the database on each request.
- Audit rows for reads of patient records and for every create, update and delete, with before and after values on writes. Postgres triggers reject UPDATE and DELETE.
- Inputs validated with Zod. Queries go through Prisma.
- Search text is not written to the audit log. The source has no console logging of patient data.
- Response headers: frame blocking, no sniffing, no referrer, camera, microphone and location off.
- AI drafts are stored with input, prompt version, reviewer and decision time, and need a person to accept them.

## Known gaps
- Demo passwords are public and there is no MFA, SSO, account lockout or rate limiting.
- A database owner can truncate the audit table or drop the triggers. `npm run db:reset` truncates it. There is no off-site or tamper-evident copy.
- No encryption at rest is configured, and the local database connection is not encrypted.
- Files under `/imaging` are served without sign-in. They are public sample images.
- Audit diffs hold clinical and personal detail, so the log itself needs protecting.
- Sessions are signed tokens and cannot be revoked one by one; deleting a user ends their access.
- No Content-Security-Policy, backup, retention or breach procedures.
- A real deployment needs a business associate agreement with every vendor.
