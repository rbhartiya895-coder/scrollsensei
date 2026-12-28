// Builds the six evolution forms of the fox sensei from src/assets/sensei-fox.webp.
// Run `node scripts/build-mascot.mjs` after changing a palette, then commit the images.
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const source = "src/assets/sensei-fox.webp";
const out = "src/assets/mascot";
const canvas = { width: 1200, height: 1100 };
const anchors = { mark: [250, 102, 13], fur: [253, 240, 221], cloth: [252, 189, 7] };

const forms = {
  E: { size: 0.94, tails: 1 },
  D: { size: 0.96, tails: 2, mark: [13, 170, 118], fur: [240, 253, 246], cloth: [250, 190, 36], iris: "#34d399", aura: "#34d399", band: "#0b7d59" },
  C: { size: 0.98, tails: 3, mark: [2, 160, 220], fur: [230, 247, 255], cloth: [47, 107, 240], iris: "#22e0ff", aura: "#22d3ee", band: "#1d4ed8", plate: true },
  B: { size: 1, tails: 5, mark: [255, 100, 24], fur: [84, 70, 98], cloth: [225, 45, 45], iris: "#ff9a3c", aura: "#ff6b1a", band: "#b91c1c", plate: true, flames: true },
  A: { size: 1, tails: 7, mark: [247, 170, 12], fur: [255, 250, 230], cloth: [124, 58, 237], iris: "#facc15", aura: "#facc15", crown: ["#fbbf24", "#7c3aed"], rays: true },
  S: { size: 1, tails: 9, mark: [196, 140, 255], fur: [82, 66, 160], cloth: [34, 205, 235], iris: "#5ff0ff", aura: "#a855f7", crown: ["#c4b5fd", "#22d3ee"], halo: true },
};

