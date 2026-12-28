import type { StaticImageData } from "next/image";
import blitzArt from "@/assets/system/card-blitz.webp";
import duelArt from "@/assets/system/card-duel.webp";
import rankA from "@/assets/system/card-rank-a.webp";
import rankB from "@/assets/system/card-rank-b.webp";
import rankC from "@/assets/system/card-rank-c.webp";
import rankD from "@/assets/system/card-rank-d.webp";
import rankE from "@/assets/system/card-rank-e.webp";
import rankS from "@/assets/system/card-rank-s.webp";
import crestA from "@/assets/system/crest-a.webp";
import crestB from "@/assets/system/crest-b.webp";
import crestC from "@/assets/system/crest-c.webp";
import crestD from "@/assets/system/crest-d.webp";
import crestE from "@/assets/system/crest-e.webp";
import crestS from "@/assets/system/crest-s.webp";
import streakArt from "@/assets/system/card-streak.webp";
import { markShapes } from "@/components/layout/brand-mark";
import { foxForm } from "@/config/mascot";
import type { FlexCardData } from "./card";
import { foxArt } from "./fox-art";

const width = 1080;
const height = 1920;
const family = '"Oxanium Variable", "Nirmala UI", "Noto Sans Devanagari", sans-serif';
const rankArt: Record<string, StaticImageData> = { E: rankE, D: rankD, C: rankC, B: rankB, A: rankA, S: rankS };
const crests: Record<string, StaticImageData> = { E: crestE, D: crestD, C: crestC, B: crestB, A: crestA, S: crestS };
/** Centre and width of the fox on each artwork. */
const foxSpots = { rank: [540, 778, 690], duel: [520, 1225, 800], blitz: [540, 1325, 800], streak: [540, 935, 590] } as const;

const steel = ["#ffffff", "#bfe6f7"];
const chrome = ["#f4fcff", "#8fd6f5", "#f0fbff"];
const gold = ["#fff3b8", "#ffc02e"];
const green = ["#8dffbd", "#2fe586"];

type TextStyle = { size: number; colors?: string[]; glow?: string; angle?: number; max?: number; align?: CanvasTextAlign; weight?: number };

function write(ctx: CanvasRenderingContext2D, value: string, x: number, y: number,
  { size, colors = steel, glow = "#17c8f5", angle = 0, max = 900, align = "center", weight = 800 }: TextStyle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle * Math.PI / 180);
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  let fitted = size;
  do ctx.font = `${weight} ${fitted}px ${family}`; while (ctx.measureText(value).width > max && (fitted -= 2) > 20);
  const fill = ctx.createLinearGradient(0, -fitted * 0.72, 0, 0);
  colors.forEach((color, index) => fill.addColorStop(colors.length === 1 ? 0 : index / (colors.length - 1), color));
  ctx.fillStyle = fill;
  ctx.shadowColor = glow;
  ctx.shadowBlur = fitted * 0.28;
  ctx.fillText(value, 0, 0);
  ctx.restore();
}

/** Raised digits: the shape repeated down and right in a darker blue, then the lit face. */
function writeRaised(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, style: TextStyle) {
  for (let depth = 12; depth > 0; depth -= 2) write(ctx, value, x + depth * 0.6, y + depth, { ...style, colors: ["#2f6f8f", "#17425c"], glow: "transparent" });
  write(ctx, value, x, y, style);
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, filled: number) {
  ctx.save();
  ctx.strokeStyle = "#5fe9ff";
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, size, 22);
  ctx.fillStyle = "#ffc83d";
  ctx.shadowColor = "#ffb020";
  ctx.shadowBlur = 14;
  ctx.fillRect(x + 4, y + 4, (size - 8) * Math.min(1, Math.max(0, filled)), 14);
  ctx.restore();
}

function stopwatch(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "#e9faff";
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(0, 0, 23, 0, Math.PI * 2); ctx.moveTo(-9, -34); ctx.lineTo(9, -34); ctx.moveTo(0, -33); ctx.lineTo(0, -24); ctx.moveTo(0, -12); ctx.lineTo(0, 0); ctx.lineTo(10, 5); ctx.stroke();
  ctx.restore();
}

