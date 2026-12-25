import { useState } from "react";
import {
  Copy,
  Download,
  FileText,
  LoaderCircle,
  LockKeyhole,
  Upload,
} from "lucide-react";
import type { Pair } from "../lib/diffEngine";
import { compare, highlighted, type Docs } from "../lib/render";
import {
  htmlReport,
  markdownReport,
  redline,
  reviewReport,
} from "../lib/report";
import {
  buildSession,
  parseSession,
  sha256Hex,
  type ReviewSession,
} from "../lib/session";
import {
  classifyPdfError,
  formatSessionError,
  triggerDownload,
  type AppError,
  type Config,
  type Notice,
  type Row,
  type Sources,
  type T,
} from "../types";

type ExportPanelProps = {
  files?: Sources;
  docs?: Docs;
  config: Config;
  pairs: Pair[];
  rows: Row[];
  ready: boolean;
  busy: string;
  changedOnly: boolean;
  t: T;
  onChangedOnly: (value: boolean) => void;
  onBusy: (value: string) => void;
  onError: (err: AppError) => void;
  onRestoreSession: (session: ReviewSession) => void;
  onClose: () => void;
};

export function ExportPanel({
  files,
  docs,
  config,
  pairs,
  rows,
  ready,
  busy,
  changedOnly,
  t,
  onChangedOnly,
  onBusy,
  onError,
  onRestoreSession,
  onClose,
}: ExportPanelProps) {
  const [copied, setCopied] = useState(false);
  const [manualCopy, setManualCopy] = useState("");
  const [sessionNotice, setSessionNotice] = useState<Notice | null>(null);
  const maxSessionBytes = 5 * 1024 * 1024;

  async function copyMarkdown() {
    if (busy || !ready) return;
    const text = markdownReport(reviewReport(rows, changedOnly));
    onBusy("markdown");
    setCopied(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setManualCopy("");
    } catch {
      setManualCopy(text);
    } finally {
      onBusy("");
    }
  }

  async function saveSession() {
    if (!files || !docs || busy || !ready) return;
    onBusy("session");
    try {
      const [hashA, hashB] = await Promise.all([
        sha256Hex(files[0].data),
        sha256Hex(files[1].data),
      ]);
      const payload = buildSession({
        a: { name: files[0].name, sha256: hashA, pages: docs[0].numPages },
        b: { name: files[1].name, sha256: hashB, pages: docs[1].numPages },
        config,
        pairs,
        rows,
      });
      triggerDownload(
        JSON.stringify(payload, null, 2),
        "pdf-redline-session.json",
        "application/json",
      );
      setSessionNotice({
        tone: "ok",
        text: t(
          "已导出审核会话 JSON（仅含文件名、哈希、页对、状态与备注，不含 PDF 原文）。",
          "Session JSON saved (no PDF bytes or text excerpts).",
        ),
      });
    } catch (e) {
      setSessionNotice({
        tone: "error",
        text:
          t("无法保存会话：", "Could not save session: ") +
          (e instanceof Error ? e.message : String(e)),
      });
    } finally {
      onBusy("");
    }
  }

  async function loadSession(file: File | undefined) {
    if (!file || !files || !docs || busy) return;
    if (file.size > maxSessionBytes) {
      setSessionNotice({
        tone: "error",
        text: t(
          "无法载入会话：文件超过 5 MB 大小限制。",
          "Could not load session: file exceeds the 5 MB limit.",
        ),
      });
      return;
    }
    onBusy("session");
    try {
      const [raw, hashA, hashB] = await Promise.all([
        file.text(),
        sha256Hex(files[0].data),
        sha256Hex(files[1].data),
      ]);
      const { session: loaded, hashMismatch } = parseSession(raw, {
        pagesA: docs[0].numPages,
        pagesB: docs[1].numPages,
        hashA,
        hashB,
      });
      onRestoreSession(loaded);
      setSessionNotice(
        hashMismatch
          ? {
              tone: "warn",
              text: t(
                "已载入会话，但当前 PDF 的 SHA-256 与会话记录不一致，请核对文件是否匹配。",
                "Session loaded, but SHA-256 differs from the recorded PDFs. Verify files match.",
              ),
            }
          : {
              tone: "ok",
              text: t(
                `已恢复 ${loaded.reviews.length} 条审核记录。`,
                `Restored ${loaded.reviews.length} review record(s).`,
              ),
            },
      );
    } catch (e) {
      setSessionNotice({
        tone: "error",
        text: formatSessionError(e, t),
      });
    } finally {
      onBusy("");
    }
  }

  async function download(format: "pdf" | "html" | "json") {
    if (!docs || busy || !ready) return;
    onBusy(format);
    try {
      let data: BlobPart;
      if (format === "pdf") {
        data = new Uint8Array(
          await redline(
            rows,
            async (row) => {
              const canvas = highlighted(await compare(docs, row, config));
              const png = await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob((blob) =>
                  blob ? resolve(blob) : reject(Error("PNG encoding failed")),
                ),
              );
              return new Uint8Array(await png.arrayBuffer());
            },
            changedOnly,
          ),
        );
      } else {
        const report = reviewReport(rows, changedOnly);
        data =
          format === "html"
            ? htmlReport(report.pages, t("zh-CN", "en"), {
                changed: report.changed,
                total: report.total,
              })
            : JSON.stringify({ config, pages: report.pages }, null, 2);
      }
      triggerDownload(
        data,
        "pdf-redline." + format,
        format === "html" ? "text/html" : "application/" + format,
      );
    } catch (e) {
      onError(classifyPdfError(e));
    } finally {
      onBusy("");
      onClose();
    }
  }

  return (
    <div className="body">
      <p className="warning">
        <LockKeyhole />
        {t(
          "报告包含原文摘录，PDF 还包含页面图像。分享前请检查敏感信息。",
          "Reports contain excerpts and PDFs include page images. Check sensitive content before sharing.",
        )}
      </p>
      <label>
        <input
          disabled={!!busy}
          type="checkbox"
          checked={changedOnly}
          onChange={(e) => {
            onChangedOnly(e.target.checked);
            setCopied(false);
            setManualCopy("");
          }}
        />
        {t("仅导出有变化的页面", "Changed pages only")}
      </label>
      <button className="format" disabled={!!busy || !ready} onClick={copyMarkdown}>
        <Copy />
        {t("复制 Markdown 审阅摘要", "Copy Markdown Review Summary")}
      </button>
      <div role="status">
        {copied && t("已复制到剪贴板", "Copied to clipboard")}
        {manualCopy &&
          t(
            "无法访问剪贴板，请手动复制下方摘要。",
            "Clipboard unavailable. Copy the selected summary below.",
          )}
      </div>
      {manualCopy && (
        <textarea
          aria-label={t("Markdown 审阅摘要", "Markdown review summary")}
          readOnly
          autoFocus
          rows={5}
          value={manualCopy}
          onFocus={(e) => e.target.select()}
        />
      )}
      {(["pdf", "html", "json"] as const).map((format) => (
        <button
          key={format}
          className="format"
          disabled={!!busy || !ready}
          onClick={() => void download(format)}
        >
          {busy === format ? (
            <LoaderCircle className="loading" />
          ) : (
            <FileText />
          )}
          {format === "pdf"
            ? t("带标注的 PDF", "Annotated PDF")
            : format.toUpperCase()}
          <span className="spacer" />
          <Download />
        </button>
      ))}
      <div className="sessionActions">
        <button
          className="format"
          disabled={!!busy || !ready}
          onClick={() => void saveSession()}
        >
          <Download />
          {t("保存审核会话 JSON", "Save Session JSON")}
        </button>
        <label className="format fileBtn">
          <Upload />
          {t("载入审核会话", "Load Session")}
          <input
            type="file"
            accept=".json,application/json"
            disabled={!!busy}
            onChange={(e) => {
              void loadSession(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {sessionNotice && (
        <p
          className={
            sessionNotice.tone === "warn"
              ? "warning"
              : "notice " + sessionNotice.tone
          }
          role="status"
        >
          {sessionNotice.text}
        </p>
      )}
    </div>
  );
}
