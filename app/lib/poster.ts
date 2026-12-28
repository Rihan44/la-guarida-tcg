type Item = { title: string; subtitle: string; image: string };
type Paint = CanvasRenderingContext2D;

const art = [
  { src: "/art/dragon.webp", label: "Dragón" },
  { src: "/art/magic.webp", label: "Magia" },
  { src: "/art/pokemon.webp", label: "Pokémon" },
  { src: "/art/precon.webp", label: "Precon" },
  { src: "/art/hero.webp", label: "Bárbaro" },
  { src: "/art/loot.webp", label: "Tesoro" },
];
const tones = [
  { name: "Oro", ink: "#050b1b", foil: "#f6ca7f" },
  { name: "Plata", ink: "#0d112b", foil: "#bfdaff" },
  { name: "Jade", ink: "#041818", foil: "#8cebd1" },
];
const paperTones = [
  { name: "Magic", ink: "#690000", foil: "#ffe7ad" },
  { name: "Pokémon", ink: "#238855", foil: "#fffa73" },
  { name: "Bosque", ink: "#16372d", foil: "#d9e8d2" },
];
const initial = {
  title: "Commander",
  subtitle: "Forma tu mesa en La Guarida",
  image: "/art/magic.webp",
};
const example = {
  date: "Viernes 15 enero",
  hour: "17:00 – 21:00",
  price: "Reserva tu plaza",
  footer: "Consulta los eventos en nuestra web",
};
type Imprint = typeof example;

function getFocus(src: string) {
  return src === art[0]!.src ? 86 : src === "/art/hero.webp" ? 77 : 50;
}

function getImage(url: string, signal?: AbortSignal) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    if (signal?.aborted) return resolve(null);
    const img = new Image();
    const end = (image: HTMLImageElement | null) => {
      signal?.removeEventListener("abort", cancel);
      img.onload = img.onerror = null;
      resolve(image);
    };
    const cancel = () => {
      end(null);
      img.removeAttribute("src");
    };
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () =>
      end(
        img.naturalWidth && img.naturalHeight && img.naturalWidth * img.naturalHeight <= 32_000_000
          ? img
          : null,
      );
    img.onerror = () => end(null);
    signal?.addEventListener("abort", cancel, { once: true });
    img.src = url;
  });
}

function typeface(ctx: Paint, size: number, family: string, weight: number) {
  ctx.font =
    (family === "Poster Barlow" ? "italic " : "") +
    weight +
    " " +
    size +
    'px "' +
    family +
    '", ' +
    (family === "DM Sans" ? "sans-serif" : "serif");
}

// Fit words in Spanish titles and allow an uninterrupted word to scale down.
function fit(
  ctx: Paint,
  text: string,
  family: string,
  weight: number,
  size: number,
  width: number,
  rows: number,
) {
  let lines: string[] = [];
  for (; size > 12; size -= 2) {
    typeface(ctx, size, family, weight);
    lines = [];
    let line = "";
    for (const word of text.trim().split(/\s+/)) {
      if (line && ctx.measureText(line + " " + word).width > width) {
        lines.push(line);
        line = word;
      } else {
        line = line ? line + " " + word : word;
      }
    }
    if (line) lines.push(line);
    if (lines.length <= rows && lines.every((l) => ctx.measureText(l).width <= width)) break;
  }
  return { size, lines, font: ctx.font };
}

function diamond(ctx: Paint, x: number, y: number, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.72, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * 0.72, y);
  ctx.closePath();
  ctx.fill();
}

