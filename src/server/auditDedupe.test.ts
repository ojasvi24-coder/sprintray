import { describe, expect, it } from "vitest";
import { isRepeatRead, READ_DEDUPE_MS, type Actor } from "./audit";

const a: Actor = { id: "u-dedupe-1", role: "DENTIST", name: "Dr Test" };
const b: Actor = { id: "u-dedupe-2", role: "DENTIST", name: "Dr Other" };

describe("duplicate read events", () => {
  it("merges the same read repeated inside the window and keeps a later one", () => {
    const t = 1_000_000;
    expect(isRepeatRead(a, "read", "patient", "p1", "fields=base", t)).toBe(false);
    expect(isRepeatRead(a, "read", "patient", "p1", "fields=base", t + 50)).toBe(true);
    expect(isRepeatRead(a, "read", "patient", "p1", "fields=base", t + 50 + READ_DEDUPE_MS + 1)).toBe(false);
  });
  it("keeps reads by different people, of different records, and every write", () => {
    const t = 2_000_000;
    expect(isRepeatRead(a, "read", "patient", "p2", undefined, t)).toBe(false);
    expect(isRepeatRead(b, "read", "patient", "p2", undefined, t + 1)).toBe(false);
    expect(isRepeatRead(a, "read", "patient", "p3", undefined, t + 2)).toBe(false);
    expect(isRepeatRead(a, "update", "patient", "p2", undefined, t + 3)).toBe(false);
    expect(isRepeatRead(a, "update", "patient", "p2", undefined, t + 4)).toBe(false);
  });
});
