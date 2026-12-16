import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  DITHER_PRESET_DEFAULTS,
  type DitherPreset,
  type DitherSettings,
  type ModuleInstanceDto,
  type PluginManifest,
} from "@openpaper/shared";
import { api, type ModulePreviewResult } from "../api";
import { DynamicPluginForm } from "../components/DynamicPluginForm";
import { EInkPreview } from "../components/EInkPreview";
import { Switch } from "../components/ui";
import { useI18n } from "../i18n";

interface ModulesPageProps {
  modules: ModuleInstanceDto[];
  plugins: PluginManifest[];
  onRefresh: () => Promise<void>;
}

export const ModulesPage: React.FC<ModulesPageProps> = ({
  modules,
  plugins,
  onRefresh,
}) => {
  const { lang, tr } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(modules[0]?.id ?? null);
  const [mediaFolders, setMediaFolders] = useState<string[]>([]);

  const selectedModule = modules.find((m) => m.id === selectedId) ?? modules[0] ?? null;
  const selectedPlugin = selectedModule
    ? plugins.find((p) => p.id === selectedModule.pluginId) ?? null
    : null;

  const [name, setName] = useState("");
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [dither, setDither] = useState<DitherSettings>(
    DITHER_PRESET_DEFAULTS["photo-calibrated"]
  );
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
      previewOrientation
    );
  }, [selectedModule?.id, lang]);

  const runPreview = async (
    pluginId: string,
    instanceId: string,
    instanceName: string,
    cfg: Record<string, unknown>,
    ditherCfg: DitherSettings,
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
        model: "epd13",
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
    const defaultCfg: Record<string, unknown> = {};
    for (const f of plugin.fields) {
      if (f.defaultValue !== undefined) defaultCfg[f.key] = f.defaultValue;
    }
    const created = await api.createModule({
      pluginId: plugin.id,
      name: `${plugin.name} #${modules.filter((m) => m.pluginId === plugin.id).length + 1}`,
      config: defaultCfg,
      ditherSettings: DITHER_PRESET_DEFAULTS[plugin.recommendedPreset],
      enabled: true,
    });
    await onRefresh();
    setSelectedId(created.id);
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
          "Modul-Konfiguration & Spectra-6 Dithering gespeichert.",
          "Module configuration & Spectra-6 dithering saved."
        )
      );
      await runPreview(
        selectedModule.pluginId,
        selectedModule.id,
        name,
        config,
        dither,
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
          "Dieses Modul wirklich löschen? Verknüpfte Zeitpläne werden ebenfalls entfernt.",
          "Delete this module instance? Linked schedules will also be removed."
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
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-white">
          {tr("Module & Spectra-6 Dithering", "Modules & Spectra-6 Dithering")}
        </h1>
        <p className="text-sm text-stone-500 dark:text-zinc-400">
          {tr(
            "Konfiguriere deine paperlesspaper OpenPaper Module, synchronisiere Fotoalben und optimiere die Farbwiedergabe.",
            "Configure your paperlesspaper OpenPaper modules, sync photo albums, and fine-tune Spectra-6 ink dithering."
          )}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-4">
          <div className="studio-card space-y-3 p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              {tr("Konfigurierte Instanzen", "Configured Instances")} ({modules.length})
            </h2>
            <div className="space-y-2">
              {modules.map((mod) => {
                const isActive = selectedModule?.id === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setSelectedId(mod.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isActive
                        ? "border-stone-900 bg-stone-900 text-white shadow-sm dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-stone-200 bg-stone-50/70 text-stone-800 hover:bg-stone-100 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold">{mod.name}</span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          isActive
                            ? "bg-white/20 text-white dark:bg-black/15 dark:text-zinc-950"
                            : "bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-zinc-300"
                        }`}
                      >
                        {mod.pluginId}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="studio-card space-y-3 p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              {tr("Verfügbare Plugins", "Available Plugins")}
            </h2>
            <div className="space-y-2.5">
              {plugins.map((plugin) => (
                <div key={plugin.id} className="studio-subcard space-y-2.5 p-3.5">
                  <div>
                    <div className="text-sm font-bold text-stone-900 dark:text-white">
                      {plugin.name}
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                      {plugin.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCreateFromPlugin(plugin)}
                    className="studio-btn-secondary !py-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {tr("Instanz hinzufügen", "Add Instance")}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {selectedModule && selectedPlugin ? (
          <div className="space-y-6 lg:col-span-8">
            <div className="studio-card space-y-5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4 dark:border-white/[0.08]">
                <div>
                  <span className="font-mono text-xs font-semibold uppercase text-stone-400 dark:text-zinc-500">
                    Plugin: {selectedPlugin.id}
                  </span>
                  <h2 className="text-lg font-bold text-stone-900 dark:text-white">
                    {selectedModule.name}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedPlugin.supportsSync && (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => void handleSync()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-300 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-500/20 disabled:opacity-50 dark:border-blue-400/30 dark:text-blue-300"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                      {syncing
                        ? tr("Synchronisiere…", "Syncing…")
                        : tr("Album jetzt synchronisieren", "Sync Album Now")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(selectedModule.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-300 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/10 dark:border-red-500/30 dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {tr("Löschen", "Delete")}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                  {tr("Instanz-Name", "Instance Name")}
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
                values={config}
                mediaFolders={mediaFolders}
                onChange={(k, v) => setConfig((prev) => ({ ...prev, [k]: v }))}
              />

              {typeof selectedModule.state?.gphotosCount === "number" && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    {tr("Gecachte Google-Fotos-Bilder:", "Cached Google Photos items:")}{" "}
                    <strong>{selectedModule.state.gphotosCount}</strong>
                    {typeof selectedModule.state.lastGPhotosSyncAt === "string" &&
                      ` (${tr("Stand:", "Updated:")} ${new Date(
                        selectedModule.state.lastGPhotosSyncAt
                      ).toLocaleString(lang === "en" ? "en-US" : "de-DE")})`}
                  </span>
                </div>
              )}

              {/* Dithering Studio */}
              <div className="studio-subcard space-y-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-zinc-300">
                      {tr("Spectra-6 Dithering & Farboptimierung", "Spectra-6 Dithering & Color Tuning")}
                    </h3>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "photo-calibrated", label: tr("Foto (Kalibriert)", "Photo (Calibrated)") },
                        { id: "photo-vivid", label: tr("Foto (Kräftig)", "Photo (Vivid)") },
                        { id: "editorial-hybrid", label: "Editorial (Hybrid)" },
                        { id: "editorial-crisp", label: tr("Text / Grafik", "Text / Crisp") },
                        { id: "poster-art", label: tr("Poster / Kunst", "Poster / Art") },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          dither.preset === p.id
                            ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                            : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100 dark:bg-white/[0.05] dark:text-zinc-300 dark:ring-white/10 dark:hover:bg-white/10"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                      {tr("Algorithmus", "Algorithm")}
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
                      <option value="atkinson">
                        {tr("Atkinson (Kontrastreich, Poster)", "Atkinson (High Contrast, Poster)")}
                      </option>
                      <option value="stucki">
                        {tr("Stucki (Weiche Verläufe)", "Stucki (Smooth Gradients)")}
                      </option>
                      <option value="nearest">
                        {tr("Ohne Dithering (Scharfe Typo)", "No Dithering (Sharp Typography)")}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-zinc-300">
                      {tr("Farbpalette", "Color Palette")}
                    </label>
                    <select
                      value={dither.paletteMode}
                      onChange={(e) =>
                        setDither((d) => ({
                          ...d,
                          paletteMode: e.target.value as "calibrated" | "vivid",
                        }))
                      }
                      className="studio-input mt-1"
                    >
                      <option value="calibrated">
                        {tr("Kalibriert (paperlesspaper Profil)", "Calibrated (paperlesspaper Profile)")}
                      </option>
                      <option value="vivid">
                        {tr("Kräftig (Pure Vollfarben)", "Vivid (Pure Ink Primaries)")}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="flex justify-between text-xs font-semibold text-stone-700 dark:text-zinc-300">
                      <span>{tr("Belichtung", "Exposure")}</span>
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
                      label={tr("Dynamikumfang-Optimierung", "Dynamic Range Compression")}
                    />
                    <Switch
                      checked={dither.serpentine}
                      onChange={(checked) =>
                        setDither((d) => ({ ...d, serpentine: checked }))
                      }
                      label={tr("Serpentin-Scan", "Serpentine Scan")}
                    />
                    <Switch
                      checked={dither.snapPureColors}
                      onChange={(checked) =>
                        setDither((d) => ({ ...d, snapPureColors: checked }))
                      }
                      label={tr("Reine Akzentfarben schützen", "Protect Pure Accent Colors")}
                    />
                  </div>
                </div>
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
                      previewOrientation
                    )
                  }
                  className="studio-btn-secondary"
                >
                  <Eye className="h-4 w-4" />
                  {previewLoading
                    ? tr("Rendere Vorschau…", "Rendering Preview…")
                    : tr("Vorschau aktualisieren", "Refresh Preview")}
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

            <div className="studio-card space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                  {tr("E-Ink Modul-Vorschau", "E-Ink Module Preview")}{" "}
                  {previewData ? `(${previewData.durationMs} ms)` : ""}
                </h3>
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

              {previewData && (
                <EInkPreview
                  simSrc={`data:image/png;base64,${previewData.simPngBase64}`}
                  origSrc={`data:image/png;base64,${previewData.origPngBase64}`}
                  orientation={previewOrientation}
                  loading={previewLoading}
                  caption={`${previewData.logicalWidth}×${previewData.logicalHeight} px`}
                />
              )}
            </div>
          </div>
        ) : (
          <div className="studio-card flex items-center justify-center border-dashed p-12 text-sm text-stone-500 dark:text-zinc-400 lg:col-span-8">
            {tr(
              "Wähle links ein Modul aus oder erstelle eine neue Instanz.",
              "Select a module instance on the left or add a new plugin."
            )}
          </div>
        )}
      </div>
    </div>
  );
};
