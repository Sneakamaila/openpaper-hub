import QRCode from "qrcode";

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const ABBREVIATIONS = new Set([
  "z",
  "b",
  "u",
  "a",
  "d",
  "h",
  "o",
  "s",
  "vgl",
  "bzw",
  "ca",
  "dr",
  "prof",
  "nr",
  "st",
  "chr",
  "v",
  "n",
  "jh",
  "mio",
  "mrd",
  "usw",
  "etc",
  "ggf",
  "evtl",
  "inkl",
  "max",
  "min",
  "bd",
  "jg",
  "geb",
  "gest",
  "abb",
  "art",
  "abs",
  "kap",
  "mr",
  "mrs",
  "ms",
  "sr",
  "jr",
  "vs",
  "fig",
  "no",
  "vol",
  "p",
  "pp",
  "inc",
  "ltd",
  "e.g",
  "i.e",
  "jan",
  "feb",
  "mär",
  "mar",
  "apr",
  "jun",
  "jul",
  "aug",
  "sep",
  "sept",
  "okt",
  "oct",
  "nov",
  "dez",
  "dec",
]);

const DANGLING_END_WORDS = new Set([
  // German articles, prepositions, conjunctions & auxiliaries
  "der",
  "die",
  "das",
  "den",
  "dem",
  "des",
  "ein",
  "eine",
  "einem",
  "einen",
  "einer",
  "eines",
  "kein",
  "keine",
  "im",
  "in",
  "an",
  "am",
  "auf",
  "aus",
  "bei",
  "beim",
  "durch",
  "für",
  "gegen",
  "mit",
  "nach",
  "ohne",
  "über",
  "um",
  "unter",
  "von",
  "vom",
  "vor",
  "zu",
  "zum",
  "zur",
  "bis",
  "seit",
  "zwischen",
  "und",
  "oder",
  "aber",
  "doch",
  "denn",
  "weil",
  "da",
  "als",
  "wie",
  "wenn",
  "dass",
  "ob",
  "sowie",
  "ist",
  "sind",
  "war",
  "waren",
  "hat",
  "haben",
  "hatte",
  "wird",
  "werden",
  "wurde",
  "wurden",
  "kann",
  "können",
  "sich",
  // English articles, prepositions, conjunctions & auxiliaries
  "the",
  "a",
  "an",
  "and",
  "or",
  "but",
  "nor",
  "of",
  "in",
  "on",
  "at",
  "to",
  "for",
  "with",
  "by",
  "from",
  "into",
  "as",
  "is",
  "are",
  "was",
  "were",
  "has",
  "have",
  "had",
  "will",
  "can",
]);

function isNonSentenceDot(textBeforeDot: string): boolean {
  const tokenMatch = textBeforeDot.match(/([A-Za-zÄÖÜäöüß0-9.]+)$/);
  if (!tokenMatch) return false;
  const rawToken = tokenMatch[1]!;
  const lower = rawToken.toLowerCase();
  if (ABBREVIATIONS.has(lower)) return true;

  const segments = lower.split(".");
  const lastSeg = segments[segments.length - 1] ?? "";
  if (segments.length === 1 && ABBREVIATIONS.has(lastSeg)) return true;

  // Single-letter abbreviations or author initials (e.g. "z. B.", "J. S. Bach"), not "U.S.A." at sentence end
  if (segments.length === 1 && lastSeg.length === 1 && /[a-zäöüß]/.test(lastSeg)) return true;

  // Ordinals like "17. Dezember", "19. Jahrhundert" (1..99), unlike 4-digit years ("1998. Danach")
  if (/^\d{1,2}$/.test(lastSeg)) {
    const n = Number.parseInt(lastSeg, 10);
    if (n >= 1 && n <= 99) return true;
  }

  return false;
}

