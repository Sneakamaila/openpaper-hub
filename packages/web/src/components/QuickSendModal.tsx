import React, { useRef, useState } from "react";
import { ImagePlus, Send, Upload, X } from "lucide-react";
import type { DeviceDto, DitherPreset } from "@openpaper/shared";
import { api } from "../api";
import { useI18n } from "../i18n";
import { Modal } from "./Modal";

interface QuickSendModalProps {
  device: DeviceDto | null;
  onClose: () => void;
  onSent: () => Promise<void>;
}

const DURATION_OPTIONS_DE = [
  { minutes: 60, label: "1 Std." },
  { minutes: 180, label: "3 Std." },
  { minutes: 360, label: "6 Std." },
  { minutes: 1440, label: "24 Std." },
  { minutes: null, label: "Bis zur Entfernung" },
] as const;

const DURATION_OPTIONS_EN = [
  { minutes: 60, label: "1 hr" },
  { minutes: 180, label: "3 hrs" },
  { minutes: 360, label: "6 hrs" },
  { minutes: 1440, label: "24 hrs" },
  { minutes: null, label: "Until cleared" },
] as const;

function fileToPreparedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Datei konnte nicht gelesen werden."));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawDataUrl) {
        reject(new Error("Leere Bilddatei."));
        return;
      }

      // Compress oversize phone camera photos client-side so upload stays fast & under 12 MB
      if (file.size <= 6 * 1024 * 1024) {
        resolve(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const maxSide = 2200;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.92));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const QuickSendModal: React.FC<QuickSendModalProps> = ({
  device,
  onClose,
  onSent,
}) => {
  const { lang, tr } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  const [ditherPreset, setDitherPreset] = useState<DitherPreset>("auto");
  const [durationMinutes, setDurationMinutes] = useState<number | null>(180);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!device) return null;

  const durationOptions = lang === "en" ? DURATION_OPTIONS_EN : DURATION_OPTIONS_DE;

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError(tr("Bitte wähle eine Bilddatei (JPG, PNG, WebP).", "Please select an image file (JPG, PNG, WebP)."));
      return;
    }
    setError(null);
    try {
      const prepared = await fileToPreparedDataUrl(file);
      setPreviewDataUrl(prepared);
      if (!label.trim()) {
        const cleanName = file.name.replace(/\.[^.]+$/, "").slice(0, 60);
        setLabel(cleanName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Bild konnte nicht geladen werden.", "Failed to load image."));
    }
  };

  const resetAndClose = () => {
    setPreviewDataUrl(null);
    setLabel("");
    setError(null);
    setSubmitting(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewDataUrl) {
      setError(tr("Bitte ziehe zuerst ein Bild hierher oder wähle eine Datei.", "Please drop or select an image first."));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.quickSendDevice(device.id, {
        imageDataBase64: previewDataUrl,
        label: label.trim(),
        fit,
        ditherPreset,
        durationMinutes,
      });
      await onSent();
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Senden fehlgeschlagen.", "Quick Send failed."));
      setSubmitting(false);
    }
  };

  return (
    <Modal open={Boolean(device)} onClose={resetAndClose} ariaLabelledBy="quick-send-modal-title">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="studio-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-200 pb-3 dark:border-white/[0.08]">
          <div>
            <h2
              id="quick-send-modal-title"
              className="text-base font-bold text-stone-900 dark:text-white"
            >
              {tr("Spontan ans Display senden", "Quick Send to Frame")}
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              {device.name} (/{device.slug}) ·{" "}
              {tr("Übersteuert Zeitpläne temporär bis zum Ablauf.", "Temporarily overrides schedules until expiry.")}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-white/[0.08]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center transition ${
              dragging
                ? "border-stone-900 bg-stone-100 dark:border-zinc-200 dark:bg-white/[0.08]"
                : "border-stone-300 bg-stone-50/70 hover:border-stone-400 dark:border-white/[0.12] dark:bg-white/[0.03] dark:hover:border-white/25"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            {previewDataUrl ? (
              <div className="space-y-2">
                <img
                  src={previewDataUrl}
                  alt={tr("Bildvorschau", "Selected preview")}
                  className="mx-auto max-h-48 rounded-lg border border-stone-200 object-contain shadow-sm dark:border-white/10"
                />
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 dark:text-zinc-300">
                  <Upload className="h-3 w-3" />
                  {tr("Klicken oder neues Bild hineinziehen zum Ersetzen", "Click or drop another image to replace")}
                </span>
              </div>
            ) : (
              <div className="space-y-2 py-3">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <p className="text-xs font-semibold text-stone-800 dark:text-zinc-200">
                  {tr(
                    "Foto, Poster oder Notiz hier ablegen",
                    "Drop photo, poster, or note here"
                  )}
                </p>
                <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                  {tr("oder klicken zum Auswählen (JPG, PNG, WebP)", "or click to browse (JPG, PNG, WebP)")}
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
              {tr("Bezeichnung (optional)", "Label (optional)")}
            </label>
            <input
              type="text"
              maxLength={80}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={tr("z. B. Urlaubsgruß oder Einkaufszettel", "e.g. Vacation snapshot")}
              className="studio-input mt-1"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Bildausschnitt", "Image Fit")}
              </label>
              <select
                value={fit}
                onChange={(e) => setFit(e.target.value as "contain" | "cover")}
                className="studio-input mt-1"
              >
                <option value="contain">
                  {tr("Vollständig einpassen", "Fit entire image")}
                </option>
                <option value="cover">
                  {tr("Formatfüllend (Vollbild)", "Fill screen (Crop)")}
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                {tr("Bildstil & Dithering", "Image Preset")}
              </label>
              <select
                value={ditherPreset}
                onChange={(e) => setDitherPreset(e.target.value as DitherPreset)}
                className="studio-input mt-1"
              >
                <option value="auto">{tr("Automatisch (Empfohlen)", "Automatic (Recommended)")}</option>
                <option value="photo-calibrated">{tr("Foto natürlich", "Natural Photo")}</option>
                <option value="photo-vivid">{tr("Foto kräftig", "Vivid Photo")}</option>
                <option value="editorial-hybrid">{tr("Text & Foto", "Text & Photo")}</option>
                <option value="poster-art">{tr("Poster", "Poster Art")}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-700 dark:text-zinc-300">
              {tr("Anzeigedauer", "Display Duration")}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {durationOptions.map((opt) => (
                <button
                  key={String(opt.minutes)}
                  type="button"
                  onClick={() => setDurationMinutes(opt.minutes)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    durationMinutes === opt.minutes
                      ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-white/[0.06] dark:text-zinc-300 dark:hover:bg-white/10"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={resetAndClose} className="studio-btn-secondary">
              {tr("Abbrechen", "Cancel")}
            </button>
            <button type="submit" disabled={submitting} className="studio-btn-primary">
              <Send className="h-3.5 w-3.5" />
              {submitting
                ? tr("Berechne E-Ink…", "Rendering E-Ink…")
                : tr("Für Rahmen bereitstellen", "Send to Frame")}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
