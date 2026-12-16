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

  const now = new Date().toISOString();
  db.prepare(
    "INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES ('language', 'de', ?)"
  ).run(now);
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
        id, device_id, name, module_instance_id, priority, enabled,
        days_of_week_json, start_time, end_time, interval_seconds, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      ruleId,
      deviceId,
      "Standard (Ganztags)",
      moduleId,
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
