import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { businessInputSchema, menuItemSchema, slugify } from "../../shared/domain";
import * as businessRepo from "../repos/business";
import * as contentRepo from "../repos/content";
import { ensureLeadRescue } from "../workflows/service";

const mediaSchema = z.object({
  id: z.number().int().optional(),
  storageKey: z.string().min(1).max(512),
  caption: z.string().max(200).optional().or(z.literal("")),
});

export const businessRouter = router({
  get: protectedProcedure.query(async ({ ctx }) => {
    const business = await businessRepo.getBusinessByOwner(ctx.user.id);
    if (!business) return null;
    const [menu, media, connections] = await Promise.all([
      businessRepo.listMenu(business.id),
      businessRepo.listMedia(business.id),
      businessRepo.listConnections(business.id),
    ]);
    return { business, menu, media, connections };
  }),

  saveSetup: protectedProcedure
    .input(
      z.object({
        profile: businessInputSchema,
        menu: z.array(menuItemSchema).max(60),
        photos: z.array(mediaSchema).max(8),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await businessRepo.getBusinessByOwner(ctx.user.id);
      const base = slugify(input.profile.name) || "cafe";
      let slug = existing?.slug ?? base;
      if (!existing) {
        let candidate = base;
        let suffix = 1;
        while (await businessRepo.slugExists(candidate)) {
          candidate = `${base}-${suffix}`;
          suffix += 1;
        }
        slug = candidate;
      }

      let businessId: number;
      if (existing) {
        businessId = existing.id;
        await businessRepo.updateBusiness(existing.id, {
          name: input.profile.name,
          type: input.profile.type,
          tagline: input.profile.tagline || null,
          description: input.profile.description,
          neighborhood: input.profile.neighborhood,
          address: input.profile.address || null,
          hours: input.profile.hours,
          phone: input.profile.phone,
          whatsapp: input.profile.whatsapp || input.profile.phone,
          language: input.profile.language,
        });
      } else {
        businessId = await businessRepo.createBusiness(ctx.user.id, input.profile, slug);
        await businessRepo.ensureConnections(businessId);
      }

      await businessRepo.replaceMenu(businessId, input.menu);

      // Keep the photos the owner submitted; newly added ones start unapproved.
      const current = await businessRepo.listMedia(businessId);
      const keepKeys = new Set(input.photos.map(p => p.storageKey));
      for (const asset of current) {
        if (!keepKeys.has(asset.storageKey)) await businessRepo.removeMedia(businessId, asset.id);
      }
      for (let i = 0; i < input.photos.length; i += 1) {
        const photo = input.photos[i];
        const match = current.find(m => m.storageKey === photo.storageKey);
        if (match) {
          await businessRepo.updateMedia(businessId, match.id, { caption: photo.caption || null, position: i });
        } else {
          await businessRepo.addMedia(businessId, photo.storageKey, photo.caption || null, i);
        }
      }

      const workflow = await ensureLeadRescue(businessId, input.profile.type);
      return { businessId, slug, workflowId: workflow.id };
    }),

  setLanguage: protectedProcedure
    .input(z.object({ language: z.enum(["en", "kn"]) }))
    .mutation(async ({ ctx, input }) => {
      const business = await businessRepo.getBusinessByOwner(ctx.user.id);
      if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Set up your business first." });
      await businessRepo.updateBusiness(business.id, { language: input.language });
      return { ok: true };
    }),

  publish: protectedProcedure.mutation(async ({ ctx }) => {
    const business = await businessRepo.getBusinessByOwner(ctx.user.id);
    if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Set up your business first." });

    const [menu, approvedMedia, storefrontDrafts, connections] = await Promise.all([
      businessRepo.listMenu(business.id),
      businessRepo.listApprovedMedia(business.id),
      contentRepo.listDrafts(business.id),
      businessRepo.listConnections(business.id),
    ]);
    const problems: string[] = [];
    if (menu.length === 0) problems.push("Add at least one menu item with a price.");
    if (approvedMedia.length === 0) problems.push("Approve at least one photo.");
    const approvedCopy = storefrontDrafts.some(d => d.kind === "storefront" && d.status === "approved");
    if (!approvedCopy) problems.push("Approve your storefront copy first.");
    if (problems.length > 0) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: problems.join(" ") });
    }
    await businessRepo.updateBusiness(business.id, { status: "published", publishedAt: new Date() });
    void connections;
    return { ok: true, slug: business.slug };
  }),

  unpublish: protectedProcedure.mutation(async ({ ctx }) => {
    const business = await businessRepo.getBusinessByOwner(ctx.user.id);
    if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Set up your business first." });
    await businessRepo.updateBusiness(business.id, { status: "draft" });
    return { ok: true };
  }),
});

export const mediaRouter = router({
  add: protectedProcedure
    .input(z.object({ storageKey: z.string().min(1).max(512), caption: z.string().max(200).optional() }))
    .mutation(async ({ ctx, input }) => {
      const business = await businessRepo.getBusinessByOwner(ctx.user.id);
      if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Set up your business first." });
      const existing = await businessRepo.listMedia(business.id);
      if (existing.length >= 8) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "You can keep up to 8 photos. Remove one first." });
      }
      const id = await businessRepo.addMedia(business.id, input.storageKey, input.caption ?? null, existing.length);
      return { id };
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        caption: z.string().max(200).optional(),
        approved: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const business = await businessRepo.getBusinessByOwner(ctx.user.id);
      if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Set up your business first." });
      await businessRepo.updateMedia(business.id, input.id, {
        ...(input.caption !== undefined ? { caption: input.caption } : {}),
        ...(input.approved !== undefined ? { approved: input.approved } : {}),
      });
      return { ok: true };
    }),

  setHero: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await businessRepo.getBusinessByOwner(ctx.user.id);
      if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Set up your business first." });
      await businessRepo.setHeroPhoto(business.id, input.id);
      return { ok: true };
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await businessRepo.getBusinessByOwner(ctx.user.id);
      if (!business) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Set up your business first." });
      await businessRepo.removeMedia(business.id, input.id);
      return { ok: true };
    }),
});

/** Public storefront payload: approved data only. */
export const storefrontRouter = router({
  get: publicProcedure.input(z.object({ slug: z.string().min(1).max(80) })).query(async ({ input }) => {
    const business = await businessRepo.getBusinessBySlug(input.slug);
    if (!business || business.status !== "published") return null;
    const [menu, media, drafts] = await Promise.all([
      businessRepo.listMenu(business.id),
      businessRepo.listApprovedMedia(business.id),
      contentRepo.listDrafts(business.id),
    ]);
    const approved = (language: "en" | "kn") =>
      drafts.find(d => d.kind === "storefront" && d.language === language && d.status === "approved")?.payload ?? null;
    return {
      business: {
        name: business.name,
        type: business.type,
        tagline: business.tagline,
        description: business.description,
        neighborhood: business.neighborhood,
        address: business.address,
        hours: business.hours,
        phone: business.phone,
        whatsapp: business.whatsapp,
        language: business.language,
        slug: business.slug,
        isSample: business.isSample,
      },
      menu: menu.map(m => ({
        id: m.id,
        name: m.name,
        nameKn: m.nameKn,
        description: m.description,
        price: m.price,
        category: m.category,
        isHighlight: m.isHighlight,
      })),
      media: media.map(m => ({
        id: m.id,
        url: `/manus-storage/${m.storageKey}`,
        caption: m.caption,
        isHero: m.isHero,
      })),
      content: { en: approved("en"), kn: approved("kn") },
    };
  }),
});
