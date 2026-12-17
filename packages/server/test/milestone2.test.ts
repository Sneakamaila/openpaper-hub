import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { SPECTRA6_COLOR_INDICES } from "@openpaper/shared";
import { HtmlRenderer } from "../src/imaging/htmlRenderer.js";
import { processImageToSpectra6 } from "../src/imaging/spectra6Pipeline.js";
import { ANIMAL_CATALOG, getIucnMeta } from "../src/plugins/animal/catalog.js";
import { getGermanHolidaysForYear } from "../src/plugins/calendar/holidays.js";
import { parseIcsTextToEvents } from "../src/plugins/calendar/icsLoader.js";
import { PluginRegistry } from "../src/plugins/registry.js";
import { parseRssOrAtomFeed } from "../src/plugins/utils/rssParser.js";

describe("Milestone 2 modules & editorial-hybrid pipeline", () => {
  it("registers all 11 plugins with valid manifests and Zod schemas", () => {
    const registry = new PluginRegistry();
    const manifests = registry.listManifests();
    const ids = manifests.map((m) => m.id);

    expect(ids).toEqual([
      "testcard",
      "slideshow",
      "artgallery",
      "plex",
      "commute",
      "weather",
      "newspaper",
      "calendar",
      "wikipedia",
      "animal",
      "openintegration",
    ]);

    for (const m of manifests) {
      const p = registry.get(m.id);
      expect(p).toBeDefined();
      expect(() => p!.configSchema.parse({})).not.toThrow();
    }
  });

  it("categorizes and localizes field groups and conditional visibility across all 11 plugins", () => {
    const registry = new PluginRegistry();
    const deManifests = registry.listManifests("de");
    const enManifests = registry.listManifests("en");

    expect(deManifests).toHaveLength(11);
    expect(enManifests).toHaveLength(11);

    for (const de of deManifests) {
      const en = enManifests.find((m) => m.id === de.id)!;
      expect(en).toBeDefined();
      expect(de.groups?.length ?? 0).toBeGreaterThanOrEqual(2);
      expect(en.groups?.length).toBe(de.groups?.length);

      const groupIds = new Set(de.groups!.map((g) => g.id));
      const fieldKeys = new Set(de.fields.map((f) => f.key));

      for (const f of de.fields) {
        expect(f.group).toBeTruthy();
        expect(groupIds.has(f.group!)).toBe(true);
        for (const cond of f.visibleWhen ?? []) {
          expect(fieldKeys.has(cond.field)).toBe(true);
        }
        const enField = en.fields.find((ef) => ef.key === f.key);
        expect(enField).toBeDefined();
        for (const variant of f.variants ?? []) {
          for (const cond of variant.when) {
            expect(fieldKeys.has(cond.field)).toBe(true);
          }
          const enVariant = enField!.variants?.find((ev) => ev.id === variant.id);
          expect(enVariant).toBeDefined();
          if (variant.label) {
            expect(enVariant!.label?.trim().length ?? 0).toBeGreaterThan(2);
            expect(enVariant!.label).not.toBe(variant.label);
          }
          if (variant.options) {
            expect(enVariant!.options?.length).toBe(variant.options.length);
            for (const opt of variant.options) {
              const enOpt = enVariant!.options?.find((eo) => eo.value === opt.value);
              expect(enOpt?.label.trim().length ?? 0).toBeGreaterThan(1);
            }
          }
        }
      }

      for (let i = 0; i < de.groups!.length; i++) {
        const dg = de.groups![i]!;
        const eg = en.groups![i]!;
        expect(eg.id).toBe(dg.id);
        expect(eg.label.trim().length).toBeGreaterThan(2);
        expect(eg.label).not.toBe(dg.label);
        if (dg.description) {
          expect(eg.description?.trim().length ?? 0).toBeGreaterThan(5);
          expect(eg.description).not.toBe(dg.description);
        }
      }
    }
  });

  it("editorial-hybrid snapPureColors keeps pure Spectra-6 colors spotless with zero dither noise", async () => {
    const svg = `<svg width="120" height="80" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="40" height="80" fill="#FFFFFF"/>
      <rect x="40" y="0" width="40" height="80" fill="#FF0000"/>
      <rect x="80" y="0" width="40" height="80" fill="#0000FF"/>
    </svg>`;
    const input = await sharp(Buffer.from(svg)).png().toBuffer();

    const res = await processImageToSpectra6(input, {
      logicalWidth: 120,
      logicalHeight: 80,
      physicalRotation: 0,
      ditherSettings: { preset: "editorial-hybrid" },
    });

    // Check center pixels of each solid band
    expect(res.logicalIndices[40 * 120 + 20]).toBe(SPECTRA6_COLOR_INDICES.white);
    expect(res.logicalIndices[40 * 120 + 60]).toBe(SPECTRA6_COLOR_INDICES.red);
    expect(res.logicalIndices[40 * 120 + 100]).toBe(SPECTRA6_COLOR_INDICES.blue);

    // Verify simPngBuffer renders physical cool slate-gray hardware white ([160, 170, 179])
    const simRaw = await sharp(res.simPngBuffer).removeAlpha().raw().toBuffer();
    const p = (40 * 120 + 20) * 3;
    expect([simRaw[p], simRaw[p + 1], simRaw[p + 2]]).toEqual([160, 170, 179]);
  });

  it("editorial-hybrid keeps antialiased text on white and yellow free of green/chromatic fringes while dithering photos", async () => {
    const renderer = new HtmlRenderer();
    if (renderer.isAvailable()) {
      try {
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { width: 320px; height: 220px; background: #FFFFFF; color: #000000; font-family: "Noto Sans", "DejaVu Sans", sans-serif; }
          .white-zone { height: 110px; padding: 14px; font-size: 22px; line-height: 1.4; }
          .yellow-zone { height: 55px; padding: 12px 14px; background: #FFFF00; font-size: 19px; font-weight: 700; }
          .photo-zone { height: 55px; background: linear-gradient(90deg, #dc2626 0%, #eab308 35%, #16a34a 70%, #2563eb 100%); }
        </style></head><body>
          <div class="white-zone">Die Spezies wurde 1758 beschrieben: Bergnarr &amp; Regenmolch.</div>
          <div class="yellow-zone">Wusstest du schon? Scharf!</div>
          <div class="photo-zone"></div>
        </body></html>`;

        const rawPng = await renderer.renderHtmlToPng(html, 320, 220);
        const res = await processImageToSpectra6(rawPng, {
          logicalWidth: 320,
          logicalHeight: 220,
          physicalRotation: 0,
          ditherSettings: { preset: "editorial-hybrid" },
        });

        let blackOnWhiteCount = 0;
        for (let y = 10; y < 105; y++) {
          for (let x = 10; x < 310; x++) {
            const c = res.logicalIndices[y * 320 + x]!;
            expect(
              c === SPECTRA6_COLOR_INDICES.black || c === SPECTRA6_COLOR_INDICES.white,
              `Unexpected chromatic index ${c} inside white text area at (${x},${y})`
            ).toBe(true);
            if (c === SPECTRA6_COLOR_INDICES.black) blackOnWhiteCount++;
          }
        }
        expect(blackOnWhiteCount).toBeGreaterThan(250);

        for (let y = 115; y < 160; y++) {
          for (let x = 10; x < 310; x++) {
            const c = res.logicalIndices[y * 320 + x]!;
            expect(
              c === SPECTRA6_COLOR_INDICES.black || c === SPECTRA6_COLOR_INDICES.yellow,
              `Unexpected non-yellow/black index ${c} inside yellow text area at (${x},${y})`
            ).toBe(true);
          }
        }

        const photoIndices = new Set<number>();
        for (let y = 170; y < 215; y++) {
          for (let x = 10; x < 310; x++) {
            photoIndices.add(res.logicalIndices[y * 320 + x]!);
          }
        }
        expect(photoIndices.size).toBeGreaterThanOrEqual(4);
      } finally {
        await renderer.close();
      }
    }
  });

  it("parses German RSS feeds including content:encoded lead photos", () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
      <channel>
        <title>tagesschau.de - Die Nachrichten</title>
        <item>
          <title>Test &amp; Meldung &bdquo;2026&ldquo;</title>
          <link>https://example.org/news/1</link>
          <description><![CDATA[<p>Kurze Zusammenfassung mit &Uuml;mlauten.[<a href="#">mehr</a>]</p>]]></description>
          <pubDate>Wed, 16 Dec 2026 12:00:00 +0100</pubDate>
          <content:encoded><![CDATA[<p><img src="https://example.org/hero.jpg" alt="Hero"/>Text</p>]]></content:encoded>
        </item>
      </channel>
    </rss>`;

    const items = parseRssOrAtomFeed(sampleXml);
    expect(items).toHaveLength(1);
    expect(items[0]!.title).toBe('Test & Meldung „2026“');
    expect(items[0]!.description).toBe("Kurze Zusammenfassung mit Ümlauten.");
    expect(items[0]!.imageUrl).toBe("https://example.org/hero.jpg");
    expect(items[0]!.source).toBe("tagesschau.de - Die Nachrichten");
  });

  it("computes 2026 German holidays accurately and expands recurring iCal RRULE events", () => {
    const holidays = getGermanHolidaysForYear(2026, "BY");
    const byDate = new Map(holidays.map((h) => [h.dateStr, h.name]));
    expect(byDate.get("2026-01-01")).toBe("Neujahr");
    expect(byDate.get("2026-01-06")).toBe("Heilige Drei Könige");
    expect(byDate.get("2026-04-03")).toBe("Karfreitag");
    expect(byDate.get("2026-04-06")).toBe("Ostermontag");
    expect(byDate.get("2026-12-25")).toBe("1. Weihnachtstag");

    const sampleIcs = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Test//Test//DE",
      "BEGIN:VEVENT",
      "UID:weekly-sync-1",
      "DTSTART;TZID=Europe/Berlin:20261202T093000",
      "DTEND;TZID=Europe/Berlin:20261202T103000",
      "RRULE:FREQ=WEEKLY;COUNT=4",
      "SUMMARY:Wöchentliches Standup",
      "LOCATION:Büro",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:allday-xmas",
      "DTSTART;VALUE=DATE:20261224",
      "DTEND;VALUE=DATE:20261225",
      "SUMMARY:Heiligabend",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:allday-multiday",
      "DTSTART;VALUE=DATE:20261224",
      "DTEND;VALUE=DATE:20261227",
      "SUMMARY:Weihnachtstage",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:allday-recur",
      "DTSTART;VALUE=DATE:20261214",
      "DTEND;VALUE=DATE:20261215",
      "RRULE:FREQ=DAILY;COUNT=2",
      "SUMMARY:Urlaub",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const events = parseIcsTextToEvents(
      sampleIcs,
      { name: "Arbeit", url: "https://example.com/cal.ics", color: "blue" },
      new Date("2026-12-01T00:00:00Z"),
      new Date("2026-12-31T23:59:59Z"),
      "Europe/Berlin"
    );

    const recurring = events.filter((e) => e.summary === "Wöchentliches Standup");
    const allday = events.find((e) => e.summary === "Heiligabend");
    const multiday = events.find((e) => e.summary === "Weihnachtstage");
    const alldayRecur = events.filter((e) => e.summary === "Urlaub");
    expect(recurring.length).toBe(4);
    expect(recurring[0]!.startTimeLabel).toBe("09:30");
    expect(recurring[2]!.startDateStr).toBe("2026-12-16");
    expect(allday?.startDateStr).toBe("2026-12-24");
    expect(allday?.endDateStr).toBe("2026-12-24");
    expect(multiday?.startDateStr).toBe("2026-12-24");
    expect(multiday?.endDateStr).toBe("2026-12-26");
    expect(alldayRecur.length).toBe(2);
    expect(alldayRecur[0]!.startDateStr).toBe("2026-12-14");
    expect(alldayRecur[0]!.endDateStr).toBe("2026-12-14");
    expect(alldayRecur[1]!.startDateStr).toBe("2026-12-15");
    expect(alldayRecur[1]!.endDateStr).toBe("2026-12-15");
  });

  it("maintains 60 unique curated entries in the animal encyclopedia catalog", () => {
    expect(ANIMAL_CATALOG.length).toBe(60);
    const slugs = new Set(ANIMAL_CATALOG.map((a) => a.slug));
    expect(slugs.size).toBe(60);
    expect(getIucnMeta("LC")).toMatchObject({ bg: "#00FF00", fg: "#FFFFFF" });
  });
});
