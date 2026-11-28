import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { generatePromoCaptions, generateStorefrontCopy, translateStorefrontCopy, AIError } from "../ai";
import { requireBusiness } from "./context";
import * as businessRepo from "../repos/business";
import * as contentRepo from "../repos/content";

const languageSchema = z.enum(["en", "kn"]);

function toTrpcError(error: unknown): never {
  if (error instanceof AIError) throw new TRPCError({ code: "BAD_GATEWAY", message: error.message });
  throw error;
}

export const contentRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const business = await requireBusiness(ctx.user);
    return contentRepo.listDrafts(business.id);
  }),

  generateStorefront: protectedProcedure
    .input(z.object({ language: languageSchema }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const menu = await businessRepo.listMenu(business.id);
      try {
        const { payload, claims } = await generateStorefrontCopy(business, menu, input.language);
        const id = await contentRepo.createDraft({
          businessId: business.id,
          kind: "storefront",
          language: input.language,
          title: `${business.name} — ${input.language === "kn" ? "ಕನ್ನಡ" : "English"} storefront copy`,
          payload,
          claims,
        });
        return { id, claims };
      } catch (error) {
        return toTrpcError(error);
      }
    }),

  generatePromoCaptions: protectedProcedure
    .input(z.object({ language: languageSchema }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const menu = await businessRepo.listMenu(business.id);
      if (menu.filter(m => m.isHighlight).length === 0) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Mark at least one menu item as a highlight in Setup before writing promo captions.",
        });
      }
      try {
        const { payload, claims } = await generatePromoCaptions(business, menu, input.language);
        const id = await contentRepo.createDraft({
          businessId: business.id,
          kind: "promo",
          language: input.language,
          title: `${business.name} — ${input.language === "kn" ? "ಕನ್ನಡ" : "English"} promo captions`,
          payload,
          claims,
        });
        return { id, claims };
      } catch (error) {
        return toTrpcError(error);
      }
    }),

  translate: protectedProcedure
    .input(z.object({ sourceId: z.number().int().positive(), target: languageSchema }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const source = await contentRepo.getDraft(business.id, input.sourceId);
      if (!source) throw new TRPCError({ code: "NOT_FOUND", message: "Draft not found" });
      if (source.status !== "approved") {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Approve the original copy before translating it.",
        });
      }
      try {
        const { payload, claims } = await translateStorefrontCopy(source.payload, input.target);
        const id = await contentRepo.createDraft({
          businessId: business.id,
          kind: "storefront",
          language: input.target,
          title: `${business.name} — ${input.target === "kn" ? "ಕನ್ನಡ" : "English"} translation`,
          payload,
          claims,
          sourceId: source.id,
        });
        return { id, claims };
      } catch (error) {
        return toTrpcError(error);
      }
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        payload: z.object({
          headline: z.string().max(200).optional(),
          subhead: z.string().max(300).optional(),
          about: z.string().max(4000).optional(),
          highlights: z.array(z.string().max(200)).max(6).optional(),
          menuIntro: z.string().max(300).optional(),
          closing: z.string().max(300).optional(),
          promoCaptions: z
            .array(z.object({ title: z.string().max(200), body: z.string().max(300) }))
            .max(6)
            .optional(),
        }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const draft = await contentRepo.getDraft(business.id, input.id);
      if (!draft) throw new TRPCError({ code: "NOT_FOUND", message: "Draft not found" });
      await contentRepo.updateDraft(business.id, input.id, {
        payload: { ...draft.payload, ...input.payload },
        status: "draft",
      });
      return { ok: true };
    }),

  approve: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const draft = await contentRepo.getDraft(business.id, input.id);
      if (!draft) throw new TRPCError({ code: "NOT_FOUND", message: "Draft not found" });
      await contentRepo.updateDraft(business.id, input.id, { status: "approved" });
      return { ok: true };
    }),

  unapprove: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      await contentRepo.updateDraft(business.id, input.id, { status: "draft" });
      return { ok: true };
    }),
});
