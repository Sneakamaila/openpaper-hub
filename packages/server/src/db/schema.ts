export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT 'epd13',
  frame_color TEXT NOT NULL DEFAULT 'natural-ash',
  orientation_mode TEXT NOT NULL DEFAULT 'portrait',
  landscape_rotation INTEGER NOT NULL DEFAULT 90,
  battery_chemistry TEXT NOT NULL DEFAULT 'nimh',
  eco_mode_enabled INTEGER NOT NULL DEFAULT 1,
  eco_voltage_mv INTEGER NOT NULL DEFAULT 4550,
  eco_multiplier REAL NOT NULL DEFAULT 2.0,
  quiet_hours_enabled INTEGER NOT NULL DEFAULT 1,
  quiet_start TEXT NOT NULL DEFAULT '22:30',
  quiet_end TEXT NOT NULL DEFAULT '06:45',
  default_interval_sec INTEGER NOT NULL DEFAULT 3600,
  motion_wakeup INTEGER NOT NULL DEFAULT 0,
  auto_rotation INTEGER NOT NULL DEFAULT 1,
  button_wakeup_action TEXT NOT NULL DEFAULT 'rotate-next',
  quick_send_path TEXT,
  quick_send_label TEXT,
  quick_send_fit TEXT NOT NULL DEFAULT 'contain',
  quick_send_preset TEXT NOT NULL DEFAULT 'auto',
  quick_send_until TEXT,
  http_auth_user TEXT NOT NULL DEFAULT '',
  http_auth_password_enc TEXT NOT NULL DEFAULT '',
  pinned_module_instance_id TEXT,
  pinned_until TEXT,
  last_seen_at TEXT,
  last_wakeup_reason TEXT,
  last_voltage_mv INTEGER,
  last_rssi INTEGER,
  last_firmware_version TEXT,
  last_orientation INTEGER,
  last_usb_connected INTEGER,
  last_charging INTEGER,
  last_sleep_seconds INTEGER,
  next_expected_wake_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS module_instances (
  id TEXT PRIMARY KEY,
  plugin_id TEXT NOT NULL,
  name TEXT NOT NULL,
  config_json TEXT NOT NULL DEFAULT '{}',
  dither_settings_json TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 1,
  state_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedule_rules (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  module_instance_id TEXT NOT NULL REFERENCES module_instances(id) ON DELETE CASCADE,
  module_instance_ids_json TEXT NOT NULL DEFAULT '[]',
  rotation_mode TEXT NOT NULL DEFAULT 'sequential',
  rotation_step INTEGER NOT NULL DEFAULT 0,
  rotation_last_served_at TEXT,
  priority INTEGER NOT NULL DEFAULT 10,
  enabled INTEGER NOT NULL DEFAULT 1,
  days_of_week_json TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  start_time TEXT NOT NULL DEFAULT '00:00',
  end_time TEXT NOT NULL DEFAULT '24:00',
  interval_seconds INTEGER NOT NULL DEFAULT 3600,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS telemetry_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  timestamp TEXT NOT NULL,
  voltage_mv INTEGER,
  usb_connected INTEGER,
  charging INTEGER,
  rssi INTEGER,
  firmware_version TEXT,
  display_model TEXT,
  wakeup_reason TEXT,
  orientation INTEGER,
  http_status INTEGER NOT NULL,
  served_etag TEXT,
  sleep_seconds_sent INTEGER NOT NULL,
  response_ms INTEGER NOT NULL,
  module_instance_id TEXT,
  is_simulated INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_telemetry_device_ts ON telemetry_logs(device_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS render_cache (
  device_id TEXT PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
  module_instance_id TEXT,
  logical_width INTEGER NOT NULL,
  logical_height INTEGER NOT NULL,
  physical_width INTEGER NOT NULL,
  physical_height INTEGER NOT NULL,
  orientation TEXT NOT NULL,
  etag TEXT NOT NULL,
  bmp_path TEXT NOT NULL,
  preview_sim_path TEXT NOT NULL,
  preview_orig_path TEXT NOT NULL,
  rendered_at TEXT NOT NULL,
  render_duration_ms INTEGER NOT NULL,
  meta_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL,
  level TEXT NOT NULL,
  category TEXT NOT NULL,
  device_id TEXT,
  message TEXT NOT NULL,
  details_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_system_logs_ts ON system_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_level_ts ON system_logs(level, timestamp DESC);
`;
