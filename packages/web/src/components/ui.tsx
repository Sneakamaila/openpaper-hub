import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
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
