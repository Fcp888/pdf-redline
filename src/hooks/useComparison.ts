import { useEffect, useMemo, useRef, useState } from "react";
import { pairPages, type Pair } from "../lib/diffEngine";
import { demo } from "../lib/demo";
import { open } from "../lib/open";
import { alignPagesBySignature, pageSignature } from "../lib/pageAlign";
import { compare, thumbnail, type Docs, type Preview } from "../lib/render";
import type { ReviewStatus } from "../lib/report";
import { pairKey, type ReviewSession } from "../lib/session";
import {
  classifyPdfError,
  configKeys,
  defaults,
  hasPdfHeader,
  type AppError,
  type Config,
  type Row,
  type Sources,
} from "../types";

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

export function useComparison(onDemoLoaded?: () => void) {
  const [files, setFiles] = useState<Sources>();
  const [docs, setDocs] = useState<Docs>();
  const [rows, setRows] = useState<Row[]>([]);
  const [view, setView] = useState<Preview>();
  const [config, configure] = useState<Config>(defaults);
  const [index, go] = useState(0);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState("");
  const [smartPairs, setSmartPairs] = useState<Pair[] | null>(null);
  const [smartFallback, setSmartFallback] = useState(false);
  const [restoredPairs, setRestoredPairs] = useState<Pair[] | null>(null);
  const [isDemo, setIsDemo] = useState(true);
  const pendingReviews = useRef<Map<string, ReviewSession["reviews"][number]> | null>(
    null,
  );
  const firstPreview = useRef<Preview | undefined>(undefined);
  const onDemoRef = useRef(onDemoLoaded);
  onDemoRef.current = onDemoLoaded;

  const clearPairOverrides = () => {
    setSmartPairs(null);
    setSmartFallback(false);
    setRestoredPairs(null);
    pendingReviews.current = null;
  };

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

  const safeIndex = pairs.length ? Math.min(index, pairs.length - 1) : 0;
  const pair = pairs[safeIndex];
  const summary =
    rows[safeIndex]?.pair === pair ? rows[safeIndex]?.summary : undefined;
  const totalChanged = rows.filter((r) => r.summary.different).length;
  const ready =
    !!pairs.length &&
    rows[0]?.pair === pairs[0] &&
    rows.length === pairs.length;
  const hasEditsToReset = rows.some(
    (row) => row.status !== "Unreviewed" || Boolean(row.note?.trim()),
  );
  const allScanned =
    ready &&
    rows.some((r) => r.summary.a && r.summary.b) &&
    rows.every((r) => !r.summary.a || !r.summary.b || r.summary.edits === null);

  async function loadDemo() {
    try {
      setBusy("demo");
      const [a, b] = await Promise.all([demo(false), demo(true)]);
      clearPairOverrides();
      setFiles([
        { name: "Service Agreement_v1.pdf", data: a },
        { name: "Service Agreement_v2.pdf", data: b },
      ]);
      setIsDemo(true);
      configure(defaults);
      go(0);
      onDemoRef.current?.();
    } catch (e) {
      setError(classifyPdfError(e));
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    void loadDemo();
  }, []);

  // Open both PDF documents whenever source files change.
  useEffect(() => {
    setDocs(undefined);
    clearPairOverrides();
    setError(null);
    go(0);
    firstPreview.current = undefined;
    if (!files) return;
    let active = true;
    const tasks = files.map((file) => open(file.data));
    Promise.all(tasks.map((task) => task.promise))
      .then((pdfs) => {
        if (active) setDocs(pdfs as Docs);
      })
      .catch((e) => {
        if (active) setError(classifyPdfError(e));
      });
    return () => {
      active = false;
      tasks.forEach((task) => void task.destroy());
    };
  }, [files]);

  // Run Needleman-Wunsch alignment over text fingerprints when smartAlign is on.
  useEffect(() => {
    if (!docs || !config.smartAlign || restoredPairs) {
      if (!config.smartAlign) {
        setSmartPairs(null);
        setSmartFallback(false);
      }
      return;
    }
    let active = true;
    Promise.all([extractSignatures(docs[0]), extractSignatures(docs[1])])
      .then(([a, b]) => {
        if (!active) return;
        const aligned = alignPagesBySignature(a, b);
        setSmartFallback(aligned === null);
        setSmartPairs(
          aligned?.pairs ??
            pairPages(
              docs[0].numPages,
              docs[1].numPages,
              config.pageShift,
              config.start,
            ),
        );
      })
      .catch(() => {
        if (active) {
          setSmartFallback(true);
          setSmartPairs(
            pairPages(
              docs[0].numPages,
              docs[1].numPages,
              config.pageShift,
              config.start,
            ),
          );
        }
      });
    return () => {
      active = false;
    };
  }, [docs, config.smartAlign, config.pageShift, config.start, restoredPairs]);

  // Progressively scan pairs; retain only summaries and lightweight thumbnails.
  useEffect(() => {
    setRows([]);
    firstPreview.current = undefined;
    if (!docs || (config.smartAlign && !restoredPairs && !smartPairs)) return;
    let active = true;
    setError(null);
    async function scan(activeDocs: Docs) {
      const saved = pendingReviews.current;
      for (const p of pairs) {
        const rendered = await compare(activeDocs, p, config);
        if (!active) return;
        if (p === pairs[0]) firstPreview.current = rendered;
        const hit = saved?.get(pairKey(p));
        const row: Row = {
          pair: p,
          summary: rendered.summary,
          thumbnail: thumbnail(rendered),
          status: hit?.status ?? "Unreviewed",
          ...(hit?.note ? { note: hit.note } : {}),
        };
        setRows((current) => [...current, row]);
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (!active) return;
      }
      pendingReviews.current = null;
    }
    scan(docs).catch((e) => {
      if (active) setError(classifyPdfError(e));
    });
    return () => {
      active = false;
    };
  }, [pairs, docs, config, restoredPairs, smartPairs]);

  // Render full-resolution canvases on demand for the selected pair.
  useEffect(() => {
    setView(undefined);
    if (!docs || !summary || !pair) return;
    if (firstPreview.current?.summary === summary) {
      setView(firstPreview.current);
      firstPreview.current = undefined;
      return;
    }
    let active = true;
    compare(docs, pair, config)
      .then((rendered) => {
        if (active) setView(rendered);
      })
      .catch((e) => {
        if (active) setError(classifyPdfError(e));
      });
    return () => {
      active = false;
    };
  }, [summary, docs, pair, config]);

  async function loadFile(file: File | undefined, slot: number) {
    if (!file || !files || busy) return;
    setBusy("file");
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      if (data.byteLength === 0) {
        setError({ kind: "empty", fileName: file.name });
        return;
      }
      if (!hasPdfHeader(data)) {
        setError({ kind: "not-pdf", fileName: file.name });
        return;
      }
      const next: Sources = [...files];
      next[slot] = { name: file.name, data };
      clearPairOverrides();
      setFiles(next);
      setIsDemo(false);
      configure({ ...config, start: 1, pageShift: 0 });
    } catch (e) {
      setError(classifyPdfError(e, file.name));
    } finally {
      setBusy("");
    }
  }

  function swapFiles() {
    if (!files || busy) return;
    clearPairOverrides();
    setFiles([files[1], files[0]]);
    configure({ ...config, pageShift: -config.pageShift });
  }

  function applyConfig(draft: Config) {
    if (configKeys.some((key) => draft[key] !== config[key])) {
      setRestoredPairs(null);
      pendingReviews.current = null;
      configure(draft);
    }
    go(0);
  }

  function restoreSession(loaded: ReviewSession) {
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
  }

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

  function nextChanged() {
    for (let n = 1; n <= rows.length; n++) {
      const nextIdx = (safeIndex + n) % rows.length;
      if (rows[nextIdx]?.summary.different) {
        go(nextIdx);
        break;
      }
    }
  }

  return {
    files,
    docs,
    rows,
    view,
    config,
    index: safeIndex,
    pairs,
    pair,
    summary,
    totalChanged,
    ready,
    error,
    busy,
    smartFallback,
    restoredPairs,
    isDemo,
    hasEditsToReset,
    allScanned,
    setBusy,
    clearError: () => setError(null),
    setError,
    go,
    loadDemo,
    loadFile,
    swapFiles,
    applyConfig,
    restoreSession,
    signOff,
    updateNote,
    nextChanged,
  };
}
