import type {
  AutomationRequest,
  Business,
  Connection,
  Lead,
  MenuItem,
  Workflow,
  WorkflowEdge,
  WorkflowNode,
} from "../../drizzle/schema";
import { CONNECTOR_LABELS, verticalFor } from "../../shared/domain";
import * as leadsRepo from "../repos/leads";
import * as runsRepo from "../repos/workflows";
import * as workflowsRepo from "../repos/workflows";
import { advanceRun, leadToEngineLead, type EngineLead } from "./engine";

export const LEAD_RESCUE_REQUEST: AutomationRequest = {
  repetitiveTask:
    "Answer enquiries that arrive through the storefront form, work out what the customer wants, and write a reply that matches our menu and hours.",
  startEvent: "A customer submits the enquiry form on our public storefront.",
  currentSteps:
    "Open WhatsApp, read the message, check the menu sheet for prices, type a reply, and note it in a notebook so we do not answer twice.",
  tools: "WhatsApp and a paper notebook.",
  approvals: "Every customer-facing reply should be read by the owner before it is sent.",
  onFailure: "Notify the owner in the dashboard so the enquiry can be answered by hand.",
  frequencyPerMonth: 90,
  minutesPerTask: 6,
};

export function leadRescueGraph(businessType: string = "cafe"): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } {
  const categories = verticalFor(businessType).categories;
  const nodes: WorkflowNode[] = [
    {
      id: "n1",
      type: "trigger",
      position: { x: 60, y: 0 },
      data: {
        type: "trigger",
        label: "New storefront enquiry",
        description: "Fires when a customer submits the enquiry form on the public storefront.",
        params: { event: "Form submission" },
      },
    },
    {
      id: "n2",
      type: "ai",
      position: { x: 60, y: 170 },
      data: {
        type: "ai",
        label: "Categorise the enquiry",
        description: `Sorts the message into ${categories.slice(0, 3).join(", ").toLowerCase()} or general enquiry.`,
        params: { task: "categorize" },
      },
    },
    {
      id: "n3",
      type: "ai",
      position: { x: 60, y: 340 },
      data: {
        type: "ai",
        label: "Draft a reply",
        description: "Writes a reply using only the owner-approved profile and your listed prices.",
        params: { task: "draft_reply" },
      },
    },
    {
      id: "n4",
      type: "approval",
      position: { x: 60, y: 510 },
      data: {
        type: "approval",
        label: "Owner approves the reply",
        description: "The run pauses here until the owner approves the draft in the lead inbox.",
        params: { approver: "Owner" },
      },
    },
    {
      id: "n5",
      type: "action",
      position: { x: 60, y: 680 },
      data: {
        type: "action",
        label: "Hand reply to owner",
        description: "Prepares the approved reply to copy into WhatsApp. No message is sent automatically.",
        params: { action: "copy_reply" },
        connector: "in_app",
      },
    },
    {
      id: "n6",
      type: "action",
      position: { x: 60, y: 850 },
      data: {
        type: "action",
        label: "Update the lead",
        description: "Marks the lead approved and schedules a follow-up reminder in the dashboard.",
        params: { action: "update_lead" },
        connector: "in_app",
      },
    },
    {
      id: "n7",
      type: "failure",
      position: { x: 470, y: 340 },
      data: {
        type: "failure",
        label: "Notify the owner",
        description: "Records a dashboard alert and hands the enquiry back for a manual reply.",
        params: { action: "notify_owner" },
      },
    },
  ];

  const edges: WorkflowEdge[] = [
    { id: "e1", source: "n1", target: "n2", kind: "default" },
    { id: "e2", source: "n2", target: "n3", kind: "default" },
    { id: "e3", source: "n3", target: "n4", kind: "default" },
    { id: "e4", source: "n4", target: "n5", kind: "default" },
    { id: "e5", source: "n5", target: "n6", kind: "default" },
    { id: "e6", source: "n2", target: "n7", label: "on failure", kind: "failure" },
    { id: "e7", source: "n5", target: "n7", label: "on failure", kind: "failure" },
  ];
  return { nodes, edges };
}

export function requiredConnectors(workflow: Pick<Workflow, "nodes">): string[] {
  const nodes = workflow.nodes as WorkflowNode[];
  const set = new Set<string>();
  for (const node of nodes) {
    if (node.type === "action" && node.data.connector && node.data.connector !== "in_app") {
      set.add(node.data.connector);
    }
  }
  return Array.from(set);
}

export function missingConnections(workflow: Pick<Workflow, "nodes">, connections: Connection[]): string[] {
  return requiredConnectors(workflow).filter(provider => {
    const connection = connections.find(c => c.provider === provider);
    return !connection || connection.status !== "connected";
  });
}

