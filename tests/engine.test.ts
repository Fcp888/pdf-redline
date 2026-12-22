import { describe, it, expect } from "vitest";
import { diffPixels, diffText, pairPages } from "../src/lib/diffEngine";
const W = 120,
  H = 96;
const blank = () => new Uint8ClampedArray(W * H * 4).fill(255);
const mark = (a: Uint8ClampedArray, x: number, y: number, v = 0) =>
  a.fill(v, (y * W + x) * 4, (y * W + x) * 4 + 3);
const compare = (
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  autoAlign = false,
  tolerance = 0,
) => diffPixels(a, b, W, H, { autoAlign, tolerance });
describe("pixel layer", () => {
  it("rejects mismatched lengths", () =>
    expect(() => compare(blank(), blank().slice(4))).toThrow());
  it("returns a faded gray unchanged page", () => {
    const a = blank();
    mark(a, 0, 0);
    const r = compare(a, a, true);
    expect(r).toMatchObject({ percent: 0, regions: [], dx: 0, dy: 0 });
    expect([...r.overlay.slice(0, 4)]).toEqual([54, 54, 54, 255]);
  });
  it("handles transparent pixels as white", () =>
    expect(compare(blank(), blank().fill(0)).changed).toBe(0));
  it("uses an inclusive tolerance per channel", () => {
    const a = blank();
    a[0] -= 18;
    expect(compare(a, blank(), false, 18).changed).toBe(0);
    expect(compare(a, blank(), false, 17).changed).toBe(1);
  });
  it("distinguishes a deleted stroke and an added stroke by hue and region label", () => {
    const a = blank(),
      b = blank();
    mark(a, 0, 0);
    mark(b, 30, 0);
    const r = compare(a, b);
    expect([...r.overlay.slice(0, 4)]).toEqual([224, 33, 79, 255]);
    expect([...r.overlay.slice(120, 124)]).toEqual([0, 128, 121, 255]);
    expect(r.regions.map((x) => x.kind)).toEqual(["remove", "add"]);
    expect(r.percent).toBeCloseTo(200 / (W * H));
  });
  it("groups neighboring strokes without joining distant ones or wrapping the row", () => {
    const b = blank();
    for (const x of [0, 5, 6, 12, 119]) mark(b, x, 9);
    mark(b, 0, 14);
    expect(compare(blank(), b).regions).toEqual([
      { x: 0, y: 6, width: 18, height: 12, kind: "add" },
      { x: 114, y: 6, width: 6, height: 6, kind: "add" },
    ]);
  });
  it("handles a dense page as one region", () => {
    const a = blank();
    for (let i = 0; i < a.length; i += 4) a[i] = 0;
    expect(compare(a, blank()).regions).toHaveLength(1);
  });
  function pattern(dx: number, dy: number) {
    const a = blank();
    for (let x = 15; x < 97; x++)
      for (let y = 17; y < 72; y++)
        if ((x * 7 + y * 3) % 37 < 3 || x === 19 || y === 49)
          mark(a, x + dx, y + dy);
    return a;
  }
  it.each([
    [2, -3],
    [12, 12],
    [-9, 7],
    [8, 6],
  ])("recovers (%s, %s) without residual changes", (x, y) => {
    const a = pattern(0, 0),
      b = pattern(x, y);
    expect(compare(a, b).changed).toBeGreaterThan(0);
    expect(compare(a, b, true)).toMatchObject({ dx: -x, dy: -y, changed: 0 });
  });
  it("aligns off-white scans without treating paper noise as edge ink", () => {
    const a = pattern(0, 0),
      b = pattern(-7, 11);
    for (const data of [a, b])
      for (let i = 0; i < data.length; i += 4)
        if (data[i]) data.fill(243 + (i % 11), i, i + 3);
    expect(compare(a, b, true, 18)).toMatchObject({
      dx: 7,
      dy: -11,
      changed: 0,
    });
  });
  it("preserves a single changed pixel after alignment", () => {
    const b = pattern(4, 5);
    mark(b, 10, 22);
    expect(compare(pattern(0, 0), b, true).changed).toBe(1);
  });
  it("refuses to hide a new mark beyond the alignment boundary", () => {
    const b = pattern(6, 0);
    mark(b, 0, 25);
    expect(compare(pattern(0, 0), b, true).dx).toBe(0);
  });
});
describe("text layer", () => {
  it("finds one digit and date edits", () => {
    expect(
      diffText("Rate 10.00% by 2026-10-01", "Rate 18.00% by 2026-11-01"),
    ).toMatchObject([
      { before: "10.00%", after: "18.00%", kind: "number" },
      { kind: "date" },
    ]);
  });
  it("preserves currency and grouping", () =>
    expect(diffText("￥12,800", "￥18,200")).toMatchObject([
      { before: "￥12,800", after: "￥18,200" },
    ]));
  it("ignores spacing between CJK characters", () =>
    expect(diffText("合 同 第三 条", "合同第三条")).toEqual([]));
  it("isolates deleted clauses", () =>
    expect(diffText("甲方应当保密。签名", "甲方签名")).toMatchObject([
      { before: "应当保密。", after: "" },
    ]));
  it("detects insertions at the end", () =>
    expect(diffText("Pay now", "Pay now in full")).toMatchObject([
      { before: "", after: "in full" },
    ]));
  it("falls back on scans", () => expect(diffText("text", "  ")).toBeNull());
  it("bounds dense text work", () =>
    expect(diffText("x ".repeat(3000), "z ".repeat(3000))).toHaveLength(1));
});
describe("pairing", () => {
  it("retains a middle insertion", () =>
    expect(pairPages(3, 4, 1, 2)).toEqual([
      { a: 1, b: 1 },
      { a: null, b: 2 },
      { a: 2, b: 3 },
      { a: 3, b: 4 },
    ]));
  it("retains deletions and unmatched tails", () =>
    expect(pairPages(4, 1, -1)).toEqual([
      { a: 1, b: null },
      { a: 2, b: 1 },
      { a: 3, b: null },
      { a: 4, b: null },
    ]));
});