const css = ([r, g, b]) => `rgb(${r},${g},${b})`;
const inside = (x, y, points) => points.reduce((hit, [x1, y1], i) => {
  const [x2, y2] = points[(i + 1) % points.length];
  return (y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1 ? !hit : hit;
}, false);
const pages = [[112, 520], [632, 518], [740, 731], [24, 731]];
const mouth = [[350, 431], [374, 437], [398, 431], [422, 431], [419, 462], [404, 490], [388, 498], [371, 487], [357, 461]];
const eyes = [[[245, 310], [365, 310], [365, 440], [245, 440]], [[405, 325], [545, 325], [545, 448], [405, 448]]];

const [m, f, c] = [anchors.mark, anchors.fur, anchors.cloth];
const det = (a, b, d) => a[0] * (b[1] * d[2] - b[2] * d[1]) - b[0] * (a[1] * d[2] - a[2] * d[1]) + d[0] * (a[1] * b[2] - a[2] * b[1]);
const whole = det(m, f, c);

/** Splits each pixel into marking, fur and cloth, then mixes it again in the new colours. Edges stay smooth. */
async function recolor(form) {
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (form.mark) for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * 4;
    if (!data[i + 3] || inside(x, y, mouth)) continue;
    const pixel = [data[i], data[i + 1], data[i + 2]];
    let mark = Math.max(0, det(pixel, f, c) / whole), fur = Math.max(0, det(m, pixel, c) / whole), cloth = Math.max(0, det(m, f, pixel) / whole);
    const eyeWhite = eyes.some((eye) => inside(x, y, eye)) ? Math.min(1, Math.max(0, (pixel[2] / pixel[0] - 0.886) / 0.03)) : 0;
    const page = inside(x, y, pages);
    for (let k = 0; k < 3; k++) {
      const furColor = page ? f[k] : form.fur[k];
      const mixed = mark * form.mark[k] + fur * furColor + cloth * form.cloth[k];
      data[i + k] = Math.min(255, Math.round(mixed * (1 - eyeWhite) + pixel[k] * eyeWhite));
    }
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

const ink = `stroke="#12100e" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"`;

function tail(angle, reach, form) {
  return `<g transform="translate(395 540) rotate(${angle}) scale(${reach})">
    <path d="M-30 0C-170-110-172-318-66-418-34-448 6-468 46-476 74-426 154-330 130-176 112-84 62-30 30 0Z" fill="${css(form.mark)}" ${ink}/>
    <path d="M-112-364C-100-388-84-402-66-418-34-448 6-468 46-476 68-438 106-388 124-330 106-322 92-308 84-286 70-306 62-326 58-352 44-326 28-300 16-262 4-296-4-322-6-346-22-322-42-304-58-276-66-302-82-336-112-364Z" fill="${css(form.fur)}"/>
    <path d="M-30 0C-170-110-172-318-66-418-34-448 6-468 46-476 74-426 154-330 130-176 112-84 62-30 30 0Z" fill="none" ${ink}/>
  </g>`;
}

function behind(form) {
  const parts = [];
  if (form.rays) parts.push(Array.from({ length: 24 }, (_, i) => `<path transform="rotate(${i * 15} 395 310)" d="M381-140L395 ${i % 2 ? -180 : -205}L409-140Z" fill="#fbbf24" stroke="#b45309" stroke-width="3"/>`).join(""),
    `<circle cx="395" cy="310" r="445" fill="none" stroke="#fbbf24" stroke-width="12"/><circle cx="395" cy="310" r="422" fill="none" stroke="#fde68a" stroke-width="4"/>`);
  if (form.halo) parts.push(`<circle cx="395" cy="310" r="450" fill="none" stroke="#22d3ee" stroke-width="10" stroke-dasharray="150 26 20 26"/><circle cx="395" cy="310" r="418" fill="none" stroke="#c4b5fd" stroke-width="5"/>`,
    Array.from({ length: 10 }, (_, i) => `<path transform="rotate(${i * 36 + 18} 395 310) translate(395 -140)" d="M0-30L8-8 30 0 8 8 0 30-8 8-30 0-8-8Z" fill="#e9d5ff" stroke="#6d28d9" stroke-width="4"/>`).join(""));
  if (form.flames) parts.push([-66, -44, -22, 0, 22, 44, 66].map((a, i) => `<g transform="translate(395 560) rotate(${a}) scale(${1.5 - Math.abs(a) / 170 - (i % 2) * 0.16})"><path d="M-60-180C-110-330-40-380-34-470-4-430 4-400 2-370 30-410 34-450 22-500 90-430 100-300 60-180Z" fill="#ff6b1a"/><path d="M-34-200C-60-310-16-340-10-400 20-350 60-300 34-200Z" fill="#facc15"/></g>`).join(""));
  if (form.tails > 1) {
    // The artwork already has one tail on the left. New ones fan out from it, longest at the edges.
    const extra = form.tails - 1;
    const spread = { 1: [62], 2: [62, -50], 4: [68, 44, -68, -44], 6: [72, 48, 20, -72, -48, -20], 8: [76, 56, 36, 13, -76, -56, -36, -13] }[extra];
    parts.push([...spread].sort((a, b) => Math.abs(a) - Math.abs(b)).map((a) => tail(a, Math.abs(a) < 30 ? 1.3 : 1.2, form)).join(""));
  }
  return parts.join("");
}

function inFront(form) {
  const parts = [];
  if (form.iris) parts.push(`<g fill="url(#iris)"><ellipse cx="317" cy="398" rx="23" ry="27"/><ellipse cx="463" cy="404" rx="28" ry="29"/></g><circle cx="328" cy="401" r="6" fill="#fff"/><circle cx="450" cy="407" r="6" fill="#fff"/>`);
  if (form.band) parts.push(`<path d="M590 236L668 190 640 238 690 262 598 270Z" fill="${form.band}" ${ink}/><path d="M222 250Q400 186 592 236L594 280Q400 230 218 298Z" fill="${form.band}" ${ink}/>`);
  if (form.plate) parts.push(`<path d="M322 214Q396 200 474 211L472 268Q396 256 324 270Z" fill="#dbe7ef" ${ink}/><path d="M397 218L416 237 397 256 378 237Z" fill="${form.aura}" stroke="#12100e" stroke-width="5"/>`);
  if (form.crown) parts.push(`<path d="M290 214L262 92 338 142 397 44 456 142 534 90 508 212Q397 180 290 214Z" fill="${form.crown[0]}" ${ink}/>
    <path d="M294 205Q397 170 505 203" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="7"/><path d="M397 98L420 132 397 168 374 132Z" fill="${form.crown[1]}" stroke="#12100e" stroke-width="7"/>
    <circle cx="262" cy="90" r="14" fill="${form.crown[1]}" ${ink}/><circle cx="397" cy="42" r="16" fill="${form.crown[1]}" ${ink}/><circle cx="534" cy="88" r="14" fill="${form.crown[1]}" ${ink}/>`);
  return parts.join("");
}

const svg = (form, body) => {
  const s = form.size;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}">
    <defs><radialGradient id="iris" cy=".8" r=".9"><stop stop-color="#fff"/><stop offset=".35" stop-color="${form.iris}"/><stop offset="1" stop-color="${form.iris}" stop-opacity="0"/></radialGradient>
    <radialGradient id="aura"><stop offset=".35" stop-color="${form.aura}" stop-opacity=".6"/><stop offset="1" stop-color="${form.aura}" stop-opacity="0"/></radialGradient></defs>
    ${body.aura && form.aura ? `<ellipse cx="600" cy="560" rx="590" ry="540" fill="url(#aura)"/>` : ""}
    <g transform="translate(${600 - 395 * s} ${1062 - 731 * s}) scale(${s})">${body.shapes}</g></svg>`);
};

await mkdir(out, { recursive: true });
for (const [rank, form] of Object.entries(forms)) {
  const fox = await sharp(await recolor(form)).resize(Math.round(800 * form.size)).png().toBuffer();
  const picture = await sharp({ create: { ...canvas, channels: 4, background: "#0000" } }).composite([
    { input: svg(form, { aura: true, shapes: behind(form) }) },
    { input: fox, left: Math.round(600 - 395 * form.size), top: Math.round(1062 - 731 * form.size) },
    { input: svg(form, { shapes: inFront(form) }) },
  ]).png().toBuffer();
  await sharp(picture).resize(720).webp({ quality: 86, alphaQuality: 90 }).toFile(`${out}/fox-${rank.toLowerCase()}.webp`);
}
