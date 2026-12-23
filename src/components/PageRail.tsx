import { useEffect } from "react";
import { Check, LoaderCircle, PanelLeft } from "lucide-react";
import type { Pair } from "../lib/diffEngine";
import { percent } from "../lib/report";
import { getStatusLabels, statusIcons, type Row, type T } from "../types";

type PageRailProps = {
  pairs: Pair[];
  rows: Row[];
  index: number;
  t: T;
  onSelect: (index: number) => void;
};

export function PageRail({ pairs, rows, index, t, onSelect }: PageRailProps) {
  const statusLabels = getStatusLabels(t);

  useEffect(() => {
    const item = document.querySelector<HTMLElement>(".thumb.selected");
    const strip = item?.parentElement;
    if (!item || !strip) return;
    const rect = item.getBoundingClientRect();
    const container = strip.getBoundingClientRect();
    if (rect.bottom > container.bottom || rect.top < container.top) {
      strip.scrollTop += rect.top - container.top;
    }
    if (rect.right > container.right || rect.left < container.left) {
      strip.scrollLeft += rect.left - container.left;
    }
  }, [index]);

  return (
    <aside className="pages">
      <div className="heading">
        <PanelLeft />
        {t("页面", "Pages")}
        <span className="count">{pairs.length}</span>
      </div>
      <nav aria-label={t("页面缩略图", "Page thumbnails")}>
        {pairs.map((p, i) => {
          const row = rows[i];
          const summary = row?.summary;
          const StatusIcon = row ? statusIcons[row.status] : null;
          return (
            <button
              key={i}
              className={"thumb" + (i === index ? " selected" : "")}
              aria-current={i === index ? "page" : undefined}
              title={"A " + (p.a ?? "–") + " ↔ B " + (p.b ?? "–")}
              onClick={() => onSelect(i)}
            >
              <div>
                {row ? (
                  <img src={row.thumbnail} alt="" />
                ) : (
                  <LoaderCircle className="loading" />
                )}
              </div>
              <span>
                {i + 1}
                <small className={summary?.different ? "changed" : ""}>
                  {!summary ? (
                    "…"
                  ) : summary.different ? (
                    summary.percent ? (
                      percent(summary.percent)
                    ) : (
                      t("有变更", "Edited")
                    )
                  ) : (
                    <>
                      <Check />
                      {t("相同", "Same")}
                    </>
                  )}
                </small>
              </span>
              {row && StatusIcon && (
                <small className={"signoff " + row.status}>
                  <StatusIcon aria-hidden="true" />
                  {statusLabels[row.status]}
                </small>
              )}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
