import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronsLeftRight,
  Columns2,
  Eye,
  FileText,
  Layers,
  LoaderCircle,
  Maximize,
  Minus,
  Plus,
  SquareSplitHorizontal,
} from "lucide-react";
import { inkColor, type Palette } from "../lib/palette";
import { highlighted, type Preview } from "../lib/render";
import type { T } from "../types";

const modeIcons = [Layers, Columns2, SquareSplitHorizontal, Eye];

function Stage({
  view,
  mode,
  zoom,
  t,
  mask,
  palette,
}: {
  view: Preview;
  mode: number;
  zoom: number;
  t: T;
  mask: boolean;
  palette: Palette;
}) {
  const [position, setPosition] = useState(50);
  const [showB, setShowB] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { original, revised, summary } = view;
  const overlay = useMemo(
    () => highlighted(view, mask, palette),
    [view, mask, palette],
  );

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const nodes = mode === 0 ? [overlay] : [original, revised];
    nodes.forEach((canvas, i) => root.children[i]?.replaceChildren(canvas));
    return () => nodes.forEach((canvas) => canvas.remove());
  }, [mode, overlay, original, revised]);

  useEffect(() => {
    if (mode !== 3) return;
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.code === "Space" &&
        !document.querySelector("dialog[open]") &&
        !(e.target instanceof HTMLElement && e.target.isContentEditable) &&
        !(
          e.target instanceof HTMLElement &&
          (e.target.closest("a, input, textarea, select, .review") ||
            (e.target.closest("button") &&
              !e.target.closest('.modes button[aria-pressed="true"]')))
        )
      ) {
        e.preventDefault();
        if (!e.repeat) setShowB((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode]);

  return (
    <div className="scroll">
      <div
        ref={ref}
        className={"paper m" + mode}
        style={{
          width: zoom + "%",
          maxWidth: ((mode === 1 ? 1450 : 790) * zoom) / 100,
          aspectRatio: mode === 1 ? undefined : summary.w + "/" + summary.h,
        }}
      >
        <div className="sheet" />
        {mode !== 0 && (
          <div
            className="sheet second"
            style={{
              clipPath:
                mode === 2 ? "inset(0 0 0 " + position + "%)" : undefined,
              visibility: mode === 3 && !showB ? "hidden" : "visible",
            }}
          />
        )}
        {mode === 2 && (
          <>
            <div className="curtain" style={{ left: position + "%" }}>
              <ChevronsLeftRight />
            </div>
            <input
              aria-label={t("卷帘位置", "Curtain position")}
              type="range"
              value={position}
              onChange={(e) => setPosition(+e.target.value)}
            />
          </>
        )}
        {mode > 0 && mode < 3 && (
          <>
            <b className="tag">A</b>
            <b className="tag b">B</b>
          </>
        )}
      </div>
      {mode === 3 && (
        <button className="flip" onClick={() => setShowB((current) => !current)}>
          {showB ? "B" : "A"} · {t("空格切换", "Space to flip")}
        </button>
      )}
    </div>
  );
}

type ViewerPaneProps = {
  view?: Preview;
  pageKey: number;
  mode: number;
  zoom: number;
  mask: boolean;
  palette: Palette;
  hasError: boolean;
  t: T;
  onMode: (mode: number) => void;
  onZoom: (zoom: number) => void;
  onMask: (mask: boolean) => void;
  onPalette: (palette: Palette) => void;
};

export function ViewerPane({
  view,
  pageKey,
  mode,
  zoom,
  mask,
  palette,
  hasError,
  t,
  onMode,
  onZoom,
  onMask,
  onPalette,
}: ViewerPaneProps) {
  const modeNames = [
    t("叠加", "Overlay"),
    t("并排", "Side by side"),
    t("卷帘", "Curtain"),
    t("闪烁", "Flicker"),
  ];

  return (
    <section className="viewer">
      <div className="tools">
        <div
          className="modes"
          role="group"
          aria-label={t("视图模式", "View mode")}
        >
          {modeIcons.map((Icon, i) => (
            <button
              key={i}
              aria-label={modeNames[i]}
              aria-pressed={mode === i}
              onClick={() => onMode(i)}
              title={`${modeNames[i]} (${i + 1})`}
            >
              <Icon />
              <span>{modeNames[i]}</span>
            </button>
          ))}
        </div>
        <div
          className="zoom"
          role="group"
          aria-label={t("缩放控制", "Zoom controls")}
        >
          <button
            aria-label="−"
            title={t("缩小 (−)", "Zoom out (−)")}
            disabled={zoom <= 50}
            onClick={() => onZoom(Math.max(50, zoom - 10))}
          >
            <Minus />
          </button>
          <span className="zoomValue">{zoom}%</span>
          <button
            aria-label="+"
            title={t("放大 (+)", "Zoom in (+)")}
            disabled={zoom >= 300}
            onClick={() => onZoom(Math.min(300, zoom + 10))}
          >
            <Plus />
          </button>
          <button
            aria-label={t("适应宽度", "Fit width")}
            title={t("适应宽度 (0)", "Fit width (0)")}
            onClick={() => onZoom(100)}
          >
            <Maximize />
          </button>
        </div>
      </div>
      {view ? (
        <Stage
          mask={mask}
          palette={palette}
          view={view}
          key={pageKey}
          mode={mode}
          zoom={zoom}
          t={t}
        />
      ) : (
        <div className="pending">
          {hasError ? <FileText /> : <LoaderCircle className="loading" />}
        </div>
      )}
      <div className="legend">
        {mode === 0 ? (
          <>
            <span>
              <i style={{ background: inkColor(palette, "remove") }} />
              {t("删除", "Removed")}
            </span>
            <span>
              <i style={{ background: inkColor(palette, "add") }} />
              {t("新增", "Added")}
            </span>
            {!mask && (
              <span>
                <i />
                {t("未变更", "Unchanged")}
              </span>
            )}
            <label>
              <input
                type="checkbox"
                checked={mask}
                onChange={(e) => onMask(e.target.checked)}
              />
              {t("仅看差异", "Mask only")}
            </label>
            <label
              title={t(
                "高对比度配色：橙色删除，蓝色新增",
                "High contrast: orange for removals, blue for additions",
              )}
            >
              <input
                type="checkbox"
                checked={palette === "orangeBlue"}
                onChange={(e) =>
                  onPalette(e.target.checked ? "orangeBlue" : "redTeal")
                }
              />
              {t("高对比度（橙 / 蓝）", "High contrast (orange / blue)")}
            </label>
          </>
        ) : (
          <>
            A · {t("原始版", "Original")}　 B · {t("修订版", "Revised")}
            {mode === 3 && (
              <span className="legendHint">
                · {t("按空格键切换 A/B", "Press Space to toggle A/B")}
              </span>
            )}
          </>
        )}
      </div>
    </section>
  );
}
