import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "../db";
import { protectedProcedure, router } from "../_core/trpc";
import { businesses, leads, promoVideos, users, workflowRuns, workflows } from "../../drizzle/schema";
import { VERTICALS, verticalFor } from "../../shared/domain";

/** Platform admin surface: read-only oversight of every business on this LocalLaunch instance. */
const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Platform admin access is required." });
  }
  return next();
});

async function db() {
  const instance = await getDb();
  if (!instance) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database is not available." });
  return instance;
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

export const adminRouter = router({
  overview: adminProcedure.query(async () => {
    const database = await db();
    const [businessRows, userRows, leadRows, workflowRows, runRows, promoRows] = await Promise.all([
      database.select().from(businesses).orderBy(desc(businesses.createdAt)),
      database.select({ id: users.id, name: users.name, email: users.email, role: users.role, lastSignedIn: users.lastSignedIn }).from(users),
      database.select().from(leads).orderBy(desc(leads.createdAt)),
      database.select().from(workflows),
      database.select().from(workflowRuns).orderBy(desc(workflowRuns.startedAt)),
      database.select().from(promoVideos).orderBy(desc(promoVideos.createdAt)),
    ]);

    const now = Date.now();
    const recent = (date: Date | null) => Boolean(date && now - date.getTime() <= WEEK);

    const ownerName = new Map(userRows.map(u => [u.id, u.name ?? "Owner"]));
    const businessName = new Map(businessRows.map(b => [b.id, b.name]));
    const workflowName = new Map(workflowRows.map(w => [w.id, w.name]));

    const businessesView = businessRows.map(business => {
      const businessLeads = leadRows.filter(l => l.businessId === business.id);
      const businessWorkflows = workflowRows.filter(w => w.businessId === business.id);
      const businessPromos = promoRows.filter(p => p.businessId === business.id);
      const businessRuns = runRows.filter(r => r.businessId === business.id);
      return {
        id: business.id,
        name: business.name,
        slug: business.slug,
        type: business.type,
        typeLabel: verticalFor(business.type).label,
        status: business.status,
        ownerName: ownerName.get(business.ownerId) ?? "Owner",
        leads: businessLeads.length,
        leadsThisWeek: businessLeads.filter(l => recent(l.createdAt)).length,
        awaiting: businessLeads.filter(l => l.status === "awaiting_approval").length,
        workflows: businessWorkflows.length,
        liveWorkflows: businessWorkflows.filter(w => w.status === "live").length,
        promoStatus: (businessPromos.find(p => p.status === "ready")
          ? "ready"
          : (businessPromos[0]?.status ?? "none")) as string,
        lastRunAt: businessRuns[0]?.startedAt ?? null,
        isSample: business.isSample,
        createdAt: business.createdAt,
      };
    });

    const byVertical = Object.entries(VERTICALS).map(([key, vertical]) => ({
      type: key,
      label: vertical.label,
      count: businessRows.filter(b => b.type === key).length,
    }));

    return {
      totals: {
        businesses: businessRows.length,
        published: businessRows.filter(b => b.status === "published").length,
        owners: userRows.filter(u => u.role !== "admin").length,
        leads: leadRows.length,
        leadsThisWeek: leadRows.filter(l => recent(l.createdAt)).length,
        awaiting: leadRows.filter(l => l.status === "awaiting_approval").length,
        workflows: workflowRows.length,
        liveWorkflows: workflowRows.filter(w => w.status === "live").length,
        runs: runRows.length,
        failedRunsThisWeek: runRows.filter(r => r.status === "failed" && recent(r.startedAt)).length,
        promosReady: promoRows.filter(p => p.status === "ready").length,
      },
      byVertical,
      businesses: businessesView,
      recentLeads: leadRows.slice(0, 8).map(lead => ({
        id: lead.id,
        name: lead.name,
        category: lead.category,
        status: lead.status,
        language: lead.language,
        createdAt: lead.createdAt,
        businessName: businessName.get(lead.businessId) ?? "—",
      })),
      recentRuns: runRows.slice(0, 8).map(run => ({
        id: run.id,
        status: run.status,
        trigger: run.trigger,
        startedAt: run.startedAt,
        workflowName: workflowName.get(run.workflowId) ?? "Workflow",
        businessName: businessName.get(run.businessId) ?? "—",
      })),
    };
  }),

  people: adminProcedure.query(async () => {
    const database = await db();
    const [userRows, businessRows] = await Promise.all([
      database.select().from(users).orderBy(desc(users.lastSignedIn)),
      database.select().from(businesses),
    ]);
    return userRows.map(user => {
      const owned = businessRows.filter(b => b.ownerId === user.id);
      return {
        id: user.id,
        name: user.name ?? "Owner",
        email: user.email,
        role: user.role,
        lastSignedIn: user.lastSignedIn,
        business: owned[0] ? { name: owned[0].name, slug: owned[0].slug, type: owned[0].type } : null,
      };
    });
  }),
});
