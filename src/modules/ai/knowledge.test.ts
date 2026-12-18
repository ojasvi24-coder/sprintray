import { describe, expect, it } from "vitest";
import { chunkMarkdown, loadKnowledge, tokenize } from "./knowledge";

const kb = loadKnowledge();
const top = (q: string) => kb.search(q, 1)[0]?.doc;

describe("knowledge base retriever", () => {
  it("chunks by second-level heading and keeps the document title", () => {
    const c = chunkMarkdown("x", "# Title\n\nintro\n\n## One\naaa\n\n## Two\nbbb");
    expect(c.map((x) => x.title)).toEqual(["Title", "Title: One", "Title: Two"]);
  });
  it("stems simple plurals and endings", () => {
    expect(tokenize("Cancelling hours")).toEqual(["cancell", "hour"]);
  });
  it("finds the right document for practice questions", () => {
    expect(top("what are your office hours on Friday")).toBe("hours-and-location");
    expect(top("how much is the late cancellation fee")).toBe("cancellation-policy");
    expect(top("do you take payment plans")).toBe("payment-and-insurance");
    expect(top("what should I do after a filling")).toBe("post-visit-care-general");
    expect(top("how do I get a copy of my records")).toBe("privacy-and-records");
    expect(top("what should a new patient bring")).toBe("new-patients");
  });
  it("returns nothing for a question the documents do not cover", () => {
    expect(kb.search("quantum chromodynamics lattice", 3)).toEqual([]);
  });
  it("returns a heading-level chunk with the matching text", () => {
    expect(kb.search("missed visit fee", 1)[0].text).toContain("$50");
  });
});
