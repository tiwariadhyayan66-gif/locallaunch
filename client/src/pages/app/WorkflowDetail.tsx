import { ErrorBlock, LoadingBlock, Section } from "@/components/app/PageHeader";
import { EmptyState, Field, StatusPill, type Tone } from "@/components/brand";
import { WorkflowCanvas } from "@/components/workflow/WorkflowCanvas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { CONNECTOR_LABELS, NODE_META, WORKFLOW_STATUS_META, type WorkflowStatus } from "@shared/domain";
import type { RunStep, WorkflowEdge, WorkflowNode, WorkflowNodeType } from "../../../../drizzle/schema";
import {
  AlertTriangle,
  Check,
  CircleSlash,
  Clock,
  Pause,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Unplug,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";

const TYPES: WorkflowNodeType[] = ["trigger", "condition", "ai", "action", "approval", "failure"];

const RUN_STATUS_TONE: Record<string, Tone> = {
  running: "info",
  success: "success",
  failed: "danger",
  awaiting_approval: "warning",
  needs_connection: "warning",
};

const STEP_DOT: Record<string, string> = {
  success: "bg-sage",
  skipped: "bg-line-strong",
  waiting: "bg-gold",
  failed: "bg-rust",
  needs_connection: "bg-rust",
};

export default function WorkflowDetail({ id }: { id: number }) {
  const query = trpc.workflows.get.useQuery({ id }, { retry: false });
  const utils = trpc.useUtils();
  const [nodes, setNodes] = useState<WorkflowNode[]>([]);
  const [edges, setEdges] = useState<WorkflowEdge[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [frequency, setFrequency] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [followUp, setFollowUp] = useState("");
  const [activeRunId, setActiveRunId] = useState<number | null>(null);

  const workflow = query.data?.workflow;
  const runs = query.data?.runs ?? [];

  useEffect(() => {
    if (!workflow || dirty) return;
    setNodes(workflow.nodes);
    setEdges(workflow.edges);
    setName(workflow.name);
    setDescription(workflow.description ?? "");
    setFrequency(workflow.frequencyPerMonth);
    setMinutes(workflow.minutesPerTask);
  }, [workflow, dirty]);

  useEffect(() => {
    if (activeRunId === null && runs[0]) setActiveRunId(runs[0].id);
  }, [runs, activeRunId]);

  const refresh = async () => {
    setDirty(false);
    await Promise.all([utils.workflows.get.invalidate({ id }), utils.workflows.list.invalidate(), utils.dashboard.summary.invalidate()]);
  };

  const save = trpc.workflows.updateGraph.useMutation({
    onSuccess: async data => {
      toast.success(data.requiresRetest ? "Saved. Edited workflows need a new dry test before going live." : "Workflow saved.");
      await refresh();
    },
    onError: error => toast.error(error.message),
  });
  const test = trpc.workflows.test.useMutation({
    onSuccess: async data => {
      toast.success(`Dry test finished: ${data.status.replace("_", " ")}.`);
      setActiveRunId(data.runId);
      await refresh();
    },
    onError: error => toast.error(error.message),
  });
  const enable = trpc.workflows.enable.useMutation({
    onSuccess: async data => {
      if (data.ok) toast.success("Workflow is live.");
      else toast.error(data.message);
      await refresh();
    },
    onError: error => toast.error(error.message),
  });
  const pause = trpc.workflows.pause.useMutation({
    onSuccess: async () => {
      toast.success("Workflow paused.");
      await refresh();
    },
  });
  const remove = trpc.workflows.remove.useMutation({
    onSuccess: async () => {
      toast.success("Workflow deleted.");
      await utils.workflows.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const approveRun = trpc.workflows.approveRun.useMutation({
    onSuccess: async data => {
      toast.success(`Run finished: ${data.status.replace("_", " ")}.`);
      await refresh();
      await utils.leads.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const refine = trpc.workflows.refine.useMutation({
    onSuccess: async () => {
      toast.success("Workflow redesigned with your answer.");
      setFollowUp("");
      await refresh();
    },
    onError: error => toast.error(error.message),
  });

  const selectedNode = useMemo(() => nodes.find(n => n.id === selectedId) ?? null, [nodes, selectedId]);
  const activeRun = runs.find(r => r.id === activeRunId) ?? runs[0] ?? null;

  if (query.isLoading) return <LoadingBlock label="Loading the workflow…" />;
  if (query.error) {
    return <ErrorBlock message={query.error.message} onRetry={() => query.refetch()} />;
  }
  if (!query.data || !workflow) return null;

  const meta = WORKFLOW_STATUS_META[workflow.status as WorkflowStatus];
  const timeSaved = query.data.timeSaved;
  const missing = query.data.missing;

  const updateNode = (nodeId: string, patch: Partial<WorkflowNode["data"]>) => {
    setNodes(prev => prev.map(n => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch, params: { ...n.data.params, ...(patch.params ?? {}) } } } : n)));
    setDirty(true);
  };

  const addNode = (type: WorkflowNodeType) => {
    const nodeId = `n${Date.now().toString(36)}`;
    const x = 60 + (nodes.length % 3) * 260;
    const y = 60 + Math.floor(nodes.length / 3) * 170;
    const defaults: Record<WorkflowNodeType, WorkflowNode["data"]> = {
      trigger: { type, label: "New trigger", description: "What starts this workflow.", params: { event: "Form submission" } },
      condition: { type, label: "Filter enquiries", description: "Only continue when the enquiry matches.", params: { field: "category", operator: "equals", value: "Booking request" } },
      ai: { type, label: "AI step", description: "Classify, summarise or draft.", params: { task: "generate", description: "Summarise the enquiry in one line." } },
      action: { type, label: "New action", description: "What should happen next.", params: { action: "update_lead" }, connector: "in_app" },
      approval: { type, label: "Owner approves", description: "Pauses until the owner approves.", params: { approver: "Owner" } },
      failure: { type, label: "Notify owner", description: "Dashboard alert and hand-off.", params: { action: "notify_owner" } },
    };
    setNodes(prev => [...prev, { id: nodeId, type, position: { x, y }, data: defaults[type] }]);
    setSelectedId(nodeId);
    setDirty(true);
  };

  const deleteNode = (nodeId: string) => {
    setNodes(prev => prev.filter(n => n.id !== nodeId));
    setEdges(prev => prev.filter(e => e.source !== nodeId && e.target !== nodeId));
    setSelectedId(null);
    setDirty(true);
  };

  const handleSave = () => {
    save.mutate({ id, name, description, nodes, edges, frequencyPerMonth: frequency, minutesPerTask: minutes });
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-5 border-b border-line pb-6">
        <Link href="/app/automations">
          <a className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-faint hover:text-ink">← Automations</a>
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={name}
                onChange={e => {
                  setName(e.target.value);
                  setDirty(true);
                }}
                className="display-lg min-w-0 max-w-full border-0 bg-transparent p-0 focus:outline-none"
                aria-label="Workflow name"
              />
              <StatusPill tone={meta.tone as Tone}>{meta.label}</StatusPill>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-ink-soft">{meta.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleSave} disabled={save.isPending}>
              <Save className="mr-1.5 h-3.5 w-3.5" /> {save.isPending ? "Saving…" : dirty ? "Save changes" : "Saved"}
            </Button>
            <Button variant="outline" onClick={() => test.mutate({ id })} disabled={test.isPending}>
              <Play className="mr-1.5 h-3.5 w-3.5" /> {test.isPending ? "Testing…" : "Dry test"}
            </Button>
            {workflow.status === "live" || workflow.status === "paused" ? (
              workflow.status === "live" ? (
                <Button variant="outline" onClick={() => pause.mutate({ id })}>
                  <Pause className="mr-1.5 h-3.5 w-3.5" /> Pause
                </Button>
              ) : (
                <Button onClick={() => enable.mutate({ id })}>
                  <Check className="mr-1.5 h-3.5 w-3.5" /> Resume
                </Button>
              )
            ) : (
              <Button onClick={() => enable.mutate({ id })} disabled={enable.isPending}>
                <Check className="mr-1.5 h-3.5 w-3.5" /> {enable.isPending ? "Checking…" : "Enable workflow"}
              </Button>
            )}
            {!workflow.isDefault && (
              <Button variant="ghost" onClick={() => remove.mutate({ id })} className="text-rust hover:text-rust">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {(workflow.aiSummary || workflow.followUpQuestion) && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="card-paper p-5 lg:col-span-7">
            <p className="eyebrow">AI summary of your request</p>
            <p className="mt-2 text-sm leading-relaxed">{workflow.aiSummary}</p>
            {workflow.missingDetails && workflow.missingDetails.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-ink-soft">
                {workflow.missingDetails.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
          {workflow.followUpQuestion && (
            <div className="card-paper border-clay/25 bg-clay-soft/30 p-5 lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-clay-dark">Follow-up question</p>
              <p className="mt-2 text-sm text-ink">{workflow.followUpQuestion}</p>
              <Textarea
                rows={2}
                value={followUp}
                onChange={e => setFollowUp(e.target.value)}
                placeholder="Answer here and redesign the workflow"
                className="mt-3 bg-paper-2"
              />
              <Button
                size="sm"
                className="mt-2"
                disabled={followUp.trim().length < 3 || refine.isPending}
                onClick={() => refine.mutate({ id, answer: followUp })}
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5" /> {refine.isPending ? "Redesigning…" : "Redesign with this answer"}
              </Button>
            </div>
          )}
        </div>
      )}

      {missing.length > 0 && (
        <div className="rounded-lg border border-gold/30 bg-gold-soft/40 p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-gold">
            <Unplug className="h-4 w-4" /> Needs connection before it can go live
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {query.data.guides.map(guide => (
              <div key={guide.provider} className="rounded-md border border-line bg-paper-2 p-4">
                <p className="text-sm font-semibold">{guide.label}</p>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-ink-soft">
                  {guide.steps.map(step => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <p className="mt-2 text-[0.6875rem] text-ink-faint">{guide.note}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="eyebrow">Workflow · {nodes.length} nodes · {edges.length} connections</p>
            <div className="flex flex-wrap gap-1.5">
              {TYPES.map(type => (
                <button
                  key={type}
                  onClick={() => addNode(type)}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-paper-2 px-2.5 py-1 text-[0.6875rem] font-semibold text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
                >
                  <Plus className="h-2.5 w-2.5" /> {NODE_META[type].label}
                </button>
              ))}
            </div>
          </div>
          <WorkflowCanvas
            nodes={nodes}
            edges={edges}
            onNodesChange={next => {
              setNodes(next);
              setDirty(true);
            }}
            onEdgesChange={next => {
              setEdges(next);
              setDirty(true);
            }}
            onConnect={edge => {
              setEdges([...edges, edge]);
              setDirty(true);
            }}
            onSelect={setSelectedId}
          />
          <p className="mt-2 text-xs text-ink-faint">
            Drag nodes to arrange them, drag from a node's bottom dot to another node's top dot to connect. Click a node to edit it.
          </p>
        </div>

        <div className="space-y-6 xl:col-span-4">
          {selectedNode ? (
            <div className="card-paper space-y-4 p-5">
              <div className="flex items-center justify-between">
                <p className="eyebrow">{NODE_META[selectedNode.type].label}</p>
                <button onClick={() => deleteNode(selectedNode.id)} className="text-ink-faint hover:text-rust" aria-label="Delete node">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <Field label="Label">
                <Input value={selectedNode.data.label} onChange={e => updateNode(selectedNode.id, { label: e.target.value })} />
              </Field>
              <Field label="Description">
                <Textarea rows={3} value={selectedNode.data.description ?? ""} onChange={e => updateNode(selectedNode.id, { description: e.target.value })} />
              </Field>

              {selectedNode.type === "trigger" && (
                <Field label="Starting event">
                  <Input
                    value={selectedNode.data.params.event ?? ""}
                    onChange={e => updateNode(selectedNode.id, { params: { event: e.target.value } })}
                    placeholder="Form submission, Schedule, App event"
                  />
                </Field>
              )}

              {selectedNode.type === "condition" && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Field">
                    <select
                      className="h-9 rounded-md border border-input bg-paper-2 px-2 text-sm"
                      value={selectedNode.data.params.field ?? "category"}
                      onChange={e => updateNode(selectedNode.id, { params: { field: e.target.value } })}
                    >
                      <option value="category">Category</option>
                      <option value="language">Language</option>
                      <option value="phone">Has phone</option>
                    </select>
                  </Field>
                  <Field label="Operator">
                    <select
                      className="h-9 rounded-md border border-input bg-paper-2 px-2 text-sm"
                      value={selectedNode.data.params.operator ?? "always"}
                      onChange={e => updateNode(selectedNode.id, { params: { operator: e.target.value } })}
                    >
                      <option value="always">Always continue</option>
                      <option value="equals">Equals</option>
                      <option value="not_equals">Does not equal</option>
                      <option value="contains">Contains</option>
                    </select>
                  </Field>
                  <div className="col-span-2">
                    <Field label="Value">
                      <Input
                        value={selectedNode.data.params.value ?? ""}
                        onChange={e => updateNode(selectedNode.id, { params: { value: e.target.value } })}
                        placeholder="Booking request"
                      />
                    </Field>
                  </div>
                </div>
              )}

              {selectedNode.type === "ai" && (
                <>
                  <Field label="AI task">
                    <select
                      className="h-9 w-full rounded-md border border-input bg-paper-2 px-2 text-sm"
                      value={selectedNode.data.params.task ?? "generate"}
                      onChange={e => updateNode(selectedNode.id, { params: { task: e.target.value } })}
                    >
                      <option value="categorize">Categorise the enquiry</option>
                      <option value="draft_reply">Draft a reply from my profile</option>
                      <option value="generate">Custom instruction</option>
                    </select>
                  </Field>
                  {selectedNode.data.params.task === "generate" && (
                    <Field label="Instruction">
                      <Textarea
                        rows={3}
                        value={selectedNode.data.params.description ?? ""}
                        onChange={e => updateNode(selectedNode.id, { params: { description: e.target.value } })}
                      />
                    </Field>
                  )}
                </>
              )}

              {selectedNode.type === "action" && (
                <>
                  <Field label="Action">
                    <select
                      className="h-9 w-full rounded-md border border-input bg-paper-2 px-2 text-sm"
                      value={selectedNode.data.params.action ?? "update_lead"}
                      onChange={e => updateNode(selectedNode.id, { params: { action: e.target.value } })}
                    >
                      <option value="update_lead">Update the lead in LocalLaunch</option>
                      <option value="copy_reply">Prepare the reply for copying</option>
                      <option value="notify_owner">Notify me in the dashboard</option>
                      <option value="send">Send outside LocalLaunch</option>
                    </select>
                  </Field>
                  <Field label="Connector" hint="External sends need a connection">
                    <select
                      className="h-9 w-full rounded-md border border-input bg-paper-2 px-2 text-sm"
                      value={selectedNode.data.connector ?? "in_app"}
                      onChange={e => updateNode(selectedNode.id, { connector: e.target.value as WorkflowNode["data"]["connector"] })}
                    >
                      {Object.entries(CONNECTOR_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              )}

              {selectedNode.type === "failure" && (
                <p className="rounded-md border border-rust/20 bg-rust-soft/40 p-3 text-xs text-ink-soft">
                  Failure paths record a dashboard alert and hand the enquiry back for a manual reply. No external
                  notification is claimed.
                </p>
              )}
            </div>
          ) : (
            <div className="card-paper space-y-4 p-5">
              <p className="eyebrow">Workflow settings</p>
              <Field label="Description">
                <Textarea rows={3} value={description} onChange={e => { setDescription(e.target.value); setDirty(true); }} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Runs / month">
                  <Input type="number" min={0} value={frequency} onChange={e => { setFrequency(Number(e.target.value)); setDirty(true); }} />
                </Field>
                <Field label="Minutes / run">
                  <Input type="number" min={0} value={minutes} onChange={e => { setMinutes(Number(e.target.value)); setDirty(true); }} />
                </Field>
              </div>
              <div className="rounded-md border border-line bg-paper p-3 text-xs text-ink-soft">
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <Clock className="h-3.5 w-3.5" /> ≈ {timeSaved.hoursPerMonth} h saved per month
                </p>
                <p className="mt-1 text-ink-faint">{timeSaved.calculation} · estimate based only on your own figures</p>
              </div>
              <p className="text-xs text-ink-faint">Select a node to edit it.</p>
            </div>
          )}
        </div>
      </div>

      <Section
        title="Run history"
        description="Every node records its input, output, timing and errors. Approvals wait here until you act."
      >
        {runs.length === 0 ? (
          <EmptyState title="No runs yet" description="Press 'Dry test' to execute the workflow with a sample enquiry. Nothing is sent during a dry test." />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <ul className="space-y-1.5 lg:col-span-4">
              {runs.map(run => (
                <li key={run.id}>
                  <button
                    onClick={() => setActiveRunId(run.id)}
                    className={`w-full rounded-md border px-3.5 py-2.5 text-left text-sm transition-colors ${
                      activeRun?.id === run.id ? "border-clay/40 bg-paper-2" : "border-line bg-paper-2/50 hover:border-line-strong"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">Run #{run.id}</span>
                      <StatusPill tone={RUN_STATUS_TONE[run.status] ?? "neutral"}>{run.status.replace("_", " ")}</StatusPill>
                    </div>
                    <p className="mt-1 text-xs text-ink-faint">
                      {run.trigger} · {new Date(run.startedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
            {activeRun && (
              <div className="card-paper p-5 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">Run #{activeRun.id}</p>
                    <p className="text-xs text-ink-faint">
                      {activeRun.trigger} · started{" "}
                      {new Date(activeRun.startedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium" })}
                      {activeRun.finishedAt &&
                        ` · finished ${new Date(activeRun.finishedAt).toLocaleTimeString("en-IN", { timeStyle: "medium" })}`}
                    </p>
                  </div>
                  <StatusPill tone={RUN_STATUS_TONE[activeRun.status] ?? "neutral"}>{activeRun.status.replace("_", " ")}</StatusPill>
                </div>

                <ol className="mt-5 space-y-4">
                  {(activeRun.steps as RunStep[]).map((step, index) => (
                    <li key={`${step.nodeId}-${index}`} className="relative pl-6">
                      <span className={`absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full ${STEP_DOT[step.status] ?? "bg-line-strong"}`} />
                      {index < activeRun.steps.length - 1 && <span className="absolute left-[4.5px] top-5 h-full w-px bg-line" />}
                      <div className="flex flex-wrap items-baseline gap-2">
                        <p className="text-sm font-semibold">{step.label}</p>
                        <span className="text-[0.625rem] font-semibold uppercase tracking-wider text-ink-faint">{step.type}</span>
                        <span className="ml-auto tnum text-[0.6875rem] text-ink-faint">
                          {step.durationMs} ms · {new Date(step.startedAt).toLocaleTimeString("en-IN", { timeStyle: "medium" })}
                        </span>
                      </div>
                      {step.input && <p className="mt-1 text-xs text-ink-faint">Input: {step.input}</p>}
                      <p className="mt-1 whitespace-pre-line text-[0.8125rem] leading-relaxed text-ink">{step.output}</p>
                      {step.note && <p className="mt-1 text-xs italic text-ink-soft">{step.note}</p>}
                    </li>
                  ))}
                </ol>

                {activeRun.result && (
                  <p className="mt-5 rounded-md border border-line bg-paper p-3 text-xs text-ink-soft">
                    <span className="font-semibold text-ink">Result: </span>
                    {activeRun.result}
                  </p>
                )}

                {activeRun.status === "awaiting_approval" && (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <Button size="sm" onClick={() => approveRun.mutate({ runId: activeRun.id })} disabled={approveRun.isPending}>
                      <Check className="mr-1.5 h-3.5 w-3.5" /> Approve and continue
                    </Button>
                    {activeRun.leadId && (
                      <Link href="/app/leads">
                        <a className="text-sm font-semibold text-clay">Review the draft reply in Leads →</a>
                      </Link>
                    )}
                  </div>
                )}
                {(activeRun.status === "failed" || activeRun.status === "needs_connection") && (
                  <p className="mt-4 flex items-center gap-2 text-xs text-rust">
                    <AlertTriangle className="h-3.5 w-3.5" /> This run stopped early. Fix the cause above and run another dry test.
                  </p>
                )}
                {activeRun.steps.length === 0 && (
                  <p className="mt-4 flex items-center gap-2 text-xs text-ink-faint">
                    <CircleSlash className="h-3.5 w-3.5" /> No steps were recorded for this run.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}
