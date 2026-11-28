import { protectedProcedure, router } from "../_core/trpc";
import { estimateTimeSaved } from "../../shared/domain";
import * as businessRepo from "../repos/business";
import * as contentRepo from "../repos/content";
import * as leadsRepo from "../repos/leads";
import * as promoRepo from "../repos/promo";
import * as workflowsRepo from "../repos/workflows";
import { ensureLeadRescue, missingConnections } from "../workflows/service";

export const dashboardRouter = router({
  summary: protectedProcedure.query(async ({ ctx }) => {
    const business = await businessRepo.getBusinessByOwner(ctx.user.id);
    if (!business) {
      return { hasBusiness: false as const };
    }
    await ensureLeadRescue(business.id, business.type);
    const [leads, runs, workflows, connections, drafts, promos, menu, media] = await Promise.all([
      leadsRepo.listLeads(business.id),
      workflowsRepo.listRunsForBusiness(business.id, 30),
      workflowsRepo.listWorkflows(business.id),
      businessRepo.listConnections(business.id),
      contentRepo.listDrafts(business.id),
      promoRepo.listPromos(business.id),
      businessRepo.listMenu(business.id),
      businessRepo.listMedia(business.id),
    ]);

    const now = Date.now();
    const awaiting = runs.filter(r => r.status === "awaiting_approval");
    const reminders = leads.filter(l => l.reminderDueAt && l.reminderDueAt.getTime() <= now);
    const pendingContent = drafts.filter(d => d.status !== "approved");
    const approvedStorefront = drafts.some(d => d.kind === "storefront" && d.status === "approved");
    const approvedPhotos = media.filter(m => m.approved);
    const liveWorkflow = workflows.find(w => w.isDefault);
    const testPassed = liveWorkflow
      ? runs.some(r => r.workflowId === liveWorkflow.id && r.trigger === "test" && r.status === "success")
      : false;
    const hoursSaved = workflows.reduce(
      (sum, w) => sum + estimateTimeSaved(w.frequencyPerMonth, w.minutesPerTask).hoursPerMonth,
      0,
    );

    const steps: { key: string; label: string; done: boolean; href: string }[] = [
      { key: "profile", label: "Business profile and menu saved", done: menu.length > 0, href: "/app/setup" },
      { key: "copy", label: "Storefront copy approved", done: approvedStorefront, href: "/app/storefront" },
      { key: "photos", label: "At least one photo approved", done: approvedPhotos.length > 0, href: "/app/setup" },
      { key: "publish", label: "Storefront published", done: business.status === "published", href: "/app/storefront" },
      { key: "video", label: "Promo video rendered", done: promos.some(p => p.status === "ready"), href: "/app/promo" },
      { key: "test", label: "Lead Rescue dry test passed", done: testPassed, href: liveWorkflow ? `/app/automations/${liveWorkflow.id}` : "/app/automations" },
      { key: "live", label: "Lead Rescue live", done: liveWorkflow?.status === "live", href: liveWorkflow ? `/app/automations/${liveWorkflow.id}` : "/app/automations" },
    ];

    return {
      hasBusiness: true as const,
      business,
      counts: {
        leads: leads.length,
        newLeads: leads.filter(l => l.status === "new").length,
        awaiting: awaiting.length,
        reminders: reminders.length,
        pendingContent: pendingContent.length,
        workflows: workflows.length,
        approvedPhotos: approvedPhotos.length,
      },
      awaiting,
      reminders,
      recentRuns: runs.slice(0, 6),
      workflows: workflows.map(w => ({
        ...w,
        missing: missingConnections(w, connections),
        timeSaved: estimateTimeSaved(w.frequencyPerMonth, w.minutesPerTask),
      })),
      hoursSavedPerMonth: Math.round(hoursSaved * 10) / 10,
      connections,
      steps,
      promoReady: promos.some(p => p.status === "ready"),
    };
  }),
});
