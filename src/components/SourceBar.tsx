import { useState } from "react";
import {
  ArrowLeftRight,
  ChevronRight,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import type { Docs } from "../lib/render";
import type { Config, Sources, T } from "../types";

type SourceBarProps = {
  files?: Sources;
  docs?: Docs;
  config: Config;
  busy: boolean;
  isDemo: boolean;
  showGuide: boolean;
  t: T;
  onLoadFile: (file: File | undefined, slot: number) => void;
  onSwap: () => void;
  onOpenSettings: () => void;
  onDismissGuide: () => void;
};

export function SourceBar({
  files,
  docs,
  config,
  busy,
  isDemo,
  showGuide,
  t,
  onLoadFile,
  onSwap,
  onOpenSettings,
  onDismissGuide,
}: SourceBarProps) {
  const [drag, setDrag] = useState(-1);
  const swapLabel = t("交换 A / B", "Swap A / B");

  return (
    <>
      <div className="sources">
        {[0, 1].map((i) => {
          const isTarget = drag === i;
          return (
            <div className="slot" key={i}>
              {i === 1 && (
                <button
                  className="swap"
                  title={swapLabel}
                  aria-label={swapLabel}
                  disabled={!files || busy}
                  onClick={onSwap}
                >
                  <ArrowLeftRight />
                </button>
              )}
              <label
                title={t(
                  "点击选择或拖入 PDF 文件",
                  "Click or drop a PDF to replace",
                )}
                className={
                  "source" +
                  (i ? " green" : "") +
                  (isTarget ? " drag" : "")
                }
                onDragEnter={(e) => {
                  e.preventDefault();
                  setDrag(i);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(i);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDrag(-1);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(-1);
                  onLoadFile(e.dataTransfer.files[0], i);
                }}
              >
                <b>{i ? "B" : "A"}</b>
                <div className="info">
                  <span>
                    {i ? t("修订版", "Revised") : t("原始版", "Original")}
                  </span>
                  <strong>{files?.[i].name ?? "…"}</strong>
                </div>
                {docs && (
                  <span className="meta">
                    {docs[i].numPages} {t("页", "pages")}
                  </span>
                )}
                <span className="dropCue">
                  {t("点击或拖入替换", "Drop or click")}
                </span>
                <Upload />
                <input
                  disabled={busy}
                  aria-label={i ? "PDF B" : "PDF A"}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={(e) => {
                    onLoadFile(e.target.files?.[0], i);
                    e.target.value = "";
                  }}
                />
                {isTarget && (
                  <div className="dropOverlay" aria-hidden="true">
                    {i
                      ? t("松开替换为修订版 B", "Drop to replace Revised B")
                      : t("松开替换为原始版 A", "Drop to replace Original A")}
                  </div>
                )}
              </label>
            </div>
          );
        })}
        <button
          className="settings"
          disabled={busy}
          onClick={onOpenSettings}
          title={t(
            "调整容差、自动对齐与插删页配对",
            "Adjust tolerance, alignment and page shift",
          )}
        >
          <SlidersHorizontal />
          {t("对比设置", "Settings")}
          {!!config.pageShift && " " + config.pageShift}
        </button>
      </div>
      {showGuide && (
        <div className="guide" role="region" aria-label={t("使用步骤", "Quick steps")}>
          <span className="guideBadge">
            {isDemo
              ? t("当前为示例合同", "Viewing demo contract")
              : t("三步完成对比", "3-step workflow")}
          </span>
          <ol>
            <li>
              <strong>1</strong>
              {t("放两份 PDF 到 A/B", "Drop PDFs into A & B")}
            </li>
            <ChevronRight aria-hidden="true" />
            <li>
              <strong>2</strong>
              {t("自动对齐看红绿差异", "Auto-align & inspect red/teal diffs")}
            </li>
            <ChevronRight aria-hidden="true" />
            <li>
              <strong>3</strong>
              {t("导出审阅报告", "Export review report")}
            </li>
          </ol>
          <button
            className="guideClose"
            aria-label={t("隐藏提示", "Dismiss guide")}
            onClick={onDismissGuide}
          >
            <X />
          </button>
        </div>
      )}
    </>
  );
}
