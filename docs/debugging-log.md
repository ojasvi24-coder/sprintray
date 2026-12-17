# Debugging log

Entries are things that were observed and checked, newest last. Guesses are marked as guesses.

## 1. Intermittent unit test failure: connections to `localhost` stall

**Symptom.** One run of `npm test` ended with `1 failed | 66 passed` (13 of 14 files passed). I did not save that run's output, so which test failed is not recorded. It ran on a busy machine: a production build had just finished, three Next.js servers were running, and Windows was possibly suspended during the run (it took 51 minutes of wall time; normally about 80 seconds).

**Not reproduced when idle.** 20 consecutive runs on an idle machine: 20 of 20 passed (67 tests each, 79 to 83 seconds).

**Reproduced under load.** I saturated the CPU with 16 busy node processes on 8 cores and ran the suite:
- Runs 1 to 3: all three failed before any test ran. The `prisma migrate deploy` step in `test/global-setup.ts` reported `P1001: Can't reach database server at localhost:5433`, while the container was healthy the whole time.
- Run 4 (after raising only that command's connect timeout to 60 s, since reverted): `1 failed | 66 passed`. The failure was `today.test.ts > shows unverified insurance...`, `Test timed out in 30000ms`. Its normal time is about 320 ms. The next two tests in that file took 14.7 s and 7.5 s (normally 0.8 s and 1.7 s).

**Evidence for the cause.**
1. With slow-query logging on, loaded runs of `today.test.ts` showed trivial queries taking about 20 s: `SELECT tablename FROM pg_tables` 20.6 s and 18.6 s (the first query of a process), and two unrelated `SELECT`s starting together both finishing after 20.2 s. Warm, the same `getToday` call (23 queries) took about 120 ms idle and 330 ms loaded, so the work itself is not slow. The stalls sit on queries that need a new connection.
2. A direct test of 25 new connections each, using `pg`: `localhost` had a maximum of 1.65 s idle and 11.9 s under load. `127.0.0.1` had a maximum of 35 ms idle and 139 ms under load (medians were similar).

**Root cause.** The default connection URLs used `localhost`. It can resolve to IPv6 and IPv4, and Docker publishes the database port on `127.0.0.1` only (IPv4). A new connection can wait on the wrong address before falling back, and under CPU load that wait reaches many seconds. Tests open new connections at several points (Prisma's pool opens extra connections when queries run in parallel), so the first test to do that can exceed the 30 s test timeout, and the migration step can exceed Prisma's 5 s connect timeout. The exact mechanism inside Node, Windows and Docker Desktop was not traced; that the address name matters is measured, and that it explains the Prisma `P1001` is inferred from the fix working.

**Fix.** Use `127.0.0.1` in every default URL: `.env.example`, `prisma.config.ts`, `test/db-url.ts`, `.github/workflows/ci.yml`, and the local `.env`. No timeout was raised: the 60 s Prisma connect timeout I tried during the investigation was removed, and the 30 s test timeout is unchanged.

**After the fix.** Two full runs under the same 16-process load: both passed (72 of 72 tests; 173 s and 155 s). Before the fix, loaded runs failed 4 of 4.

**Regression test.** `src/server/config.test.ts` fails if any default URL uses a host other than `127.0.0.1`, or if `docker-compose.yml` stops publishing on `127.0.0.1`. It guards the cause. It does not simulate load.

**Ruled out.**
- The UTC date being a day ahead of the practice's date between 4 PM and midnight Pacific (several server paths use the UTC date): the 20 idle runs happened during that window and all passed.
- The `< 500 ms` search timing assertion in `today.test.ts`: it never failed in any run.

**Still open.** Whether the original failure had this exact cause. It is consistent with it (heavy machine load, one test failing), but that run's output is gone.
