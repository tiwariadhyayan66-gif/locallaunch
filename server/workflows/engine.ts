import { invokeLLM } from "../_core/llm";
import type {
  Business,
  Connection,
  Lead,
  MenuItem,
  RunStep,
  Workflow,
  WorkflowEdge,
  WorkflowNode,
  WorkflowRun,
} from "../../drizzle/schema";
import { categorizeLead, draftLeadReply } from "../ai";
import * as leadsRepo from "../repos/leads";
import * as runsRepo from "../repos/workflows";

export type EngineLead = {
  id: number | null;
  name: string;
  phone: string | null;
  email: string | null;
  message: string;
  language: "en" | "kn";
};

export type EngineInput = {
  workflow: Workflow;
  business: Business;
  menu: MenuItem[];
  lead: EngineLead;
  mode: "test" | "live";
  connections: Connection[];
};

const now = () => new Date();
const iso = (d: Date) => d.toISOString();

function outgoing(nodes: WorkflowNode[], edges: WorkflowEdge[], node: WorkflowNode, kind: "default" | "failure" = "default") {
  const candidates = edges.filter(e => e.source === node.id);
  const match = candidates.find(e => (e.kind ?? "default") === kind);
  if (match) return match;
  if (kind === "failure") return undefined;
  return candidates.find(e => !(e.kind === "failure"));
}

function findStart(nodes: WorkflowNode[], edges: WorkflowEdge[]) {
  const targets = new Set(edges.map(e => e.target));
  return (
    nodes.find(n => n.type === "trigger" && !targets.has(n.id)) ??
    nodes.find(n => n.type === "trigger") ??
    nodes[0]
  );
}

function connectorState(input: EngineInput, connector?: string) {
  if (!connector || connector === "in_app") return { ok: true, label: "Inside LocalLaunch" };
  const connection = input.connections.find(c => c.provider === connector);
  const labels: Record<string, string> = { email: "Email", whatsapp: "WhatsApp Business", sheets: "Google Sheets" };
  if (!connection || connection.status !== "connected") {
    return {
      ok: false,
      label: labels[connector] ?? connector,
      reason: `${labels[connector] ?? connector} is not connected for this business, so this action cannot run for real.`,
    };
  }
  return { ok: true, label: labels[connector] ?? connector };
}

type StepOutcome = {
  status: RunStep["status"];
  output: string;
  note?: string;
  action: "continue" | "stop" | "suspend" | "fail";
};

