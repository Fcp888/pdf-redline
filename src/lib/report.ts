import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Summary } from "./render";
export const statuses = ["Unreviewed", "Verified", "Flagged"] as const;
export type ReviewStatus = (typeof statuses)[number];
export type ReviewRow = { summary: Summary; status: ReviewStatus; note?: string };
type ReviewedPage = Summary & { status: ReviewStatus; note?: string };

export function reviewReport(rows: ReviewRow[], changedOnly: boolean) {
  const changed = rows.filter((r) => r.summary.different);
  const pages = (changedOnly ? changed : rows).map(({ summary, status, note }) => {
    const cleanNote = note?.trim();
    return cleanNote ? { ...summary, status, note: cleanNote } : { ...summary, status };
  });
  return { pages, changed: changed.length, total: rows.length };
}

export const percent = (p: number) =>
  p > 0 && p < 0.01 ? "<0.01%" : p.toFixed(2) + "%";
export const label = (s: Summary) =>
  "A " + (s.a ?? "-") + "  /  B " + (s.b ?? "-");
const description = (s: Summary) =>
  label(s) +
  "     " +
  percent(s.percent) +
  "     B offset (" +
  s.dx +
  ", " +
  s.dy +
  ") px" +
  (s.textLayerChanged ? "     Text layer changed" : "") +
  (s.sizeChanged ? "     Size changed" : "") +
  (!s.a
    ? "     Inserted"
    : !s.b
      ? "     Deleted"
      : !s.edits
        ? "     Pixel only"
        : "");
