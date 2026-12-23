import { ChevronDown, Download, FlaskConical, ShieldCheck } from "lucide-react";
import logo from "../../mark.svg";
import type { T } from "../types";

type HeaderProps = {
  en: boolean;
  busy: boolean;
  ready: boolean;
  t: T;
  onLanguage: (en: boolean) => void;
  onOpenDemo: () => void;
  onOpenExport: () => void;
};

export function Header({
  en,
  busy,
  ready,
  t,
  onLanguage,
  onOpenDemo,
  onOpenExport,
}: HeaderProps) {
  return (
    <header>
      <div className="brand">
        <img src={logo} alt="" />
        <span>PDF Redline</span>
        <span className="tagline">
          {t("逐像素 + 逐句离线比对", "Pixel + text offline diff")}
        </span>
      </div>
      <div className="privacy">
        <ShieldCheck />
        {t("本地处理 · 零上传", "Local only · No uploads")}
      </div>
      <div className="spacer" />
      <button disabled={busy} className="sample" onClick={onOpenDemo}>
        <FlaskConical />
        {t("篡改合同示例", "Try tampered contract demo")}
      </button>
      <div className="lang" role="group" aria-label={t("语言", "Language")}>
        <button
          className={!en ? "active" : ""}
          aria-pressed={!en}
          onClick={() => onLanguage(false)}
        >
          中文
        </button>
        <button
          className={en ? "active" : ""}
          aria-pressed={en}
          onClick={() => onLanguage(true)}
        >
          EN
        </button>
      </div>
      <button
        className="primary"
        disabled={!ready || busy}
        onClick={onOpenExport}
      >
        <Download />
        {t("导出报告", "Export report")}
        <ChevronDown size={14} />
      </button>
    </header>
  );
}
