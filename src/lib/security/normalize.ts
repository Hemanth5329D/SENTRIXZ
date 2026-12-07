export type NormalizedText = { text: string; starts: number[]; ends: number[]; transformations: string[] };

const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/u;
const ZERO_WIDTH_GLOBAL = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/gu;
const CONFUSABLES: Record<string, string> = {
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y",
  "і": "i", "ј": "j", "к": "k", "м": "m", "т": "t", "в": "b", "н": "h"
};

export function normalizeWithMap(input: string): NormalizedText {
  let text = "";
  const starts: number[] = [];
  const ends: number[] = [];
  const transformations = new Set<string>();
  let offset = 0;
  for (const char of input) {
    const width = char.length;
    if (ZERO_WIDTH.test(char)) {
      transformations.add("Removed invisible Unicode formatting characters for analysis");
      offset += width;
      continue;
    }
    const nfkc = char.normalize("NFKC");
    if (nfkc !== char) transformations.add("Applied Unicode NFKC normalization for analysis");
    let mapped = "";
    for (const normalizedChar of nfkc) {
      const replacement = CONFUSABLES[normalizedChar] ?? normalizedChar;
      if (replacement !== normalizedChar) transformations.add("Detected possible Cyrillic/Latin homoglyph mixing");
      mapped += replacement;
    }
    const lower = mapped.toLocaleLowerCase("en-US");
    for (const normalizedChar of lower) {
      text += normalizedChar;
      for (let i = 0; i < normalizedChar.length; i += 1) {
        starts.push(offset);
        ends.push(offset + width);
      }
    }
    offset += width;
  }
  return { text, starts, ends, transformations: [...transformations] };
}

export function sanitizeForForwarding(input: string): { text: string; transformations: string[] } {
  const transformations: string[] = [];
  let text = input.normalize("NFKC");
  if (text !== input) transformations.push("Unicode NFKC normalization");
  const withoutInvisible = text.replace(ZERO_WIDTH_GLOBAL, "");
  if (withoutInvisible !== text) transformations.push("Removed invisible Unicode formatting characters");
  text = withoutInvisible;
  return { text, transformations };
}
