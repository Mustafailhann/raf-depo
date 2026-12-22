import type { ReadLine } from "./box-image";
import { fold, tidy } from "./stock";
import { isSpecification, nonIdentity, withoutSpecs } from "./package-details";

const tech =
  "Mutlusan|Viko|Legrand|Siemens|ABB|Hager|Günsan|Everest|Hikvision|HiLook|Dahua|Imou|Uniview|EZVIZ|TP-Link|Tapo|Mercusys|Ubiquiti|Zyxel|ASUS|D-Link|MikroTik|Reolink|Tenda|Huawei|Xiaomi|Logitech|Samsung|Panasonic|Sony|Brother|Lenovo|LG|HP|Canon|Epson|Acer|Dell|Apple|Philips|Kingston|Sandisk|Netgear|Bosch|Axis|Vivotek|Tiandy|Razer|Anker|Cisco|Seagate|Western Digital|Toshiba|Beko|Arçelik|Vestel|S-link|Keenetic|Ruijie|Hiksemi|Hyundai|Motorola|Schneider Electric|Intel|AMD|MSI|Casper|Monster|Goldmaster|Sensormatic|Honeywell|Hikmicro".split(
    "|",
  );
const modelTag =
  /\b(?:model(?:\s*(?:numarası|numarasi|no\.?|number|kodu|name|adı))?|m[o0]d[e3]l|sku|p\/?n|product\s*(?:code|no\.?|id)|ürün\s*kodu|tip(?:i)?)\s*[:#=.-]?\s*/i;
const serialTag =
  /(?:^|\s)(?:s\/?n|seri(?:al)?|mac|imei|ean|barcode|barkod|uid|ssid|şifre|password|date|lot|batch)\b\s*[:#.-]?/i;
const features =
  /^(?:\d+[- ]?(?:PORTS?|CHANNELS?|BAND|PIN|WAY|PACK|GANG|MP|CH)|WI-?FI|WLAN|LAN|WAN|N\d{2,4}|AC\d{2,4}|AX\d{2,4}|WPA\d?|USB\d*|HDMI\d*|IP\d{2,3}|RJ-?45|H\.26[45]|802\.11\w*|\d+(?:\/\d+)*(?:MBPS|GBPS)|\d+(?:MP|W|V|A|DBI|MHZ|HZ|GHZ|CH|GB|TB|MM|M|P|X|K))$/i;
const typeWord =
  /\b(?:pano(?:su)?|buat|sigorta|priz|enclosure|(?:distribution|plastic|switch)\s*board|junction box|router|switch|kamera\w*|camera|network video recorder|digital video recorder|nvr|dvr|access point|adapt[oö]r|adapter|modem|kablo|mouse|klavye|monit[oö]r|kulakl[iı]k|headphones|mikrofon|microphone|yaz[iı]c[iı]|printer|powerbank|power bank|battery|disk|ssd|hdd|laptop|notebook|repeater|extender|y[oö]nlendirici|telefon|ak[iı]ll[iı] saat|speaker|hub|sens[oö]r|alarm|intercom|kay[iı]t cihaz[iı])\b/i;
const marketing =
  /\b(?:halogen\s*free|innovation|yenili.g?i\s+hisset)\b|easy setup|kurulum|warranty|garanti|www\.|https?:|made in|üretici|[iİ]thalat[çc][ıi]|voltage|input|output|power supply|copyright|\d\s*(volts?|hz)\b|port\b.*\bport|^(?:wireless wan|ideal for\b|warning|caution|plug\s*&\s*play\b)/i;
const speed = /\d\s*(?:mbps|gbps)\b/i;
const portHeading = /^\d+\s*-?\s*ports?\b/i;
const headingPrefix =
  /^(?:wireless|dual[- ]band|[a-z]{1,2}\d{3,4}|\d+\s*mp|\d+k|\d+\s*ch)\b/i;
function clean(t: string) {
  return tidy(t)
    .replace(/[‐‑–—−]/g, "-")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, "")
    .replace(/wi[ -]?fi\b/gi, "Wi-Fi");
}
function brandPattern(s: string) {
  const safe = s
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/ /g, "\\s+")
    .replace(/-/g, "[\\s.-]*");
  return new RegExp("(?:^|[^a-zA-Z0-9])(" + safe + ")(?=$|[^a-zA-Z0-9])", "i");
}