function footer(ctx: CanvasRenderingContext2D, nickname: string | null) {
  ctx.save();
  ctx.translate(292, 1744);
  ctx.scale(1.35, 1.35);
  for (const { d, fill } of markShapes) { ctx.fillStyle = fill; ctx.fill(new Path2D(d)); }
  ctx.restore();
  write(ctx, "Scroll", 396, 1808, { size: 74, align: "left", weight: 700 });
  ctx.font = `700 74px ${family}`;
  write(ctx, "Sensei", 396 + ctx.measureText("Scroll").width, 1808, { size: 74, align: "left", weight: 700, colors: gold, glow: "#a86b00" });
  if (nickname) write(ctx, nickname, 540, 1876, { size: 40, weight: 600, colors: ["#d5e9f5"], glow: "transparent", max: 860 });
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "S"}`;

/** Text positions match the empty panels in each artwork. */
function content(ctx: CanvasRenderingContext2D, card: FlexCardData) {
  if (card.kind === "rank") {
    write(ctx, card.promoted ? "SYSTEM ALERT" : "PLAYER STATUS", 540, 320, { size: 74, max: 620 });
    write(ctx, card.promoted ? "RANK PROMOTED" : "CURRENT RANK", 540, 1270, { size: 92, max: 730 });
    write(ctx, `${card.rank}-RANK · ${card.title.toUpperCase()}`, 540, 1346, { size: 56, max: 730, colors: ["#c9f6ff", "#7fe0f5"] });
    write(ctx, `${card.elo} ELO`, 313, 1598, { size: 72, max: 290 });
    if (card.theme) {
      write(ctx, card.theme.toUpperCase(), 767, 1570, { size: 44, max: 320 });
      write(ctx, "UNLOCKED", 767, 1622, { size: 44, max: 260 });
    } else {
      write(ctx, "KEEP", 767, 1570, { size: 44 });
      write(ctx, "READING", 767, 1622, { size: 44, max: 260 });
    }
  }
  if (card.kind === "duel") {
    write(ctx, "DUEL VICTORY", 540, 274, { size: 112, max: 770 });
    writeRaised(ctx, `${card.score} - ${card.otherScore}`, 742, 690, { size: 230, angle: -6, max: 440, colors: chrome });
    write(ctx, `+${card.elo} ELO`, 741, 794, { size: 70, angle: -5, max: 300, colors: green, glow: "#0bbf63" });
  }
  if (card.kind === "blitz") {
    write(ctx, card.correct === 5 ? "PERFECT BLITZ" : "CHAPTER BLITZ", 534, 372, { size: 96, angle: -7.500, max: 630 });
    writeRaised(ctx, `${card.correct}/5`, 556, 652, { size: 300, angle: -7.500, max: 520, colors: chrome });
    if (card.seconds !== null) {
      stopwatch(ctx, 432, 768);
      write(ctx, `${card.seconds} SEC`, 595, 768, { size: 62, angle: -7.500, max: 250 });
    } else write(ctx, "TIME UP", 568, 772, { size: 58, angle: -7.500, max: 320 });
    write(ctx, card.elo === null ? "DEMO ROUND" : `+${card.elo} ELO`, 582, 886, { size: 60, angle: -7, max: 250, colors: green, glow: "#0bbf63" });
  }
  if (card.kind === "streak") {
    write(ctx, `${card.days} DAY`, 548, 312, { size: 150, angle: -8, max: 480 });
    write(ctx, "STREAK", 546, 428, { size: 142, angle: -8, max: 540, colors: gold, glow: "#d08a00" });
    write(ctx, card.shields ? `${plural(card.shields, "STREAK SHIELD")} READY` : `NEXT SHIELD IN ${plural(7 - (card.days % 7), "DAY")}`, 350, 1462, { size: 44, align: "left", max: 480 });
    // A shield arrives every seventh day, and two is the most a player can hold.
    bar(ctx, 350, 1480, 480, card.shields ? card.shields / 2 : (card.days % 7) / 7);
    write(ctx, `BEST STREAK ${plural(card.longest, "DAY")}`, 350, 1618, { size: 44, align: "left", max: 480 });
    bar(ctx, 350, 1636, 480, card.longest ? card.days / card.longest : 0);
  }
}

async function load(art: StaticImageData) {
  const image = new Image();
  image.src = art.src;
  await image.decode();
  return image;
}

function fox(ctx: CanvasRenderingContext2D, card: FlexCardData, rank: string, art: HTMLImageElement, crest: HTMLImageElement) {
  const [x, y, size] = foxSpots[card.kind];
  const tall = size * art.naturalHeight / art.naturalWidth;
  if (card.kind === "rank") {
    // Push the painted crest back so it frames the fox. The crest returns as a badge.
    const shade = ctx.createRadialGradient(x, y, 120, x, y, 340);
    shade.addColorStop(0, "rgb(6 14 22 / 88%)");
    shade.addColorStop(1, "transparent");
    ctx.fillStyle = shade;
    ctx.fillRect(x - 340, y - 340, 680, 680);
  }
  ctx.save();
  ctx.shadowColor = foxForm(rank).mark;
  ctx.shadowBlur = 40;
  ctx.drawImage(art, x - size / 2, y - tall / 2, size, tall);
  ctx.restore();
  if (card.kind === "rank") ctx.drawImage(crest, x + 150, y + 90, 210, 210 * crest.naturalHeight / crest.naturalWidth);
}

export async function drawFlexCard(card: FlexCardData, nickname: string | null, playerRank: string): Promise<Blob> {
  const art = card.kind === "rank" ? rankArt[card.rank] ?? rankE : { duel: duelArt, blitz: blitzArt, streak: streakArt }[card.kind];
  const rank = card.kind === "rank" ? card.rank : card.foxRank ?? playerRank;
  const [image, foxImage, crest] = await Promise.all([load(art), load(foxArt(rank)), load(crests[rank] ?? crestE), document.fonts.load(`800 80px ${family}`), document.fonts.load(`700 80px ${family}`)]);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  ctx.drawImage(image, 0, 0, width, height);
  fox(ctx, card, rank, foxImage, crest);
  content(ctx, card);
  footer(ctx, nickname);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Export failed.")), "image/png"));
}
