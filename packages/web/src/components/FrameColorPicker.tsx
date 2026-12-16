import React from "react";
import { Check } from "lucide-react";
import {
  getFrameColorsForModel,
  resolveFrameColorForModel,
  type DisplayModel,
  type FrameColorId,
} from "@openpaper/shared";
import { useI18n } from "../i18n";

interface FrameColorPickerProps {
  model: DisplayModel;
  value: FrameColorId;
  onChange: (color: FrameColorId) => void;
}

export const FrameColorPicker: React.FC<FrameColorPickerProps> = ({
  model,
  value,
  onChange,
}) => {
  const { lang, tr } = useI18n();
  const options = getFrameColorsForModel(model);
  const activeId = resolveFrameColorForModel(model, value);
  const activeSpec = options.find((c) => c.id === activeId) ?? options[0]!;
  const activeLabel =
    model === "epd7" && activeSpec.epd7Label
      ? activeSpec.epd7Label[lang]
      : activeSpec.label[lang];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-stone-700 dark:text-zinc-300">
          {tr("paperlesspaper Rahmenfarbe", "paperlesspaper Frame Finish")}
        </span>
        <span className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
          {activeLabel}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {options.map((spec) => {
          const selected = spec.id === activeId;
          const label =
            model === "epd7" && spec.epd7Label ? spec.epd7Label[lang] : spec.label[lang];
          const isLightSwatch =
            spec.id === "white" || spec.id === "natural-ash" || spec.id === "mint-green";

          return (
            <button
              key={spec.id}
              type="button"
              onClick={() => onChange(spec.id)}
              title={label}
              aria-label={label}
              aria-pressed={selected}
              style={{ backgroundColor: spec.swatchHex }}
              className={`relative flex h-8 w-8 items-center justify-center rounded-full border transition-transform hover:scale-105 ${
                selected
                  ? "ring-2 ring-stone-950 ring-offset-2 ring-offset-white dark:ring-amber-400 dark:ring-offset-[#11141b]"
                  : "border-stone-400/70 dark:border-white/25"
              }`}
            >
              {spec.hasWoodGrain && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full opacity-25"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(25deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 1px, transparent 1px, transparent 4px)",
                  }}
                />
              )}
              {selected && (
                <Check
                  className={`relative z-10 h-4 w-4 stroke-[3] ${
                    isLightSwatch ? "text-stone-900" : "text-white"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-stone-500 dark:text-zinc-400">
        {model === "epd13"
          ? tr(
              "OpenPaper L: 8 Echtholz- & Farbrahmen (ca. 40 × 32 cm) · Weißes Passepartout · UV70 Museumsglas.",
              "OpenPaper L: 8 solid-wood & painted frames (~40 × 32 cm) · White mat · UV70 museum glass."
            )
          : tr(
              "OpenPaper 7: 3 Esche-Echtholzrahmen (26 × 20 cm) · Weißes Passepartout · UV70 Museumsglas.",
              "OpenPaper 7: 3 solid ash frames (26 × 20 cm) · White mat · UV70 museum glass."
            )}
      </p>
    </div>
  );
};
