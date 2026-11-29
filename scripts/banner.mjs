// Draws assets/banner-dark.svg and assets/banner-light.svg: text shaped with HarfBuzz and written
// as vector paths, so the banner looks the same everywhere without loading any font.
//
//   npm install && npm run banner
//
// Fonts (all SIL Open Font License) are downloaded from github.com/google/fonts into .cache/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import * as hb from "harfbuzzjs";

const RAW = "https://raw.githubusercontent.com/google/fonts/main/ofl";
const FONTS = {
  display: `${RAW}/fraunces/Fraunces%5BSOFT,WONK,opsz,wght%5D.ttf`,
  text: `${RAW}/inter/Inter%5Bopsz,wght%5D.ttf`,
  bangla: `${RAW}/hindsiliguri/HindSiliguri-Regular.ttf`,
};
const WIDTH = 1200;
const HEIGHT = 300;
// Whole letters only: combining marks (ং, nukta) would be drawn on a dotted circle.
const LETTERS = [..."অআইউএওকখগঘচছজঝটঠডঢতথদধনপফবভমযরলশষসহৎ"].filter((ch) => !/\p{M}/u.test(ch));
const THEMES = {
  dark: { bg: "#0e0d0b", text: "#f2ede3", muted: "#a39b8c", accent: "#f0b429" },
  light: { bg: "#faf7f0", text: "#1d1b16", muted: "#6b6457", accent: "#a86f00" },
};

async function loadFont(url, variations = []) {
  mkdirSync(".cache", { recursive: true });
  const file = `.cache/${decodeURIComponent(url.split("/").pop())}`;
  if (!existsSync(file)) writeFileSync(file, new Uint8Array(await (await fetch(url)).arrayBuffer()));
  const face = new hb.Face(new hb.Blob(readFileSync(file)));
  const font = new hb.Font(face);
  if (variations.length) font.setVariations(variations.map(([tag, value]) => new hb.Variation(tag, value)));
  return { font, upem: face.upem };
}

/** SVG paths for `text` with its baseline starting at (x, y). Returns the paths and the width. */
function textPaths({ font, upem }, text, x, y, size, { tracking = 0, script } = {}) {
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  if (script) buffer.setScript(script);
  hb.shape(font, buffer);
  const scale = size / upem;
  const positions = buffer.getGlyphPositions();
  let pen = x;
  const paths = buffer.getGlyphInfos().map((glyph, i) => {
    const { xAdvance, xOffset, yOffset } = positions[i];
    // Whole font units are far finer than a pixel at this size.
    const d = font.glyphToPath(glyph.codepoint).replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n))));
    const gx = (pen + xOffset * scale).toFixed(1);
    const gy = (y - yOffset * scale).toFixed(1);
    pen += xAdvance * scale + tracking;
    return d ? `<path transform="translate(${gx} ${gy}) scale(${scale.toFixed(5)} ${(-scale).toFixed(5)})" d="${d}"/>` : "";
  });
  return { svg: paths.join(""), width: pen - x - tracking };
}

/** Deterministic pseudo-random numbers, so the banner is the same on every run. */
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const display = await loadFont(FONTS.display, [
  ["wght", 600],
  ["opsz", 72],
]);
const text = await loadFont(FONTS.text, [["wght", 450]]);
const bangla = await loadFont(FONTS.bangla);

const eyebrow = textPaths(text, "COMPUTER SCIENCE · BRAC UNIVERSITY, DHAKA", 72, 104, 17, { tracking: 2.2 });
const name = textPaths(display, "Shahariar Akram", 68, 186, 82);
const line = textPaths(text, "Full-stack web apps · systems tools in Rust · language tools for Bangla", 72, 238, 23);

// Scatter Bangla letters, keeping them out of the text block.
const rand = random(1971);
const textRight = Math.max(name.width, line.width) + 110;
const letters = [];
for (let i = 0; i < 400 && letters.length < 26; i++) {
  const x = rand() * (WIDTH - 70) + 20;
  const y = rand() * (HEIGHT - 50) + 55;
  if (x < textRight && y > 60) continue; // keep the text block and accent bar clear
  if (letters.some((l) => Math.hypot(l.x - x, l.y - y) < 64)) continue; // no overlaps
  const size = 22 + rand() * 32;
  const opacity = (0.08 + rand() * 0.15).toFixed(2);
  const ch = LETTERS[Math.floor(rand() * LETTERS.length)];
  letters.push({ x, y, svg: textPaths(bangla, ch, x, y, size, { script: "Beng" }).svg, opacity });
}

mkdirSync("assets", { recursive: true });
for (const [theme, c] of Object.entries(THEMES)) {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Shahariar Akram. Computer Science, BRAC University, Dhaka. Full-stack web apps, systems tools in Rust, language tools for Bangla.">`,
    `<rect width="${WIDTH}" height="${HEIGHT}" rx="18" fill="${c.bg}"/>`,
    ...letters.map((l) => `<g fill="${c.accent}" opacity="${l.opacity}">${l.svg}</g>`),
    `<g fill="${c.muted}">${eyebrow.svg}</g>`,
    `<g fill="${c.text}">${name.svg}</g>`,
    `<g fill="${c.muted}">${line.svg}</g>`,
    `<rect x="72" y="262" width="56" height="3" rx="1.5" fill="${c.accent}"/>`,
    "</svg>",
  ].join("\n");
  writeFileSync(`assets/banner-${theme}.svg`, svg + "\n");
  console.log(`assets/banner-${theme}.svg: ${(svg.length / 1024).toFixed(0)} KB`);
}
