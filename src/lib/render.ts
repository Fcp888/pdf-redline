import type { PDFDocumentProxy } from "pdfjs-dist";
import { applyPalette, inkColor, type Palette } from "./palette";
import { diffPixels, diffText, type Pair, type Options } from "./diffEngine";
export type Docs = [PDFDocumentProxy, PDFDocumentProxy];
export function surface(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  return ctx;
}
export async function compare(docs: Docs, pair: Pair, options: Options) {
  const pages = await Promise.all(
    [pair.a, pair.b].map((n, i) => (n ? docs[i].getPage(n) : null)),
  );
  const dimensions = pages.map((p) => p?.getViewport({ scale: 1 }));
  const width = Math.max(...dimensions.map((d) => d?.width ?? 0)),
    height = Math.max(...dimensions.map((d) => d?.height ?? 0));
  const scale = Math.min(
    2,
    2400 / Math.max(width, height),
    Math.sqrt(3200000 / (width * height)),
  );
  const w = Math.ceil(width * scale),
    h = Math.ceil(height * scale);
  const [a, b] = await Promise.all(
    pages.map(async (page) => {
      const ctx = surface(w, h);
      let text = "";
      if (page) {
        const viewport = page.getViewport({ scale });
        await page.render({ canvas: ctx.canvas, canvasContext: ctx, viewport })
          .promise;
        const content = await page.getTextContent();
        let y = NaN,
          end = NaN;
        for (const item of content.items)
          if ("str" in item) {
            const [, , , , left, top] = item.transform;
            if (Math.abs(top - y) > 2) text += "\n";
            else if (left - end > 1) text += " ";
            text += item.str + (item.hasEOL ? "\n" : "");
            y = top;
            end = left + item.width;
          }
        page.cleanup();
      }
      return { ctx, text, data: ctx.getImageData(0, 0, w, h).data };
    }),
  );
  const { overlay, ...stats } = diffPixels(a.data, b.data, w, h, options);
  const edits = diffText(a.text, b.text);
  const textLayerChanged = !!(
    pair.a &&
    pair.b &&
    !!a.text.trim() !== !!b.text.trim()
  );
  const painted = surface(w, h);
  const result = painted.createImageData(w, h);
  result.data.set(overlay);
  painted.putImageData(result, 0, 0);
  const aligned = surface(w, h);
  aligned.drawImage(b.ctx.canvas, stats.dx, stats.dy);
  const sizeChanged = !!(
    dimensions[0] &&
    dimensions[1] &&
    (dimensions[0].width !== dimensions[1].width ||
      dimensions[0].height !== dimensions[1].height)
  );
  const summary = {
    ...pair,
    ...stats,
    edits,
    w,
    h,
    scale,
    sizeChanged,
    textLayerChanged,
    different: !!(
      !pair.a ||
      !pair.b ||
      textLayerChanged ||
      sizeChanged ||
      stats.changed ||
      edits?.length
    ),
  };
  return {
    summary,
    original: a.ctx.canvas,
    revised: aligned.canvas,
    overlay: painted.canvas,
  };
}
export type Preview = Awaited<ReturnType<typeof compare>>;
export type Summary = Preview["summary"];
export function highlighted(
  view: Preview,
  mask = false,
  palette: Palette = "redTeal",
) {
  const { w, h, regions } = view.summary;
  const ctx = surface(w, h);
  ctx.drawImage(view.overlay, 0, 0);
  if (mask || palette !== "redTeal") {
    const image = ctx.getImageData(0, 0, w, h);
    applyPalette(image.data, palette, mask);
    ctx.putImageData(image, 0, 0);
  }
  for (const box of regions.slice(0, 400)) {
    const add = box.kind === "add";
    if (palette === "redTeal") {
      ctx.fillStyle = add ? "#08ad8117" : "#fa325714";
      ctx.strokeStyle = add ? "#009777" : "#ed4665";
    } else {
      ctx.strokeStyle = inkColor(palette, add ? "add" : "remove");
      ctx.fillStyle = inkColor(palette, add ? "add" : "remove", 0.08);
    }
    ctx.lineWidth = 2;
    ctx.setLineDash(box.kind === "remove" ? [6, 3] : []);
    ctx.beginPath();
    ctx.roundRect(box.x - 5, box.y - 4, box.width + 10, box.height + 8, 4);
    ctx.fill();
    ctx.stroke();
  }
  return ctx.canvas;
}
export function thumbnail(view: Preview) {
  const ctx = surface(
    216,
    Math.min(360, Math.round((216 * view.summary.h) / view.summary.w)),
  );
  ctx.drawImage(highlighted(view), 0, 0, 216, ctx.canvas.height);
  return ctx.canvas.toDataURL("image/png");
}
