/**
 * Removes test artefacts created while validating the demo (e.g. "Curl Tester" leads and
 * their runs) and restores the seeded sample lead to its awaiting-approval state.
 * Run with: pnpm tsx scripts/reset-demo-data.ts
 */
import { and, eq, like } from "drizzle-orm";
import { getDb } from "../server/db";
import { businesses, leads, workflowRuns, workflows } from "../drizzle/schema";

async function main() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const [business] = await db.select().from(businesses).where(eq(businesses.slug, "kaffa-co")).limit(1);
  if (!business) throw new Error("Demo business missing");

  const testLeads = await db
    .select()
    .from(leads)
    .where(and(eq(leads.businessId, business.id), like(leads.name, "Curl%")));
  for (const lead of testLeads) {
    await db.delete(workflowRuns).where(and(eq(workflowRuns.businessId, business.id), eq(workflowRuns.leadId, lead.id)));
    await db.delete(leads).where(eq(leads.id, lead.id));
  }

  // Drop the high-id validation runs (dry tests fired by curl) but keep the seeded runs.
  const runs = await db.select().from(workflowRuns).where(eq(workflowRuns.businessId, business.id));
  for (const run of runs) {
    if (run.id >= 10) await db.delete(workflowRuns).where(eq(workflowRuns.id, run.id));
  }

  // Restore the sample lead and its paused run for the demo.
  const [sampleLead] = await db
    .select()
    .from(leads)
    .where(and(eq(leads.businessId, business.id), like(leads.name, "Ananya%")));
  if (sampleLead) {
    await db
      .update(leads)
      .set({ status: "awaiting_approval", reminderDueAt: null, reminderNote: null })
      .where(eq(leads.id, sampleLead.id));
    await db
      .update(workflowRuns)
      .set({ status: "awaiting_approval", finishedAt: null, result: null })
      .where(and(eq(workflowRuns.businessId, business.id), eq(workflowRuns.leadId, sampleLead.id)));

    // Rewind the step log so the paused run reads correctly: the approval step waits and
    // everything after it has not run yet.
    const sampleRuns = await db
      .select()
      .from(workflowRuns)
      .where(and(eq(workflowRuns.businessId, business.id), eq(workflowRuns.leadId, sampleLead.id)));
    for (const run of sampleRuns) {
      const approvalIndex = run.steps.findIndex(step => step.type === "approval");
      if (approvalIndex === -1) continue;
      const steps = run.steps.map((step, index) => {
        if (index < approvalIndex) return step;
        if (index === approvalIndex) {
          return {
            ...step,
            status: "waiting" as const,
            output: "Paused. The draft reply is waiting for your approval in Leads.",
            finishedAt: step.finishedAt,
          };
        }
        return {
          ...step,
          status: "skipped" as const,
          output: "Not run yet — waiting for approval.",
          durationMs: 0,
        };
      });
      await db.update(workflowRuns).set({ steps }).where(eq(workflowRuns.id, run.id));
    }
  }

  const [workflow] = await db
    .select()
    .from(workflows)
    .where(and(eq(workflows.businessId, business.id), eq(workflows.isDefault, true)));
  if (workflow && workflow.status !== "live") {
    await db.update(workflows).set({ status: "live" }).where(eq(workflows.id, workflow.id));
  }

  console.log(`Cleaned ${testLeads.length} test leads; sample lead restored.`);
  process.exit(0);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
