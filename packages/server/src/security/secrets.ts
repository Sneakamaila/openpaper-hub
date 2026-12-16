import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { SECRET_MASK, type PluginFieldSchema } from "@openpaper/shared";

const ENC_PREFIX = "enc:v1:";

export class SecretManager {
  private readonly key: Buffer;

  constructor(configDir: string, explicitSecret?: string | null) {
    if (explicitSecret && explicitSecret.length > 0) {
      this.key = crypto.createHash("sha256").update(explicitSecret).digest();
      return;
    }

    const keyFile = path.join(configDir, ".secret.key");
    if (fs.existsSync(keyFile)) {
      const hex = fs.readFileSync(keyFile, "utf8").trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        this.key = Buffer.from(hex, "hex");
        return;
      }
    }

    fs.mkdirSync(configDir, { recursive: true });
    this.key = crypto.randomBytes(32);
    fs.writeFileSync(keyFile, this.key.toString("hex") + "\n", { mode: 0o600 });
  }

  encrypt(plaintext: string): string {
    if (!plaintext) return "";
    if (plaintext.startsWith(ENC_PREFIX)) return plaintext;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${ENC_PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
  }

  decrypt(value: string | null | undefined): string {
    if (!value) return "";
    if (!value.startsWith(ENC_PREFIX)) return value;
    const parts = value.slice(ENC_PREFIX.length).split(":");
    if (parts.length !== 3) return "";
    const [ivHex, tagHex, dataHex] = parts;
    const iv = Buffer.from(ivHex!, "hex");
    const tag = Buffer.from(tagHex!, "hex");
    const data = Buffer.from(dataHex!, "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  }

  maskPluginConfig(
    config: Record<string, unknown>,
    fields: PluginFieldSchema[]
  ): Record<string, unknown> {
    const out: Record<string, unknown> = { ...config };
    for (const field of fields) {
      if (field.type === "secret") {
        const raw = out[field.key];
        if (typeof raw === "string" && raw.length > 0) {
          out[field.key] = SECRET_MASK;
        }
      }
    }
    return out;
  }

  decryptPluginConfig(
    config: Record<string, unknown>,
    fields: PluginFieldSchema[]
  ): Record<string, unknown> {
    const out: Record<string, unknown> = { ...config };
    for (const field of fields) {
      if (field.type === "secret") {
        const raw = out[field.key];
        if (typeof raw === "string" && raw.length > 0) {
          out[field.key] = this.decrypt(raw);
        }
      }
    }
    return out;
  }

  mergeAndEncryptPluginConfig(
    existingConfig: Record<string, unknown>,
    incomingConfig: Record<string, unknown>,
    fields: PluginFieldSchema[]
  ): Record<string, unknown> {
    const out: Record<string, unknown> = { ...existingConfig, ...incomingConfig };
    for (const field of fields) {
      if (field.type === "secret") {
        const val = incomingConfig[field.key];
        if (val === SECRET_MASK) {
          out[field.key] = existingConfig[field.key] ?? "";
        } else if (typeof val === "string") {
          out[field.key] = val.length > 0 ? this.encrypt(val) : "";
        }
      }
    }
    return out;
  }
}