export function connectionSetupGuide(provider: string, business: Business) {
  const labels = CONNECTOR_LABELS;
  const steps: Record<string, string[]> = {
    email: [
      "Create an app password for the inbox that should send replies.",
      "Add it as a project secret named CAFE_EMAIL_APP_PASSWORD (server-side only).",
      "In LocalLaunch Settings → Connections, press Connect next to Email and confirm the sending address.",
    ],
    whatsapp: [
      "Create a WhatsApp Business Platform app in Meta for Developers.",
      "Add WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID as project secrets.",
      "In LocalLaunch Settings → Connections, press Connect next to WhatsApp Business.",
    ],
    sheets: [
      "Create a Google Cloud service account with Sheets API access.",
      "Share the target sheet with the service account email.",
      "Add GOOGLE_SERVICE_ACCOUNT_JSON as a project secret, then press Connect next to Google Sheets.",
    ],
  };
  return {
    provider,
    label: labels[provider] ?? provider,
    steps: steps[provider] ?? ["Add the connector credentials as project secrets, then connect it here."],
    note: `Until ${labels[provider] ?? provider} is connected, LocalLaunch records this step as needs_connection and never reports a message as sent.`,
  };
}

export async function ensureLeadRescue(businessId: number, businessType: string = "cafe"): Promise<Workflow> {
  const existing = await workflowsRepo.getLeadRescueWorkflow(businessId);
  if (existing) return existing;
  const graph = leadRescueGraph(businessType);
  const id = await workflowsRepo.createWorkflow({
    businessId,
    name: "Lead Rescue",
    description: "Categorises every storefront enquiry, drafts a reply from your approved profile, and waits for your approval.",
    request: LEAD_RESCUE_REQUEST,
    nodes: graph.nodes,
    edges: graph.edges,
    status: "draft",
    isDefault: true,
    frequencyPerMonth: LEAD_RESCUE_REQUEST.frequencyPerMonth,
    minutesPerTask: LEAD_RESCUE_REQUEST.minutesPerTask,
  });
  const created = await workflowsRepo.getWorkflow(businessId, id);
  if (!created) throw new Error("Failed to create the Lead Rescue workflow");
  return created;
}

/** Status the workflow should hold right now, given its connections and tests. */
export async function reconcileStatus(workflow: Workflow, connections: Connection[]): Promise<Workflow["status"]> {
  if (workflow.status === "paused") return "paused";
  const missing = missingConnections(workflow, connections);
  if (missing.length > 0) return "needs_connection";
  const test = await runsRepo.lastSuccessfulTest(workflow.id);
  if (!test) return "draft";
  return "live";
}

export async function startRun(params: {
  workflow: Workflow;
  business: Business;
  menu: MenuItem[];
  lead: EngineLead;
  trigger: "enquiry" | "test" | "manual";
  connections: Connection[];
  dedupeKey?: string;
}) {
  const { workflow, lead, trigger } = params;
  const dedupeKey = params.dedupeKey ?? `wf${workflow.id}:lead${lead.id ?? "test"}:${trigger}`;
  if (trigger === "enquiry") {
    const existing = await runsRepo.findRunByDedupe(dedupeKey);
    if (existing) {
      return { run: existing, duplicate: true };
    }
  }
  const runId = await runsRepo.createRun({
    workflowId: workflow.id,
    businessId: workflow.businessId,
    leadId: lead.id,
    trigger,
    dedupeKey,
    status: "running",
  });
  const run = await runsRepo.getRun(workflow.businessId, runId);
  if (!run) throw new Error("Run could not be created");
  const advanced = await advanceRun(run, {
    workflow,
    business: params.business,
    menu: params.menu,
    lead,
    mode: trigger === "test" ? "test" : "live",
    connections: params.connections,
  });
  if (trigger === "test" && advanced.status === "success") {
    await workflowsRepo.updateWorkflow(workflow.businessId, workflow.id, {
      lastTestedAt: new Date(),
      status: (await reconcileStatus({ ...workflow, status: "draft" }, params.connections)) === "live" ? "live" : workflow.status,
    });
  }
  await workflowsRepo.updateWorkflow(workflow.businessId, workflow.id, { lastRunAt: new Date() });
  return { run: advanced, duplicate: false };
}

/** Called after a storefront enquiry is saved, only when the workflow is live. */
export async function onNewEnquiry(params: {
  business: Business;
  menu: MenuItem[];
  lead: Lead;
  connections: Connection[];
}) {
  const workflow = await workflowsRepo.getLeadRescueWorkflow(params.business.id);
  if (!workflow || workflow.status !== "live") {
    return { ran: false as const, workflow: workflow ?? null };
  }
  const result = await startRun({
    workflow,
    business: params.business,
    menu: params.menu,
    lead: leadToEngineLead(params.lead),
    trigger: "enquiry",
    connections: params.connections,
    dedupeKey: `wf${workflow.id}:lead${params.lead.id}:enquiry`,
  });
  return { ran: true as const, workflow, ...result };
}

export async function approveRun(params: {
  business: Business;
  menu: MenuItem[];
  workflow: Workflow;
  runId: number;
  connections: Connection[];
}) {
  const run = await runsRepo.getRun(params.business.id, params.runId);
  if (!run) throw new Error("Run not found");
  if (run.status !== "awaiting_approval") throw new Error("This run is not waiting for approval");
  const lead = run.leadId ? await leadsRepo.getLead(params.business.id, run.leadId) : undefined;
  const engineLead: EngineLead = lead
    ? leadToEngineLead(lead)
    : { id: null, name: "Sample customer", phone: null, email: null, message: "Sample enquiry", language: "en" };
  return advanceRun(run, {
    workflow: params.workflow,
    business: params.business,
    menu: params.menu,
    lead: engineLead,
    mode: "live",
    connections: params.connections,
  });
}
