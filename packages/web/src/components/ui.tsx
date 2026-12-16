import React, { useEffect, useState } from "react";
import { Check, Clock, Copy } from "lucide-react";
import type { AppLanguage } from "@openpaper/shared";
import { useI18n } from "../i18n";

export const BrandEmblem: React.FC<{ className?: string }> = ({ className = "h-9 w-9" }) => (
  <svg
    viewBox="0 0 512 512"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="16" y="16" width="480" height="480" rx="112" fill="#131720" />
    <rect
      x="18"
      y="18"
      width="476"
      height="476"
      rx="110"
      stroke="white"
      strokeOpacity="0.16"
      strokeWidth="4"
    />
    <rect x="96" y="68" width="320" height="372" rx="32" fill="#cbb086" />
    <rect x="116" y="88" width="280" height="332" rx="16" fill="#f5f2eb" />
    <rect x="134" y="106" width="244" height="296" rx="8" fill="#fbf9f5" />
    <rect x="148" y="120" width="102" height="108" rx="6" fill="#14161c" />
    <rect x="262" y="120" width="102" height="108" rx="6" fill="#dc2626" />
    <rect x="148" y="240" width="216" height="44" rx="6" fill="#eab308" />
    <rect x="148" y="296" width="132" height="92" rx="6" fill="#2563eb" />
    <rect x="292" y="296" width="72" height="92" rx="6" fill="#16a34a" />
  </svg>
);

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  label,
  description,
}) => (
  <div className="flex items-start justify-between gap-4">
    {(label || description) && (
      <div className="min-w-0">
        {label && (
          <div className="text-sm font-medium text-stone-900 dark:text-zinc-100">{label}</div>
        )}
        {description && (
          <p className="text-xs text-stone-500 dark:text-zinc-400">{description}</p>
        )}
      </div>
    )}
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
        checked
          ? "border-emerald-500/40 bg-emerald-500"
          : "border-stone-300 bg-stone-200 dark:border-white/15 dark:bg-white/10"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  </div>
);

