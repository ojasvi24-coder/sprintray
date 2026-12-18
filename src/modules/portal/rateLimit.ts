/** Fixed-window limiter in process memory. Good enough for one demo server; a real deployment needs a shared store. */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  /** Records an attempt and says whether it is allowed. */
  take(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) { this.hits.set(key, recent); return false; }
    recent.push(now); this.hits.set(key, recent); return true;
  }
  reset() { this.hits.clear(); }
}
export const verifyLimiter = new RateLimiter(5, 15 * 60_000);   // wrong guesses per client and name
export const chatLimiter = new RateLimiter(30, 60_000);
