import "server-only";

import { narrationAudioSchema } from "./contracts";

export const sampleRate = 16_000;
export const maxAudioBytes = 12 * 1024 * 1024;
export const maxClipBytes = 4 * 1024 * 1024;
const headerSize = 44;

export class InvalidAudioError extends Error {}

export function readPcm(wav: Buffer) {
  if (wav.length < headerSize || wav.length > maxClipBytes ||
      wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE" ||
      wav.readUInt32LE(4) + 8 !== wav.length) throw new InvalidAudioError();

  let hasFormat = false;
  let pcm: Buffer | undefined;
  for (let offset = 12; offset < wav.length;) {
    if (offset + 8 > wav.length) throw new InvalidAudioError();
    const name = wav.toString("ascii", offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    offset = start + size + (size % 2);
    if (offset > wav.length) throw new InvalidAudioError();
    if (name === "fmt ") {
      if (hasFormat || size < 16 || wav.readUInt16LE(start) !== 1 || wav.readUInt16LE(start + 2) !== 1 ||
          wav.readUInt32LE(start + 4) !== sampleRate || wav.readUInt32LE(start + 8) !== sampleRate * 2 ||
          wav.readUInt16LE(start + 12) !== 2 || wav.readUInt16LE(start + 14) !== 16) throw new InvalidAudioError();
      hasFormat = true;
    } else if (name === "data") {
      if (pcm || size < 2 || size % 2) throw new InvalidAudioError();
      pcm = wav.subarray(start, start + size);
    }
  }
  if (!hasFormat || !pcm) throw new InvalidAudioError();
  return pcm;
}

export function writeWav(parts: Buffer[]) {
  const size = parts.reduce((total, part) => total + part.length, 0);
  if (size < 2 || size + headerSize > maxAudioBytes) throw new InvalidAudioError();
  const header = Buffer.alloc(headerSize);
  header.write("RIFF", 0);
  header.writeUInt32LE(size + 36, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(size, 40);
  return Buffer.concat([header, ...parts], headerSize + size);
}

export function assembleNarration(segments: Buffer[][]) {
  let bytes = 0;
  const segmentStarts = segments.map((parts) => {
    const start = bytes / (2 * sampleRate);
    for (const part of parts) bytes += part.length;
    return start;
  });
  const wav = writeWav(segments.flat());
  const samples = bytes / 2;
  const levels = Array.from({ length: 96 }, (_, index) => {
    const first = Math.floor(index * samples / 96);
    const last = Math.floor((index + 1) * samples / 96);
    let energy = 0;
    let count = 0;
    for (let sample = first; sample < last; sample += 4) {
      const amplitude = wav.readInt16LE(headerSize + sample * 2);
      energy += amplitude * amplitude;
      count++;
    }
    return count ? Math.sqrt(energy / count) : 0;
  });
  const loudest = Math.max(...levels);
  if (!loudest) throw new InvalidAudioError();
  const metadata = narrationAudioSchema.parse({
    duration: samples / sampleRate, segmentStarts,
    waveform: levels.map((level) => Math.round(100 * Math.sqrt(level / loudest))),
  });
  return { wav, metadata };
}