export const CopyPill: React.FC<{ value: string; label?: string }> = ({ value, label }) => {
  const { tr } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={
        label
          ? tr(`${label} kopieren`, `Copy ${label}`)
          : tr("In Zwischenablage kopieren", "Copy to clipboard")
      }
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
        copied
          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
          : "bg-stone-200/70 text-stone-700 hover:bg-stone-300/70 dark:bg-white/[0.06] dark:text-zinc-300 dark:hover:bg-white/[0.12]"
      }`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5" />
          {tr("Kopiert", "Copied")}
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          {tr("Kopieren", "Copy")}
        </>
      )}
    </button>
  );
};

interface Time24InputProps {
  value: string;
  onChange: (next: string) => void;
  allow24?: boolean;
  ariaLabel?: string;
  placeholder?: string;
}

function normalizeTime24(raw: string, allow24: boolean): string | null {
  const trimmed = raw.trim();
  const match = /^(\d{1,2}):?(\d{2})$/.exec(trimmed) ?? /^(\d{1,2})$/.exec(trimmed);
  if (!match) return null;

  const hh = Number(match[1]);
  const mm = match[2] !== undefined ? Number(match[2]) : 0;
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || mm < 0 || mm > 59) return null;

  if (hh === 24 && mm === 0 && allow24) {
    return "24:00";
  }
  if (hh < 0 || hh > 23) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/**
 * Uniform 24-hour time input ("HH:MM", optional "24:00") independent of browser OS AM/PM locale.
 */
export const Time24Input: React.FC<Time24InputProps> = ({
  value,
  onChange,
  allow24 = false,
  ariaLabel,
  placeholder = "HH:MM",
}) => {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    const normalized = normalizeTime24(draft, allow24);
    if (normalized) {
      setDraft(normalized);
      if (normalized !== value) onChange(normalized);
    } else {
      setDraft(value);
    }
  };

  return (
    <div className="relative flex items-center">
      <input
        type="text"
        inputMode="numeric"
        maxLength={5}
        value={draft}
        aria-label={ariaLabel}
        placeholder={placeholder}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          const validImmediate = /^([01]\d|2[0-3]):[0-5]\d$/.test(v) || (allow24 && v === "24:00");
          if (validImmediate && v !== value) {
            onChange(v);
          }
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            commit();
          }
        }}
        className="studio-input pr-8 font-mono tabular-nums"
      />
      <Clock
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-stone-400 dark:text-zinc-500"
      />
    </div>
  );
};

interface EndpointRowProps {
  label: string;
  url: string;
  showCounter?: boolean;
  maxLen?: number;
  compact?: boolean;
}

/**
 * Displays firmware endpoint URLs cleanly on both Desktop and 390px mobile screens without horizontal overflow
 * or ambiguous prefix truncation (keeps `/d/<slug>/i.bmp` / `/d/<slug>/s.json` legible).
 */
export const EndpointRow: React.FC<EndpointRowProps> = ({
  label,
  url,
  showCounter = false,
  maxLen = 128,
  compact = false,
}) => {
  const markerIdx = url.indexOf("/d/");
  const prefix = markerIdx > 0 ? url.slice(0, markerIdx) : url;
  const suffix = markerIdx > 0 ? url.slice(markerIdx) : "";
  const tooLong = url.length > maxLen;

  if (compact) {
    return (
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="w-16 shrink-0 font-medium text-stone-500 dark:text-zinc-400">
          {label}
        </span>
        <code
          title={url}
          className="flex min-w-0 flex-1 items-center rounded-lg border border-stone-200 bg-white px-2 py-1 font-mono text-[11px] text-stone-700 dark:border-white/[0.08] dark:bg-[#0b0e14] dark:text-zinc-300"
        >
          <span className="min-w-0 truncate">{prefix}</span>
          {suffix && <span className="shrink-0 font-semibold">{suffix}</span>}
        </code>
        <CopyPill value={url} label={label} />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-1.5 sm:flex sm:items-center sm:gap-2 sm:space-y-0">
      <div className="flex items-center justify-between gap-2 sm:contents">
        <span className="text-[11px] font-semibold text-stone-600 sm:w-28 sm:shrink-0 dark:text-zinc-400">
          {label}
        </span>
        <div className="flex items-center gap-2 sm:order-3 sm:shrink-0">
          {showCounter && (
            <span
              className={`font-mono text-[10px] tabular-nums ${
                tooLong ? "font-bold text-red-500" : "text-stone-400 dark:text-zinc-500"
              }`}
            >
              {url.length}/{maxLen}
            </span>
          )}
          <CopyPill value={url} label={label} />
        </div>
      </div>
      <code
        title={url}
        className="flex min-w-0 flex-1 items-center overflow-x-auto rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-stone-700 sm:order-2 dark:border-white/[0.08] dark:bg-[#0b0e14] dark:text-zinc-200"
      >
        <span className="min-w-0 truncate">{prefix}</span>
        {suffix && <span className="shrink-0 font-semibold">{suffix}</span>}
      </code>
    </div>
  );
};

export function formatWakeupReason(reason: string | null | undefined, lang: AppLanguage): string {
  const isEn = lang === "en";
  if (!reason) return "—";
  switch (reason.toLowerCase()) {
    case "timer":
      return isEn ? "Schedule" : "Zeitplan";
    case "button":
      return isEn ? "Frame button" : "Taste am Rahmen";
    case "motion":
      return isEn ? "Motion" : "Bewegung";
    case "reset":
    case "power":
    case "boot":
      return isEn ? "Restart" : "Neustart";
    case "manual":
    case "ui":
      return isEn ? "Manual" : "Manuell";
    default:
      return reason;
  }
}

export function formatLogCategory(category: string, lang: AppLanguage): string {
  const isEn = lang === "en";
  switch (category.toLowerCase()) {
    case "gateway":
      return isEn ? "Frame Fetch" : "Rahmen-Abruf";
    case "render":
      return isEn ? "Rendering" : "Bildberechnung";
    case "worker":
      return isEn ? "Background" : "Hintergrunddienst";
    case "device":
      return isEn ? "Frames" : "Rahmen";
    case "module":
      return isEn ? "Screens" : "Anzeigen";
    case "schedule":
      return isEn ? "Schedules" : "Zeitplan";
    case "system":
      return "System";
    default:
      return category;
  }
}

export function formatDurationLabel(sec: number, lang: AppLanguage): string {
  const isEn = lang === "en";
  if (sec < 60) return `${sec} ${isEn ? "sec" : "Sek."}`;
  if (sec < 3600) return `${Math.round(sec / 60)} ${isEn ? "min" : "Min."}`;
  if (sec % 3600 === 0) {
    const h = sec / 3600;
    return isEn ? (h === 1 ? "1 hr" : `${h} hrs`) : `${h} Std.`;
  }
  return `${(sec / 3600).toFixed(1)} ${isEn ? "hrs" : "Std."}`;
}

export function formatVoltageVolts(mv: number, lang: AppLanguage): string {
  const volts = (mv / 1000).toFixed(2);
  return lang === "en" ? `${volts} V` : `${volts.replace(".", ",")} V`;
}