export function labelHeading(lines: ReadLine[]) {
  return lines
    .filter(({ text, conf }) => conf >= 62 && !marketing.test(text))
    .sort((a, b) => a.box.y - b.box.y)
    .find(({ text }) => portHeading.test(text) || typeWord.test(text));
}

export function readLabel(
  input: ReadLine[],
  stock: { brand: string; model: string; productName?: string }[] = [],
) {
  const lines = input
    .map((l) => ({ ...l, text: clean(l.text) }))
    .filter((l) => l.text.length >= 2 && l.conf >= 55)
    .sort((a, b) => a.box.y - b.box.y);
  const brands = new Set([...stock.map((g) => g.brand), ...tech]);
  const knownModels = new Map(stock.map((p) => [fold(p.model), p]));
  const codes: { value: string; score: number }[] = [],
    marks: { value: string; score: number }[] = [];
  const names: { value: string; score: number }[] = [];
  for (const { text, box, conf } of lines) {
    if (nonIdentity(text)) continue;
    const top = 1 - box.y;
    const mark = text.match(
      /^(?:brand|marka|manufacturer)(?:\s*[:#.-]\s*|\s+)(.+)$/i,
    )?.[1];
    if (mark && conf >= 80 && mark.length <= 70 && !nonIdentity(mark))
      marks.push({ value: mark, score: 130 + conf / 5 });
    const popularity = top * 25 + Math.min(box.h * 480, 40) + conf * 0.3;
    for (const word of brands) {
      if (!word || !brandPattern(word).test(text)) continue;
      marks.push({
        value: word,
        score: 100 + popularity + (fold(text) === fold(word) ? 20 : 0),
      });
      break;
    }
    if (
      !marketing.test(text) &&
      !typeWord.test(text) &&
      !features.test(text) &&
      !modelTag.test(text) &&
      !serialTag.test(text) &&
      /^\p{L}{4,24}$/u.test(text) &&
      conf >= 86 &&
      box.y < 0.24 &&
      !/^(wireless|setup|model|name|product|code|marka|brand|smart|professional|networks?|basic|gigabit|ethernet|fanless|digital|series|outdoor|indoor|video|security|internet|full|ürün|yıl|litewave)$/i.test(
        text,
      )
    ) {
      marks.push({
        value: text,
        score: popularity + (/^[A-Z]{3,}$/.test(text) ? 12 : 0),
      });
    }
    const after = modelTag.test(text)
      ? text.split(modelTag).at(-1)?.trim()
      : null;
    if (after && conf >= 80 && !serialTag.test(after)) {
      const tag = withoutSpecs(after).match(
        /^[A-Z0-9][A-Z0-9._()+\/-]*(?:\s+(?:[A-Z]*\d[A-Z0-9._/-]*|pro|max|plus|lite|mini|ultra)){0,2}/i,
      )?.[0];
      if (
        tag &&
        tag.length >= 2 &&
        /\d/.test(tag) &&
        !features.test(tag) &&
        !isSpecification(tag)
      )
        codes.push({ value: tag, score: 140 + conf * 0.4 });
    }
    if (serialTag.test(text) || marketing.test(text)) continue;
    const title = text.match(
      /^(?:product name|ürün ad[ıi]|ürün|product|name)(?:\s*[:.-]\s*|\s+)(.+)$/i,
    );
    if (title && conf >= 75 && withoutSpecs(title[1]))
      names.push({ value: withoutSpecs(title[1]), score: 240 });
    if (speed.test(text) || conf < 80 || after) continue;
    for (const m of text.matchAll(
      /[A-Z0-9][A-Z0-9._()+\/-]{1,53}[A-Z0-9)]/gi,
    )) {
      const token = m[0];
      const inStock = knownModels.has(fold(token));
      if (
        !/[A-Z]/i.test(token) ||
        !/[0-9]/.test(token) ||
        features.test(token) ||
        isSpecification(token) ||
        (!inStock && !/\d{2}|^[A-Z]{1,4}\d[A-Z]?$/.test(token))
      )
        continue;
      const score =
        conf * 0.47 +
        top * 10 +
        Math.min(18, token.length * 2) +
        (/[-_/]/.test(token) ? 28 : 0) +
        (text === token ? 18 : 0) +
        (inStock ? 14 : 0);
      if (score >= 62) codes.push({ value: token, score });
    }
  }
  codes.sort((a, b) => b.score - a.score);
  // Never resolve two similarly credible model codes by their reading order.
  const code = codes.some(
    (c) =>
      c.score >= codes[0].score - 10 && fold(codes[0].value) !== fold(c.value),
  )
    ? undefined
    : codes[0];
  const model = code?.value || "";
  const best = marks.sort((a, b) => b.score - a.score)[0];
  const known = knownModels.get(fold(model));
  const brand = best && best.score >= 58 ? best.value : known?.brand || "";
  for (const [index, l] of lines.entries()) {
    if (nonIdentity(l.text)) continue;
    let t = withoutSpecs(l.text);
    if (
      serialTag.test(t) ||
      marketing.test(t) ||
      (speed.test(t) && !portHeading.test(t)) ||
      modelTag.test(t) ||
      l.conf < 72
    )
      continue;
    if (brand) t = t.replace(brandPattern(brand), " ");
    if (model) t = t.replace(brandPattern(model), " ");
    t = clean(t);
    if (nonIdentity(t)) continue;
    if (/^plast[iİı]k\s+pano$/i.test(t)) t = "Plastik Pano";
    if (/^plastic\s+board$/i.test(t)) t = "Plastik Pano";
    if (
      !t ||
      t.length > 116 ||
      /^(?:easy|setup|quick|guide|user manual|wireless wan|www|CE|RoHS|FCC|marka|brand|wireless lan)/i.test(
        t,
      )
    )
      continue;
    if (typeWord.test(t)) {
      const near = lines
        .slice(0, index)
        .reverse()
        .find(
          (x) =>
            l.box.y - x.box.y < 0.21 &&
            Math.abs(l.box.x - x.box.x) < 0.12 &&
            x.conf > 65 &&
            (portHeading.test(x.text) ||
              (!speed.test(x.text) && headingPrefix.test(x.text))) &&
            !typeWord.test(x.text) &&
            !marketing.test(x.text),
        );
      if (
        near &&
        !t.toLowerCase().startsWith(near.text.toLowerCase()) &&
        near.text !== model &&
        near.text.length < 37
      )
        t = near.text + " " + t;
      names.push({
        value: t,
        score:
          130 +
          l.conf * 0.2 -
          l.box.y * 25 +
          Math.min(t.length, 25) +
          (near && t.startsWith(near.text + " ") ? 8 : 0),
      });
    } else if (
      !features.test(t) &&
      t.length >= 4 &&
      t.length < 80 &&
      /[\p{L}]{3,}/u.test(t) &&
      l.conf >= 93 &&
      l.box.y < 0.57 &&
      /\s/.test(t)
    ) {
      names.push({
        value: t,
        score: l.conf * 0.25 + l.box.h * 120 + 10,
      });
    }
  }
  const name = names.sort((a, b) => b.score - a.score)[0];
  const productName =
    (known && fold(known.brand) === fold(brand) && known.productName) ||
    name?.value ||
    "";
  return {
    brand: brand.slice(0, 80),
    model: model.slice(0, 120),
    productName: productName.slice(0, 160),
    evidence: {
      brand: brand ? (best?.score ?? 140) : 0,
      model: code?.score ?? 0,
      productName: name?.score ?? 0,
    },
  };
}
