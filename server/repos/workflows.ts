import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "../db";
import {
  workflowRuns,
  workflows,
  type AutomationRequest,
  type RunStep,
  type Workflow,
  type WorkflowEdge,
  type WorkflowNode,
  type WorkflowRun,
} from "../../drizzle/schema";

async function db() {
  const instance = await getDb();
  if (!instance) throw new Error("Database is not available");
  return instance;
}

export async function listWorkflows(businessId: number): Promise<Workflow[]> {
  return (await db())
    .select()
    .from(workflows)
    .where(eq(workflows.businessId, businessId))
    .orderBy(desc(workflows.isDefault), desc(workflows.updatedAt));
}

export async function getWorkflow(businessId: number, id: number): Promise<Workflow | undefined> {
  const rows = await (await db())
    .select()
    .from(workflows)
    .where(and(eq(workflows.id, id), eq(workflows.businessId, businessId)))
    .limit(1);
  return rows[0];
}

/** Lead Rescue is the one workflow LocalLaunch can execute entirely in-app. */
export async function getLeadRescueWorkflow(businessId: number): Promise<Workflow | undefined> {
  const rows = await (await db())
    .select()
    .from(workflows)
    .where(and(eq(workflows.businessId, businessId), eq(workflows.isDefault, true)))
    .orderBy(desc(workflows.id))
    .limit(1);
  return rows[0];
}

export async function createWorkflow(params: {
  businessId: number;
  name: string;
  description: string;
  request: AutomationRequest;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  status?: Workflow["status"];
  isDefault?: boolean;
  aiSummary?: string | null;
  missingDetails?: string[] | null;
  followUpQuestion?: string | null;
  requirements?: string[] | null;
  frequencyPerMonth?: number;
  minutesPerTask?: number;
}): Promise<number> {
  const [result] = await (await db())
    .insert(workflows)
    .values({
      businessId: params.businessId,
      name: params.name,
      description: params.description,
      request: params.request,
      nodes: params.nodes,
      edges: params.edges,
      status: params.status ?? "draft",
      isDefault: params.isDefault ?? false,
      aiSummary: params.aiSummary ?? null,
      missingDetails: params.missingDetails ?? null,
      followUpQuestion: params.followUpQuestion ?? null,
      requirements: params.requirements ?? null,
      frequencyPerMonth: params.frequencyPerMonth ?? params.request.frequencyPerMonth ?? 0,
      minutesPerTask: params.minutesPerTask ?? params.request.minutesPerTask ?? 0,
    })
    .$returningId();
  return result.id;
}

export async function updateWorkflow(
  businessId: number,
  id: number,
  patch: Partial<typeof workflows.$inferInsert>,
) {
  await (await db())
    .update(workflows)
    .set(patch)
    .where(and(eq(workflows.id, id), eq(workflows.businessId, businessId)));
}

export async function deleteWorkflow(businessId: number, id: number) {
  const d = await db();
  await d.delete(workflowRuns).where(eq(workflowRuns.workflowId, id));
  await d.delete(workflows).where(and(eq(workflows.id, id), eq(workflows.businessId, businessId)));
}

export async function listRuns(workflowId: number, limit = 25): Promise<WorkflowRun[]> {
  return (await db())
    .select()
    .from(workflowRuns)
    .where(eq(workflowRuns.workflowId, workflowId))
    .orderBy(desc(workflowRuns.id))
    .limit(limit);
}

export async function listRunsForBusiness(businessId: number, limit = 20): Promise<WorkflowRun[]> {
  return (await db())
    .select()
    .from(workflowRuns)
    .where(eq(workflowRuns.businessId, businessId))
    .orderBy(desc(workflowRuns.id))
    .limit(limit);
}

export async function getRun(businessId: number, id: number): Promise<WorkflowRun | undefined> {
  const rows = await (await db())
    .select()
    .from(workflowRuns)
    .where(and(eq(workflowRuns.id, id), eq(workflowRuns.businessId, businessId)))
    .limit(1);
  return rows[0];
}

export async function findRunByDedupe(dedupeKey: string): Promise<WorkflowRun | undefined> {
  const rows = await (await db())
    .select()
    .from(workflowRuns)
    .where(eq(workflowRuns.dedupeKey, dedupeKey))
    .limit(1);
  return rows[0];
}

export async function createRun(params: {
  workflowId: number;
  businessId: number;
  leadId: number | null;
  trigger: "enquiry" | "test" | "manual";
  dedupeKey: string;
  status?: WorkflowRun["status"];
  steps?: RunStep[];
}): Promise<number> {
  const [result] = await (await db())
    .insert(workflowRuns)
    .values({
      workflowId: params.workflowId,
      businessId: params.businessId,
      leadId: params.leadId,
      trigger: params.trigger,
      dedupeKey: params.dedupeKey,
      status: params.status ?? "running",
      steps: params.steps ?? [],
    })
    .$returningId();
  return result.id;
}

export async function updateRun(
  id: number,
  patch: Partial<typeof workflowRuns.$inferInsert>,
) {
  await (await db()).update(workflowRuns).set(patch).where(eq(workflowRuns.id, id));
}

/** Most recent finished dry test for a workflow. */
export async function lastSuccessfulTest(workflowId: number): Promise<WorkflowRun | undefined> {
  const rows = await (await db())
    .select()
    .from(workflowRuns)
    .where(
      and(
        eq(workflowRuns.workflowId, workflowId),
        eq(workflowRuns.trigger, "test"),
        eq(workflowRuns.status, "success"),
      ),
    )
    .orderBy(desc(workflowRuns.id))
    .limit(1);
  return rows[0];
}

/** Runs waiting on the owner, newest first. */
export async function awaitingApprovalRuns(businessId: number): Promise<WorkflowRun[]> {
  return (await db())
    .select()
    .from(workflowRuns)
    .where(and(eq(workflowRuns.businessId, businessId), eq(workflowRuns.status, "awaiting_approval")))
    .orderBy(desc(workflowRuns.id));
}

export async function staleRunningRuns(businessId: number): Promise<WorkflowRun[]> {
  return (await db())
    .select()
    .from(workflowRuns)
    .where(and(eq(workflowRuns.businessId, businessId), eq(workflowRuns.status, "running"), isNull(workflowRuns.finishedAt)));
}
