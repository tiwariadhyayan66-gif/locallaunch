import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { requireBusiness } from "./context";
import * as promoRepo from "../repos/promo";
import { collectPromoSource, startPromoRender } from "../promo/service";
import { ffmpegAvailable } from "../promo/render";
import { AUDIO_TRACK_KEYS, type AudioTrackKey } from "../../shared/domain";

const languageSchema = z.enum(["en", "kn"]);
const audioSchema = z.enum(AUDIO_TRACK_KEYS);

export const promoRouter = router({
  latest: protectedProcedure
    .input(z.object({ language: languageSchema }))
    .query(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const promo = await promoRepo.latestPromo(business.id, input.language);
      return {
        promo: promo
          ? {
              ...promo,
              url: promo.storageKey ? `/manus-storage/${promo.storageKey}` : null,
            }
          : null,
        ffmpegAvailable: ffmpegAvailable(),
      };
    }),

  storyboard: protectedProcedure
    .input(z.object({ language: languageSchema, storefrontUrl: z.string().min(1).max(500) }))
    .query(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const source = await collectPromoSource(business, input.language, input.storefrontUrl);
      return source;
    }),

  generate: protectedProcedure
    .input(
      z.object({
        language: languageSchema,
        storefrontUrl: z.string().min(1).max(500),
        audioTrack: audioSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      if (!ffmpegAvailable()) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "This runtime has no ffmpeg, so a real MP4 cannot be produced. Use the editable storyboard below and render the promo with a Manus video tool.",
        });
      }
      const result = await startPromoRender({
        business,
        language: input.language,
        storefrontUrl: input.storefrontUrl,
        audioTrack: input.audioTrack as AudioTrackKey | undefined,
      });
      return result;
    }),
});
