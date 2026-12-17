import React, { useEffect, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Eye,
  Film,
  Images,
  Landmark,
  Navigation,
  Newspaper,
  Palette,
  PawPrint,
  Plus,
  Puzzle,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  DITHER_PRESET_DEFAULTS,
  type AppLanguage,
  type DisplayModel,
  type DitherPreset,
  type DitherSettings,
  type ModuleInstanceDto,
  type PluginManifest,
} from "@openpaper/shared";
import { api, type ModulePreviewResult } from "../api";
import { DynamicPluginForm } from "../components/DynamicPluginForm";
import { EInkPreview } from "../components/EInkPreview";
import { Modal } from "../components/Modal";
import { Switch } from "../components/ui";
import { useI18n } from "../i18n";

interface ModulesPageProps {
  modules: ModuleInstanceDto[];
  plugins: PluginManifest[];
  onRefresh: () => Promise<void>;
}

const SHORT_BASE_NAMES: Record<string, { de: string; en: string }> = {
  testcard: { de: "Testbild", en: "Test Card" },
  slideshow: { de: "Bilder-Slideshow", en: "Photo Slideshow" },
  artgallery: { de: "Kunstgalerie", en: "Fine Art Gallery" },
  plex: { de: "Plex Kino", en: "Plex Cinema" },
  commute: { de: "Arbeitsweg", en: "Commute" },
  weather: { de: "Wetter", en: "Weather" },
  newspaper: { de: "Tageszeitung", en: "Newspaper" },
  calendar: { de: "Kalender", en: "Calendar" },
  wikipedia: { de: "Wikipedia", en: "Wikipedia" },
  animal: { de: "Tier des Tages", en: "Animal of the Day" },
  openintegration: { de: "Open Integration", en: "Open Integration" },
};

const PLUGIN_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Palette,
  Images,
  Landmark,
  Film,
  Navigation,
  CloudSun,
  Newspaper,
  CalendarDays,
  BookOpen,
  PawPrint,
  Puzzle,
};

function getCategoryLabel(cat: PluginManifest["category"], lang: AppLanguage): string {
  const isEn = lang === "en";
  switch (cat) {
    case "media":
      return isEn ? "Photos & Fine Art" : "Fotos & Kunst";
    case "entertainment":
      return isEn ? "Home Cinema" : "Heimkino";
    case "info":
      return isEn ? "Daily Briefing & Knowledge" : "Alltag, Info & Wissen";
    default:
      return isEn ? "System & Calibration" : "System & Kalibrierung";
  }
}

const CATEGORY_ORDER: PluginManifest["category"][] = [
  "media",
  "entertainment",
  "info",
  "utility",
];

const INFO_PLUGIN_PRIORITY = [
  "weather",
  "calendar",
  "commute",
  "newspaper",
  "wikipedia",
  "animal",
  "openintegration",
];

