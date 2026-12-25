import { it, expect, vi, afterEach } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { PDFDocument } from "pdf-lib";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { demo } from "../src/lib/demo";
import {
  compare,
  highlighted,
  type Docs,
  type Summary,
} from "../src/lib/render";
import { pairPages } from "../src/lib/diffEngine";
import {
  redline,
  htmlReport,
  markdownReport,
  reviewReport,
} from "../src/lib/report";

afterEach(() => vi.unstubAllGlobals());
it("escapes markup in standalone HTML", () => {
  const html = htmlReport([
    {
      status: "Unreviewed",
      a: 1,
      b: 1,
      percent: 0,
      edits: [
        { context: "<svg>", before: "<script>", after: "A&B", kind: "text" },
      ],
    } as Summary & { status: "Unreviewed" },
  ]);
  expect(html).not.toContain("<script>");
  expect(html).toContain("&lt;svg&gt;");
  expect(html).toContain("A&amp;B");
});
it("compares the actual demo and reopens annotated exports", async () => {
  const tasks = await Promise.all(
    [false, true].map(async (revised) =>
      getDocument({
        data: await demo(revised),
        standardFontDataUrl:
          resolve("node_modules/pdfjs-dist/standard_fonts") + "/",
        useSystemFonts: false,
        stopAtErrors: true,
      }),
    ),
  );
  const docs = (await Promise.all(tasks.map((task) => task.promise))) as Docs;
  vi.stubGlobal("document", { createElement: () => createCanvas(1, 1) });
  try {
    const rows: Summary[] = [],
      images = new Map<Summary, Uint8Array>();
    for (const pair of pairPages(4, 4)) {
      const v = await compare(docs, pair, { autoAlign: true, tolerance: 18 });
      rows.push(v.summary);
      if (pair.a === 1) {
        const { w, h } = v.summary;
        const original = v.overlay.toDataURL();
        for (const mask of [false, true]) {
          const canvas = highlighted(v, mask, "orangeBlue");
          const pixels = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
          let orange = 0,
            blue = 0,
            gray = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            const r = pixels[i],
              g = pixels[i + 1],
              b = pixels[i + 2];
            if (r > 180 && g < 120 && b < 40) orange++;
            if (b > 85 && b < 140 && r < 40 && g < 80) blue++;
            if (r === g && g === b && r < 200) gray++;
          }
          expect(orange).toBeGreaterThan(0);
          expect(blue).toBeGreaterThan(0);
          expect(gray > 0).toBe(!mask);
        }
        expect(v.overlay.toDataURL()).toBe(original);
      }
      images.set(
        v.summary,
        Buffer.from(highlighted(v).toDataURL().split(",")[1], "base64"),
      );
    }
    const render = async (s: Summary) => images.get(s)!;
    if (process.env.REVIEW_PDF) {
      console.log(
        rows.map((r) => ({
          ...r,
          regions: r.regions.length,
          edits: JSON.stringify(r.edits),
        })),
      );
      writeFileSync("tmp/review.pdf", await redline(rows, render, false));
    }
    expect(rows.map((s) => s.different)).toEqual([true, false, true, true]);
    expect(rows[0].edits?.map((e) => e.after)).toEqual([
      "¥18,200",
      "15 days",
      "18.00%",
    ]);
    expect(rows[2]).toMatchObject({ dx: -8, dy: -6 });
    expect(rows[2].edits?.[0].before).toContain("five years");
    expect(rows[3].edits?.[0].after).toContain("INTERNAL USE");
    const md = markdownReport(
      reviewReport(
        rows.map((summary) => ({
          summary,
          status: summary.a === 1 ? "Flagged" : "Unreviewed",
        })),
        true,
      ),
    );
    expect(md).toContain("3 / 4 page pairs changed");
    expect(md).toContain("¥12,800 → ¥18,200");
    expect(md).toContain("(-8, -6) | Unreviewed");
    expect(md).toContain("five years");
    for (const [filter, count] of [
      [false, 5],
      [true, 4],
    ] as const) {
      const pdf = await PDFDocument.load(await redline(rows, render, filter));
      expect(pdf.getPageCount()).toBe(count);
    }
    const reviewedPdf = await PDFDocument.load(
      await redline(
        rows.map((summary) => ({
          summary,
          status:
            summary.a === 1
              ? "Flagged"
              : summary.a === 2
                ? "Verified"
                : "Unreviewed",
          note:
            summary.a === 1
              ? "Check interest rate"
              : summary.a === 2
                ? "已核对无误\n第二行备注"
                : undefined,
        })),
        render,
        false,
      ),
    );
    expect(reviewedPdf.getPageCount()).toBe(5);
  } finally {
    await Promise.all(tasks.map((task) => task.destroy()));
  }
}, 30000);

it("finds a lone rate change across 50 pages and keeps a blank page identical", async () => {
  async function fixture(revised: boolean) {
    const doc = await PDFDocument.create();
    for (let n = 1; n <= 50; n++) {
      const p = doc.addPage([600, 800]);
      if (n !== 4) {
        p.drawText("SERVICE AGREEMENT  /  " + n, { x: 60, y: 720, size: 22 });
        p.drawText(
          "Annual interest: " + (n === 47 && revised ? "18.00%" : "10.00%"),
          { x: 60, y: 640, size: 14 },
        );
      }
    }
    return getDocument({
      data: await doc.save(),
      standardFontDataUrl:
        resolve("node_modules/pdfjs-dist/standard_fonts") + "/",
      useSystemFonts: false,
    });
  }
  const tasks = await Promise.all([fixture(false), fixture(true)]);
  const docs = (await Promise.all(tasks.map((t) => t.promise))) as Docs;
  vi.stubGlobal("document", { createElement: () => createCanvas(1, 1) });
  try {
    const changed: number[] = [];
    for (const pair of pairPages(50, 50)) {
      const { summary } = await compare(docs, pair, {
        autoAlign: true,
        tolerance: 18,
      });
      if (summary.different) changed.push(pair.a!);
      if (pair.a === 4) expect(summary.edits).toBeNull();
      if (pair.a === 47) {
        expect(summary.changed).toBeGreaterThan(0);
        expect(summary.edits?.[0].after).toBe("18.00%");
      }
    }
    expect(changed).toEqual([47]);
  } finally {
    await Promise.all(tasks.map((t) => t.destroy()));
  }
}, 60000);
