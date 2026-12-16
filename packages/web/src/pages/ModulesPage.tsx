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
  const [selectedId, setSelectedId] = useState<string | null>(modules[0]?.id ?? null);
  const [mediaFolders, setMediaFolders] = useState<string[]>([]);

  const selectedModule = modules.find((m) => m.id === selectedId) ?? modules[0] ?? null;
  const selectedPlugin = selectedModule
    ? plugins.find((p) => p.id === selectedModule.pluginId) ?? null
    : null;

  // Editable buffer state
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
  }, [selectedModule?.id]);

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
      setStatusMsg(err instanceof Error ? err.message : "Vorschau fehlgeschlagen");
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
      setStatusMsg("Modul-Konfiguration & Dithering gespeichert.");
      await runPreview(
        selectedModule.pluginId,
        selectedModule.id,
        name,
        config,
        dither,
        previewOrientation
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Fehler beim Speichern");
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async () => {
    if (!selectedModule) return;
    setSyncing(true);
    setStatusMsg(null);
    try {
      // Save current URL first if changed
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
      setStatusMsg(err instanceof Error ? err.message : "Synchronisation fehlgeschlagen");
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Dieses Modul wirklich löschen? Verknüpfte Zeitpläne werden ebenfalls entfernt.")) {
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
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          Module & Dithering-Studio
        </h1>
        <p className="text-sm text-stone-500">
          Erstelle beliebig viele konfigurierbare Modul-Instanzen und feinjustiere die Spectra-6 Farbwiedergabe.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Instances & Catalog */}
        <div className="space-y-5 lg:col-span-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Konfigurierte Instanzen ({modules.length})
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
                        ? "border-stone-900 bg-stone-900 text-white shadow-sm"
                        : "border-stone-200 bg-stone-50/70 text-stone-800 hover:bg-stone-100"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold">{mod.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          isActive ? "bg-white/20 text-white" : "bg-stone-200 text-stone-700"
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

          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Verfügbare Plugins (Neu anlegen)
            </h2>
            <div className="space-y-2.5">
              {plugins.map((plugin) => (
                <div
                  key={plugin.id}
                  className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-stone-900">{plugin.name}</div>
                      <p className="text-xs text-stone-500">{plugin.description}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCreateFromPlugin(plugin)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-stone-900 ring-1 ring-stone-300 hover:bg-stone-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Instanz hinzufügen
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Config + Dithering + Live Preview */}
        {selectedModule && selectedPlugin ? (
          <div className="space-y-6 lg:col-span-8">
            <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
                <div>
                  <span className="font-mono text-xs font-semibold uppercase text-stone-400">
                    Plugin: {selectedPlugin.id}
                  </span>
                  <h2 className="text-lg font-bold text-stone-900">{selectedModule.name}</h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedPlugin.supportsSync && (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => void handleSync()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                      {syncing ? "Synchronisiere…" : "Album jetzt synchronisieren"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(selectedModule.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Löschen
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700">Instanz-Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold"
                />
              </div>

              <DynamicPluginForm
                fields={selectedPlugin.fields}
                values={config}
                mediaFolders={mediaFolders}
                onChange={(k, v) => setConfig((prev) => ({ ...prev, [k]: v }))}
              />

              {typeof selectedModule.state?.gphotosCount === "number" && (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    Gecachte Google-Fotos-Bilder: <strong>{selectedModule.state.gphotosCount}</strong>
                    {typeof selectedModule.state.lastGPhotosSyncAt === "string" &&
                      ` (Stand: ${new Date(selectedModule.state.lastGPhotosSyncAt).toLocaleString("de-DE")})`}
                  </span>
                </div>
              )}

              {/* Dithering Studio */}
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-stone-700" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                      Spectra-6 Dithering & Farboptimierung
                    </h3>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "photo-calibrated", label: "Foto (Kalibriert)" },
                        { id: "photo-vivid", label: "Foto (Kräftig)" },
                        { id: "editorial-crisp", label: "Text / Grafik" },
                        { id: "poster-art", label: "Poster / Kunst" },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                          dither.preset === p.id
                            ? "bg-stone-900 text-white"
                            : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700">
                      Algorithmus
                    </label>
                    <select
                      value={dither.algorithm}
                      onChange={(e) =>
                        setDither((d) => ({
                          ...d,
                          algorithm: e.target.value as DitherSettings["algorithm"],
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                    >
                      <option value="floyd-steinberg">Floyd-Steinberg (Standard Foto)</option>
                      <option value="atkinson">Atkinson (Kontrastreich, Poster)</option>
                      <option value="stucki">Stucki (Weiche Verläufe)</option>
                      <option value="nearest">Ohne Dithering (Scharfe Typo)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700">
                      Farbpalette
                    </label>
                    <select
                      value={dither.paletteMode}
                      onChange={(e) =>
                        setDither((d) => ({
                          ...d,
                          paletteMode: e.target.value as "calibrated" | "vivid",
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                    >
                      <option value="calibrated">Kalibriert (paperlesspaper Profil)</option>
                      <option value="vivid">Kräftig (Pure Vollfarben)</option>
                    </select>
                  </div>

                  <div>
                    <label className="flex justify-between text-xs font-semibold text-stone-700">
                      <span>Belichtung</span>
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
                      className="mt-1 w-full"
                    />
                  </div>

                  <div>
                    <label className="flex justify-between text-xs font-semibold text-stone-700">
                      <span>Kontrast</span>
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
                      className="mt-1 w-full"
                    />
                  </div>

                  <div>
                    <label className="flex justify-between text-xs font-semibold text-stone-700">
                      <span>Sättigung</span>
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
                      className="mt-1 w-full"
                    />
                  </div>

                  <div className="flex flex-col justify-center gap-2 text-xs font-semibold text-stone-700">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={dither.dynamicRangeCompression}
                        onChange={(e) =>
                          setDither((d) => ({
                            ...d,
                            dynamicRangeCompression: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded"
                      />
                      Dynamikumfang-Optimierung
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={dither.serpentine}
                        onChange={(e) =>
                          setDither((d) => ({ ...d, serpentine: e.target.checked }))
                        }
                        className="h-4 w-4 rounded"
                      />
                      Serpentin-Scan (gegen Muster)
                    </label>
                  </div>
                </div>
              </div>

              {statusMsg && (
                <div className="rounded-lg bg-stone-100 px-4 py-2 text-xs font-semibold text-stone-800">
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
                  className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50"
                >
                  <Eye className="h-4 w-4" />
                  {previewLoading ? "Rendere Vorschau…" : "Vorschau aktualisieren"}
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-5 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Speichere…" : "Speichern"}
                </button>
              </div>
            </div>

            {/* Live Preview Studio */}
            <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-stone-900">
                  E-Ink Modul-Vorschau {previewData ? `(${previewData.durationMs} ms)` : ""}
                </h3>
                <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-1 text-xs">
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
                      className={`rounded-md px-2.5 py-1 font-semibold ${
                        previewOrientation === o
                          ? "bg-white text-stone-900 shadow-sm"
                          : "text-stone-600"
                      }`}
                    >
                      {o === "portrait" ? "Hochformat" : "Querformat"}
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
          <div className="flex items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-sm text-stone-500 lg:col-span-8">
            Wähle links ein Modul aus oder erstelle eine neue Instanz.
          </div>
        )}
      </div>
    </div>
  );
};