// A 4:5 poster follows the shop's printed layout. Stories keep the copy clear
// of the Instagram avatar and reply controls, with a taller window for the art.
function shopPoster(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement | null,
  details: Item,
  tag: string,
  story: boolean,
  theme: number,
  focus: number,
  imprint: Imprint,
  crest: HTMLImageElement | null,
) {
  canvas.width = 1080;
  canvas.height = story ? 1920 : 1350;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("No se pudo dibujar la imagen.");
  const { foil, ink } = paperTones[theme] ?? paperTones[0]!;
  const y = story ? 220 : 0;
  const top = 308 + y;
  const frame = story ? 660 : 537;
  const textStart = top + frame + 74;
  c.fillStyle = foil;
  c.fillRect(0, 0, canvas.width, canvas.height);
  if (img) {
    const scale = Math.max(960 / img.naturalWidth, (frame + 24) / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    c.save();
    c.beginPath();
    c.rect(60, top, 960, frame);
    c.clip();
    c.drawImage(img, 60 + ((960 - w) * focus) / 100, top + (frame - h) / 2, w, h);
    // A soft edge keeps the title legible on dark photographs.
    const blend = c.createLinearGradient(0, top, 0, top + 110);
    blend.addColorStop(0, foil + "aa");
    blend.addColorStop(1, foil + "00");
    c.fillStyle = blend;
    c.fillRect(60, top, 960, 110);
    c.restore();
  }

  c.fillStyle = ink;
  c.textBaseline = "alphabetic";
  const up = (value: string) => value.trim().toLocaleUpperCase("es");
  const typeset = (
    value: string,
    x: number,
    y0: number,
    width: number,
    size: number,
    align: CanvasTextAlign,
    bold = false,
    lines = 1,
    centerY = false,
  ) => {
    const text = fit(
      c,
      up(value),
      bold ? "Poster Barlow" : "DM Sans",
      bold ? 700 : 400,
      size,
      width,
      lines,
    );
    c.textAlign = align;
    const step = text.size * (bold ? 0.9 : 1.18);
    const baseline =
      y0 + (centerY ? (-step * (text.lines.length - 1)) / 2 + text.size * 0.35 : text.size * 0.71);
    text.lines.forEach((v, i) => {
      const row = baseline + i * step;
      if (bold) {
        c.lineWidth = text.size / 56;
        c.lineJoin = "round";
        c.strokeStyle = ink;
        c.strokeText(v, x, row, width);
      }
      c.fillText(v, x, row, width);
    });
    return text.lines.length * step;
  };
  if (crest) c.drawImage(crest, 939, 28 + y, 79, 104);
  typeset("La Guarida", 60, 44 + y, 770, 34, "left");
  typeset(tag, 540, 148 + y, 940, 48, "center");
  const headline = up(details.title);
  // A single short word straddles the picture, with a two-line fallback for long titles.
  typeset(
    headline,
    540,
    top,
    936,
    headline.length > 14 ? 115 : 270,
    "center",
    true,
    headline.length > 14 ? 2 : 1,
    true,
  );
  const twoColumns = !!(imprint.date.trim() || imprint.hour.trim());
  const rightWidth = twoColumns ? 470 : 952;
  const leftHeight = typeset(imprint.date, 59, textStart, 445, 73, "left", true, 2);
  typeset(imprint.hour, 58, textStart + leftHeight + 10, 438, 54, "left");
  const rightHeight = typeset(imprint.price, 1018, textStart, rightWidth, 67, "right", true);
  typeset(details.subtitle, 1018, textStart + rightHeight + 4, rightWidth, 39, "right", false, 4);
  typeset(imprint.footer, 540, textStart + 377, 972, 39, "center");
}

function render(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement | null,
  crest: HTMLImageElement | null,
  details: Item,
  tag: string,
  story: boolean,
  theme: number,
  focus: number,
) {
  const h = story ? 1920 : 1350;
  canvas.width = 1080;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("No se pudo dibujar la imagen.");
  const { foil, ink } = tones[theme] ?? tones[0]!;
  const iv = "#fff4d8";
  c.fillStyle = ink;
  c.fillRect(0, 0, 1080, h);
  const title = fit(c, details.title, "Cinzel", 700, 114, 888, 3);
  const info = fit(c, details.subtitle, "DM Sans", 500, 48, 870, 3);
  const foot = h - (story ? 312 : 128);
  const infoY = foot - 58 - info.lines.length * info.size * 1.28;
  const titleY = infoY - (info.lines.length ? 28 : 0) - title.lines.length * title.size * 1.13;
  const labelY = titleY - 54;
  const brandY = story ? 315 : 159;
  if (img) {
    const frameHeight = Math.max(0.68 * h, labelY + 120);
    const scale = Math.max(1080 / img.naturalWidth, frameHeight / img.naturalHeight);
    const width = img.naturalWidth * scale;
    const height = img.naturalHeight * scale;
    c.drawImage(img, ((1080 - width) * focus) / 100, (frameHeight - height) * 0.45, width, height);
  }
  const shade = c.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, ink + "fb");
  shade.addColorStop(brandY / h, ink + "a8");
  shade.addColorStop((brandY + 155) / h, ink + "10");
  shade.addColorStop(Math.max(brandY + 160, labelY - 290) / h, ink + "16");
  shade.addColorStop(labelY / h, ink + "df");
  shade.addColorStop(Math.min(1, (labelY + 116) / h), ink);
  c.fillStyle = shade;
  c.fillRect(0, 0, 1080, h);
  const vignette = c.createRadialGradient(540, h * 0.38, 245, 540, h * 0.38, 715);
  vignette.addColorStop(0, ink + "00");
  vignette.addColorStop(1, ink + "96");
  c.fillStyle = vignette;
  c.fillRect(0, 0, 1080, h);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.shadowColor = "#000";
  c.shadowBlur = 13;
  if (crest) c.drawImage(crest, 500, brandY - 109, 80, 106);
  typeface(c, 48, "Cinzel Decorative", 700);
  c.fillStyle = iv;
  c.fillText("La Guarida", 540, brandY + 35, 760);
  typeface(c, 26, "Cinzel", 700);
  c.fillStyle = foil;
  c.fillText("T  C  G", 540, brandY + 86);
  c.shadowBlur = 0;
  for (let n = 0; n < 34; n++) {
    diamond(
      c,
      81 + ((n * 1831) % 924),
      labelY - 85 - ((n * 123) % 216),
      2 + (n % 6),
      foil + (n % 4 ? "80" : "d9"),
    );
  }
  const label = tag.trim().toLocaleUpperCase("es");
  typeface(c, 34, "Cinzel", 700);
  const offset = label ? Math.min(c.measureText(label).width / 2, 320) + 35 : 25;
  c.fillStyle = foil;
  if (label) c.fillText(label, 540, labelY, 640);
  else diamond(c, 540, labelY, 16, foil);
  for (const sign of [-1, 1]) {
    const x = 540 + sign * offset;
    const line = c.createLinearGradient(x, 0, 540 + sign * 415, 0);
    line.addColorStop(0, foil);
    line.addColorStop(1, foil + "00");
    c.fillStyle = line;
    c.fillRect(x, labelY - 1, (415 - offset) * sign, 2);
    diamond(c, x, labelY, 9, foil);
  }
  c.font = title.font;
  title.lines.forEach((value, i) => {
    const y = titleY + title.size * (i * 1.13 + 0.56);
    const gold = c.createLinearGradient(0, y - title.size / 2, 0, y + title.size / 2);
    gold.addColorStop(0, "#ffffff");
    gold.addColorStop(0.4, iv);
    gold.addColorStop(1, foil);
    c.fillStyle = gold;
    c.fillText(value, 540, y, 890);
  });
  c.font = info.font;
  c.fillStyle = "#ebeaf0";
  info.lines.forEach((value, i) => c.fillText(value, 540, infoY + info.size * (i * 1.28 + 0.6), 870));
  typeface(c, 35, "DM Sans", 500);
  c.fillStyle = foil;
  c.fillText("@laguarida.tcg", 540, foot);
  c.lineWidth = 2;
  c.strokeStyle = foil + "a0";
  c.strokeRect(35, 35, 1010, h - 70);
  for (const side of [-1, 1]) {
    for (const edge of [-1, 1]) {
      c.save();
      c.translate(side < 0 ? 1045 : 35, edge < 0 ? h - 35 : 35);
      c.scale(side, edge);
      c.strokeStyle = foil;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, 117);
      c.lineTo(0, 57);
      c.lineTo(57, 0);
      c.lineTo(117, 0);
      c.moveTo(13, 144);
      c.lineTo(13, 72);
      c.lineTo(72, 13);
      c.lineTo(144, 13);
      c.stroke();
      diamond(c, 14, 14, 10, foil);
      diamond(c, 46, 46, 8, foil);
      c.restore();
    }
  }
}

export { art, tones, paperTones, initial, example, getFocus, getImage, shopPoster, render };
