import { useRef, useState } from "react";
import {
  AlignLeft,
  ArrowRight,
  ChevronRight,
  Minus,
  Plus,
  ScanText,
} from "lucide-react";
import type { Pair } from "../lib/diffEngine";
import type { Summary } from "../lib/render";
import { percent, statuses, type ReviewStatus } from "../lib/report";
import { getStatusLabels, statusIcons, type Row, type T } from "../types";

function EditDetails({ summary, t }: { summary: Summary; t: T }) {
  const edits = summary.edits;
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  return (
    <>
      <div className="stats">
        <div>
          {t("变化像素", "Pixels changed")}
          <strong className={summary.different ? "red" : ""}>
            {percent(summary.percent)}
          </strong>
        </div>
        <div>
          {t("差异区域", "Regions")}
          <strong>{summary.regions.length}</strong>
        </div>
      </div>
      <div className="textTitle">
        <AlignLeft size={17} />
        {t("文本变更", "Text changes")}{" "}
        <span className="count">{edits?.length ?? "–"}</span>
      </div>
      {summary.textLayerChanged && (
        <p className="hintNote">
          {t(
            "仅一侧有文本层，另一侧可能为扫描图片。",
            "Only one side has a text layer; the other may be a scanned image.",
          )}
        </p>
      )}
      {summary.sizeChanged && (
        <p className="hintNote">
          {t("页面尺寸发生变化", "Page dimensions changed")}
        </p>
      )}
      {!summary.a || !summary.b ? (
        <p>
          {!summary.a
            ? t("新增页面", "Inserted page")
            : t("删除页面", "Removed page")}
        </p>
      ) : !edits ? (
        <p className="hintNote">
          {t(
            "扫描件或缺少文本层，已启用像素对比。如需文字级差异，请先进行 OCR 再重新上传。",
            "Scan / image-only page — pixel diff active. Run OCR first if you need text-level diffs.",
          )}
        </p>
      ) : !edits.length ? (
        <p>{t("未发现文本变更", "No text changes")}</p>
      ) : (
        <div ref={listRef}>
          {edits.map((edit, i) => (
            <article key={i}>
              <div className="cardtitle">
                <span className="num">{String(i + 1).padStart(2, "0")}</span>
                <span title={edit.context}>
                  {edit.context || t("正文", "Body")}
                </span>
                <small>
                  {edit.kind === "date"
                    ? t("日期", "Date")
                    : edit.kind === "number"
                      ? t("数值", "Number")
                      : t("文本", "Text")}
                </small>
              </div>
              {edit.before && (
                <div className="old">
                  <Minus size={14} />
                  <del>{edit.before}</del>
                </div>
              )}
              {edit.after && (
                <div className="new">
                  <Plus size={14} />
                  <span>{edit.after}</span>
                </div>
              )}
            </article>
          ))}
          {edits.length > 5 && (
            <button
              onClick={() => {
                const next = (selected + 1) % edits.length;
                setSelected(next);
                listRef.current?.children[next]?.scrollIntoView({
                  block: "nearest",
                });
              }}
            >
              {t("下一项", "Next edit")}
              <ChevronRight />
            </button>
          )}
        </div>
      )}
    </>
  );
}

type DetailsPaneProps = {
  pair?: Pair;
  summary?: Summary;
  row?: Row;
  pageKey: number;
  smartFallback: boolean;
  smartAlignActive: boolean;
  allScanned: boolean;
  totalChanged: number;
  t: T;
  onSignOff: (status: ReviewStatus) => void;
  onUpdateNote: (note: string) => void;
  onNextChanged: () => void;
};

export function DetailsPane({
  pair,
  summary,
  row,
  pageKey,
  smartFallback,
  smartAlignActive,
  allScanned,
  totalChanged,
  t,
  onSignOff,
  onUpdateNote,
  onNextChanged,
}: DetailsPaneProps) {
  const statusLabels = getStatusLabels(t);

  return (
    <aside className="details">
      <div className="heading">
        <ScanText />
        {t("差异详情", "Differences")}
        <span className="spacer" />
        {pair && (
          <span className="pair">
            A {pair.a ?? "–"} <ArrowRight /> B {pair.b ?? "–"}
          </span>
        )}
      </div>
      <div className="inspector">
        {smartFallback && smartAlignActive && (
          <p className="warning" role="status">
            {t(
              "页数较多或文本较少，智能对齐已回退为按页序配对。",
              "Smart alignment fell back to linear pairing (page limit or sparse text).",
            )}
          </p>
        )}
        {allScanned && (
          <p className="warning" role="status">
            {t(
              "未检测到可选文本层，整份文档已按扫描件像素对比。",
              "No selectable text layer detected; comparing full document visually as scans.",
            )}
          </p>
        )}
        {summary && row && (
          <>
            <div
              className="review"
              role="group"
              aria-label={t("审核状态", "Review status")}
            >
              {statuses.map((status) => {
                const Icon = statusIcons[status];
                return (
                  <button
                    key={status}
                    className={status}
                    aria-pressed={row.status === status}
                    onClick={() => onSignOff(status)}
                  >
                    <Icon aria-hidden="true" />
                    {statusLabels[status]}
                  </button>
                );
              })}
            </div>
            <textarea
              className="reviewNote"
              rows={2}
              maxLength={1000}
              aria-label={t("本页审核备注", "Reviewer note for this page")}
              placeholder={t(
                "可选：记录本页审核备注…",
                "Optional reviewer note for this page…",
              )}
              value={row.note ?? ""}
              onChange={(e) => onUpdateNote(e.target.value)}
            />
            <EditDetails summary={summary} key={pageKey} t={t} />
          </>
        )}
      </div>
      <div className="action">
        <button
          onClick={onNextChanged}
          disabled={!totalChanged}
          title={t("下一个变化页 (N)", "Next changed page (N)")}
        >
          {t("下一个变化页", "Next changed page")}
          <ChevronRight />
        </button>
      </div>
    </aside>
  );
}
