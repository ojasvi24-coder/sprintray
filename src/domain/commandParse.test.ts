import { describe, expect, it } from "vitest";
import { parseCommand, parseWhen } from "./commandParse";
import { predictReady } from "./labEta";
import { describeProcedure } from "./planExplain";

// Monday 2026-12-21
const TODAY = "2026-12-21";
const pages = [{ label: "Schedule", href: "/schedule" }, { label: "Aging report", href: "/billing/aging" }, { label: "Claims", href: "/claims" }];

describe("parseWhen", () => {
  it("reads relative days", () => {
    expect(parseWhen("tomorrow", TODAY).when.date).toBe("2026-12-22");
    expect(parseWhen("today", TODAY).when.date).toBe(TODAY);
    expect(parseWhen("in 3 days", TODAY).when.date).toBe("2026-12-24");
    expect(parseWhen("in 2 weeks", TODAY).when.date).toBe("2027-01-04");
  });
  it("reads weekdays: bare is the next one, 'next' is the following week", () => {
    expect(parseWhen("tuesday", TODAY).when.date).toBe("2026-12-22");
    expect(parseWhen("monday", TODAY).when.date).toBe(TODAY);
    expect(parseWhen("friday", TODAY).when.date).toBe("2026-12-25");
    expect(parseWhen("next tuesday", TODAY).when.date).toBe("2026-12-29");
    expect(parseWhen("next monday", TODAY).when.date).toBe("2026-12-28");
    expect(parseWhen("on Wed", TODAY).when.date).toBe("2026-12-23");
    expect(parseWhen("next tuesday", "2026-12-23").when.date).toBe("2026-12-29"); // asked on a Wednesday
  });
  it("reads written and numeric dates", () => {
    expect(parseWhen("dec 28", TODAY).when.date).toBe("2026-12-28");
    expect(parseWhen("January 5th", TODAY).when.date).toBe("2027-01-05");
    expect(parseWhen("12/30", TODAY).when.date).toBe("2026-12-30");
    expect(parseWhen("2027-02-03", TODAY).when.date).toBe("2027-02-03");
  });
  it("reads times and parts of the day", () => {
    expect(parseWhen("monday at 9", TODAY).when).toEqual({ date: TODAY, part: "morning", minute: 540 });
    expect(parseWhen("tomorrow 2pm", TODAY).when).toMatchObject({ minute: 840, part: "afternoon" });
    expect(parseWhen("at 2:30 pm", TODAY).when.minute).toBe(870);
    expect(parseWhen("at 3", TODAY).when.minute).toBe(15 * 60);
    expect(parseWhen("10:15", TODAY).when.minute).toBe(615);
    expect(parseWhen("next tuesday morning", TODAY).when).toEqual({ date: "2026-12-29", part: "morning", minute: null });
    expect(parseWhen("this afternoon", TODAY).when.part).toBe("afternoon");
    expect(parseWhen("noon", TODAY).when.minute).toBe(720);
  });
  it("leaves the rest of the words for the name", () => {
    expect(parseWhen("gordon lemke next tuesday morning", TODAY).rest).toBe("gordon lemke");
  });
});

describe("parseCommand", () => {
  it("book", () => {
    const a = parseCommand("book Marisol Iyer", TODAY);
    expect(a).toMatchObject({ kind: "book", name: "marisol iyer", visit: { kind: "Cleaning and exam", minutes: 60 }, when: { date: null } });
    const b = parseCommand("book Gordon Lemke next Tuesday morning", TODAY);
    expect(b).toMatchObject({ kind: "book", name: "gordon lemke", when: { date: "2026-12-29", part: "morning" } });
    expect(parseCommand("schedule Ana Ruiz for a crown on Friday at 2pm", TODAY)).toMatchObject({ kind: "book", name: "ana ruiz", visit: { minutes: 90 }, when: { date: "2026-12-25", minute: 840 } });
    expect(parseCommand("book Lee Park filling 30 min tomorrow", TODAY)).toMatchObject({ name: "lee park", visit: { kind: "Filling", minutes: 30 } });
    expect(parseCommand("book", TODAY)).toMatchObject({ kind: "book", name: "" });
  });
  it("open a chart", () => {
    expect(parseCommand("open Marisol Iyer's chart", TODAY)).toEqual({ kind: "chart", name: "marisol iyer" });
    expect(parseCommand("open chart for Gordon Lemke", TODAY)).toEqual({ kind: "chart", name: "gordon lemke" });
    expect(parseCommand("show Gordon Lemke", TODAY)).toEqual({ kind: "chart", name: "gordon lemke" });
  });
  it("show lists", () => {
    expect(parseCommand("show denied claims", TODAY)).toMatchObject({ kind: "link", href: "/claims?status=rejected" });
    expect(parseCommand("show unpaid balances", TODAY)).toMatchObject({ kind: "link", href: "/billing/aging" });
    expect(parseCommand("show cases with the lab", TODAY)).toMatchObject({ kind: "link", href: "/cases" });
    expect(parseCommand("show recalls", TODAY)).toMatchObject({ href: "/schedule/recalls" });
  });
  it("go to a page the person can open", () => {
    expect(parseCommand("go to aging report", TODAY, pages)).toEqual({ kind: "go", target: "aging report" });
    expect(parseCommand("open schedule", TODAY, pages)).toEqual({ kind: "go", target: "schedule" });
    expect(parseCommand("go to the moon", TODAY, pages)).toBeNull();
  });
  it("returns null for what it cannot read", () => {
    expect(parseCommand("", TODAY)).toBeNull();
    expect(parseCommand("make it rain", TODAY)).toMatchObject({ kind: "book" }); // "make" is a booking verb; the card then asks for a patient
    expect(parseCommand("what is the weather", TODAY)).toBeNull();
  });
});

describe("lab eta", () => {
  it("adds up the remaining steps and shrinks as the case advances", () => {
    const now = new Date("2026-12-21T15:00:00Z");
    const early = predictReady("crown", "queued", now, 1), late = predictReady("crown", "curing", now);
    expect(early.remainingMin).toBeGreaterThan(late.remainingMin);
    expect(predictReady("crown", "delivered", now).remainingMin).toBe(0);
    expect(early.readyAt.getTime()).toBe(now.getTime() + early.remainingMin * 60_000);
  });
});
describe("plan explainer text", () => {
  it("has all three languages and a fallback, and no em dashes", () => {
    for (const l of ["en", "es", "hi"] as const) for (const lv of ["simple", "standard"] as const) { const x = describeProcedure("Crown, porcelain", l, lv); expect(x.length).toBeGreaterThan(10); expect(x).not.toMatch(/\u2014/); }
    expect(describeProcedure("Zzz", "es", "simple")).toMatch(/dentista/);
  });
});
