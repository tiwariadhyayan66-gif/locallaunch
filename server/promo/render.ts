import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createCanvas, GlobalFonts, loadImage, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import QRCode from "qrcode";
import type { Business, BusinessHour, ContentPayload, MediaAsset, MenuItem, StoryboardScene } from "../../drizzle/schema";
import { AUDIO_TRACKS, verticalFor, type AudioTrackKey } from "../../shared/domain";
import { storageGetSignedUrl, storagePut } from "../storage";

const WIDTH = 720;
const HEIGHT = 1280;
const FPS = 30;
const DURATION = 30;

const INK = "#221D19";
const PAPER = "#F7F3EC";
const CLAY = "#A6502E";
const CREAM = "rgba(247, 243, 236, 0.92)";

const FONT_DIR = "/usr/share/fonts/truetype/noto";
/** Bundled original music beds, see AUDIO_TRACKS in shared/domain.ts. */
const AUDIO_DIR = path.resolve(process.cwd(), "assets/audio");
let fontsReady = false;

function registerFonts() {
  if (fontsReady) return;
  const register = (file: string, family: string) => {
    try {
      GlobalFonts.registerFromPath(path.join(FONT_DIR, file), family);
    } catch {
      // A missing font falls back to the canvas default; rendering continues.
    }
  };
  register("NotoSerif-Regular.ttf", "LocalSerif");
  register("NotoSerif-SemiBold.ttf", "LocalSerifSemi");
  register("NotoSans-Regular.ttf", "LocalSans");
  register("NotoSans-Medium.ttf", "LocalSansMedium");
  register("NotoSans-Bold.ttf", "LocalSansBold");
  register("NotoSansKannada-Regular.ttf", "LocalKannada");
  register("NotoSansKannada-SemiBold.ttf", "LocalKannadaSemi");
  fontsReady = true;
}

export function ffmpegAvailable() {
  const result = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  return result.status === 0;
}

/* ------------------------------------------------------------- storyboard */

export type StoryboardInput = {
  business: Business;
  menu: MenuItem[];
  media: MediaAsset[];
  approvedCopy: ContentPayload | null;
  promoCaptions: ContentPayload["promoCaptions"] | null;
  language: "en" | "kn";
  storefrontUrl: string;
  /** Soundtrack mixed into the MP4. Defaults to the vertical's suggested track. */
  audioTrack?: AudioTrackKey;
};

function hoursLine(business: Business, language: "en" | "kn") {
  const hours = business.hours as BusinessHour[];
  const open = hours.filter(h => !h.closed);
  if (open.length === 0) return language === "kn" ? "ಮುಚ್ಚಲಾಗಿದೆ" : "Closed";
  const first = open[0];
  const last = open[open.length - 1];
  return `${first.open} – ${last.close}`;
}

export function buildStoryboard(input: StoryboardInput): StoryboardScene[] {
  const { business, menu, media, approvedCopy, promoCaptions, language } = input;
  const kn = language === "kn";
  const photos = media.filter(m => m.approved).map(m => m.storageKey);
  const hero = media.find(m => m.isHero && m.approved)?.storageKey ?? photos[0] ?? null;
  const highlights = menu.filter(m => m.isHighlight).slice(0, 3);
  const pick = (i: number) => photos.length === 0 ? null : photos[i % photos.length];

  const fallbackCaption = (index: number): { title: string; body: string } => {
    const name = kn && highlights[index - 1]?.nameKn ? highlights[index - 1]!.nameKn! : highlights[index - 1]?.name ?? "";
    const price = highlights[index - 1] ? `₹${highlights[index - 1]!.price}` : "";
    const options: { title: string; body: string }[] = [
      { title: business.name, body: business.tagline || business.neighborhood || "" },
      { title: `${name}`, body: price ? `${price}` : "" },
      { title: `${name}`, body: price ? `${price}` : "" },
      { title: `${name}`, body: price ? `${price}` : "" },
      { title: business.neighborhood ?? "", body: hoursLine(business, language) },
      { title: kn ? "ಬನ್ನಿ" : "Come by", body: business.whatsapp ? `+${business.whatsapp.replace(/^\+/, "")}` : business.phone ?? "" },
    ];
    return options[index] ?? options[0];
  };

  const caption = (index: number) => promoCaptions?.[index] ?? fallbackCaption(index);

  const scenes: StoryboardScene[] = [
    { index: 0, seconds: 4.5, title: caption(0).title, caption: caption(0).body, photo: hero, kind: "hero" },
    { index: 1, seconds: 4, title: caption(1).title, caption: caption(1).body, photo: pick(1), kind: "menu" },
    { index: 2, seconds: 4, title: caption(2).title, caption: caption(2).body, photo: pick(2), kind: "menu" },
    { index: 3, seconds: 4, title: caption(3).title, caption: caption(3).body, photo: pick(3), kind: "menu" },
    {
      index: 4,
      seconds: 4,
      title: caption(4).title || business.neighborhood || "",
      caption: caption(4).body || hoursLine(business, language),
      photo: pick(4),
      kind: "detail",
    },
    { index: 5, seconds: 9.5, title: business.name, caption: approvedCopy?.closing ?? caption(5).body, photo: null, kind: "contact" },
  ];

  // Menu scenes get the exact owner price appended — never an AI price.
  for (let i = 1; i <= 3; i += 1) {
    const item = highlights[i - 1];
    if (item) {
      scenes[i].title = kn && item.nameKn ? item.nameKn : item.name;
      scenes[i].caption = `${scenes[i].caption ? `${scenes[i].caption} · ` : ""}₹${item.price}`;
    }
  }
  return scenes;
}