const excerpt = (s: string) =>
  Array.from(s).length > 80 ? Array.from(s).slice(0, 79).join("") + "…" : s;
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// Keep untrusted PDF text in one table cell, including pipes after backslashes.
const cell = (value: string) =>
  escape(value.replace(/\s+/gu, " ").trim()).replace(
    /[\\|`*_\[\]~@#]/g,
    (c) => `&#${c.charCodeAt(0)};`,
  );

function changes(s: ReviewedPage) {
  if (!s.a && !s.note) return "Inserted page";
  if (!s.b && !s.note) return "Deleted page";
  const notes = [];
  if (!s.a) notes.push("Inserted page");
  if (!s.b) notes.push("Deleted page");
  if (s.note) notes.push(`**Note:** ${cell(s.note)}`);
  if (s.sizeChanged) notes.push("Page size changed");
  if (s.textLayerChanged) notes.push("Text layer changed");
  for (const e of s.edits ?? []) {
    const kind = { number: "Number", date: "Date", text: "Text" }[e.kind];
    const context = e.context ? " · " + cell(e.context) : "";
    notes.push(
      `**${kind}**${context} — ${cell(e.before) || "∅"} → ${cell(e.after) || "∅"}`,
    );
  }
  return (
    notes.join("<br>") ||
    (!s.different
      ? "Identical"
      : s.edits
        ? "Visual changes only"
        : "Pixel only (no text layer)")
  );
}

export function markdownReport({
  pages,
  changed,
  total,
}: ReturnType<typeof reviewReport>) {
  const counts = statuses.map(
    (status) => `${status} ${pages.filter((p) => p.status === status).length}`,
  );
  const lines = [
    "## PDF Redline review",
    "",
    `**${changed} / ${total} page pairs changed** · In this report: ${counts.join(" · ")}`,
    "",
  ];
  if (!pages.length) return [...lines, "No changed pages."].join("\n");
  return [
    ...lines,
    "| Pages | Area changed | B offset (x, y) px | Review | Changes |",
    "| --- | ---: | ---: | --- | --- |",
    ...pages.map(
      (s) =>
        `| ${label(s)} | ${escape(percent(s.percent))} | (${s.dx}, ${s.dy}) | ${s.status} | ${changes(s)} |`,
    ),
  ].join("\n");
}

export function htmlReport(rows: ReviewedPage[]) {
  return (
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>PDF Redline</title><style>body{font:16px/1.6 system-ui;max-width:850px;margin:5% auto;color:#203446;padding:20px;overflow-wrap:anywhere}article{border-top:1px solid #ccc;break-inside:avoid}del{color:#ba1545}ins{color:#00775d}</style><h1>PDF Redline</h1><p>Private · This report contains document excerpts. B offsets are rendered pixels.</p>` +
    rows
      .map(
        (s) =>
          "<article><h3>" +
          escape(description(s)) +
          "</h3>" +
          (s.different ? "Changed" : "Identical") +
          " · Review: " +
          s.status +
          (s.note ? "<p><strong>Note:</strong> " + escape(s.note) + "</p>" : "") +
          (s.edits ?? [])
            .map(
              (e) =>
                "<p>" +
                escape(e.context) +
                " <del>" +
                escape(e.before) +
                "</del> → <ins>" +
                escape(e.after) +
                "</ins></p>",
            )
            .join("") +
          "</article>",
      )
      .join("") +
    "</html>"
  );
}

export async function redline(
  rows: Summary[],
  render: (row: Summary) => Promise<Uint8Array>,
  changedOnly: boolean,
) {
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const dark = rgb(0.1, 0.18, 0.26),
    teal = rgb(0, 0.45, 0.38),
    rose = rgb(0.75, 0.11, 0.28);
  const changed = rows.filter((r) => r.different);
  function cover() {
    const p = pdf.addPage([612, 792]);
    p.drawText("PDF  /  REDLINE", {
      x: 42,
      y: 737,
      size: 13,
      font: bold,
      color: teal,
    });
    p.drawText("Comparison summary", {
      x: 42,
      y: 690,
      size: 28,
      font: bold,
      color: dark,
    });
    p.drawText(
      changed.length +
        " changed  /  " +
        rows.length +
        " page pairs      |      Red: removed     Teal: added     |     " +
        (changedOnly ? "Changed pages only" : "All pages"),
      { x: 42, y: 658, size: 11, font: normal, color: dark },
    );
    p.drawLine({
      start: { x: 42, y: 640 },
      end: { x: 570, y: 640 },
      thickness: 1,
      color: teal,
    });
    p.drawText(
      "Private   /   Excerpts may be shortened. Verify against the originals.                         " +
        pdf.getPageCount(),
      { x: 42, y: 32, size: 10, font: normal, color: dark },
    );
    return p;
  }
  let page = cover(),
    y = 610;
  for (const row of rows) {
    if (!row.different && !row.dx && !row.dy) continue;
    if (y < 125) {
      page = cover();
      y = 610;
    }
    page.drawText(description(row), {
      x: 42,
      y,
      size: 11,
      font: bold,
      color: dark,
    });
    y -= 21;
    for (const e of row.edits ?? []) {
      if (y < 108) {
        page = cover();
        y = 610;
        page.drawText(label(row) + " (continued)", {
          x: 42,
          y,
          size: 11,
          font: bold,
          color: dark,
        });
        y -= 21;
      }
      for (const [prefix, value, color] of [
        ["", e.context, dark],
        ["- ", e.before, rose],
        ["+ ", e.after, teal],
      ] as const) {
        if (!value) continue;
        const line = prefix + excerpt(value);
        if (/^[\x20-\x7e¥€…]+$/.test(line)) {
          page.drawText(line, {
            x: 53,
            y,
            size: Math.min(10, 510 / normal.widthOfTextAtSize(line, 1)),
            font: normal,
            color,
          });
        } else {
          // Browser fonts preserve non-WinAnsi glyphs without fetching a font.
          const c = document.createElement("canvas");
          c.width = 1530;
          c.height = 42;
          const ctx = c.getContext("2d")!;
          ctx.font = "30px sans-serif";
          ctx.fillStyle =
            prefix === "- " ? "#bc1d46" : prefix ? "#00745f" : "#24364c";
          ctx.fillText(line, 0, 32, 1530);
          page.drawImage(await pdf.embedPng(c.toDataURL()), {
            x: 53,
            y: y - 3,
            width: 510,
            height: 14,
          });
        }
        y -= 16;
      }
    }
    y -= 12;
  }
  for (const row of changedOnly ? changed : rows) {
    const img = await pdf.embedPng(await render(row));
    const landscape = img.width > img.height;
    const p = pdf.addPage(landscape ? [792, 612] : [612, 792]);
    const { width, height } = p.getSize();
    const fit = img.scaleToFit(width - 44, height - 76);
    p.drawText("PDF REDLINE    /    " + description(row), {
      x: 22,
      y: height - 31,
      size: 10,
      font: bold,
      color: dark,
    });
    p.drawImage(img, { x: (width - fit.width) / 2, y: 20, ...fit });
  }
  return pdf.save();
}