async function executeNode(
  node: WorkflowNode,
  input: EngineInput,
  ctx: { lead: EngineLead; category?: string; reply?: string },
): Promise<StepOutcome> {
  const params = node.data.params ?? {};

  switch (node.type) {
    case "trigger": {
      const event = params.event ?? "Form submission";
      return {
        status: "success",
        output:
          input.mode === "test"
            ? `Dry test event: ${event}. No customer data is created or sent.`
            : `${event} received from ${ctx.lead.name}.`,
        action: "continue",
      };
    }

    case "condition": {
      const field = (params.field ?? "").trim();
      const operator = params.operator ?? "always";
      const value = (params.value ?? "").toLowerCase();
      const actual = String(
        field === "category" ? ctx.category ?? "" : field === "language" ? ctx.lead.language : field === "phone" ? ctx.lead.phone ?? "" : "",
      ).toLowerCase();
      if (operator === "always" || !field) {
        return { status: "success", output: "No filter set — every enquiry continues.", action: "continue" };
      }
      const pass =
        operator === "equals" ? actual === value : operator === "not_equals" ? actual !== value : actual.includes(value);
      return {
        status: "success",
        output: `${field} "${actual || "empty"}" ${operator.replace("_", " ")} "${value}" → ${pass ? "matched" : "did not match"}`,
        action: pass ? "continue" : "stop",
        note: pass ? undefined : "Enquiry did not match the filter, so the workflow stopped here.",
      };
    }

    case "ai": {
      const task = params.task ?? "generate";
      if (task === "categorize") {
        const result = await categorizeLead(ctx.lead.message, input.business);
        ctx.category = result.category;
        if (ctx.lead.id) {
          await leadsRepo.updateLead(input.business.id, ctx.lead.id, {
            category: result.category,
            categoryReason: result.reason,
          });
        }
        return {
          status: "success",
          output: `${result.category} — ${result.reason}`,
          note: ctx.lead.id ? "Category saved to the lead." : "Dry test — nothing saved to a real lead.",
          action: "continue",
        };
      }
      if (task === "draft_reply") {
        const result = await draftLeadReply(
          { name: ctx.lead.name, message: ctx.lead.message, language: ctx.lead.language },
          input.business,
          input.menu,
        );
        ctx.reply = result.reply;
        if (ctx.lead.id) {
          await leadsRepo.updateLead(input.business.id, ctx.lead.id, {
            draftReply: result.reply,
            status: "awaiting_approval",
          });
        }
        return {
          status: "success",
          output: result.reply,
          note: result.claims.length > 0 ? `Owner should confirm: ${result.claims.join("; ")}` : "Written only from the approved profile.",
          action: "continue",
        };
      }
      const prompt = params.description || params.prompt || node.data.description || "Summarise the enquiry.";
      const result = await invokeLLM({
        model: "gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are an assistant inside a café automation. Be brief and factual." },
          { role: "user", content: `${prompt}\n\nEnquiry from ${ctx.lead.name}: ${ctx.lead.message}` },
        ],
        maxTokens: 250,
      });
      const text = typeof result.choices?.[0]?.message?.content === "string" ? result.choices[0].message.content : "";
      return {
        status: "success",
        output: text.trim() || "No text returned by the AI.",
        note: input.mode === "test" ? "Dry test output — nothing was sent." : undefined,
        action: "continue",
      };
    }

    case "approval": {
      if (input.mode === "test") {
        return {
          status: "skipped",
          output: "Auto-approved because this is a dry test.",
          action: "continue",
        };
      }
      return {
        status: "waiting",
        output: "Paused — waiting for the owner to approve the draft reply.",
        action: "suspend",
      };
    }

    case "action": {
      const action = params.action ?? "update_lead";
      const connector = connectorState(input, node.data.connector);
      if (!connector.ok) {
        return {
          status: "needs_connection",
          output: connector.reason ?? "Connector missing.",
          note: "Connect the app in Settings, then run the test again.",
          action: "fail",
        };
      }

      if (input.mode === "test" && action !== "update_lead" && action !== "save_lead") {
        return {
          status: "skipped",
          output: `Dry test: would run "${node.data.label}" via ${connector.label}. Nothing was sent.`,
          action: "continue",
        };
      }

      switch (action) {
        case "update_lead": {
          if (ctx.lead.id) {
            await leadsRepo.updateLead(input.business.id, ctx.lead.id, {
              status: ctx.reply ? "approved" : "closed",
              reminderDueAt: ctx.reply ? new Date(Date.now() + 1000 * 60 * 60 * 24) : null,
              reminderNote: ctx.reply ? "Follow up if the customer has not replied" : null,
            });
            return {
              status: "success",
              output: "Lead marked approved. A follow-up reminder is due in 24 hours.",
              action: "continue",
            };
          }
          return { status: "skipped", output: "Dry test — no lead to update.", action: "continue" };
        }
        case "copy_reply":
          return {
            status: "success",
            output: ctx.reply ? "Reply prepared and ready to copy from the lead inbox." : "No reply drafted.",
            note: "No WhatsApp or email connector is configured, so LocalLaunch does not claim to have sent anything.",
            action: "continue",
          };
        case "notify_owner":
          return { status: "success", output: "Owner notification recorded in the dashboard.", action: "continue" };
        default:
          return {
            status: "success",
            output: `In-app step "${node.data.label}" completed.`,
            action: "continue",
          };
      }
    }

    case "failure": {
      return {
        status: "success",
        output: `Failure path: ${node.data.description || "Owner notified in the dashboard."}`,
        note: "No external notification was sent; this is recorded in the run log.",
        action: "continue",
      };
    }

    default:
      return { status: "skipped", output: "Unknown node type skipped.", action: "continue" };
  }
}

async function persist(runId: number, steps: RunStep[], status?: WorkflowRun["status"], result?: string) {
  await runsRepo.updateRun(runId, {
    steps,
    ...(status ? { status } : {}),
    ...(result !== undefined ? { result } : {}),
    ...(status && status !== "running" && status !== "awaiting_approval" ? { finishedAt: new Date() } : {}),
  });
}

/**
 * Execute a run from the beginning or resume after an approval. Steps already
 * recorded (success/skipped/failed/needs_connection) are not re-executed, so a
 * resumed run never re-processes an enquiry.
 */
