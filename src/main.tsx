import { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeftRight,
  Download,
  ShieldCheck,
  FlaskConical,
  Upload,
  SlidersHorizontal,
  Layers,
  Columns2,
  SquareSplitHorizontal,
  Eye,
  Minus,
  Plus,
  Maximize,
  Check,
  ChevronRight,
  ScanText,
  Crosshair,
  ChevronDown,
  X,
  FileText,
  LockKeyhole,
  ArrowRight,
  ChevronsLeftRight,
  AlignLeft,
  PanelLeft,
  CheckCircle2,
  TriangleAlert,
  LoaderCircle,
  Circle,
  Flag,
  Copy,
} from "lucide-react";
import { pairPages, type Pair } from "./lib/diffEngine";
import { alignPagesBySignature, pageSignature } from "./lib/pageAlign";
import {
  buildSession,
  pairKey,
  parseSession,
  sha256Hex,
  type SessionReviewEntry,
} from "./lib/session";
import { open } from "./lib/open";
import {
  compare,
  thumbnail,
  highlighted,
  type Docs,
  type Summary,
  type Preview,
} from "./lib/render";
import { demo } from "./lib/demo";
import {
  redline,
  htmlReport,
  markdownReport,
  reviewReport,
  percent,
  statuses,
  type ReviewRow,
  type ReviewStatus,
} from "./lib/report";
import { inkColor, type Palette } from "./lib/palette";
import logo from "../mark.svg";
import "./style.css";

