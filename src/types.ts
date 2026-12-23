import { CheckCircle2, Circle, Flag } from "lucide-react";
import type { Pair } from "./lib/diffEngine";
import type { ReviewRow, ReviewStatus } from "./lib/report";

export type Source = { name: string; data: Uint8Array };
export type Sources = [Source, Source];

export type Config = {
  autoAlign: boolean;
  tolerance: number;
  pageShift: number;
  start: number;
  smartAlign: boolean;
};

export const defaults: Config = {
  autoAlign: true,
  tolerance: 18,
  pageShift: 0,
  start: 1,
  smartAlign: false,
};

export const configKeys = Object.keys(defaults) as (keyof Config)[];

export type T = (zh: string, en: string) => string;

export type Row = ReviewRow & {
  pair: Pair;
  thumbnail: string;
};

export type ModalKind = "settings" | "export" | "demo";

export type Notice = {
  tone: "ok" | "warn" | "error";
  text: string;
};

export const statusIcons = {
  Unreviewed: Circle,
  Verified: CheckCircle2,
  Flagged: Flag,
} as const;

export function getStatusLabels(t: T): Record<ReviewStatus, string> {
  return {
    Unreviewed: t("待审核", "Unreviewed"),
    Verified: t("已核实", "Verified"),
    Flagged: t("需复核", "Flagged"),
  };
}

export function triggerDownload(
  data: BlobPart,
  filename: string,
  mimeType: string,
) {
  const url = URL.createObjectURL(new Blob([data], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Verify the first 1 KiB contains a %PDF- header per PDF spec allowance. */
export function hasPdfHeader(data: Uint8Array): boolean {
  const limit = Math.min(data.length, 1024);
  for (let i = 0; i <= limit - 5; i++) {
    if (
      data[i] === 0x25 && // %
      data[i + 1] === 0x50 && // P
      data[i + 2] === 0x44 && // D
      data[i + 3] === 0x46 && // F
      data[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

export type AppError =
  | { kind: "empty"; fileName: string }
  | { kind: "not-pdf"; fileName: string }
  | { kind: "encrypted"; detail: string }
  | { kind: "corrupt"; detail: string }
  | { kind: "generic"; detail: string };

export function classifyPdfError(error: unknown, fileName?: string): AppError {
  const err = error as { name?: string; message?: string } | null;
  const name = err?.name ?? "";
  const detail = error instanceof Error ? error.message : String(error);
  if (name === "PasswordException" || /password|encrypt/i.test(detail)) {
    return { kind: "encrypted", detail };
  }
  if (
    name === "InvalidPDFException" ||
    name === "MissingPDFException" ||
    name === "FormatError" ||
    /invalid pdf|corrupt|xref|header/i.test(detail)
  ) {
    return { kind: "corrupt", detail: fileName ? `${fileName}: ${detail}` : detail };
  }
  return { kind: "generic", detail: fileName ? `${fileName}: ${detail}` : detail };
}

export function formatAppError(err: AppError, t: T): string {
  switch (err.kind) {
    case "empty":
      return t(
        `文件「${err.fileName}」为空（0 字节）。请确认文件已保存完整后重新上传，或点击「重新加载示例」。`,
        `“${err.fileName}” is empty (0 bytes). Make sure the file saved properly and retry, or reload the demo.`,
      );
    case "not-pdf":
      return t(
        `文件「${err.fileName}」不是有效的 PDF（缺少 %PDF- 文件头）。请选择 .pdf 文档，或点击「重新加载示例」。`,
        `“${err.fileName}” is not a valid PDF (missing %PDF- header). Select a .pdf file, or reload the demo.`,
      );
    case "encrypted":
      return t(
        `该 PDF 受密码保护，暂不支持直接打开。请先用阅读器另存为无密码副本，再点击 A/B 槽位重新上传。（${err.detail}）`,
        `Password-protected PDFs are not supported. Save an unlocked copy first, then click slot A/B to upload again. (${err.detail})`,
      );
    case "corrupt":
      return t(
        `PDF 已损坏或结构异常，无法读取页面。请尝试重新导出或“打印为 PDF”后再上传，或点击「重新加载示例」。（${err.detail}）`,
        `The PDF appears damaged or truncated. Re-export or print it to PDF and try again, or reload the demo. (${err.detail})`,
      );
    case "generic":
      return t(
        `操作失败，请检查文件是否损坏或加密，或点击「重新加载示例」。（${err.detail}）`,
        `Operation failed. Check whether the file is damaged or encrypted, or reload the demo. (${err.detail})`,
      );
  }
}

export function formatSessionError(error: unknown, t: T): string {
  if (error instanceof SyntaxError) {
    return t(
      "无法载入会话：文件不是有效的 JSON。请选择通过「保存审核会话 JSON」导出的文件。",
      "Could not load session: file is not valid JSON. Choose a file saved by “Save Session JSON”.",
    );
  }
  const msg = error instanceof Error ? error.message : String(error);
  const mappings: [RegExp, string, string][] = [
    [
      /schemaVersion|Unsupported session/i,
      "会话格式版本不受支持。请使用最新版 PDF Redline 重新保存会话。",
      "Unsupported session format or version. Re-save the session with this version of PDF Redline.",
    ],
    [
      /missing document metadata/i,
      "会话缺少文档信息，可能不是审核会话文件。",
      "Session is missing document metadata. Verify you selected a review session JSON.",
    ],
    [
      /beyond PDF A/i,
      "会话引用的页码超出当前 PDF A 的总页数。请先确认是否打开了正确的原始版 PDF。",
      "Session references a page beyond PDF A. Verify the matching original PDF is open.",
    ],
    [
      /beyond PDF B/i,
      "会话引用的页码超出当前 PDF B 的总页数。请先确认是否打开了正确的修订版 PDF。",
      "Session references a page beyond PDF B. Verify the matching revised PDF is open.",
    ],
  ];
  for (const [pattern, zh, en] of mappings) {
    if (pattern.test(msg)) {
      return t(`无法载入会话：${zh}`, `Could not load session: ${en}`);
    }
  }
  return t(
    `无法载入会话：${msg}。请确认选择的是本工具导出的会话 JSON。`,
    `Could not load session: ${msg} Verify you selected a JSON exported by this tool.`,
  );
}
