import type { ReadLine } from "./box-image";
import { fold, tidy } from "./stock";

// Treat printed sizes, IP/IK ratings and count badges separately from SKUs.
// Keep separators and optional units deterministic across OCR engines.
const dimensions =
  /(?:^|[^\p{L}\p{N}])((?:\d{1,4}(?:[.,]\d{1,2})?\s*[xX×✕*]\s*){1,2}\d{1,4}(?:[.,]\d{1,2})?)(?:\s*(mm|cm|m))?(?![\p{L}\p{N}])/u;
const rating = /\b(IP\s*[-:]?\s*[0-6X][0-9X](?:K)?|IK\s*(?:0\d|10))\b/i;
const badge =
  /^(?:hf|halogen(?: free)?|free|electric(?:al)?|elektrik|adet|pieces?|pcs|[0-9]+\s*(?:adet|pieces?|pcs))$/i;
const website = /(?:www\.|\.(?:com|net|org|com\.tr|tr)\b|https?:)/i;

export function isSpecification(value: string) {
  return (
    dimensions.test(value) ||
    rating.test(value) ||
    /^(?:[1Il|]P[- ]?[0-9GX]{2}K?|[0-9]+x[0-9]+(?:x[0-9]+)?(?:mm|cm|m)?)$/i.test(
      value,
    )
  );
}

export function nonIdentity(value: string) {
  return badge.test(value) || website.test(value);
}

export function withoutSpecs(value: string) {
  return tidy(value.replace(dimensions, " ").replace(rating, " "));
}

export function packageDetails(lines: ReadLine[]) {
  const sizes = new Set<string>(),
    ratings = new Set<string>();
  for (const { text, conf } of lines) {
    if (conf < 80 || website.test(text)) continue;
    const match = text.match(dimensions);
    if (match) {
      const numbers = match[1]
        .split(/\s*[xX×✕*]\s*/)
        .map((n) => n.replace(",", "."));
      if (numbers.every((n) => Number(n) > 0))
        sizes.add(
          numbers.join("x") + (match[2] ? " " + match[2].toLowerCase() : ""),
        );
    }
    const ip = text.match(rating);
    if (ip) ratings.add(ip[1].toUpperCase().replace(/[\s:-]/g, ""));
  }
  return {
    size: sizes.size === 1 ? [...sizes][0] : "",
    protection: ratings.size === 1 ? [...ratings][0] : "",
  };
}

export function readableLines(input: ReadLine[]) {
  const unique = new Map<string, ReadLine>();
  for (const line of input) {
    const text = tidy(line.text);
    if (
      line.conf < 60 ||
      !/[\p{L}\p{N}]/u.test(text) ||
      (text.replace(/[^\p{L}\p{N}]/gu, "").length < 2 && !/^\d$/.test(text))
    )
      continue;
    const key = fold(text).replace(/[®™]/g, "");
    if ((unique.get(key)?.conf ?? 0) < line.conf)
      unique.set(key, { ...line, text });
  }
  return [...unique.values()].sort((a, b) => a.box.y - b.box.y);
}
