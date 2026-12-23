import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { demo } from "../src/lib/demo";

test("review status follows page pairs across views and exports, then resets on swap", async ({
  page,
}) => {
  // Exercise clipboard success and denial without replacing the user's clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          if (document.body.dataset.copied) throw new Error("Denied");
          document.body.dataset.copied = text;
        },
      },
    });
  });
  await page.goto("./");
  await page.getByText("EN", { exact: true }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const thumbs = page.locator(".thumb");
  await expect(button("Export report")).toBeEnabled();
  await button("Flagged").click();
  await expect(thumbs.first()).toContainText("Flagged");
  const contrast = page.getByLabel("High contrast", { exact: false });
  await contrast.focus();
  await page.keyboard.press("Space");
  await expect(contrast).toBeChecked();
  await page.getByLabel("Mask only").check();
  await expect(page.locator(".legend i").first()).toHaveCSS(
    "background-color",
    "rgb(213, 94, 0)",
  );
  await thumbs.nth(1).click();
  await button("Verified").click();
  await thumbs.first().click();
  await expect(button("Flagged")).toHaveAttribute("aria-pressed", "true");
  await button("Export report").click();
  const copy = button("Copy Markdown Review Summary");
  await copy.click();
  await expect(page.getByRole("status")).toContainText("Copied to clipboard");
  await expect(page.locator("body")).toHaveAttribute(
    "data-copied",
    /3 \/ 4 page pairs changed.*Verified 0 · Flagged 1/,
  );
  await page.getByLabel("Changed pages only").uncheck();
  await copy.click();
  await expect(
    page.getByRole("textbox", { name: "Markdown review summary" }),
  ).toHaveValue(/Verified 1 · Flagged 1/);
  const pending = page.waitForEvent("download");
  await button("JSON").click();
  const data = JSON.parse(await readFile(await (await pending).path(), "utf8"));
  expect(data.pages.map((p: { status: string }) => p.status)).toEqual([
    "Flagged",
    "Verified",
    "Unreviewed",
    "Unreviewed",
  ]);
  await button("Swap A / B").click();
  await expect(thumbs.locator(".Unreviewed")).toHaveCount(4);
});

test("subpath demo, inspection controls and local PDF export", async ({
  page,
}) => {
  const failures: string[] = [];
  page.on("pageerror", (err) => failures.push(err.message));
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1:4184/pdf-redline/") ||
      r.method() !== "GET"
    )
      failures.push(r.url());
  });
  page.on("response", (r) => {
    if (!r.ok()) failures.push(r.url());
  });
  await page.goto("./");
  await expect(page.locator("footer")).toContainText("对比完成3 / 4");
  await expect(page.locator(".new")).toHaveText([
    "¥18,200",
    "15 days",
    "18.00%",
  ]);
  await expect(page.locator("nav .thumb")).toHaveCount(4);
  await page.getByText("EN", { exact: true }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Side by side").click();
  await expect(page.locator(".sheet canvas")).toHaveCount(2);
  await button("Curtain").click();
  await page.getByRole("slider").fill("65");
  await expect(page.locator(".second")).toHaveCSS("clip-path", /65%/);
  await button("Flicker").click();
  await page.keyboard.press("Space");
  await expect(page.locator(".flip")).toContainText("B");
  await button("Overlay").click();
  await page.getByText("Mask only").click();
  await button("Next changed page").click();
  await expect(page.locator(".old")).toContainText("five years");
  await expect(page.locator("footer")).toContainText("(-8, -6)");
  await button("Export report").click();
  const pending = page.waitForEvent("download");
  await button("Annotated PDF").click();
  const file = await pending;
  const pdf = await PDFDocument.load(await readFile(await file.path()));
  expect(pdf.getPageCount()).toBe(4);
  expect(failures).toEqual([]);
});
test("file replacement, pairing and recovery from a bad PDF", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator("footer")).toContainText("对比完成3 / 4");
  const b = page.getByLabel("PDF B", { exact: true });
  await b.setInputFiles({
    name: "bad.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  const doc = await PDFDocument.load(await demo(false));
  doc.insertPage(1, [600, 800]);
  await b.setInputFiles({
    name: "insert.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await expect(page.locator("footer")).toContainText("对比完成4 / 5");
  await page.locator(".settings").click();
  await page.getByLabel("起始页").fill("2");
  await page.getByLabel("页面偏移").fill("1");
  await page.getByText("应用设置").click();
  await expect(page.locator("footer")).toContainText("对比完成1 / 5");
  await page.locator(".action button").click();
  await expect(page.locator(".inspector")).toContainText("新增页面");
  await page.locator(".swap").click();
  await expect(page.locator("footer")).toContainText("对比完成1 / 5");
  await page.locator(".action button").click();
  await expect(page.locator(".inspector")).toContainText("删除页面");
});

test("safe keyboard shortcuts, Escape dialog close, error recovery, and mobile 390x844 layout", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator("footer")).toContainText("对比完成3 / 4");

  // Shortcuts must not hijack typing inside reviewer notes.
  const note = page.getByLabel("本页审核备注");
  await note.click();
  await note.fill("note 2 n j k");
  await expect(page.locator(".pair")).toContainText("A 1");

  // Safe shortcuts work outside inputs.
  await note.blur();
  await page.keyboard.press("n");
  await expect(page.locator(".pair")).toContainText("A 3");
  await page.keyboard.press("2");
  await expect(page.getByRole("button", { name: "并排" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Escape closes dialogs cleanly.
  await page.locator(".settings").click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);

  // One-click demo recovery from a non-PDF file.
  await page.getByLabel("PDF A", { exact: true }).setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("hello world"),
  });
  await expect(page.getByRole("alert")).toContainText("不是有效的 PDF");

  // Mobile 390x844 has zero horizontal overflow even with guide and alert visible.
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // Dismiss error via one-click reload demo.
  await page.getByRole("button", { name: "重新加载示例" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator("footer")).toContainText("对比完成3 / 4");
});
