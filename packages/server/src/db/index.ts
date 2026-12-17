import crypto from "node:crypto";
import Database from "better-sqlite3";
import { resolveDitherSettings } from "@openpaper/shared";
import { SCHEMA_SQL } from "./schema.js";

export function openDatabase(dbPath: string, seedDefaults = true): Database.Database {
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA_SQL);
  migrateDatabase(db);

  if (seedDefaults) {
    seedInitialData(db);
  }
  return db;
}

function migrateDatabase(db: Database.Database): void {
  const deviceCols = db.prepare("PRAGMA table_info(devices)").all() as Array<{ name: string }>;
  const colNames = new Set(deviceCols.map((c) => c.name));
  if (!colNames.has("frame_color")) {
    db.exec("ALTER TABLE devices ADD COLUMN frame_color TEXT NOT NULL DEFAULT 'natural-ash'");
  }
  if (!colNames.has("button_wakeup_action")) {
    db.exec(
      "ALTER TABLE devices ADD COLUMN button_wakeup_action TEXT NOT NULL DEFAULT 'rotate-next'"
    );
  }
  if (!colNames.has("quick_send_path")) {
    db.exec("ALTER TABLE devices ADD COLUMN quick_send_path TEXT");
  }
  if (!colNames.has("quick_send_label")) {
    db.exec("ALTER TABLE devices ADD COLUMN quick_send_label TEXT");
  }
  if (!colNames.has("quick_send_fit")) {
    db.exec("ALTER TABLE devices ADD COLUMN quick_send_fit TEXT NOT NULL DEFAULT 'contain'");
  }
  if (!colNames.has("quick_send_preset")) {
    db.exec("ALTER TABLE devices ADD COLUMN quick_send_preset TEXT NOT NULL DEFAULT 'auto'");
  }
  if (!colNames.has("quick_send_until")) {
    db.exec("ALTER TABLE devices ADD COLUMN quick_send_until TEXT");
  }

  const ruleCols = db
    .prepare("PRAGMA table_info(schedule_rules)")
    .all() as Array<{ name: string }>;
  const ruleColNames = new Set(ruleCols.map((c) => c.name));
  if (!ruleColNames.has("module_instance_ids_json")) {
    db.exec(
      "ALTER TABLE schedule_rules ADD COLUMN module_instance_ids_json TEXT NOT NULL DEFAULT '[]'"
    );
  }
  if (!ruleColNames.has("rotation_mode")) {
    db.exec(
      "ALTER TABLE schedule_rules ADD COLUMN rotation_mode TEXT NOT NULL DEFAULT 'sequential'"
    );
  }
  if (!ruleColNames.has("rotation_step")) {
    db.exec("ALTER TABLE schedule_rules ADD COLUMN rotation_step INTEGER NOT NULL DEFAULT 0");
  }
  if (!ruleColNames.has("rotation_last_served_at")) {
    db.exec("ALTER TABLE schedule_rules ADD COLUMN rotation_last_served_at TEXT");
  }

  const unbackfilled = db
    .prepare(
      "SELECT id, module_instance_id FROM schedule_rules WHERE module_instance_ids_json IS NULL OR trim(module_instance_ids_json) = '' OR trim(module_instance_ids_json) = '[]'"
    )
    .all() as Array<{ id: string; module_instance_id: string }>;
  if (unbackfilled.length > 0) {
    const stmt = db.prepare("UPDATE schedule_rules SET module_instance_ids_json = ? WHERE id = ?");
    for (const r of unbackfilled) {
      stmt.run(JSON.stringify([r.module_instance_id]), r.id);
    }
  }

  const now = new Date().toISOString();
  db.prepare(
    "INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES ('language', 'de', ?)"
  ).run(now);

  // Invalidate stale render caches when upgrading render/preview calibration pipelines (v0.6.0)
  const pipeVerRow = db
    .prepare("SELECT value FROM app_settings WHERE key = 'render_pipeline_version'")
    .get() as { value: string } | undefined;
  if (pipeVerRow?.value !== "5") {
    db.exec("DELETE FROM render_cache");
    db.prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES ('render_pipeline_version', '5', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).run(now);
  }
}

function seedInitialData(db: Database.Database): void {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM devices").get() as { cnt: number };
  if (row.cnt > 0) return;

  const now = new Date().toISOString();
  const deviceId = crypto.randomUUID();
  const moduleId = crypto.randomUUID();
  const ruleId = crypto.randomUUID();

  const ditherDefaults = resolveDitherSettings({ preset: "editorial-crisp" });

  db.transaction(() => {
    db.prepare(
      `INSERT INTO devices (
        id, slug, name, model, orientation_mode, landscape_rotation,
        battery_chemistry, eco_mode_enabled, eco_voltage_mv, eco_multiplier,
        quiet_hours_enabled, quiet_start, quiet_end, default_interval_sec,
        motion_wakeup, auto_rotation, http_auth_user, http_auth_password_enc,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      deviceId,
      "1",
      "paperlesspaper OpenPaper L",
      "epd13",
      "portrait",
      90,
      "nimh",
      1,
      4550,
      2.0,
      1,
      "22:30",
      "06:45",
      3600,
      0,
      1,
      "",
      "",
      now,
      now
    );

    db.prepare(
      `INSERT INTO module_instances (
        id, plugin_id, name, config_json, dither_settings_json, enabled, state_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      moduleId,
      "testcard",
      "Spectra-6 Willkommenskarte",
      JSON.stringify({
        headline: "OpenPaper Hub",
        subtitle: "Bereit für deinen Open Paper L",
        showColorBars: true,
        showDeviceTelemetry: true,
      }),
      JSON.stringify(ditherDefaults),
      1,
      "{}",
      now,
      now
    );

    db.prepare(
      `INSERT INTO schedule_rules (
        id, device_id, name, module_instance_id, module_instance_ids_json,
        rotation_mode, rotation_step, rotation_last_served_at,
        priority, enabled, days_of_week_json, start_time, end_time, interval_seconds, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      ruleId,
      deviceId,
      "Standard (Ganztags)",
      moduleId,
      JSON.stringify([moduleId]),
      "sequential",
      0,
      null,
      10,
      1,
      JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      "00:00",
      "24:00",
      3600,
      now,
      now
    );
  })();
}
