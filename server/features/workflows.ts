import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { AIError, generateWorkflowGraph, summarizeAutomationRequest } from "../ai";
import { automationRequestSchema, estimateTimeSaved, NODE_META } from "../../shared/domain";
import type { AutomationRequest, WorkflowEdge, WorkflowNode } from "../../drizzle/schema";
import { requireBusiness } from "./context";
import * as businessRepo from "../repos/business";
import * as leadsRepo from "../repos/leads";
import * as runsRepo from "../repos/workflows";
import * as workflowsRepo from "../repos/workflows";
import {
  approveRun,
  connectionSetupGuide,
  ensureLeadRescue,
  missingConnections,
  reconcileStatus,
  startRun,
} from "../workflows/service";

const nodeSchema = z.object({
  id: z.string().min(1).max(60),
  type: z.enum(["trigger", "condition", "ai", "action", "approval", "failure"]),
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({
    type: z.enum(["trigger", "condition", "ai", "action", "approval", "failure"]),
    label: z.string().min(1).max(120),
    description: z.string().max(600).optional(),
    params: z.record(z.string(), z.string()).default({}),
    connector: z.enum(["in_app", "email", "whatsapp", "sheets"]).optional(),
  }),
});

const edgeSchema = z.object({
  id: z.string().min(1).max(60),
  source: z.string().min(1).max(60),
  target: z.string().min(1).max(60),
  label: z.string().max(60).optional(),
  kind: z.enum(["default", "failure", "success", "no"]).optional(),
});

const SAMPLE_ENQUIRY = {
  name: "Sample customer (dry test)",
  message:
    "Hi! Do you have filter coffee and a masala dosa on a Saturday morning around 9? Also, what does a cappuccino cost?",
  language: "en" as const,
};

