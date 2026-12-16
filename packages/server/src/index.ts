import { buildOpenPaperApp } from "./app.js";

async function main() {
  const ctx = await buildOpenPaperApp();

  const shutdown = async (signal: string) => {
    console.log(`[OpenPaper Hub] Beende (${signal})...`);
    await ctx.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await ctx.app.listen({ port: ctx.cfg.port, host: ctx.cfg.host });
  console.log(
    `[OpenPaper Hub v${ctx.cfg.version}] Läuft auf http://${ctx.cfg.host}:${ctx.cfg.port} (TZ=${ctx.cfg.timezone}, Chrome=${ctx.cfg.chromePath ?? "nicht gefunden"})`
  );
}

main().catch((err) => {
  console.error("[OpenPaper Hub] Startfehler:", err);
  process.exit(1);
});