/* ----------------------------------------------------------------- render */

function wrapText(ctx: SKRSContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

function cover(ctx: SKRSContext2D, image: Image, zoom: number) {
  const scale = Math.max(WIDTH / image.width, HEIGHT / image.height) * zoom;
  const w = image.width * scale;
  const h = image.height * scale;
  ctx.drawImage(image, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
}

function roundedRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function loadPhotos(keys: (string | null)[]): Promise<Map<string, Image>> {
  const unique = Array.from(new Set(keys.filter((k): k is string => Boolean(k))));
  const map = new Map<string, Image>();
  await Promise.all(
    unique.map(async key => {
      try {
        const url = await storageGetSignedUrl(key);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        map.set(key, await loadImage(buffer));
      } catch (error) {
        console.warn(`[promo] photo ${key} could not be loaded:`, error instanceof Error ? error.message : error);
      }
    }),
  );
  return map;
}

function drawChrome(ctx: SKRSContext2D, scene: StoryboardScene, business: Business, kn: boolean, qr: Image | null, progress: number) {
  const serif = kn ? "LocalKannadaSemi" : "LocalSerifSemi";
  const sans = kn ? "LocalKannada" : "LocalSans";
  const sansBold = kn ? "LocalKannadaSemi" : "LocalSansBold";

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (scene.photo) {
    // Slow, steady zoom: 1.0 → 1.06 across the scene.
    const zoom = 1 + progress * 0.06;
    const image = (scene as unknown as { image?: Image }).image;
    if (image) cover(ctx, image, zoom);
    else {
      ctx.fillStyle = INK;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    const gradient = ctx.createLinearGradient(0, HEIGHT * 0.35, 0, HEIGHT);
    gradient.addColorStop(0, "rgba(24, 18, 14, 0)");
    gradient.addColorStop(0.55, "rgba(24, 18, 14, 0.55)");
    gradient.addColorStop(1, "rgba(24, 18, 14, 0.88)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  // Wordmark
  ctx.font = "500 22px LocalSans";
  ctx.fillStyle = scene.photo ? "rgba(247,243,236,0.85)" : "rgba(34,29,25,0.55)";
  ctx.textAlign = "left";
  ctx.fillText("local", 48, 76);
  const localWidth = ctx.measureText("local").width;
  ctx.fillStyle = CLAY;
  ctx.fillText("launch", 48 + localWidth, 76);

  if (scene.kind === "contact") {
    drawContactCard(ctx, business, kn, qr);
    return;
  }

  // Caption block
  const baseY = HEIGHT - 300;
  ctx.textAlign = "left";
  ctx.fillStyle = CREAM;
  ctx.font = `400 26px ${sans}`;
  ctx.fillText(
    scene.kind === "hero" ? business.neighborhood ?? "" : verticalFor(business.type).label.toUpperCase(),
    48,
    baseY - 110,
  );

  ctx.font = `600 ${scene.kind === "hero" ? 72 : 60}px ${serif}`;
  ctx.fillStyle = "#FFFFFF";
  const titleLines = wrapText(ctx, scene.title, WIDTH - 96);
  let y = baseY - 40;
  for (const line of titleLines) {
    ctx.fillText(line, 48, y);
    y += scene.kind === "hero" ? 78 : 66;
  }

  if (scene.caption) {
    ctx.font = `400 ${scene.kind === "menu" ? 38 : 30}px ${sansBold}`;
    ctx.fillStyle = scene.kind === "menu" ? "#F2C9A9" : CREAM;
    for (const line of wrapText(ctx, scene.caption, WIDTH - 110)) {
      ctx.fillText(line, 48, y + 12);
      y += 44;
    }
  }

  // Progress ticks
  const total = 6;
  for (let i = 0; i < total; i += 1) {
    ctx.fillStyle = i <= scene.index ? "rgba(247,243,236,0.95)" : "rgba(247,243,236,0.28)";
    ctx.fillRect(48 + i * 34, HEIGHT - 64, 26, 3);
  }
}

function drawContactCard(ctx: SKRSContext2D, business: Business, kn: boolean, qr: Image | null) {
  const serif = kn ? "LocalKannadaSemi" : "LocalSerifSemi";
  const sans = kn ? "LocalKannada" : "LocalSans";
  const sansBold = kn ? "LocalKannadaSemi" : "LocalSansBold";

  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = CLAY;
  ctx.fillRect(48, 150, 56, 4);

  ctx.textAlign = "left";
  ctx.fillStyle = PAPER;
  ctx.font = `600 64px ${serif}`;
  let y = 250;
  for (const line of wrapText(ctx, business.name, WIDTH - 120)) {
    ctx.fillText(line, 48, y);
    y += 72;
  }

  ctx.font = `400 26px ${sans}`;
  ctx.fillStyle = "rgba(247,243,236,0.62)";
  y += 6;
  for (const line of wrapText(ctx, business.tagline || business.description?.slice(0, 90) || "", WIDTH - 120)) {
    ctx.fillText(line, 48, y);
    y += 36;
  }

  y += 40;
  const rows: [string, string][] = [
    [kn ? "ವಾಟ್ಸಾಪ್" : "WhatsApp", business.whatsapp ? `+${business.whatsapp.replace(/^\+/, "")}` : business.phone ?? "—"],
    [kn ? "ವಿಳಾಸ" : "Address", business.address || business.neighborhood || "—"],
    [kn ? "ಸಮಯ" : "Hours", hoursLine(business, kn ? "kn" : "en")],
  ];
  for (const [label, value] of rows) {
    ctx.font = `400 20px ${sans}`;
    ctx.fillStyle = "rgba(247,243,236,0.55)";
    ctx.fillText(label.toUpperCase(), 48, y);
    ctx.font = `500 28px ${sansBold}`;
    ctx.fillStyle = PAPER;
    for (const line of wrapText(ctx, value, WIDTH - 300)) {
      ctx.fillText(line, 48, y + 34);
      y += 34;
    }
    y += 52;
  }

  if (qr) {
    const size = 180;
    const x = WIDTH - size - 48;
    const yPos = HEIGHT - size - 110;
    ctx.fillStyle = PAPER;
    roundedRect(ctx, x - 12, yPos - 12, size + 24, size + 24, 10);
    ctx.fill();
    ctx.drawImage(qr, x, yPos, size, size);
    ctx.fillStyle = "rgba(247,243,236,0.7)";
    ctx.font = `400 18px ${sans}`;
    ctx.textAlign = "center";
    const scanLabel = kn ? "ಮಾಹಿತಿಗಾಗಿ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ" : `Scan the ${verticalFor(business.type).offering.en.toLowerCase()}`;
    ctx.fillText(scanLabel, x + size / 2, yPos + size + 34);
    ctx.textAlign = "left";
  }

  ctx.fillStyle = "rgba(247,243,236,0.4)";
  ctx.font = "400 18px LocalSans";
  ctx.fillText("Storefront by LocalLaunch", 48, HEIGHT - 56);
}

export type RenderResult = {
  key: string;
  url: string;
  storyboard: StoryboardScene[];
  width: number;
  height: number;
  duration: number;
  audioTrack: AudioTrackKey;
};

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    proc.stderr.on("data", chunk => {
      stderr += chunk.toString();
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    proc.on("close", code => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.trim().slice(0, 400)}`));
    });
  });
}

export async function renderPromo(input: StoryboardInput, storyboard: StoryboardScene[]): Promise<RenderResult> {
  if (!ffmpegAvailable()) {
    throw new Error("ffmpeg is not available in this runtime, so no video file can be produced.");
  }
  registerFonts();

  const photos = await loadPhotos(storyboard.map(s => s.photo));
  const scenes = storyboard.map(scene => {
    const image = scene.photo ? photos.get(scene.photo) : undefined;
    return { ...scene, image } as StoryboardScene & { image?: Image };
  });

  let qr: Image | null = null;
  try {
    const qrBuffer = await QRCode.toBuffer(input.storefrontUrl, {
      type: "png",
      margin: 1,
      width: 360,
      color: { dark: "#221D19", light: "#F7F3EC" },
    });
    qr = await loadImage(qrBuffer);
  } catch {
    qr = null;
  }

  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");
  const dir = await mkdtemp(path.join(tmpdir(), "locallaunch-promo-"));
  const outputPath = path.join(dir, "promo.mp4");

  const ffmpeg = spawn("ffmpeg", [
    "-y",
    "-loglevel", "error",
    "-f", "rawvideo",
    "-pixel_format", "rgba",
    "-video_size", `${WIDTH}x${HEIGHT}`,
    "-framerate", String(FPS),
    "-i", "pipe:0",
    "-vf", "format=yuv420p",
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "21",
    "-movflags", "+faststart",
    outputPath,
  ], { stdio: ["pipe", "ignore", "pipe"] });

  let stderr = "";
  ffmpeg.stderr.on("data", chunk => {
    stderr += chunk.toString();
    if (stderr.length > 4000) stderr = stderr.slice(-4000);
  });
  const exited = new Promise<number>(resolve => ffmpeg.on("close", code => resolve(code ?? 1)));

  const boundaries: number[] = [];
  let acc = 0;
  for (const scene of scenes) {
    acc += scene.seconds;
    boundaries.push(acc);
  }
  const totalFrames = Math.round(DURATION * FPS);
  const fade = 0.35;

  try {
    for (let frame = 0; frame < totalFrames; frame += 1) {
      const t = frame / FPS;
      let index = boundaries.findIndex(b => t < b);
      if (index === -1) index = scenes.length - 1;
      const sceneStart = index === 0 ? 0 : boundaries[index - 1];
      const progress = Math.min(1, (t - sceneStart) / scenes[index].seconds);

      ctx.save();
      ctx.globalAlpha = 1;
      drawChrome(ctx, scenes[index], input.business, input.language === "kn", qr, progress);
      ctx.restore();

      // Crossfade the incoming scene over the outgoing one.
      if (index > 0 && t - sceneStart < fade) {
        const previous = scenes[index - 1];
        const prevStart = index - 1 === 0 ? 0 : boundaries[index - 2];
        const prevProgress = 1;
        ctx.save();
        ctx.globalAlpha = 1 - (t - sceneStart) / fade;
        drawChrome(ctx, previous, input.business, input.language === "kn", qr, prevProgress);
        ctx.restore();
        void prevStart;
      }

      const data = canvas.data();
      if (!ffmpeg.stdin.write(data)) {
        await once(ffmpeg.stdin, "drain");
      }
    }
    ffmpeg.stdin.end();
    const code = await exited;
    if (code !== 0) throw new Error(`ffmpeg exited with code ${code}: ${stderr.trim().slice(0, 400)}`);

    // Mix the soundtrack: loop the bed, trim to the video, gentle fade in/out.
    const track: AudioTrackKey = input.audioTrack && input.audioTrack in AUDIO_TRACKS ? input.audioTrack : "warm";
    let finalPath = outputPath;
    if (track !== "none") {
      const musicPath = path.join(AUDIO_DIR, AUDIO_TRACKS[track].file);
      const mixedPath = path.join(dir, "promo-audio.mp4");
      await runFfmpeg([
        "-y",
        "-loglevel", "error",
        "-i", outputPath,
        "-stream_loop", "-1",
        "-i", musicPath,
        "-filter_complex",
        `[1:a]atrim=0:${DURATION},asetpts=PTS-STARTPTS,volume=0.55,afade=t=in:st=0:d=1,afade=t=out:st=${DURATION - 3}:d=3[a]`,
        "-map", "0:v",
        "-map", "[a]",
        "-c:v", "copy",
        "-c:a", "aac",
        "-b:a", "128k",
        "-shortest",
        "-movflags", "+faststart",
        mixedPath,
      ]);
      finalPath = mixedPath;
    }

    const buffer = await readFile(finalPath);
    if (buffer.length < 20000) throw new Error("The rendered video file was unexpectedly small");
    const uploaded = await storagePut(`promos/${input.business.slug}-${input.language}.mp4`, buffer, "video/mp4");
    return {
      key: uploaded.key,
      url: uploaded.url,
      storyboard,
      width: WIDTH,
      height: HEIGHT,
      duration: DURATION,
      audioTrack: track,
    };
  } finally {
    try {
      ffmpeg.kill("SIGKILL");
    } catch {
      // already exited
    }
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