function sortPluginsInCategory(
  cat: PluginManifest["category"],
  list: PluginManifest[]
): PluginManifest[] {
  if (cat !== "info") return list;
  return [...list].sort((a, b) => {
    const ia = INFO_PLUGIN_PRIORITY.indexOf(a.id);
    const ib = INFO_PLUGIN_PRIORITY.indexOf(b.id);
    if (ia === -1 && ib === -1) return a.name.localeCompare(b.name);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

function getShortPluginLabel(
  pluginId: string,
  plugins: PluginManifest[],
  lang: AppLanguage
): string {
  const mapped = SHORT_BASE_NAMES[pluginId];
  if (mapped) return mapped[lang];
  return plugins.find((p) => p.id === pluginId)?.name ?? pluginId;
}

function getSmartDefaultName(
  plugin: PluginManifest,
  existing: ModuleInstanceDto[],
  lang: AppLanguage
): string {
  const base = getShortPluginLabel(plugin.id, [plugin], lang);
  const existingNames = new Set(existing.map((m) => m.name.trim().toLowerCase()));
  if (!existingNames.has(base.toLowerCase())) return base;
  let n = 2;
  while (existingNames.has(`${base} ${n}`.toLowerCase())) n++;
  return `${base} ${n}`;
}

export const ModulesPage: React.FC<ModulesPageProps> = ({
  modules,
  plugins,
  onRefresh,
}) => {
  const { lang, tr } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(modules[0]?.id ?? null);
  const [mediaFolders, setMediaFolders] = useState<string[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [creatingPluginId, setCreatingPluginId] = useState<string | null>(null);
  const [advancedDitherOpen, setAdvancedDitherOpen] = useState(false);

  const selectedModule = modules.find((m) => m.id === selectedId) ?? modules[0] ?? null;
  const selectedPlugin = selectedModule
    ? plugins.find((p) => p.id === selectedModule.pluginId) ?? null
    : null;

  const [name, setName] = useState("");
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [dither, setDither] = useState<DitherSettings>(
    DITHER_PRESET_DEFAULTS["photo-calibrated"]
  );
  const [previewModel, setPreviewModel] = useState<DisplayModel>("epd13");
  const [previewOrientation, setPreviewOrientation] = useState<"portrait" | "landscape">(
    "portrait"
  );
  const [previewData, setPreviewData] = useState<ModulePreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    void api
      .getMediaDirs()
      .then((res) => setMediaFolders(res.folders))
      .catch(() => undefined);
  }, []);

  const selectModule = (mod: ModuleInstanceDto) => {
    setSelectedId(mod.id);
    setName(mod.name);
    setConfig(mod.config);
    setDither(mod.ditherSettings);
    setStatusMsg(null);
  };

  useEffect(() => {
    if (!selectedModule) return;
    setName(selectedModule.name);
    setConfig(selectedModule.config);
    setDither(selectedModule.ditherSettings);
    setStatusMsg(null);
    void runPreview(
      selectedModule.pluginId,
      selectedModule.id,
      selectedModule.name,
      selectedModule.config,
      selectedModule.ditherSettings,
      previewModel,
      previewOrientation
    );
  }, [selectedModule?.id, lang]);

  const runPreview = async (
    pluginId: string,
    instanceId: string,
    instanceName: string,
    cfg: Record<string, unknown>,
    ditherCfg: DitherSettings,
    mdl: DisplayModel,
    orient: "portrait" | "landscape"
  ) => {
    setPreviewLoading(true);
    try {
      const res = await api.previewModule({
        pluginId,
        instanceId,
        instanceName,
        config: cfg,
        ditherSettings: ditherCfg,
        model: mdl,
        orientationMode: orient,
      });
      setPreviewData(res);
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : tr("Vorschau fehlgeschlagen", "Preview failed")
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCreateFromPlugin = async (plugin: PluginManifest) => {
    setCreatingPluginId(plugin.id);
    try {
      const defaultCfg: Record<string, unknown> = {};
      for (const f of plugin.fields) {
        if (f.defaultValue !== undefined) defaultCfg[f.key] = f.defaultValue;
      }
      const created = await api.createModule({
        pluginId: plugin.id,
        name: getSmartDefaultName(plugin, modules, lang),
        config: defaultCfg,
        ditherSettings: DITHER_PRESET_DEFAULTS[plugin.recommendedPreset],
        enabled: true,
      });
      await onRefresh();
      selectModule(created);
      setShowAddModal(false);
    } finally {
      setCreatingPluginId(null);
    }
  };

  const handleSave = async () => {
    if (!selectedModule) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      await api.updateModule(selectedModule.id, {
        name,
        config,
        ditherSettings: dither,
      });
      await onRefresh();
      setStatusMsg(
        tr(
          "Anzeige und Bildeinstellungen gespeichert.",
          "Screen settings & image style saved."
        )
      );
      await runPreview(
        selectedModule.pluginId,
        selectedModule.id,
        name,
        config,
        dither,
        previewModel,
        previewOrientation
      );
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : tr("Fehler beim Speichern", "Failed to save")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async () => {
    if (!selectedModule) return;
    setSyncing(true);
    setStatusMsg(null);
    try {
      await api.updateModule(selectedModule.id, { name, config, ditherSettings: dither });
      const res = await api.syncModule(selectedModule.id);
      await onRefresh();
      setStatusMsg(res.message);
      await runPreview(
        selectedModule.pluginId,
        selectedModule.id,
        name,
        config,
        dither,
        previewModel,
        previewOrientation
      );
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : tr("Synchronisation fehlgeschlagen", "Sync failed")
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (
      !window.confirm(
        tr(
          "Diese Anzeige wirklich löschen? Verknüpfte Zeitpläne werden ebenfalls entfernt.",
          "Delete this screen? Linked schedules will also be removed."
        )
      )
    ) {
      return;
    }
    await api.deleteModule(id);
    setSelectedId(null);
    await onRefresh();
  };

  const applyPreset = (preset: DitherPreset) => {
    setDither({ ...DITHER_PRESET_DEFAULTS[preset] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-white">
            {tr("Anzeigen & Studio", "Screens & Studio")}
          </h1>
          <p className="text-sm text-stone-500 dark:text-zinc-400">
            {tr(
              "Konfiguriere deine Anzeigen, wähle passende Farbstile und prüfe jede Ansicht direkt in der E-Ink Vorschau.",
              "Configure your screens, fine-tune Spectra-6 color styles, and inspect every layout in the live E-Ink preview."
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="studio-btn-primary shrink-0"
        >
          <Plus className="h-4 w-4" />
          {tr("Neue Anzeige", "Add Screen")}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Sidebar: My Screens */}
        <div className="min-w-0 lg:col-span-4">
          <div className="studio-card space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                {tr("Meine Anzeigen", "My Screens")} ({modules.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-700 transition hover:bg-stone-200 dark:bg-white/[0.06] dark:text-zinc-200 dark:hover:bg-white/[0.12]"
              >
                <Plus className="h-3 w-3" />
                {tr("Hinzufügen", "Add")}
              </button>
            </div>

            {modules.length === 0 ? (
              <div className="studio-subcard space-y-3 p-5 text-center">
                <p className="text-xs text-stone-500 dark:text-zinc-400">
                  {tr(
                    "Noch keine Anzeige angelegt.",
                    "No screens created yet."
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="studio-btn-primary"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {tr("Vorlage wählen", "Choose Template")}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {modules.map((mod) => {
                  const isActive = selectedModule?.id === mod.id;
                  const typeLabel = getShortPluginLabel(mod.pluginId, plugins, lang);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => selectModule(mod)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        isActive
                          ? "border-stone-900 bg-stone-900 text-white shadow-sm dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                          : "border-stone-200 bg-stone-50/70 text-stone-800 hover:bg-stone-100 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold">{mod.name}</span>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${
                            isActive
                              ? "bg-white/20 text-white dark:bg-black/15 dark:text-zinc-950"
                              : "bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-zinc-300"
                          }`}
                        >
                          {typeLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Workspace: Editor + Preview */}
        {selectedModule && selectedPlugin ? (
          <div className="min-w-0 space-y-6 lg:col-span-8">
            <div className="studio-card space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4 dark:border-white/[0.08]">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-stone-500 dark:text-zinc-400">
                    {tr("Vorlage:", "Template:")} {selectedPlugin.name}
                  </span>
                  <h2 className="truncate text-lg font-bold text-stone-900 dark:text-white">
                    {selectedModule.name}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedPlugin.supportsSync &&
                    (selectedModule.pluginId !== "slideshow" || config.source !== "local") && (
                      <button
                        type="button"
                        disabled={syncing}
                        onClick={() => void handleSync()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-300 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-500/20 disabled:opacity-50 dark:border-blue-400/30 dark:text-blue-300"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                        {syncing
                          ? tr("Gleiche ab…", "Syncing…")
                          : tr("Album jetzt abgleichen", "Sync Album Now")}
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(selectedModule.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-300 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/10 dark:border-red-500/30 dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {tr("Entfernen", "Remove")}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Name der Anzeige", "Screen Name")}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="studio-input mt-1 font-semibold"
                />
              </div>

              <DynamicPluginForm
                fields={selectedPlugin.fields}
                groups={selectedPlugin.groups}
                values={config}
                mediaFolders={mediaFolders}
                resetKey={selectedModule.id}
                onChange={(k, v) => setConfig((prev) => ({ ...prev, [k]: v }))}
              />

              {typeof selectedModule.state?.gphotosCount === "number" && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    {tr("Zwischengespeicherte Google-Fotos:", "Cached Google Photos items:")}{" "}
                    <strong>{selectedModule.state.gphotosCount}</strong>
                    {typeof selectedModule.state.lastGPhotosSyncAt === "string" &&
                      ` (${tr("Stand:", "Updated:")} ${new Date(
                        selectedModule.state.lastGPhotosSyncAt
                      ).toLocaleString(lang === "en" ? "en-US" : "de-DE")})`}
                  </span>
                </div>
              )}

              {/* Image Style & Collapsible Advanced Fine-Tuning */}
              <div className="studio-subcard space-y-3.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-zinc-300">
                      {tr("Bild- & Farbdarstellung", "Image & Color Style")}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAdvancedDitherOpen((v) => !v)}
                    aria-expanded={advancedDitherOpen}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-stone-600 transition hover:bg-stone-200/70 dark:text-zinc-300 dark:hover:bg-white/[0.08]"
                  >
                    {tr("Feinabstimmung (Erweitert)", "Advanced Fine-Tuning")}
                    {advancedDitherOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "auto", label: tr("Automatisch", "Automatic") },
                      { id: "photo-calibrated", label: tr("Foto natürlich", "Natural Photo") },
                      { id: "photo-vivid", label: tr("Foto kräftig", "Vivid Photo") },
                      { id: "editorial-hybrid", label: tr("Text & Foto", "Text & Photo") },
                      { id: "editorial-crisp", label: tr("Klare Grafik", "Crisp Graphic") },
                      { id: "poster-art", label: tr("Poster", "Poster Art") },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        dither.preset === p.id
                          ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                          : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100 dark:bg-white/[0.05] dark:text-zinc-300 dark:ring-white/10 dark:hover:bg-white/10"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {advancedDitherOpen && (
                  <div className="grid gap-4 border-t border-stone-200/80 pt-3.5 sm:grid-cols-2 dark:border-white/[0.08]">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                        {tr("Raster-Verfahren", "Dithering Method")}
                      </label>
                      <select
                        value={dither.algorithm}
                        onChange={(e) =>
                          setDither((d) => ({
                            ...d,
                            algorithm: e.target.value as DitherSettings["algorithm"],
                          }))
                        }
                        className="studio-input mt-1"
                      >
                        <option value="floyd-steinberg">
                          {tr("Floyd-Steinberg (Standard Foto)", "Floyd-Steinberg (Default Photo)")}
                        </option>
                        <option value="sierra3">
                          {tr("Sierra-3 (Fein & ausgewogen)", "Sierra-3 (Smooth & Fine)")}
                        </option>
                        <option value="atkinson">
                          {tr("Atkinson (Kontrastreich)", "Atkinson (High Contrast)")}
                        </option>
                        <option value="stucki">
                          {tr("Stucki (Weiche Verläufe)", "Stucki (Smooth Gradients)")}
                        </option>
                        <option value="blue-noise">
                          {tr("Blue Noise 64×64 (Filmisch, ohne Muster)", "Blue Noise 64×64 (Organic Grain)")}
                        </option>
                        <option value="nearest">
                          {tr("Ohne Rasterung (Scharfe Schrift)", "No Dithering (Sharp Text)")}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                        {tr("Farbprofil", "Color Profile")}
                      </label>
                      <select
                        value={dither.paletteMode}
                        onChange={(e) =>
                          setDither((d) => ({
                            ...d,
                            paletteMode: e.target.value as DitherSettings["paletteMode"],
                          }))
                        }
                        className="studio-input mt-1"
                      >
                        <option value="measured-dke">
                          {tr("Gemessen (DKE Spectra 6 Profil)", "Measured (DKE Spectra 6 Panel)")}
                        </option>
                        <option value="calibrated">
                          {tr("Kalibriert (paperlesspaper Standard)", "Calibrated (paperlesspaper Standard)")}
                        </option>
                        <option value="vivid">
                          {tr("Kräftig (Reine Vollfarben)", "Vivid (Pure Ink Primaries)")}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                        {tr("Farbabgleich", "Color Matching")}
                      </label>
                      <select
                        value={dither.colorMatching ?? "lab"}
                        onChange={(e) =>
                          setDither((d) => ({
                            ...d,
                            colorMatching: e.target.value as DitherSettings["colorMatching"],
                          }))
                        }
                        className="studio-input mt-1"
                      >
                        <option value="lab">
                          {tr("CIELAB ΔE (Wahrnehmungstreu)", "CIELAB ΔE (Perceptual)")}
                        </option>
                        <option value="chroma">
                          {tr("Chroma (Lebendige Farbsättigung)", "Chroma (Vivid Saturation)")}
                        </option>
                        <option value="redmean">
                          {tr("Redmean (Klassisch schnell)", "Redmean (Classic Fast)")}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                        {tr("Kontrast-Kurve", "Tone Mapping")}
                      </label>
                      <select
                        value={dither.toneMappingMode ?? "scurve"}
                        onChange={(e) =>
                          setDither((d) => ({
                            ...d,
                            toneMappingMode: e.target.value as DitherSettings["toneMappingMode"],
                          }))
                        }
                        className="studio-input mt-1"
                      >
                        <option value="scurve">
                          {tr("S-Kurve (Fotografisch)", "S-Curve (Photographic)")}
                        </option>
                        <option value="linear">
                          {tr("Linear (Kontrastneutral)", "Linear (Neutral Contrast)")}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="flex justify-between text-xs font-semibold text-stone-700 dark:text-zinc-300">
                        <span>{tr("Helligkeit", "Exposure")}</span>
                        <span className="font-mono">{dither.exposure.toFixed(2)}</span>
                      </label>
                      <input
                        type="range"
                        min={-0.4}
                        max={0.4}
                        step={0.02}
                        value={dither.exposure}
                        onChange={(e) =>
                          setDither((d) => ({ ...d, exposure: Number(e.target.value) }))
                        }
                        className="mt-2 w-full"
                      />
                    </div>

                    <div>
                      <label className="flex justify-between text-xs font-semibold text-stone-700 dark:text-zinc-300">
                        <span>{tr("Kontrast", "Contrast")}</span>
                        <span className="font-mono">{dither.contrast.toFixed(2)}</span>
                      </label>
                      <input
                        type="range"
                        min={-0.4}
                        max={0.4}
                        step={0.02}
                        value={dither.contrast}
                        onChange={(e) =>
                          setDither((d) => ({ ...d, contrast: Number(e.target.value) }))
                        }
                        className="mt-2 w-full"
                      />
                    </div>

                    <div>
                      <label className="flex justify-between text-xs font-semibold text-stone-700 dark:text-zinc-300">
                        <span>{tr("Sättigung", "Saturation")}</span>
                        <span className="font-mono">{dither.saturation.toFixed(2)}</span>
                      </label>
                      <input
                        type="range"
                        min={-0.4}
                        max={0.7}
                        step={0.05}
                        value={dither.saturation}
                        onChange={(e) =>
                          setDither((d) => ({ ...d, saturation: Number(e.target.value) }))
                        }
                        className="mt-2 w-full"
                      />
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <Switch
                        checked={dither.dynamicRangeCompression}
                        onChange={(checked) =>
                          setDither((d) => ({ ...d, dynamicRangeCompression: checked }))
                        }
                        label={tr("Dynamikumfang optimieren", "Dynamic Range Compression")}
                      />
                      <Switch
                        checked={dither.serpentine}
                        onChange={(checked) =>
                          setDither((d) => ({ ...d, serpentine: checked }))
                        }
                        label={tr("Gegenläufiger Farbausgleich", "Serpentine Scan")}
                      />
                      <Switch
                        checked={dither.snapPureColors}
                        onChange={(checked) =>
                          setDither((d) => ({ ...d, snapPureColors: checked }))
                        }
                        label={tr("Akzentfarben scharf halten", "Protect Pure Accent Colors")}
                      />
                      <Switch
                        checked={dither.gamutProjection ?? true}
                        onChange={(checked) =>
                          setDither((d) => ({ ...d, gamutProjection: checked }))
                        }
                        label={tr("Gamut-Schutz (Convex-Hull)", "Gamut Protection (Convex Hull)")}
                      />
                      <Switch
                        checked={dither.protectTextAndGraphics ?? false}
                        onChange={(checked) =>
                          setDither((d) => ({ ...d, protectTextAndGraphics: checked }))
                        }
                        label={tr("Text & UI-Kanten schützen", "Protect Text & UI Edges")}
                      />
                      <Switch
                        checked={dither.autoImageRescue ?? true}
                        onChange={(checked) =>
                          setDither((d) => ({ ...d, autoImageRescue: checked }))
                        }
                        label={tr("Intelligente Bildrettung (Auto)", "Smart Image Rescue (Auto)")}
                      />
                    </div>
                  </div>
                )}
              </div>

              {statusMsg && (
                <div className="rounded-xl bg-stone-100 px-4 py-2.5 text-xs font-semibold text-stone-800 dark:bg-white/[0.06] dark:text-zinc-200">
                  {statusMsg}
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3">
                <button
                  type="button"
                  disabled={previewLoading}
                  onClick={() =>
                    void runPreview(
                      selectedModule.pluginId,
                      selectedModule.id,
                      name,
                      config,
                      dither,
                      previewModel,
                      previewOrientation
                    )
                  }
                  className="studio-btn-secondary"
                >
                  <Eye className="h-4 w-4" />
                  {previewLoading
                    ? tr("Aktualisiere…", "Updating…")
                    : tr("Vorschau aktualisieren", "Update Preview")}
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="studio-btn-primary"
                >
                  <Save className="h-4 w-4" />
                  {saving ? tr("Speichere…", "Saving…") : tr("Speichern", "Save")}
                </button>
              </div>
            </div>

            <div className="studio-card space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                  {tr("E-Ink Vorschau", "E-Ink Preview")}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-1 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                    {(
                      [
                        { id: "epd13", label: "OpenPaper L" },
                        { id: "epd7", label: "OpenPaper 7" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setPreviewModel(m.id);
                          void runPreview(
                            selectedModule.pluginId,
                            selectedModule.id,
                            name,
                            config,
                            dither,
                            m.id,
                            previewOrientation
                          );
                        }}
                        className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                          previewModel === m.id
                            ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                            : "text-stone-600 dark:text-zinc-400"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-1 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                    {(["portrait", "landscape"] as const).map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => {
                          setPreviewOrientation(o);
                          void runPreview(
                            selectedModule.pluginId,
                            selectedModule.id,
                            name,
                            config,
                            dither,
                            previewModel,
                            o
                          );
                        }}
                        className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                          previewOrientation === o
                            ? "bg-white text-stone-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                            : "text-stone-600 dark:text-zinc-400"
                        }`}
                      >
                        {o === "portrait"
                          ? tr("Hochformat", "Portrait")
                          : tr("Querformat", "Landscape")}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {previewData && (
                <EInkPreview
                  simSrc={`data:image/png;base64,${previewData.simPngBase64}`}
                  origSrc={`data:image/png;base64,${previewData.origPngBase64}`}
                  orientation={previewOrientation}
                  logicalWidth={previewData.logicalWidth}
                  logicalHeight={previewData.logicalHeight}
                  loading={previewLoading}
                  caption={`${previewData.logicalWidth}×${previewData.logicalHeight} px`}
                />
              )}
            </div>
          </div>
        ) : (
          <div className="studio-card flex flex-col items-center justify-center gap-3 border-dashed p-12 text-center text-sm text-stone-500 dark:text-zinc-400 lg:col-span-8">
            <p>
              {tr(
                "Wähle links eine Anzeige aus oder erstelle eine neue über „Neue Anzeige“.",
                "Select a screen on the left or create one using 'Add Screen'."
              )}
            </p>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="studio-btn-primary"
            >
              <Plus className="h-4 w-4" />
              {tr("Vorlage wählen", "Choose Template")}
            </button>
          </div>
        )}
      </div>

      {/* Template Picker Modal */}
      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        ariaLabelledBy="add-screen-modal-title"
      >
        <div className="studio-card flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4 dark:border-white/[0.08]">
            <div>
              <h2
                id="add-screen-modal-title"
                className="text-base font-bold text-stone-900 dark:text-white"
              >
                {tr("Vorlage für neue Anzeige wählen", "Choose a Screen Template")}
              </h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                {tr(
                  "Klicke auf eine Vorlage, um sie direkt hinzuzufügen und anzupassen.",
                  "Click any template to create a new screen and customize it."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-white/[0.08]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-5 overflow-y-auto p-5">
            {CATEGORY_ORDER.map((cat) => {
              const catPlugins = sortPluginsInCategory(
                cat,
                plugins.filter((p) => p.category === cat)
              );
              if (catPlugins.length === 0) return null;
              return (
                <section key={cat} className="space-y-2.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                    {getCategoryLabel(cat, lang)}
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {catPlugins.map((plugin) => {
                      const Icon = PLUGIN_ICON_MAP[plugin.icon] ?? Palette;
                      return (
                        <button
                          key={plugin.id}
                          type="button"
                          disabled={creatingPluginId === plugin.id}
                          onClick={() => void handleCreateFromPlugin(plugin)}
                          className="studio-subcard flex flex-col justify-between gap-2.5 p-4 text-left transition hover:border-stone-400 hover:bg-stone-100/80 disabled:opacity-50 dark:hover:border-white/20 dark:hover:bg-white/[0.06]"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-stone-900/5 text-stone-800 dark:bg-white/[0.08] dark:text-zinc-200">
                                  <Icon className="h-4 w-4" />
                                </span>
                                <div className="text-sm font-bold leading-snug text-stone-900 dark:text-white">
                                  {plugin.name}
                                </div>
                              </div>
                              <Plus className="mt-1 h-4 w-4 shrink-0 text-stone-500 dark:text-zinc-400" />
                            </div>
                            <p className="text-xs leading-relaxed text-stone-500 dark:text-zinc-400">
                              {plugin.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </Modal>
    </div>
  );
};
