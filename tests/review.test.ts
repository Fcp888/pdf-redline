import { describe, expect, it } from "vitest";
import type { Summary } from "../src/lib/render";
import {
  htmlReport,
  markdownReport,
  reviewReport,
  type ReviewRow,
} from "../src/lib/report";

const page: Summary = {
  a: 1,
  b: 1,
  dx: -8,
  dy: 6,
  w: 200,
  h: 200,
  scale: 2,
  percent: 0.0025,
  changed: 1,
  regions: [],
  different: true,
  sizeChanged: false,
  textLayerChanged: false,
  edits: [
    { kind: "number", context: "Rate", before: "10.00%", after: "18.00%" },
    { kind: "date", context: "Due", before: "", after: "2026-12-22" },
    { kind: "text", context: "Clause", before: "五年", after: "" },
  ],
};
const rows: ReviewRow[] = [
  { summary: page, status: "Flagged" },
  {
    summary: {
      ...page,
      a: 2,
      b: 2,
      different: false,
      changed: 0,
      percent: 0,
      edits: [],
    },
    status: "Verified",
  },
  {
    summary: { ...page, a: 3, b: 3, edits: null, percent: 12.3456 },
    status: "Unreviewed",
  },
];

describe("review exports", () => {
  it("keeps statuses with the original A/B pair and omits preview data in JSON", () => {
    const input = rows.map((r) => ({
      ...r,
      thumbnail: "private",
      pair: { a: 1, b: 1 },
    }));
    const { pages } = reviewReport(input, true);
    expect(JSON.parse(JSON.stringify({ pages })).pages).toEqual([
      { ...page, status: "Flagged" },
      { ...rows[2].summary, status: "Unreviewed" },
    ]);
    expect(page).not.toHaveProperty("status");
  });
  it("includes all three review states in standalone HTML and respects filtering", () => {
    const html = htmlReport(reviewReport(rows, false).pages, "zh-CN", {
      changed: 2,
      total: 3,
    });
    expect(html).toContain('<html lang="zh-CN">');
    expect(html).toContain("<strong>2 / 3 page pairs changed</strong>");
    expect(html).toContain("Unreviewed 1 · Verified 1 · Flagged 1");
    expect(html).toContain("Changed · Review: Flagged");
    expect(html).toContain("Identical · Review: Verified");
    expect(html).toContain("Changed · Review: Unreviewed");
    const changedOnlyHtml = htmlReport(reviewReport(rows, true).pages);
    expect(changedOnlyHtml).toContain('<html lang="en">');
    expect(changedOnlyHtml).toContain("Unreviewed 1 · Verified 0 · Flagged 1");
    expect(changedOnlyHtml).not.toContain("Identical · Review: Verified");
  });
  it("counts changed pairs against the full comparison and statuses against the selection", () => {
    const md = markdownReport(reviewReport(rows, true));
    expect(md).toContain("2 / 3 page pairs changed");
    expect(md).toContain("Unreviewed 1 · Verified 0 · Flagged 1");
    expect(md.match(/^\| A /gm)).toHaveLength(2);
    expect(md).not.toContain("A 2");
    const all = markdownReport(reviewReport(rows, false));
    expect(all).toContain("2 / 3 page pairs changed");
    expect(all).toContain("Unreviewed 1 · Verified 1 · Flagged 1");
    expect(all).toContain("| Verified | Identical |");
  });
  it("renders tiny areas, offsets, scanned pages, typed edits and one-sided changes", () => {
    const md = markdownReport(reviewReport(rows, true));
    expect(md).toContain("| &lt;0.01% | (-8, 6) | Flagged |");
    expect(md).toContain(
      "**Number** · Rate — 10.00% → 18.00%<br>**Date** · Due — ∅ → 2026-12-22",
    );
    expect(md).toContain("**Text** · Clause — 五年 → ∅");
    expect(md).toContain("12.35% | (-8, 6) | Unreviewed | Pixel only");
  });
  it("keeps Markdown syntax, multiline pipes and HTML from injecting cells or rows", () => {
    const edits = [
      {
        kind: "text" as const,
        context: "A\\|B\r\n|---|\t@team",
        before: "<script>&`*_~",
        after: "[link](url)\n#42 | 中文",
      },
    ];
    const md = markdownReport(
      reviewReport([{ summary: { ...page, edits }, status: "Verified" }], true),
    );
    const line = md.split("\n").at(-1)!;
    expect(line.match(/\|/g)).toHaveLength(6);
    expect(line).toContain("A&#92;&#124;B &#124;---&#124; &#64;team");
    expect(line).toContain("&lt;script&gt;&amp;&#96;&#42;&#95;&#126;");
    expect(line).toContain("&#91;link&#93;(url) &#35;42 &#124; 中文");
  });
  it.each([
    [{ a: null }, "Inserted page"],
    [{ b: null }, "Deleted page"],
    [
      { sizeChanged: true, textLayerChanged: true },
      "Page size changed<br>Text layer changed",
    ],
    [{ edits: [] }, "Visual changes only"],
  ] satisfies [Partial<Summary>, string][])(
    "describes %j without inventing text",
    (patch, expected) => {
      const summary = { ...page, edits: null, ...patch };
      expect(
        markdownReport(reviewReport([{ summary, status: "Verified" }], true)),
      ).toContain(expected);
    },
  );
  it("reports zero changes without an empty table", () => {
    const md = markdownReport(reviewReport([rows[1]], true));
    expect(md).toContain("0 / 1 page pairs changed");
    expect(md).toContain("No changed pages.");
    expect(md).not.toContain("|");
  });
});
