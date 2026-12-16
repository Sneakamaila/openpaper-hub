export interface RssItem {
  title: string;
  link: string;
  description: string;
  pubDate: string | null;
  timestampMs: number;
  imageUrl: string | null;
  source: string;
}

const ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&#39;": "'",
  "&nbsp;": " ",
  "&ndash;": "–",
  "&mdash;": "—",
  "&lsquo;": "‘",
  "&rsquo;": "’",
  "&ldquo;": "“",
  "&rdquo;": "”",
  "&bdquo;": "„",
  "&auml;": "ä",
  "&ouml;": "ö",
  "&uuml;": "ü",
  "&Auml;": "Ä",
  "&Ouml;": "Ö",
  "&Uuml;": "Ü",
  "&szlig;": "ß",
  "&euro;": "€",
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&[a-zA-Z0-9#]+;/g, (entity) => ENTITY_MAP[entity] ?? entity);
}

export function stripHtml(input: string): string {
  const unwrapped = input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const stripped = unwrapped.replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(stripped).replace(/\s+/g, " ").trim();
}

function unwrapCdata(input: string): string {
  return input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
}

function extractTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const m = block.match(re);
  return m?.[1] ? unwrapCdata(m[1]) : "";
}

function extractImageUrl(block: string): string | null {
  const mediaMatch = block.match(
    /<media:(?:content|thumbnail)[^>]*\burl=["']([^"']+)["']/i
  );
  if (mediaMatch?.[1]) return decodeHtmlEntities(mediaMatch[1]);

  const enclosureMatch = block.match(
    /<enclosure[^>]*\btype=["']image\/[^"']*["'][^>]*\burl=["']([^"']+)["']/i
  );
  if (enclosureMatch?.[1]) return decodeHtmlEntities(enclosureMatch[1]);

  const enclosureMatchRev = block.match(
    /<enclosure[^>]*\burl=["']([^"']+)["'][^>]*\btype=["']image\/[^"']*["']/i
  );
  if (enclosureMatchRev?.[1]) return decodeHtmlEntities(enclosureMatchRev[1]);

  const encoded = extractTag(block, "content:encoded") || extractTag(block, "description");
  const imgMatch = encoded.match(/<img[^>]*\bsrc=["']([^"']+)["']/i);
  if (imgMatch?.[1] && imgMatch[1].startsWith("http")) {
    return decodeHtmlEntities(imgMatch[1]);
  }
  return null;
}

export function parseRssOrAtomFeed(xml: string, fallbackSource = "News"): RssItem[] {
  const items: RssItem[] = [];
  const channelTitleRaw =
    extractTag(xml.split(/<(?:item|entry)\b/i)[0] ?? "", "title") || fallbackSource;
  const sourceTitle = stripHtml(channelTitleRaw).slice(0, 48) || fallbackSource;

  // RSS 2.0 <item>
  const rssItems = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const block of rssItems) {
    const title = stripHtml(extractTag(block, "title"));
    if (!title) continue;
    const link = stripHtml(extractTag(block, "link"));
    const rawDesc =
      extractTag(block, "description") || extractTag(block, "content:encoded");
    // Remove boilerplate "[mehr]" trailing link markers often present in German feeds
    const description = stripHtml(rawDesc).replace(/\s*\[\s*mehr\s*\]\s*$/i, "").trim();
    const pubDateStr =
      stripHtml(extractTag(block, "pubDate") || extractTag(block, "dc:date")) || null;
    const ts = pubDateStr ? Date.parse(pubDateStr) : 0;

    items.push({
      title,
      link,
      description,
      pubDate: pubDateStr,
      timestampMs: Number.isFinite(ts) ? ts : 0,
      imageUrl: extractImageUrl(block),
      source: sourceTitle,
    });
  }

  if (items.length > 0) return items;

  // Atom <entry>
  const atomEntries = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  for (const block of atomEntries) {
    const title = stripHtml(extractTag(block, "title"));
    if (!title) continue;
    const linkMatch = block.match(/<link[^>]*\bhref=["']([^"']+)["']/i);
    const link = linkMatch?.[1] ? decodeHtmlEntities(linkMatch[1]) : "";
    const rawDesc = extractTag(block, "summary") || extractTag(block, "content");
    const description = stripHtml(rawDesc);
    const pubDateStr =
      stripHtml(extractTag(block, "updated") || extractTag(block, "published")) || null;
    const ts = pubDateStr ? Date.parse(pubDateStr) : 0;

    items.push({
      title,
      link,
      description,
      pubDate: pubDateStr,
      timestampMs: Number.isFinite(ts) ? ts : 0,
      imageUrl: extractImageUrl(block),
      source: sourceTitle,
    });
  }

  return items;
}