export function splitIntoSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];

  const sentences: string[] = [];
  const boundaryRe = /([.!?])(["'»“”)\]]*)\s+(?=[A-ZÄÖÜ0-9„"«(\u201E\u201C])/g;
  let startIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = boundaryRe.exec(clean)) !== null) {
    const punc = match[1]!;
    if (punc === "." && isNonSentenceDot(clean.slice(0, match.index))) {
      continue;
    }
    const endPos = match.index + punc.length + (match[2]?.length ?? 0);
    const sentence = clean.slice(startIdx, endPos).trim();
    if (sentence) sentences.push(sentence);
    startIdx = match.index + match[0].length;
  }

  const tail = clean.slice(startIdx).trim();
  if (tail) sentences.push(tail);
  return sentences;
}

export function truncateText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  if (maxChars <= 1) return "…".slice(0, Math.max(0, maxChars));

  const sliced = clean.slice(0, maxChars - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  let head = (lastSpace > maxChars * 0.45 ? sliced.slice(0, lastSpace) : sliced).trimEnd();

  const minFloor = Math.floor(maxChars * 0.45);
  for (let pass = 0; pass < 3; pass++) {
    head = head.replace(/[,;:\-–—(\[„"«/]+$/u, "").trimEnd();
    const spaceIdx = head.lastIndexOf(" ");
    if (spaceIdx <= 0) break;
    const lastWord = head.slice(spaceIdx + 1).toLowerCase();
    if (DANGLING_END_WORDS.has(lastWord) && spaceIdx >= minFloor) {
      head = head.slice(0, spaceIdx).trimEnd();
      continue;
    }
    break;
  }

  head = head.replace(/[,;:\-–—(\[„"«/]+$/u, "").trimEnd();
  return `${head}…`;
}

/**
 * Truncates flowing prose to complete sentences whenever possible so editorial cards never break
 * awkwardly mid-sentence, falling back to independent clause breaks (`;` / `–`) or clean ellipsis.
 */
export function truncateProse(
  text: string,
  maxChars: number,
  options?: { minSentenceRatio?: number }
): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  if (maxChars <= 1) return "…".slice(0, Math.max(0, maxChars));

  const sentences = splitIntoSentences(clean);
  if (sentences.length > 0) {
    let acc = "";
    for (const s of sentences) {
      const candidate = acc ? `${acc} ${s}` : s;
      if (candidate.length > maxChars) break;
      acc = candidate;
    }

    const minSentenceLen = Math.min(
      maxChars * (options?.minSentenceRatio ?? 0.35),
      sentences[0]!.length
    );
    if (acc && acc.length >= minSentenceLen) {
      return acc;
    }
  }

  const windowStr = clean.slice(0, maxChars);
  const clauseFloor = Math.floor(maxChars * 0.42);
  let bestClauseIdx = -1;
  for (const sep of ["; ", " – ", " — "]) {
    const idx = windowStr.lastIndexOf(sep);
    if (idx >= clauseFloor && idx > bestClauseIdx) {
      bestClauseIdx = idx;
    }
  }

  if (bestClauseIdx >= clauseFloor) {
    const clause = windowStr
      .slice(0, bestClauseIdx)
      .replace(/[,;:\-–—\s]+$/u, "")
      .trimEnd();
    if (clause) {
      return /[.!?]$/.test(clause) ? clause : `${clause}.`;
    }
  }

  return truncateText(clean, maxChars);
}

export function getIsoWeekNumber(date: Date, timeZone = "Europe/Berlin"): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  let y = 2026;
  let m = 1;
  let d = 1;
  for (const p of parts) {
    if (p.type === "year") y = Number(p.value);
    if (p.type === "month") m = Number(p.value);
    if (p.type === "day") d = Number(p.value);
  }
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function getDayOfYear(date: Date, timeZone = "Europe/Berlin"): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  let y = 2026;
  let m = 1;
  let d = 1;
  for (const p of parts) {
    if (p.type === "year") y = Number(p.value);
    if (p.type === "month") m = Number(p.value);
    if (p.type === "day") d = Number(p.value);
  }
  const current = Date.UTC(y, m - 1, d);
  const start = Date.UTC(y, 0, 1);
  return Math.floor((current - start) / 86400000) + 1;
}

export async function generateQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
  });
}
