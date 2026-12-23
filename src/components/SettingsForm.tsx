import { useState } from "react";
import type { Docs } from "../lib/render";
import type { Config, T } from "../types";

type SettingsFormProps = {
  config: Config;
  docs?: Docs;
  hasEditsToReset: boolean;
  t: T;
  onApply: (draft: Config) => void;
};

export function SettingsForm({
  config,
  docs,
  hasEditsToReset,
  t,
  onApply,
}: SettingsFormProps) {
  const [draft, setDraft] = useState<Config>(config);
  const [shiftText, setShiftText] = useState(String(config.pageShift));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const parsedShift = Number(shiftText);
        const pageShift =
          shiftText.trim() !== "" && Number.isInteger(parsedShift)
            ? parsedShift
            : draft.pageShift;
        onApply({ ...draft, pageShift });
      }}
    >
      <label>
        <input
          type="checkbox"
          checked={draft.autoAlign}
          onChange={(e) => setDraft({ ...draft, autoAlign: e.target.checked })}
        />
        {t("小幅位移自动对齐", "Auto-align small shifts")} (±12 px)
      </label>
      <label>
        {t("颜色容差", "Color tolerance")}
        <input
          type="range"
          max="60"
          value={draft.tolerance}
          onChange={(e) => setDraft({ ...draft, tolerance: +e.target.value })}
        />
        <span className="rangeVal">{draft.tolerance}</span>
      </label>
      <label>
        <input
          type="checkbox"
          checked={draft.smartAlign}
          onChange={(e) => setDraft({ ...draft, smartAlign: e.target.checked })}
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
          onChange={(e) => setDraft({ ...draft, start: +e.target.value })}
        />
      </label>
      <label>
        {t("页面偏移", "Page shift")}
        <input
          type="number"
          disabled={draft.smartAlign}
          min={-(docs?.[0].numPages ?? 0)}
          max={docs?.[1].numPages ?? 0}
          required={!draft.smartAlign}
          value={shiftText}
          onChange={(e) => {
            setShiftText(e.target.value);
            const val = Number(e.target.value);
            if (e.target.value !== "" && Number.isInteger(val)) {
              setDraft({ ...draft, pageShift: val });
            }
          }}
        />
      </label>
      <p>
        {t(
          "例如 B 在第 3 页插入两页，起始页填 3，偏移填 2。若 B 删除两页，填 -2。",
          "For two pages inserted at B3, start at 3 with shift 2. Use −2 for two pages removed.",
        )}
      </p>
      {hasEditsToReset && (
        <p className="warning">
          {t(
            "修改对比设置会重置所有审核状态。",
            "Changing comparison settings resets all review statuses.",
          )}
        </p>
      )}
      <button className="primary">{t("应用设置", "Apply")}</button>
    </form>
  );
}
