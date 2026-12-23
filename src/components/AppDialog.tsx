import type { RefObject } from "react";
import { X } from "lucide-react";
import type { Pair } from "../lib/diffEngine";
import type { Docs } from "../lib/render";
import type { ReviewSession } from "../lib/session";
import type { AppError, Config, ModalKind, Row, Sources, T } from "../types";
import { ExportPanel } from "./ExportPanel";
import { SettingsForm } from "./SettingsForm";

type AppDialogProps = {
  dialogRef: RefObject<HTMLDialogElement | null>;
  modal: ModalKind;
  sessionKey: number;
  files?: Sources;
  docs?: Docs;
  config: Config;
  pairs: Pair[];
  rows: Row[];
  ready: boolean;
  busy: string;
  changedOnly: boolean;
  hasEditsToReset: boolean;
  t: T;
  onChangedOnly: (value: boolean) => void;
  onApplyConfig: (draft: Config) => void;
  onLoadDemo: () => void;
  onBusy: (value: string) => void;
  onError: (err: AppError) => void;
  onRestoreSession: (session: ReviewSession) => void;
};

export function AppDialog({
  dialogRef,
  modal,
  sessionKey,
  files,
  docs,
  config,
  pairs,
  rows,
  ready,
  busy,
  changedOnly,
  hasEditsToReset,
  t,
  onChangedOnly,
  onApplyConfig,
  onLoadDemo,
  onBusy,
  onError,
  onRestoreSession,
}: AppDialogProps) {
  const title =
    modal === "settings"
      ? t("对比设置", "Settings")
      : modal === "demo"
        ? t("篡改合同示例", "Try tampered contract demo")
        : t("导出报告", "Export report");

  const close = () => dialogRef.current?.close();

  return (
    <dialog
      ref={dialogRef}
      onClick={(e) => {
        if (e.target === dialogRef.current && !busy) close();
      }}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <div className="heading">
        {title}
        <span className="spacer" />
        <button
          disabled={!!busy}
          aria-label={t("关闭", "Close")}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {modal === "settings" ? (
        <SettingsForm
          key={sessionKey}
          config={config}
          docs={docs}
          hasEditsToReset={hasEditsToReset}
          t={t}
          onApply={(draft) => {
            onApplyConfig(draft);
            close();
          }}
        />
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
              close();
              onLoadDemo();
            }}
          >
            {t("载入示例", "Load demo")}
          </button>
        </div>
      ) : (
        <ExportPanel
          key={sessionKey}
          files={files}
          docs={docs}
          config={config}
          pairs={pairs}
          rows={rows}
          ready={ready}
          busy={busy}
          changedOnly={changedOnly}
          t={t}
          onChangedOnly={onChangedOnly}
          onBusy={onBusy}
          onError={onError}
          onRestoreSession={onRestoreSession}
          onClose={close}
        />
      )}
    </dialog>
  );
}
