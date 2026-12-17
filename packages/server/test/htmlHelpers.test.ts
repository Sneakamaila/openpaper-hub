import { describe, expect, it } from "vitest";
import {
  splitIntoSentences,
  truncateProse,
  truncateText,
} from "../src/plugins/utils/htmlHelpers.js";

describe("sentence-aware prose truncation & clean fallback helpers", () => {
  it("stops cleanly at full sentence boundaries on animal descriptions instead of breaking mid-sentence", () => {
    const brillenbaer =
      "Der Brillenbär oder Andenbär ist eine Raubtierart aus der Familie der Bären (Ursidae). Er lebt als einziger Bär in Südamerika und nimmt auch systematisch eine Sonderstellung ein, da er der einzige überlebende Vertreter der Kurzschnauzenbären (Tremarctinae) ist. Ein ausgewachsenes männliches Tier erreicht eine Kopf-Rumpf-Länge bis 190 Zentimeter und ein Gewicht von 130 bis 175 Kilogramm; Weibchen sind deutlich kleiner und leichter.";

    // Under the old 410 char limit, sentence 3 broke at "Weibchen sind..."; truncateProse returns full sentences 1-2 cleanly
    const compact = truncateProse(brillenbaer, 410);
    expect(compact).toBe(
      "Der Brillenbär oder Andenbär ist eine Raubtierart aus der Familie der Bären (Ursidae). Er lebt als einziger Bär in Südamerika und nimmt auch systematisch eine Sonderstellung ein, da er der einzige überlebende Vertreter der Kurzschnauzenbären (Tremarctinae) ist."
    );
    expect(compact.endsWith("…")).toBe(false);

    // Under the expanded portrait budget (650 chars), all three sentences fit completely
    const fullPortrait = truncateProse(brillenbaer, 650);
    expect(fullPortrait).toBe(brillenbaer);
  });

  it("breaks long single sentences cleanly on independent clause separators (`;` / `–`) instead of trailing prepositions", () => {
    const staiger =
      "Mit seiner Dankesrede zur Verleihung eines Literaturpreises löst der Germanist Emil Staiger den Zürcher Literaturstreit aus; insbesondere Max Frisch sieht in dem Vortrag einen Angriff auf die moderne Gegenwartsliteratur und reagiert öffentlich scharf.";
    const res1 = truncateProse(staiger, 165);
    expect(res1).toBe(
      "Mit seiner Dankesrede zur Verleihung eines Literaturpreises löst der Germanist Emil Staiger den Zürcher Literaturstreit aus."
    );
    expect(res1.endsWith("…")).toBe(false);

    const nottenbohm =
      "Liechtenstein reicht vor dem Internationalen Gerichtshof Klage gegen Guatemala im Fall des Kaufmanns Friedrich Nottebohm ein; es geht um die Frage, unter welchen Voraussetzungen ein Staat diplomatischen Schutz gewähren darf.";
    const res2 = truncateProse(nottenbohm, 165);
    expect(res2).toBe(
      "Liechtenstein reicht vor dem Internationalen Gerichtshof Klage gegen Guatemala im Fall des Kaufmanns Friedrich Nottebohm ein."
    );
  });

  it("never splits sentences prematurely on German/English abbreviations, initials, or ordinal dates", () => {
    const text =
      "Am 17. Dezember im 19. Jahrhundert fand Dr. J. S. Bach z. B. viele neue Schüler in den U.S.A. Später schrieb er u. a. Werke im Stile von Vivaldi.";
    const sentences = splitIntoSentences(text);
    expect(sentences).toHaveLength(2);
    expect(sentences[0]).toBe(
      "Am 17. Dezember im 19. Jahrhundert fand Dr. J. S. Bach z. B. viele neue Schüler in den U.S.A."
    );
    expect(sentences[1]).toBe("Später schrieb er u. a. Werke im Stile von Vivaldi.");

    // Short year boundary at 4 digits ("1998. Danach") DOES split cleanly
    const yearSplit = splitIntoSentences("Der Bau begann 1998. Danach folgte der Ausbau.");
    expect(yearSplit).toHaveLength(2);

    const eng =
      "Dr. E. Vance noted e.g. two rare species on Jan. 4 before moving on. The second species lives in high cloud forests.";
    const engSentences = splitIntoSentences(eng);
    expect(engSentences).toHaveLength(2);
  });

  it("strips dangling punctuation and trailing articles/prepositions in truncateText fallback and passes short strings untouched", () => {
    const short = "Kurzer vollständiger Text.";
    expect(truncateProse(short, 120)).toBe(short);
    expect(truncateText(short, 120)).toBe(short);

    const cutAtStopWord =
      "Eine große Ausstellung über die Geschichte der europäischen Landschaftsmalerei und der romantischen Naturdarstellung im Museum";
    const truncated = truncateText(cutAtStopWord, 86);
    expect(truncated.endsWith(" und…")).toBe(false);
    expect(truncated.endsWith(" der…")).toBe(false);
    expect(truncated.endsWith("…")).toBe(true);
    expect(truncated).toBe(
      "Eine große Ausstellung über die Geschichte der europäischen Landschaftsmalerei…"
    );
  });
});