export const workflowsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const business = await requireBusiness(ctx.user);
    await ensureLeadRescue(business.id, business.type);
    const [list, connections, runs] = await Promise.all([
      workflowsRepo.listWorkflows(business.id),
      businessRepo.listConnections(business.id),
      runsRepo.listRunsForBusiness(business.id, 30),
    ]);
    return list.map(workflow => {
      const workflowRuns = runs.filter(r => r.workflowId === workflow.id);
      return {
        workflow,
        lastRun: workflowRuns[0] ?? null,
        testPassed: workflowRuns.some(r => r.trigger === "test" && r.status === "success"),
        awaiting: workflowRuns.some(r => r.status === "awaiting_approval"),
        missing: missingConnections(workflow, connections),
        timeSaved: estimateTimeSaved(workflow.frequencyPerMonth, workflow.minutesPerTask),
      };
    });
  }),

  get: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const workflow = await workflowsRepo.getWorkflow(business.id, input.id);
      if (!workflow) throw new TRPCError({ code: "NOT_FOUND", message: "Workflow not found" });
      const [runs, connections] = await Promise.all([
        runsRepo.listRuns(workflow.id, 30),
        businessRepo.listConnections(business.id),
      ]);
      const missing = missingConnections(workflow, connections);
      return {
        workflow,
        runs,
        connections,
        missing,
        guides: missing.map(provider => connectionSetupGuide(provider, business)),
        testPassed: (await runsRepo.lastSuccessfulTest(workflow.id)) !== undefined,
        timeSaved: estimateTimeSaved(workflow.frequencyPerMonth, workflow.minutesPerTask),
      };
    }),

  design: protectedProcedure.input(automationRequestSchema).mutation(async ({ ctx, input }) => {
    const business = await requireBusiness(ctx.user);
    try {
      const summary = await summarizeAutomationRequest(input);
      const graph = await generateWorkflowGraph(input, summary.summary);
      const connections = await businessRepo.listConnections(business.id);
      const missing = missingConnections({ nodes: graph.nodes }, connections);
      const id = await workflowsRepo.createWorkflow({
        businessId: business.id,
        name: graph.name || "New automation",
        description: graph.description,
        request: input,
        nodes: graph.nodes,
        edges: graph.edges,
        status: missing.length > 0 ? "needs_connection" : "draft",
        aiSummary: summary.summary,
        missingDetails: summary.missingDetails,
        followUpQuestion: summary.followUpQuestion,
        requirements: summary.requirements,
        frequencyPerMonth: input.frequencyPerMonth,
        minutesPerTask: input.minutesPerTask,
      });
      return { id, summary, missing };
    } catch (error) {
      if (error instanceof AIError) throw new TRPCError({ code: "BAD_GATEWAY", message: error.message });
      throw error;
    }
  }),

  refine: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), answer: z.string().trim().min(3).max(1500) }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const workflow = await workflowsRepo.getWorkflow(business.id, input.id);
      if (!workflow) throw new TRPCError({ code: "NOT_FOUND", message: "Workflow not found" });
      const request: AutomationRequest = {
        ...workflow.request,
        followUpAnswer: input.answer,
        currentSteps: `${workflow.request.currentSteps}\nAdditional detail: ${input.answer}`,
      };
      const summary = await summarizeAutomationRequest(request);
      const graph = await generateWorkflowGraph(request, summary.summary);
      const connections = await businessRepo.listConnections(business.id);
      const missing = missingConnections({ nodes: graph.nodes }, connections);
      await workflowsRepo.updateWorkflow(business.id, workflow.id, {
        request,
        name: graph.name,
        description: graph.description,
        nodes: graph.nodes,
        edges: graph.edges,
        aiSummary: summary.summary,
        missingDetails: summary.missingDetails,
        followUpQuestion: summary.followUpQuestion,
        requirements: summary.requirements,
        status: missing.length > 0 ? "needs_connection" : "draft",
        lastTestedAt: null,
      });
      return { ok: true, summary };
    }),

  updateGraph: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().trim().min(2).max(160),
        description: z.string().trim().max(600).default(""),
        nodes: z.array(nodeSchema).min(2).max(40),
        edges: z.array(edgeSchema).max(80),
        frequencyPerMonth: z.number().int().min(0).max(100000),
        minutesPerTask: z.number().int().min(0).max(1440),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const workflow = await workflowsRepo.getWorkflow(business.id, input.id);
      if (!workflow) throw new TRPCError({ code: "NOT_FOUND", message: "Workflow not found" });

      const triggers = input.nodes.filter(n => n.type === "trigger");
      if (triggers.length !== 1) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A workflow needs exactly one trigger node." });
      }
      const ids = new Set(input.nodes.map(n => n.id));
      const dangling = input.edges.filter(e => !ids.has(e.source) || !ids.has(e.target));
      if (dangling.length > 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Some connections point at deleted nodes." });
      }

      const connections = await businessRepo.listConnections(business.id);
      const missing = missingConnections({ nodes: input.nodes as WorkflowNode[] }, connections);
      const editedAfterTest =
        workflow.lastTestedAt !== null && workflow.status !== "paused" ? "draft" : workflow.status;
      const status = missing.length > 0 ? "needs_connection" : editedAfterTest === "live" ? "draft" : editedAfterTest;

      await workflowsRepo.updateWorkflow(business.id, workflow.id, {
        name: input.name,
        description: input.description,
        nodes: input.nodes,
        edges: input.edges,
        frequencyPerMonth: input.frequencyPerMonth,
        minutesPerTask: input.minutesPerTask,
        status,
        ...(status === "draft" && workflow.lastTestedAt ? { lastTestedAt: null } : {}),
      });
      return { ok: true, status, missing, requiresRetest: Boolean(workflow.lastTestedAt) };
    }),

  test: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const workflow = await workflowsRepo.getWorkflow(business.id, input.id);
      if (!workflow) throw new TRPCError({ code: "NOT_FOUND", message: "Workflow not found" });
      const [menu, connections] = await Promise.all([
        businessRepo.listMenu(business.id),
        businessRepo.listConnections(business.id),
      ]);
      await workflowsRepo.updateWorkflow(business.id, workflow.id, { status: "test" });
      try {
        const result = await startRun({
          workflow: { ...workflow, status: "test" },
          business,
          menu,
          lead: { id: null, name: SAMPLE_ENQUIRY.name, phone: null, email: null, message: SAMPLE_ENQUIRY.message, language: "en" },
          trigger: "test",
          connections,
          dedupeKey: `wf${workflow.id}:test:${Date.now()}`,
        });
        const refreshed = await workflowsRepo.getWorkflow(business.id, workflow.id);
        if (refreshed) {
          await workflowsRepo.updateWorkflow(business.id, workflow.id, {
            status: await reconcileStatus(refreshed, connections),
          });
        }
        return { runId: result.run.id, status: result.run.status };
      } catch (error) {
        await workflowsRepo.updateWorkflow(business.id, workflow.id, { status: "error" });
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "The dry test failed",
        });
      }
    }),

  enable: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const workflow = await workflowsRepo.getWorkflow(business.id, input.id);
      if (!workflow) throw new TRPCError({ code: "NOT_FOUND", message: "Workflow not found" });
      const connections = await businessRepo.listConnections(business.id);
      const missing = missingConnections(workflow, connections);

      if (missing.length > 0) {
        await workflowsRepo.updateWorkflow(business.id, workflow.id, { status: "needs_connection" });
        return {
          ok: false as const,
          reason: "needs_connection" as const,
          message: `Connect ${missing.join(", ")} before this can go live.`,
          guides: missing.map(provider => connectionSetupGuide(provider, business)),
        };
      }
      const test = await runsRepo.lastSuccessfulTest(workflow.id);
      if (!test) {
        return {
          ok: false as const,
          reason: "no_test" as const,
          message: "Run a dry test that finishes successfully before enabling this workflow.",
          guides: [],
        };
      }
      await workflowsRepo.updateWorkflow(business.id, workflow.id, { status: "live" });
      return { ok: true as const, reason: "live" as const, message: "Workflow is live.", guides: [] };
    }),

  pause: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      await workflowsRepo.updateWorkflow(business.id, input.id, { status: "paused" });
      return { ok: true };
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const workflow = await workflowsRepo.getWorkflow(business.id, input.id);
      if (!workflow) throw new TRPCError({ code: "NOT_FOUND", message: "Workflow not found" });
      if (workflow.isDefault) throw new TRPCError({ code: "BAD_REQUEST", message: "Lead Rescue cannot be deleted." });
      await workflowsRepo.deleteWorkflow(business.id, input.id);
      return { ok: true };
    }),

  runs: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const workflow = await workflowsRepo.getWorkflow(business.id, input.id);
      if (!workflow) throw new TRPCError({ code: "NOT_FOUND", message: "Workflow not found" });
      return runsRepo.listRuns(workflow.id, 40);
    }),

  run: protectedProcedure
    .input(z.object({ runId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const run = await runsRepo.getRun(business.id, input.runId);
      if (!run) throw new TRPCError({ code: "NOT_FOUND", message: "Run not found" });
      const lead = run.leadId ? await leadsRepo.getLead(business.id, run.leadId) : undefined;
      return { run, lead: lead ?? null };
    }),

  approveRun: protectedProcedure
    .input(z.object({ runId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const business = await requireBusiness(ctx.user);
      const run = await runsRepo.getRun(business.id, input.runId);
      if (!run) throw new TRPCError({ code: "NOT_FOUND", message: "Run not found" });
      const workflow = await workflowsRepo.getWorkflow(business.id, run.workflowId);
      if (!workflow) throw new TRPCError({ code: "NOT_FOUND", message: "Workflow not found" });
      const [menu, connections] = await Promise.all([
        businessRepo.listMenu(business.id),
        businessRepo.listConnections(business.id),
      ]);
      const advanced = await approveRun({ business, menu, workflow, runId: run.id, connections });
      return { status: advanced.status, result: advanced.result };
    }),

  nodeTypes: protectedProcedure.query(() => NODE_META),
});
