import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Crosshair, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { AppDialog } from "./components/AppDialog";
import { DetailsPane } from "./components/DetailsPane";
import { Header } from "./components/Header";
import { PageRail } from "./components/PageRail";
import { SourceBar } from "./components/SourceBar";
import { ViewerPane } from "./components/ViewerPane";
import { useComparison } from "./hooks/useComparison";
import type { Palette } from "./lib/palette";
import { formatAppError, type ModalKind, type T } from "./types";

export function App() {
  const [en, setEn] = useState(false);
  const t: T = (zh, enText) => (en ? enText : zh);
  const [mode, setMode] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [mask, setMask] = useState(false);
  const [palette, setPalette] = useState<Palette>("redTeal");
  const [changedOnly, setChangedOnly] = useState(true);
  const [showGuide, setShowGuide] = useState(true);
  const [modal, setModal] = useState<ModalKind>("settings");
  const [sessionKey, setSessionKey] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const cmp = useComparison(() => {
    setMode(0);
    setZoom(100);
    setMask(false);
  });

  function openModal(kind: ModalKind) {
    setModal(kind);
    setSessionKey((n) => n + 1);
    dialogRef.current?.showModal();
  }

  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-CN";
    document.title =
      "PDF Redline · " + t("离线 PDF 对比", "Offline PDF comparison");
  }, [en]);

  // Prevent accidental drops outside A/B slots from replacing the page.
  useEffect(() => {
    const prevent = (e: DragEvent) => e.preventDefault();
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);

  // Safe global shortcuts that never fire inside form inputs or dialogs.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      if (e.key >= "1" && e.key <= "4") {
        setMode(Number(e.key) - 1);
      } else if (e.key === "n" || e.key === "N") {
        if (cmp.totalChanged) cmp.nextChanged();
      } else if (e.key === "j" || e.key === "J") {
        if (cmp.pairs.length) cmp.go(Math.min(cmp.pairs.length - 1, cmp.index + 1));
      } else if (e.key === "k" || e.key === "K") {
        if (cmp.pairs.length) cmp.go(Math.max(0, cmp.index - 1));
      } else if (e.key === "+" || e.key === "=") {
        setZoom((z) => Math.min(300, z + 10));
      } else if (e.key === "-") {
        setZoom((z) => Math.max(50, z - 10));
      } else if (e.key === "0") {
        setZoom(100);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cmp.totalChanged, cmp.pairs.length, cmp.index, cmp.nextChanged, cmp.go]);

  return (
    <>
      <Header
        en={en}
        busy={!!cmp.busy}
        ready={cmp.ready}
        t={t}
        onLanguage={setEn}
        onOpenDemo={() => openModal("demo")}
        onOpenExport={() => openModal("export")}
      />
      <SourceBar
        files={cmp.files}
        docs={cmp.docs}
        config={cmp.config}
        busy={!!cmp.busy}
        isDemo={cmp.isDemo}
        showGuide={showGuide}
        t={t}
        onLoadFile={(file, slot) => void cmp.loadFile(file, slot)}
        onSwap={cmp.swapFiles}
        onOpenSettings={() => openModal("settings")}
        onDismissGuide={() => setShowGuide(false)}
      />
      {cmp.error && (
        <div role="alert" className="alertBar">
          <TriangleAlert />
          <span className="alertText">{formatAppError(cmp.error, t)}</span>
          <button
            className="alertAction"
            disabled={!!cmp.busy}
            onClick={() => void cmp.loadDemo()}
          >
            {t("重新加载示例", "Reload demo")}
          </button>
          <button
            aria-label={t("关闭提示", "Dismiss error")}
            onClick={cmp.clearError}
          >
            <X />
          </button>
        </div>
      )}
      <main>
        <PageRail
          pairs={cmp.pairs}
          rows={cmp.rows}
          index={cmp.index}
          t={t}
          onSelect={cmp.go}
        />
        <ViewerPane
          view={cmp.view}
          pageKey={cmp.index}
          mode={mode}
          zoom={zoom}
          mask={mask}
          palette={palette}
          hasError={!!cmp.error}
          t={t}
          onMode={setMode}
          onZoom={setZoom}
          onMask={setMask}
          onPalette={setPalette}
        />
        <DetailsPane
          pair={cmp.pair}
          summary={cmp.summary}
          row={cmp.rows[cmp.index]}
          pageKey={cmp.index}
          smartFallback={cmp.smartFallback}
          smartAlignActive={cmp.config.smartAlign && !cmp.restoredPairs}
          allScanned={cmp.allScanned}
          totalChanged={cmp.totalChanged}
          t={t}
          onSignOff={cmp.signOff}
          onUpdateNote={cmp.updateNote}
          onNextChanged={cmp.nextChanged}
        />
      </main>
      <footer>
        <span>
          {cmp.ready ? <CheckCircle2 /> : <LoaderCircle className="loading" />}
          {cmp.ready
            ? t("对比完成", "Complete")
            : cmp.rows.length + " / " + cmp.pairs.length}
        </span>
        {cmp.totalChanged} / {cmp.pairs.length}{" "}
        {t("页有变化", "pages changed")}
        <div className="spacer" />
        <Crosshair />
        {cmp.config.autoAlign
          ? t("自动对齐", "Auto-align")
          : t("未对齐", "Alignment off")}{" "}
        {cmp.summary && "(" + cmp.summary.dx + ", " + cmp.summary.dy + ") px"}
        <span>
          {t("容差", "Tolerance")} {cmp.config.tolerance}
        </span>
      </footer>
      <AppDialog
        dialogRef={dialogRef}
        modal={modal}
        sessionKey={sessionKey}
        files={cmp.files}
        docs={cmp.docs}
        config={cmp.config}
        pairs={cmp.pairs}
        rows={cmp.rows}
        ready={cmp.ready}
        busy={cmp.busy}
        changedOnly={changedOnly}
        hasEditsToReset={cmp.hasEditsToReset}
        t={t}
        onChangedOnly={setChangedOnly}
        onApplyConfig={cmp.applyConfig}
        onLoadDemo={() => void cmp.loadDemo()}
        onBusy={cmp.setBusy}
        onError={cmp.setError}
        onRestoreSession={cmp.restoreSession}
      />
    </>
  );
}
