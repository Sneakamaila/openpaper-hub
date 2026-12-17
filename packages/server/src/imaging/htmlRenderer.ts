import { chromium, type Browser, type Page } from "playwright-core";
import { detectChromePath } from "../config.js";

const IDLE_CLOSE_MS = 60_000;

export class HtmlRenderer {
  private browser: Browser | null = null;
  private launchPromise: Promise<Browser> | null = null;
  private idleTimer: NodeJS.Timeout | null = null;
  private activeTasks = 0;
  private closed = false;

  constructor(private readonly chromePath: string | null = detectChromePath()) {}

  isAvailable(): boolean {
    return this.chromePath !== null;
  }

  getChromePath(): string | null {
    return this.chromePath;
  }

  private scheduleIdleClose(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.activeTasks > 0) return;
    this.idleTimer = setTimeout(() => {
      if (this.activeTasks === 0 && this.browser) {
        const toClose = this.browser;
        this.browser = null;
        this.launchPromise = null;
        void toClose.close().catch(() => undefined);
      }
    }, IDLE_CLOSE_MS);
    this.idleTimer.unref();
  }

  private async getBrowser(): Promise<Browser> {
    if (this.closed) {
      throw new Error("HtmlRenderer is closed");
    }
    if (this.browser && this.browser.isConnected()) {
      return this.browser;
    }
    if (!this.chromePath) {
      throw new Error(
        "No Chromium/Chrome binary found. Set CHROME_PATH or install chromium."
      );
    }
    if (!this.launchPromise) {
      this.launchPromise = chromium
        .launch({
          executablePath: this.chromePath,
          headless: true,
          args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--disable-lcd-text",
            "--font-render-hinting=medium",
            "--no-first-run",
          ],
        })
        .then(async (b) => {
          if (this.closed) {
            await b.close().catch(() => undefined);
            throw new Error("HtmlRenderer is closed");
          }
          this.browser = b;
          this.launchPromise = null;
          b.on("disconnected", () => {
            if (this.browser === b) {
              this.browser = null;
            }
          });
          return b;
        })
        .catch((err) => {
          this.launchPromise = null;
          throw err;
        });
    }
    return this.launchPromise;
  }

  async withBrowserPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
    if (this.closed) {
      throw new Error("HtmlRenderer is closed");
    }
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.activeTasks++;
    const browser = await this.getBrowser();
    const context = await browser.newContext({
      deviceScaleFactor: 1,
      locale: "de-DE",
    });
    const page = await context.newPage();
    try {
      return await fn(page);
    } finally {
      await context.close().catch(() => undefined);
      this.activeTasks--;
      this.scheduleIdleClose();
    }
  }

  private async resetBrowser(): Promise<void> {
    const pending = this.launchPromise;
    this.launchPromise = null;
    if (pending) {
      await pending
        .then((b) => b.close().catch(() => undefined))
        .catch(() => undefined);
    }
    if (this.browser) {
      const b = this.browser;
      this.browser = null;
      await b.close().catch(() => undefined);
    }
  }

  async renderHtmlToPng(html: string, width: number, height: number): Promise<Buffer> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await this.withBrowserPage(async (page) => {
          await page.setViewportSize({ width, height });
          await page.setContent(html, { waitUntil: "load", timeout: 30_000 });
          await page.evaluate(() => document.fonts?.ready);
          await page.evaluate(
            () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
          );
          return await page.screenshot({
            type: "png",
            fullPage: false,
            omitBackground: false,
          });
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          /captureScreenshot|Protocol error|Target closed|Session closed/i.test(msg);
        if (attempt === 0 && isTransient && !this.closed) {
          await this.resetBrowser();
          continue;
        }
        throw err;
      }
    }
    throw new Error("Unreachable");
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    await this.resetBrowser();
  }
}