export async function advanceRun(run: WorkflowRun, input: EngineInput): Promise<WorkflowRun> {
  const steps: RunStep[] = [...((run.steps as RunStep[]) ?? [])];
  const { nodes, edges } = { nodes: input.workflow.nodes as WorkflowNode[], edges: input.workflow.edges as WorkflowEdge[] };
  const ctx: { lead: EngineLead; category?: string; reply?: string } = {
    lead: input.lead,
    category: run.steps?.find(s => s.label.toLowerCase().includes("categor"))?.output?.split(" — ")[0],
    reply: run.steps?.find(s => s.label.toLowerCase().includes("draft"))?.output ?? undefined,
  };

  // Resume: the waiting approval step becomes an explicit owner approval.
  const waiting = steps.find(s => s.status === "waiting");
  let pointer: WorkflowNode | undefined;
  if (waiting) {
    waiting.status = "success";
    waiting.output = "Approved by the owner.";
    waiting.finishedAt = iso(now());
    const approvalNode = nodes.find(n => n.id === waiting.nodeId);
    pointer = approvalNode ? (() => {
      const edge = outgoing(nodes, edges, approvalNode);
      return edge ? nodes.find(n => n.id === edge.target) : undefined;
    })() : undefined;
  } else {
    pointer = findStart(nodes, edges);
  }

  const completed = new Set(steps.filter(s => s.status !== "waiting").map(s => s.nodeId));
  let finalStatus: WorkflowRun["status"] = "success";
  let finalResult = "";

  while (pointer) {
    const node = pointer;
    if (completed.has(node.id)) {
      // Guard against loops on resume.
      finalResult = finalResult || "Workflow finished.";
      break;
    }
    const started = now();
    let outcome: StepOutcome;
    try {
      outcome = await executeNode(node, input, ctx);
    } catch (error) {
      outcome = {
        status: "failed",
        output: error instanceof Error ? error.message : "Unknown error",
        action: "fail",
      };
    }
    const finished = now();
    const step: RunStep = {
      nodeId: node.id,
      label: node.data.label,
      type: node.type,
      status: outcome.status,
      input: node.data.description || node.data.label,
      output: outcome.output,
      startedAt: iso(started),
      finishedAt: iso(finished),
      durationMs: finished.getTime() - started.getTime(),
      note: outcome.note,
    };
    steps.push(step);
    completed.add(node.id);
    await persist(run.id, steps, "running");

    if (outcome.action === "suspend") {
      await persist(run.id, steps, "awaiting_approval", "Waiting for the owner to approve the draft reply.");
      return (await runsRepo.getRun(input.workflow.businessId, run.id)) ?? run;
    }
    if (outcome.action === "fail") {
      finalStatus = outcome.status === "needs_connection" ? "needs_connection" : "failed";
      finalResult = outcome.output;
      const failureEdge = outgoing(nodes, edges, node, "failure");
      const failureNode = failureEdge ? nodes.find(n => n.id === failureEdge.target) : undefined;
      if (failureNode && failureNode.id !== node.id) {
        const fStart = now();
        const fOutcome = await executeNode(failureNode, input, ctx);
        const fEnd = now();
        steps.push({
          nodeId: failureNode.id,
          label: failureNode.data.label,
          type: "failure",
          status: fOutcome.status,
          input: failureNode.data.description || failureNode.data.label,
          output: fOutcome.output,
          startedAt: iso(fStart),
          finishedAt: iso(fEnd),
          durationMs: fEnd.getTime() - fStart.getTime(),
          note: fOutcome.note,
        });
      }
      break;
    }
    if (outcome.action === "stop") {
      finalStatus = "success";
      finalResult = outcome.note ?? "Workflow stopped at the condition.";
      break;
    }

    const edge = outgoing(nodes, edges, node);
    pointer = edge ? nodes.find(n => n.id === edge.target) : undefined;
    if (!pointer) {
      finalResult =
        finalResult ||
        (input.mode === "test"
          ? "Dry test finished. Nothing was sent to the customer."
          : ctx.reply
            ? "Reply drafted and ready to copy from the lead inbox."
            : "Workflow finished.");
    }
  }

  await persist(run.id, steps, finalStatus, finalResult);
  if (input.lead.id) {
    const current = await leadsRepo.getLead(input.business.id, input.lead.id);
    if (current && finalStatus === "failed" && current.status !== "closed") {
      await leadsRepo.updateLead(input.business.id, input.lead.id, {
        reminderNote: "Lead Rescue failed for this enquiry — review it manually.",
        reminderDueAt: new Date(),
      });
    }
  }
  return (await runsRepo.getRun(input.workflow.businessId, run.id)) ?? run;
}

export function leadToEngineLead(lead: Lead): EngineLead {
  return {
    id: lead.id,
    name: lead.name,
    phone: lead.phone,
    email: lead.email,
    message: lead.message,
    language: lead.language,
  };
}
