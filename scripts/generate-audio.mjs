import { GoogleGenAI } from "@google/genai";
import fs from "node:fs";
import path from "node:path";

const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
if (!apiKey) {
  console.error("Missing GEMINI_API_KEY.");
  process.exit(1);
}

// Expressive, rhythmic short-form script (~138 words -> ~53-56s)
const SPOKEN_SCRIPT = [
  "Stop buying ten different supplements for fat loss, muscle, clear skin, and thick hair.",
  "Your body runs on one connected system.",
  "Number one: fat loss.",
  "You don't need starvation. Just a modest calorie deficit, ten thousand daily steps, and eight hours of deep sleep to keep cortisol low.",
  "Number two: lean muscle.",
  "Progressive overload in the gym plus one point six grams of protein per kilogram of body weight. Muscle is built during recovery, not just lifting.",
  "Number three: clear, glowing skin.",
  "Cut refined sugar to stop glycation, drink two and a half liters of water, and wear sunscreen every single morning.",
  "Number four: stronger hair.",
  "Your hair follicles feed on iron, zinc, protein, and blood flow — while chronic stress shuts growth down.",
  "Four pillars. One daily system. Save this and start today."
].join(" ");

function wrapPcmAsWav(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function main() {
  const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
  const interaction = await ai.interactions.create({
    model: "gemini-3.8-flash-tts",
    input: SPOKEN_SCRIPT,
    response_modalities: ["audio"],
    generation_config: {
      speech_config: [{ voice: "Puck", language: "en-US" }]
    }
  });

  let audio = null;
  for (const step of interaction.steps || []) {
    if (step.type === "model_output") {
      for (const content of step.content || []) {
        if (content.type === "audio" && content.data) {
          audio = content;
          break;
        }
      }
    }
    if (audio) break;
  }
  if (!audio) throw new Error("Gemini TTS returned no audio data");

  const raw = Buffer.from(audio.data, "base64");
  const isWav = raw.slice(0, 4).toString("ascii") === "RIFF";
  const out = isWav ? raw : wrapPcmAsWav(raw, 24000, 1, 16);
  fs.mkdirSync(path.resolve("assets"), { recursive: true });
  fs.writeFileSync(path.resolve("assets/voiceover.wav"), out);
  console.log(`Wrote expressive Gemini TTS (Puck) -> assets/voiceover.wav (${out.length} bytes)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
