import { describe, expect, it } from "vitest";
import { alignPagesBySignature, pageSignature } from "../src/lib/pageAlign";
import { buildSession, parseSession } from "../src/lib/session";
import { markdownReport, reviewReport, htmlReport } from "../src/lib/report";
import type { Summary } from "../src/lib/render";

function makeSummary(a: number | null, b: number | null, different = true): Summary {
  return {
    a,
    b,
    dx: 0,
    dy: 0,
    changed: different ? 10 : 0,
    percent: different ? 0.5 : 0,
    regions: [],
    edits: [],
    w: 100,
    h: 100,
    scale: 1,
    sizeChanged: false,
    textLayerChanged: false,
    different,
  };
}

describe("page alignment by text fingerprint", () => {
  it("aligns multiple separate insertions and deletions without cascading shifts", () => {
    const a = [
      "Section 1 Definitions and scope of agreement",
      "Section 2 Payment schedule total fee 12800 yuan",
      "Section 3 Deprecated legacy clause removed entirely",
      "Section 4 Confidentiality and data protection obligations",
      "Section 5 Governing law and dispute resolution arbitration",
    ].map(pageSignature);
    const b = [
      "Section 1 Definitions and scope of agreement",
      "Appendix A Newly inserted cover schedule for project",
      "Section 2 Payment schedule total fee 18200 yuan",
      "Section 4 Confidentiality and data protection obligations",
      "Exhibit B Additional security compliance requirements",
      "Section 5 Governing law and dispute resolution arbitration",
    ].map(pageSignature);

    const result = alignPagesBySignature(a, b)!;
    expect(result.inserted).toBe(2);
    expect(result.deleted).toBe(1);
    expect(result.pairs).toEqual([
      { a: 1, b: 1 },
      { a: null, b: 2 },
      { a: 2, b: 3 },
      { a: 3, b: null },
      { a: 4, b: 4 },
      { a: null, b: 5 },
      { a: 5, b: 6 },
    ]);
  });

  it("handles CJK clauses and blank pages cleanly", () => {
    const a = ["第一条 合同总金额与付款期限约定", "第二条 保密义务与违约责任条款"].map(pageSignature);
    const b = ["第一条 合同总金额与付款期限约定", "", "第二条 保密义务与违约责任条款"].map(pageSignature);
    const result = alignPagesBySignature(a, b)!;
    expect(result.pairs).toEqual([
      { a: 1, b: 1 },
      { a: null, b: 2 },
      { a: 2, b: 3 },
    ]);
  });

  it("guards memory budget for oversized page matrices", () => {
    const many = Array.from({ length: 210 }, () => pageSignature("page"));
    expect(alignPagesBySignature(many, many)).toBeNull();
  });
});

describe("resumable review session JSON and notes", () => {
  it("round-trips statuses and notes without storing PDF bytes or text excerpts", () => {
    const session = buildSession({
      a: { name: "orig.pdf", sha256: "aaa", pages: 2 },
      b: { name: "rev.pdf", sha256: "bbb", pages: 3 },
      config: { autoAlign: true, tolerance: 18, pageShift: 0, start: 1, smartAlign: true },
      pairs: [
        { a: 1, b: 1 },
        { a: null, b: 2 },
        { a: 2, b: 3 },
      ],
      rows: [
        { pair: { a: 1, b: 1 }, status: "Flagged", note: "Verify fee bump" },
        { pair: { a: null, b: 2 }, status: "Unreviewed", note: "" },
        { pair: { a: 2, b: 3 }, status: "Verified", note: "Approved by legal" },
      ],
    });
    const raw = JSON.stringify(session);
    expect(raw).not.toContain("PRIVATE");
    expect(session.reviews).toHaveLength(2);

    const parsed = parseSession(raw, { pagesA: 2, pagesB: 3, hashA: "aaa", hashB: "bbb" });
    expect(parsed.hashMismatch).toBe(false);
    expect(parsed.session.config.smartAlign).toBe(true);
    expect(parsed.session.reviews[0]).toEqual({
      key: "1:1",
      status: "Flagged",
      note: "Verify fee bump",
    });

    const mismatch = parseSession(raw, { pagesA: 2, pagesB: 3, hashA: "zzz", hashB: "bbb" });
    expect(mismatch.hashMismatch).toBe(true);
  });

  it("rejects out-of-range page numbers and invalid statuses", () => {
    const bad = JSON.stringify({
      schemaVersion: 1,
      documents: {
        a: { name: "a.pdf", sha256: "1", pages: 1 },
        b: { name: "b.pdf", sha256: "2", pages: 1 },
      },
      config: { autoAlign: true, tolerance: 18, pageShift: 0, start: 1 },
      pairs: [{ a: 5, b: 1 }],
      reviews: [],
    });
    expect(() => parseSession(bad, { pagesA: 1, pagesB: 1 })).toThrow(/beyond PDF A/);
  });

  it("includes escaped reviewer notes in Markdown and HTML reports", () => {
    const rep = reviewReport(
      [
        {
          summary: makeSummary(1, 1),
          status: "Flagged",
          note: "Check <script> | amount",
        },
      ],
      true,
    );
    const md = markdownReport(rep);
    expect(md).toContain("**Note:** Check &lt;script&gt; &#124; amount");
    const html = htmlReport(rep.pages);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt; | amount");
  });
});