type Source = { name: string; data: Uint8Array };
type Sources = [Source, Source];
const defaults = {
  autoAlign: true,
  tolerance: 18,
  pageShift: 0,
  start: 1,
  smartAlign: false,
};
const configKeys = Object.keys(defaults) as (keyof typeof defaults)[];
type T = (zh: string, en: string) => string;
type Row = ReviewRow & {
  pair: ReturnType<typeof pairPages>[number];
  thumbnail: string;
};
const statusIcons = {
  Unreviewed: Circle,
  Verified: CheckCircle2,
  Flagged: Flag,
};
const modes = [Layers, Columns2, SquareSplitHorizontal, Eye];
function Viewer({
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
  const [position, setPosition] = useState(50),
    [showB, flip] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { original, revised, summary: s } = view;
  const overlay = useMemo(
    () => highlighted(view, mask, palette),
    [view, mask, palette],
  );
  useEffect(() => {
    const root = ref.current!;
    const nodes = mode === 0 ? [overlay] : [original, revised];
    nodes.forEach((canvas, i) => root.children[i].replaceChildren(canvas));
    return () => nodes.forEach((c) => c.remove());
  }, [mode, overlay, original, revised]);
  useEffect(() => {
    if (mode !== 3) return;
    function key(e: KeyboardEvent) {
      if (
        e.code === "Space" &&
        !document.querySelector("dialog[open]") &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLElement && e.target.closest(".review"))
      ) {
        e.preventDefault();
        if (!e.repeat) flip((v) => !v);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [mode]);
  return (
    <div className="scroll">
      <div
        ref={ref}
        className={"paper m" + mode}
        style={{
          width: zoom + "%",
          maxWidth: ((mode === 1 ? 1450 : 790) * zoom) / 100,
          aspectRatio: mode === 1 ? undefined : s.w + "/" + s.h,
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
        <button className="flip" onClick={() => flip((v) => !v)}>
          {showB ? "B" : "A"} · {t("空格切换", "Space to flip")}
        </button>
      )}
    </div>
  );
}

function Details({ s, t }: { s: Summary; t: T }) {
  const edits = s.edits;
  const [at, select] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  return (
    <>
      <div className="stats">
        <div>
          {t("变化像素", "Pixels changed")}
          <strong className={s.different ? "red" : ""}>
            {percent(s.percent)}
          </strong>
        </div>
        <div>
          {t("差异区域", "Regions")}
          <strong>{s.regions.length}</strong>
        </div>
      </div>
      <div className="textTitle">
        <AlignLeft size={17} />
        {t("文本变更", "Text changes")}{" "}
        <span className="count">{edits?.length ?? "–"}</span>
      </div>
      {s.textLayerChanged && (
        <p>{t("仅一侧有文本层", "Only one side has a text layer")}</p>
      )}
      {s.sizeChanged && (
        <p>{t("页面尺寸发生变化", "Page dimensions changed")}</p>
      )}
      {!s.a || !s.b ? (
        <p>
          {!s.a
            ? t("新增页面", "Inserted page")
            : t("删除页面", "Removed page")}
        </p>
      ) : !edits ? (
        <p>
          {t(
            "扫描件或缺少文本层，已启用像素对比",
            "Scan / image-only page — pixel diff active",
          )}
        </p>
      ) : !edits.length ? (
        <p>{t("未发现文本变更", "No text changes")}</p>
      ) : (
        <div ref={list}>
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
                const n = (at + 1) % edits.length;
                select(n);
                list.current?.children[n].scrollIntoView({ block: "nearest" });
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

function App() {
  const [en, language] = useState(false),
    t: T = (zh, enText) => (en ? enText : zh);
  const [files, setFiles] = useState<Sources>(),
    [docs, setDocs] = useState<Docs>(),
    [rows, setRows] = useState<Row[]>([]),
    [view, setView] = useState<Preview>();
  const [config, configure] = useState(defaults),
    [index, go] = useState(0),
    [mode, switchMode] = useState(0),
    [zoom, resize] = useState(100);
  const [error, fail] = useState(""),
    [busy, setBusy] = useState(""),
    [changedOnly, filter] = useState(true);
  const [session, newSession] = useState(0);
  const [modal, setModal] = useState<"settings" | "export" | "demo">(
    "settings",
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, edit] = useState(config);
  const [mask, toggleMask] = useState(false);
  const [palette, setPalette] = useState<Palette>("redTeal");
  const [copied, setCopied] = useState(false);
  const [manualCopy, setManualCopy] = useState("");
  const [sessionNotice, setSessionNotice] = useState("");
  const [smartPairs, setSmartPairs] = useState<Pair[] | null>(null);
  const [smartFallback, setSmartFallback] = useState(false);
  const [restoredPairs, setRestoredPairs] = useState<Pair[] | null>(null);
  const pendingReviews = useRef<Map<string, SessionReviewEntry> | null>(null);
  const [drag, hover] = useState(-1);
  const statusLabels = {
    Unreviewed: t("待审核", "Unreviewed"),
    Verified: t("已核实", "Verified"),
    Flagged: t("需复核", "Flagged"),
  };
  function show(type: typeof modal) {
    edit(config);
    setModal(type);
    newSession((n) => n + 1);
    dialog.current?.showModal();
  }
  const names = [
    t("叠加", "Overlay"),
    t("并排", "Side by side"),
    t("卷帘", "Curtain"),
    t("闪烁", "Flicker"),
  ];
  const pairs = useMemo(
    () =>
      !docs
        ? []
        : restoredPairs
          ? restoredPairs
          : config.smartAlign && smartPairs
            ? smartPairs
            : pairPages(
                docs[0].numPages,
                docs[1].numPages,
                config.pageShift,
                config.start,
              ),
    [docs, config, smartPairs, restoredPairs],
  );
  const pair = pairs[index],
    s = rows[index]?.pair === pair ? rows[index]?.summary : undefined;
  function signOff(status: ReviewStatus) {
    setRows((current) =>
      current.map((row) => (row.pair === pair ? { ...row, status } : row)),
    );
  }
  function updateNote(note: string) {
    setRows((current) =>
      current.map((row) => (row.pair === pair ? { ...row, note } : row)),
    );
  }
  const total = rows.filter((r) => r.summary.different).length,
    ready =
      !!pairs.length &&
      rows[0]?.pair === pairs[0] &&
      rows.length === pairs.length;
  const problem = (e: unknown) =>
    fail(e instanceof Error ? e.message : String(e));
  async function example() {
    try {
      setBusy("demo");
      const [a, b] = await Promise.all([demo(false), demo(true)]);
      setFiles([
        { name: "Service Agreement_v1.pdf", data: a },
        { name: "Service Agreement_v2.pdf", data: b },
      ]);
      configure(defaults);
      setSmartPairs(null);
      setSmartFallback(false);
      setRestoredPairs(null);
      pendingReviews.current = null;
      go(0);
      switchMode(0);
      resize(100);
      toggleMask(false);
    } catch (e) {
      problem(e);
    } finally {
      setBusy("");
    }
  }
  useEffect(() => {
    void example();
  }, []);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-CN";
    document.title =
      "PDF Redline · " + t("离线 PDF 对比", "Offline PDF comparison");
  }, [en]);
  useEffect(() => {
    setDocs(undefined);
    setSmartPairs(null);
    setSmartFallback(false);
    setRestoredPairs(null);
    pendingReviews.current = null;
    fail("");
    go(0);
    first.current = undefined;
    if (!files) return;
    let active = true;
    const tasks = files.map((file) => open(file.data));
    Promise.all(tasks.map((task) => task.promise))
      .then((pdfs) => {
        if (active) setDocs(pdfs as Docs);
      })
      .catch((e) => {
        if (active) problem(e);
      });
    return () => {
      active = false;
      tasks.forEach((task) => void task.destroy());
    };
  }, [files]);
  useEffect(() => {
    if (!docs || !config.smartAlign || restoredPairs) {
      if (!config.smartAlign) {
        setSmartPairs(null);
        setSmartFallback(false);
      }
      return;
    }
    let active = true;
    async function extractSignatures(doc: Docs[0]) {
      const sigs = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        let text = "";
        for (const item of content.items) {
          if ("str" in item) text += item.str + " ";
        }
        page.cleanup();
        sigs.push(pageSignature(text));
      }
      return sigs;
    }
    Promise.all([extractSignatures(docs[0]), extractSignatures(docs[1])])
      .then(([a, b]) => {
        if (!active) return;
        const aligned = alignPagesBySignature(a, b);
        setSmartFallback(aligned === null);
        setSmartPairs(
          aligned?.pairs ??
            pairPages(docs[0].numPages, docs[1].numPages, config.pageShift, config.start),
        );
      })
      .catch(() => {
        if (active) {
          setSmartFallback(true);
          setSmartPairs(
            pairPages(docs[0].numPages, docs[1].numPages, config.pageShift, config.start),
          );
        }
      });
    return () => {
      active = false;
    };
  }, [docs, config.smartAlign, config.pageShift, config.start, restoredPairs]);
  // Keep thumbnails and summaries only. Re-render on demand.
  const first = useRef<Preview | undefined>(undefined);
  useEffect(() => {
    setRows([]);
    first.current = undefined;
    if (!docs || (config.smartAlign && !restoredPairs && !smartPairs)) return;
    let active = true;
    fail("");
    async function scan(docs: Docs) {
      const saved = pendingReviews.current;
      for (const p of pairs) {
        const v = await compare(docs, p, config);
        if (!active) return;
        if (p === pairs[0]) first.current = v;
        const hit = saved?.get(pairKey(p));
        const row: Row = {
          pair: p,
          summary: v.summary,
          thumbnail: thumbnail(v),
          status: hit?.status ?? "Unreviewed",
          ...(hit?.note ? { note: hit.note } : {}),
        };
        setRows((rows) => [...rows, row]);
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (!active) return;
      }
      pendingReviews.current = null;
    }
    scan(docs).catch((e) => {
      if (active) problem(e);
    });
    return () => {
      active = false;
    };
  }, [pairs, docs, config, restoredPairs, smartPairs]);
  useEffect(() => {
    setView(undefined);
    if (!docs || !s || !pair) return;
    if (first.current?.summary === s) {
      setView(first.current);
      first.current = undefined;
      return;
    }
    let active = true;
    compare(docs, pair, config)
      .then((v) => {
        if (active) setView(v);
      })
      .catch((e) => {
        if (active) problem(e);
      });
    return () => {
      active = false;
    };
  }, [s, docs, pair, config]);
  useEffect(() => {
    const item = document.querySelector<HTMLElement>(".thumb.selected");
    const strip = item?.parentElement;
    if (!item || !strip) return;
    const r = item.getBoundingClientRect(),
      container = strip.getBoundingClientRect();
    if (r.bottom > container.bottom || r.top < container.top)
      strip.scrollTop += r.top - container.top;
    if (r.right > container.right || r.left < container.left)
      strip.scrollLeft += r.left - container.left;
  }, [index]);
  async function load(file: File | undefined, i: number) {
    if (!file || !files || busy) return;
    setBusy("file");
    try {
      const next: Sources = [...files];
      next[i] = {
        name: file.name,
        data: new Uint8Array(await file.arrayBuffer()),
      };
      setFiles(next);
      setSmartPairs(null);
      setRestoredPairs(null);
      pendingReviews.current = null;
      configure({ ...config, start: 1, pageShift: 0 });
    } catch (e) {
      problem(e);
    } finally {
      setBusy("");
    }
  }
  async function copyMarkdown() {
    if (busy || !ready) return;
    const text = markdownReport(reviewReport(rows, changedOnly));
    setBusy("markdown");
    setCopied(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setManualCopy("");
    } catch {
      setManualCopy(text);
    } finally {
      setBusy("");
    }
  }
  async function saveSession() {
    if (!files || !docs || busy || !ready) return;
    setBusy("session");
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
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(payload, null, 2)], {
          type: "application/json",
        }),
      );
      a.download = "pdf-redline-session.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      setSessionNotice(
        t("已导出审核会话（不含 PDF 内容）", "Session JSON saved (no PDF bytes)."),
      );
    } catch (e) {
      setSessionNotice(
        t("无法保存会话：", "Could not save session: ") +
          (e instanceof Error ? e.message : String(e)),
      );
    } finally {
      setBusy("");
    }
  }
  async function loadSession(file: File | undefined) {
    if (!file || !files || !docs || busy) return;
    setBusy("session");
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
      pendingReviews.current = new Map(loaded.reviews.map((r) => [r.key, r]));
      setRestoredPairs(loaded.pairs);
      configure({
        autoAlign: loaded.config.autoAlign,
        tolerance: loaded.config.tolerance,
        pageShift: loaded.config.pageShift,
        start: loaded.config.start,
        smartAlign: Boolean(loaded.config.smartAlign),
      });
      go(0);
      setSessionNotice(
        hashMismatch
          ? t(
              "已载入会话，但 PDF 的 SHA-256 与会话记录不一致，请核对文件是否匹配。",
              "Session loaded, but SHA-256 differs from the recorded PDFs. Verify files match.",
            )
          : t(
              `已恢复 ${loaded.reviews.length} 条审核记录。`,
              `Restored ${loaded.reviews.length} review record(s).`,
            ),
      );
    } catch (e) {
      setSessionNotice(
        t("无法载入会话：", "Could not load session: ") +
          (e instanceof Error ? e.message : String(e)),
      );
    } finally {
      setBusy("");
    }
  }
  async function download(format: string) {
    if (!docs || busy || !ready) return;
    setBusy(format);
    try {
      let data: BlobPart;
      if (format === "pdf") {
        data = new Uint8Array(
          await redline(
            rows.map((r) => r.summary),
            async (row) => {
              const canvas = highlighted(await compare(docs, row, config));
              const png = await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob((blob) =>
                  blob ? resolve(blob) : reject(Error("PNG")),
                ),
              );
              return new Uint8Array(await png.arrayBuffer());
            },
            changedOnly,
          ),
        );
      } else {
        const { pages } = reviewReport(rows, changedOnly);
        data =
          format === "html"
            ? htmlReport(pages)
            : JSON.stringify({ config, pages }, null, 2);
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([data], {
          type: format === "html" ? "text/html" : "application/" + format,
        }),
      );
      a.download = "pdf-redline." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch (e) {
      problem(e);
    } finally {
      setBusy("");
      dialog.current?.close();
    }
  }
  function next() {
    for (let n = 1; n <= rows.length; n++) {
      const idx = (index + n) % rows.length;
      if (rows[idx]?.summary.different) {
        go(idx);
        break;
      }
    }
  }
  const settings = t("对比设置", "Settings"),
    exportTitle = t("导出报告", "Export report"),
    tryDemo = t("篡改合同示例", "Try tampered contract demo");
  const swap = t("交换 A / B", "Swap A / B");
  return (
    <>
      <header>
        <div className="brand">
          <img src={logo} alt="" />
          PDF Redline
        </div>
        <div className="privacy">
          <ShieldCheck />
          {t("本地处理 · 零上传", "Local only · No uploads")}
        </div>
        <div className="spacer" />
        <button
          disabled={!!busy}
          className="sample"
          onClick={() => show("demo")}
        >
          <FlaskConical />
          {tryDemo}
        </button>
        <div className="lang">
          <button
            className={!en ? "active" : ""}
            onClick={() => language(false)}
          >
            中文
          </button>
          <button className={en ? "active" : ""} onClick={() => language(true)}>
            EN
          </button>
        </div>
        <button
          className="primary"
          disabled={!ready || !!busy}
          onClick={() => show("export")}
        >
          <Download />
          {exportTitle}
          <ChevronDown size={14} />
        </button>
      </header>
      <div className="sources">
        {[0, 1].map((i) => (
          <div className="slot" key={i}>
            {i === 1 && (
              <button
                className="swap"
                title={swap}
                aria-label={swap}
                disabled={!files || !!busy}
                onClick={() => {
                  if (files) {
                    setFiles([files[1], files[0]]);
                    setSmartPairs(null);
                    setRestoredPairs(null);
                    pendingReviews.current = null;
                    configure({ ...config, pageShift: -config.pageShift });
                  }
                }}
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
                "source " + (i ? "green " : "") + (drag === i ? "drag" : "")
              }
              onDragOver={(e) => {
                e.preventDefault();
                hover(i);
              }}
              onDragLeave={() => hover(-1)}
              onDrop={(e) => {
                e.preventDefault();
                hover(-1);
                void load(e.dataTransfer.files[0], i);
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
              <Upload />
              <input
                disabled={!!busy}
                aria-label={i ? "PDF B" : "PDF A"}
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  void load(e.target.files?.[0], i);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        ))}
        <button
          className="settings"
          disabled={!!busy}
          onClick={() => show("settings")}
        >
          <SlidersHorizontal />
          {settings}
          {!!config.pageShift && " " + config.pageShift}
        </button>
      </div>
      {error && (
        <div role="alert">
          <TriangleAlert />
          {t(
            "操作失败。请检查 PDF 是否损坏或加密。",
            "Failed. Check for damage or encryption.",
          )}{" "}
          {error}
          <button onClick={() => fail("")}>
            <X />
          </button>
        </div>
      )}
      <main>
        <aside className="pages">
          <div className="heading">
            <PanelLeft />
            {t("页面", "Pages")}
            <span className="count">{pairs.length}</span>
          </div>
          <nav>
            {pairs.map((p, i) => {
              const row = rows[i],
                r = row?.summary,
                StatusIcon = row && statusIcons[row.status];
              return (
                <button
                  key={i}
                  className={"thumb " + (i === index ? "selected" : "")}
                  aria-current={i === index ? "page" : undefined}
                  title={"A " + (p.a ?? "–") + " ↔ B " + (p.b ?? "–")}
                  onClick={() => go(i)}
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
                    <small className={r?.different ? "changed" : ""}>
                      {!r ? (
                        "…"
                      ) : r.different ? (
                        r.percent ? (
                          percent(r.percent)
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
                  {row && (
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
        <section className="viewer">
          <div className="tools">
            <div className="modes">
              {modes.map((Icon, i) => (
                <button
                  key={i}
                  aria-label={names[i]}
                  aria-pressed={mode === i}
                  onClick={() => switchMode(i)}
                  title={names[i]}
                >
                  <Icon />
                  <span>{names[i]}</span>
                </button>
              ))}
            </div>
            <div className="zoom">
              <button
                aria-label="−"
                disabled={zoom <= 50}
                onClick={() => resize(zoom - 10)}
              >
                <Minus />
              </button>
              {zoom}%
              <button
                aria-label="+"
                disabled={zoom >= 300}
                onClick={() => resize(zoom + 10)}
              >
                <Plus />
              </button>
              <button
                title={t("适应宽度", "Fit width")}
                onClick={() => resize(100)}
              >
                <Maximize />
              </button>
            </div>
          </div>
          {view ? (
            <Viewer
              mask={mask}
              palette={palette}
              view={view}
              key={index}
              mode={mode}
              zoom={zoom}
              t={t}
            />
          ) : (
            <div className="pending">
              {error ? <FileText /> : <LoaderCircle className="loading" />}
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
                    onChange={(e) => toggleMask(e.target.checked)}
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
                      setPalette(e.target.checked ? "orangeBlue" : "redTeal")
                    }
                  />
                  {t("高对比度（橙 / 蓝）", "High contrast (orange / blue)")}
                </label>
              </>
            ) : (
              <>
                A · {t("原始版", "Original")}　 B · {t("修订版", "Revised")}
              </>
            )}
          </div>
        </section>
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
            {smartFallback && config.smartAlign && !restoredPairs && (
              <p className="warning" role="status">
                {t(
                  "页数较多或文本较少，智能对齐已回退为按页序配对。",
                  "Smart alignment fell back to linear pairing (page limit or sparse text).",
                )}
              </p>
            )}
            {s && (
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
                        aria-pressed={rows[index].status === status}
                        onClick={() => signOff(status)}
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
                  placeholder={t("可选：记录本页审核备注…", "Optional reviewer note for this page…")}
                  value={rows[index].note ?? ""}
                  onChange={(e) => updateNote(e.target.value)}
                />
                <Details s={s} key={index} t={t} />
              </>
            )}
          </div>
          <div className="action">
            <button onClick={next} disabled={!total}>
              {t("下一个变化页", "Next changed page")}
              <ChevronRight />
            </button>
          </div>
        </aside>
      </main>
      <footer>
        <span>
          {ready ? <CheckCircle2 /> : <LoaderCircle className="loading" />}
          {ready
            ? t("对比完成", "Complete")
            : rows.length + " / " + pairs.length}
        </span>
        {total} / {pairs.length} {t("页有变化", "pages changed")}
        <div className="spacer" />
        <Crosshair />
        {config.autoAlign
          ? t("自动对齐", "Auto-align")
          : t("未对齐", "Alignment off")}{" "}
        {s && "(" + s.dx + ", " + s.dy + ") px"}
        <span>
          {t("容差", "Tolerance")} {config.tolerance}
        </span>
      </footer>
      <dialog
        ref={dialog}
        onClose={() => {
          setCopied(false);
          setManualCopy("");
          setSessionNotice("");
        }}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="heading">
          {modal === "settings"
            ? settings
            : modal === "demo"
              ? tryDemo
              : exportTitle}
          <span className="spacer" />
          <button disabled={!!busy} onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        {modal === "settings" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (configKeys.some((key) => draft[key] !== config[key])) {
                setRestoredPairs(null);
                pendingReviews.current = null;
                configure(draft);
              }
              go(0);
              dialog.current?.close();
            }}
          >
            <label>
              <input
                type="checkbox"
                checked={draft.autoAlign}
                onChange={(e) =>
                  edit({ ...draft, autoAlign: e.target.checked })
                }
              />
              {t("小幅位移自动对齐", "Auto-align small shifts")} (±12 px)
            </label>
            <label>
              {t("颜色容差", "Color tolerance")}
              <input
                type="range"
                max="60"
                value={draft.tolerance}
                onChange={(e) => edit({ ...draft, tolerance: +e.target.value })}
              />
              {draft.tolerance}
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.smartAlign}
                onChange={(e) =>
                  edit({ ...draft, smartAlign: e.target.checked })
                }
              />
              {t(
                "自动匹配多处插删页面（按文本指纹）",
                "Auto-match inserted/deleted pages (text fingerprints)",
              )}
            </label>
            <label>
              {t("起始页", "Start page")}
              <input
                type="number"
                disabled={draft.smartAlign}
                min={1}
                max={docs ? Math.min(...docs.map((d) => d.numPages)) + 1 : 1}
                required={!draft.smartAlign}
                value={draft.start || ""}
                onChange={(e) => edit({ ...draft, start: +e.target.value })}
              />
            </label>
            <label>
              {t("页面偏移", "Page shift")}
              <input
                type="number"
                disabled={draft.smartAlign}
                min={-(docs?.[0].numPages ?? 0)}
                max={docs?.[1].numPages ?? 0}
                defaultValue={config.pageShift}
                key={session}
                required={!draft.smartAlign}
                onChange={(e) => edit({ ...draft, pageShift: +e.target.value })}
              />
            </label>
            <p>
              {t(
                "例如 B 在第 3 页插入两页，起始页填 3，偏移填 2。若 B 删除两页，填 -2。",
                "For two pages inserted at B3, start at 3 with shift 2. Use −2 for two pages removed.",
              )}
            </p>
            {rows.some((row) => row.status !== "Unreviewed" || row.note?.trim()) && (
              <p className="warning">
                {t(
                  "修改对比设置会重置所有审核状态。",
                  "Changing comparison settings resets all review statuses.",
                )}
              </p>
            )}
            <button className="primary">{t("应用设置", "Apply")}</button>
          </form>
        ) : modal === "demo" ? (
          <div className="body">
            <p>
              {t(
                "载入两份虚构服务合同，检查金额、期限、利率、保密条款与页脚的变动。将替换当前文件。",
                "Replace both files with a fictional agreement containing altered amounts, deadlines, interest, a deleted clause and a footer change.",
              )}
            </p>
            <button
              className="primary"
              onClick={() => {
                dialog.current?.close();
                void example();
              }}
            >
              {t("载入示例", "Load demo")}
            </button>
          </div>
        ) : (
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
                  filter(e.target.checked);
                  setCopied(false);
                  setManualCopy("");
                }}
              />
              {t("仅导出有变化的页面", "Changed pages only")}
            </label>
            <button className="format" disabled={!!busy} onClick={copyMarkdown}>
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
            {["pdf", "html", "json"].map((f) => (
              <button
                key={f}
                className="format"
                disabled={!!busy}
                onClick={() => download(f)}
              >
                {busy === f ? (
                  <LoaderCircle className="loading" />
                ) : (
                  <FileText />
                )}
                {f === "pdf"
                  ? t("带标注的 PDF", "Annotated PDF")
                  : f.toUpperCase()}
                <span className="spacer" />
                <Download />
              </button>
            ))}
            <div className="sessionActions">
              <button
                className="format"
                disabled={!!busy}
                onClick={saveSession}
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
              <p className="warning" role="status">
                {sessionNotice}
              </p>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
