import { buildOpenPaperApp } from "./app.js";

async function main() {
  const ctx = await buildOpenPaperApp();

  const shutdown = async (signal: string) => {
    console.log(`[OpenPaper Hub] Shutting down (${signal})...`);
    await ctx.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await ctx.app.listen({ port: ctx.cfg.port, host: ctx.cfg.host });
  console.log(
    `[OpenPaper Hub v${ctx.cfg.version}] Listening on http://${ctx.cfg.host}:${ctx.cfg.port} (TZ=${ctx.cfg.timezone}, Chrome=${ctx.cfg.chromePath ?? "not found"})`
  );
}

main().catch((err) => {
  console.error("[OpenPaper Hub] Startup failed:", err);
  process.exit(1);
});
