import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { leadInputSchema } from "../../shared/domain";
import { draftLeadReply } from "../ai";
import { requireBusiness } from "./context";
import * as businessRepo from "../repos/business";
import * as leadsRepo from "../repos/leads";
import * as runsRepo from "../repos/workflows";
import * as workflowsRepo from "../repos/workflows";
import { approveRun, onNewEnquiry } from "../workflows/service";

export const leadsRouter = router({
  submit: publicProcedure
    .input(z.object({ slug: z.string().min(1).max(80), input: leadInputSchema }))
    .mutation(async ({ input }) => {
      const business = await businessRepo.getBusinessBySlug(input.slug);
      if (!business || business.status !== "published") {
        throw new TRPCError({ code: "NOT_FOUND", message: "This storefront is not published." });
      }
      const leadId = await leadsRepo.createLead({
        businessId: business.id,
        name: input.input.name,
        phone: input.input.phone || null,
        email: input.input.email || null,
        message: input.input.message,
        language: input.input.language,
      });
      const lead = await leadsRepo.getLead(business.id, leadId);
      if (!lead) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Enquiry could not be saved." });

      const [menu, connections] = await Promise.all([
        businessRepo.listMenu(business.id),
        businessRepo.listConnections(business.id),
      ]);
      try {
        const result = await onNewEnquiry({ business, menu, lead, connections });
        return {
          ok: true as const,
          leadId,
          workflowRan: result.ran,
          runStatus: result.ran && "run" in result ? result.run?.status ?? null : null,
        };
      } catch (error) {
        console.error("[leads] Lead Rescue failed to start", error);
        await leadsRepo.updateLead(business.id, leadId, {
          reminderNote: "Lead Rescue could not run — answer this enquiry by hand.",
          reminderDueAt: new Date(),
        });
        return { ok: true as const, leadId, workflowRan: false, runStatus: null };
      }
    }),

  list: protectedProcedure.query(async ({ ctx }) => {
    const business = await requireBusiness(ctx.user);
    const [leads, runs] = await Promise.all([
      leadsRepo.listLeads(business.id),
      runsRepo.listRunsForBusiness(business.id, 40),
    ]);
    return { leads, runs };
  }),

  get: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const lead = await leadsRepo.getLead(business.id, input.id);
      if (!lead) throw new TRPCError({ code: "NOT_FOUND", message: "Lead not found" });
      const runs = (await runsRepo.listRunsForBusiness(business.id, 50)).filter(r => r.leadId === lead.id);
      return { lead, runs };
    }),

  regenerateDraft: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const lead = await leadsRepo.getLead(business.id, input.id);
      if (!lead) throw new TRPCError({ code: "NOT_FOUND", message: "Lead not found" });
      const menu = await businessRepo.listMenu(business.id);
      const { reply, claims } = await draftLeadReply(
        { name: lead.name, message: lead.message, language: lead.language },
        business,
        menu,
      );
      await leadsRepo.updateLead(business.id, input.id, { draftReply: reply, status: "awaiting_approval" });
      return { reply, claims };
    }),

  updateDraft: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), reply: z.string().trim().min(1).max(3000) }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const lead = await leadsRepo.getLead(business.id, input.id);
      if (!lead) throw new TRPCError({ code: "NOT_FOUND", message: "Lead not found" });
      await leadsRepo.updateLead(business.id, input.id, { draftReply: input.reply });
      return { ok: true };
    }),

  approveReply: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const lead = await leadsRepo.getLead(business.id, input.id);
      if (!lead) throw new TRPCError({ code: "NOT_FOUND", message: "Lead not found" });
      const workflow = await workflowsRepo.getLeadRescueWorkflow(business.id);
      if (!workflow) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Lead Rescue is not set up." });

      const runs = (await runsRepo.listRunsForBusiness(business.id, 50)).filter(
        r => r.leadId === lead.id && r.status === "awaiting_approval",
      );
      const [menu, connections] = await Promise.all([
        businessRepo.listMenu(business.id),
        businessRepo.listConnections(business.id),
      ]);
      const results = [];
      for (const run of runs) {
        results.push(await approveRun({ business, menu, workflow, runId: run.id, connections }));
      }
      if (runs.length === 0) {
        await leadsRepo.updateLead(business.id, input.id, { status: "approved" });
      }
      return { approvedRuns: runs.length, results };
    }),

  close: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      await leadsRepo.updateLead(business.id, input.id, { status: "closed", reminderDueAt: null });
      return { ok: true };
    }),

  dismissReminder: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      await leadsRepo.updateLead(business.id, input.id, { reminderDueAt: null, reminderNote: null });
      return { ok: true };
    }),
});
