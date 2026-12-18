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

## 2. Case page says "The 3D viewer could not start (WebGL may be unavailable)"

**Symptom.** On the case page the scan panel showed "The 3D viewer could not start (WebGL may be unavailable)" in Chrome. WebGL was available. The reporter saw no request for `/meshes/fixture-crown.glb` and no console error.

**What I observed.** I drove the reporter's running dev server (port 3100) with Playwright in installed Chrome, signed in as a demo user and opened the first case. In that browser `WebGL 2.0 (OpenGL ES 3.0 Chromium)` was available. The page requested `/meshes/mesh_cbc16c3244.glb`, not a fixture. That request returned 404, and Chrome logged `Failed to load resource: the server responded with a status of 404`. The panel showed the "could not start" message.
A read-only query on that dev database showed 8 `ImagingAsset` rows of kind `mesh` with keys `mesh_*` and `src` `/meshes/mesh_*.glb`, and 14 cases pointing at them. Those are the removed real-scan files. The seed had been run before the meshes were generated in code, and the seed does not run again on an existing database.
Control: a database seeded after the change (a production build on port 3221, and `next dev` on port 3222 from a clean worktree) requested `/meshes/fixture-crown.glb` and the viewer reached its ready state ("Drag to rotate, scroll to zoom") in the same Chrome.

**Root cause.** Stale data, not WebGL and not a setup exception. The dev database still pointed cases at dataset files that were deleted, so the download returned 404. `MeshViewer` passed every failure, including that one, to a single `setState("error")` that always said WebGL may be unavailable, and it logged nothing. That is why the message was wrong and the cause was invisible. The unseen fixture request is explained too: the page was asking for the old file name.

**Fix.**
- `MeshViewer` now separates three failures (WebGL context, file download, GLB parse), shows which one happened, logs `console.error` with the cause (stack in development), and shows the raw error text in the dev UI. The download uses `fetch` so an HTTP status is reported as `HTTP 404`.
- Migration `20261217120000_repoint_legacy_scan_assets` repoints cases from removed dataset assets to the generated crown (crown cases) or bridge (all others), adds the generated assets, and deletes the old rows. It does nothing on a database that has no such rows. Run `npm run db:migrate` on an existing database, or `npm run db:reset` to wipe and reseed.
- Not part of the cause, but found while checking: the camera framing cut off the crown, and the broken mesh's collinear points sat far from the body and shrank it in view. Both fixed.

**Regression tests.** `e2e/viewer.spec.ts`: the crown fixture reaches `ready`, has lit pixels in the canvas and no console errors (screenshot in `docs/screenshots/viewer-crown.png`); the broken fixture shows the scan-check message (holes, flipped faces, 26 degenerate triangles) over a rendered mesh (`viewer-broken.png`); a 404 on the scan file is reported as a failed download, not as WebGL, and the real status is logged. `src/server/legacyMeshes.test.ts`: the migration repoints cases, removes the old rows, creates the generated assets when missing, and leaves a current database untouched.

**Not verified.** Whether the reporter's browser failed for the 404 reason on every case: I tested the first case only on their server. I did not reproduce a failure that happens before any request, and found no evidence for one.

## 3. Portal verify form lost the birth date after a failed try

- **Symptom:** in the Playwright run for the patient portal, a second "Verify" click after a wrong last name never succeeded. The birth date field was empty again.
- **Root cause:** the form used `<form action={fn}>`. In React 19 a form action resets the form's uncontrolled fields when it finishes, success or not. A patient who mistyped their name would have had to retype everything.
- **Fix:** `src/modules/portal/PortalChat.tsx` now uses `onSubmit` with `preventDefault` and reads `FormData` itself, so fields stay after a failed attempt.
- **Regression test:** `e2e/portal.spec.ts` ("patient asks about hours, verifies, ...") fails a wrong name first, then corrects only the name and expects success.

## 4. Copilot stream closed before the last chunk (and server render touched `document`)

- **Symptom:** server log showed `Controller is already closed` and `document is not defined` during the copilot e2e run. Tests still passed.
- **Root cause:** (a) the route's event callback was async but the orchestrator did not wait for it, so the stream was closed while text chunks were still being sent. (b) `CommandPalette` called `document.querySelector` while rendering on the server.
- **Fix:** (a) events are chained on one promise and the stream closes after it settles. (b) the palette gets a `copilotOn` prop instead of reading the DOM.
- **Regression test:** `e2e/copilot.spec.ts` runs the same flow; the server log was clean afterwards.
