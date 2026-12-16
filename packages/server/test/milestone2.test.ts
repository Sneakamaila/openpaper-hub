import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { SPECTRA6_COLOR_INDICES } from "@openpaper/shared";
import { processImageToSpectra6 } from "../src/imaging/spectra6Pipeline.js";
import { ANIMAL_CATALOG } from "../src/plugins/animal/catalog.js";
import { getGermanHolidaysForYear } from "../src/plugins/calendar/holidays.js";
import { parseIcsTextToEvents } from "../src/plugins/calendar/icsLoader.js";
import { PluginRegistry } from "../src/plugins/registry.js";
import { parseRssOrAtomFeed } from "../src/plugins/utils/rssParser.js";

describe("Milestone 2 modules & editorial-hybrid pipeline", () => {
  it("registers all 7 plugins with valid manifests and Zod schemas", () => {
    const registry = new PluginRegistry();
    const manifests = registry.listManifests();
    const ids = manifests.map((m) => m.id);

    expect(ids).toEqual([
      "testcard",
      "slideshow",
      "weather",
      "newspaper",
      "calendar",
      "wikipedia",
      "animal",
    ]);

    for (const m of manifests) {
      const p = registry.get(m.id);
      expect(p).toBeDefined();
      expect(() => p!.configSchema.parse({})).not.toThrow();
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
  });
});
