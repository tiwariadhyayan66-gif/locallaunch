import type { Business, StoryboardScene } from "../../drizzle/schema";
import { verticalFor, type AudioTrackKey } from "../../shared/domain";
import * as businessRepo from "../repos/business";
import * as contentRepo from "../repos/content";
import * as promoRepo from "../repos/promo";
import { buildStoryboard, ffmpegAvailable, renderPromo } from "./render";

const inFlight = new Map<string, number>();

export type PromoSource = {
  business: Business;
  storyboard: StoryboardScene[];
  hasApprovedPromoCaptions: boolean;
  approvedPhotoCount: number;
};

export async function collectPromoSource(
  business: Business,
  language: "en" | "kn",
  storefrontUrl: string,
): Promise<PromoSource> {
  const [menu, media, promoCaptions, storefrontCopy] = await Promise.all([
    businessRepo.listMenu(business.id),
    businessRepo.listApprovedMedia(business.id),
    contentRepo.getApprovedDraft(business.id, "promo", language),
    contentRepo.getApprovedDraft(business.id, "storefront", language),
  ]);
  const storyboard = buildStoryboard({
    business,
    menu,
    media,
    approvedCopy: storefrontCopy?.payload ?? null,
    promoCaptions: promoCaptions?.payload?.promoCaptions ?? null,
    language,
    storefrontUrl,
  });
  return {
    business,
    storyboard,
    hasApprovedPromoCaptions: Boolean(promoCaptions),
    approvedPhotoCount: media.length,
  };
}

export async function startPromoRender(params: {
  business: Business;
  language: "en" | "kn";
  storefrontUrl: string;
  audioTrack?: AudioTrackKey;
}) {
  if (!ffmpegAvailable()) {
    throw new Error(
      "Video rendering needs ffmpeg, which is not available in this runtime. The storyboard below is the editable fallback.",
    );
  }
  const track: AudioTrackKey = params.audioTrack ?? verticalFor(params.business.type).defaultTrack;
  const key = `${params.business.id}:${params.language}:${track}`;
  const running = inFlight.get(key);
  if (running) return { id: running, alreadyRunning: true };

  const source = await collectPromoSource(params.business, params.language, params.storefrontUrl);
  const id = await promoRepo.createPromo({
    businessId: params.business.id,
    language: params.language,
    storyboard: source.storyboard,
    audioTrack: track,
    status: "rendering",
  });
  inFlight.set(key, id);

  setImmediate(async () => {
    try {
      const result = await renderPromo(
        {
          business: params.business,
          menu: [],
          media: [],
          approvedCopy: null,
          promoCaptions: null,
          language: params.language,
          storefrontUrl: params.storefrontUrl,
          audioTrack: track,
        },
        source.storyboard,
      );
      await promoRepo.updatePromo(id, {
        status: "ready",
        storageKey: result.key,
        storyboard: result.storyboard,
        width: result.width,
        height: result.height,
        durationSeconds: result.duration,
        audioTrack: result.audioTrack,
        error: null,
      });
    } catch (error) {
      console.error("[promo] render failed", error);
      await promoRepo.updatePromo(id, {
        status: "failed",
        error: error instanceof Error ? error.message : "Unknown render error",
      });
    } finally {
      inFlight.delete(key);
    }
  });

  return { id, alreadyRunning: false };
}
