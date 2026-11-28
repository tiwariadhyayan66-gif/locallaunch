import { ErrorBlock, LoadingBlock, PageHeader, Section } from "@/components/app/PageHeader";
import { EmptyState, Field, StatusPill, type Tone } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { WORKFLOW_STATUS_META, automationRequestSchema, type WorkflowStatus } from "@shared/domain";
import { ArrowRight, Clock, Plus, Sparkles, Unplug } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";

const QUESTIONS = [
  { key: "repetitiveTask", label: "1. What repetitive task should be automated?", hint: "Be specific — what do you do over and over?", placeholder: "Every enquiry gets typed into WhatsApp, checked against the menu, and answered." },
  { key: "startEvent", label: "2. What event, schedule or new information should start it?", hint: "A form submission, a time of day, a new message", placeholder: "When a customer submits the enquiry form on my page." },
  { key: "currentSteps", label: "3. What steps do you take now?", hint: "One per line is fine", placeholder: "Read the message → check the menu sheet → type a reply → note it in a notebook." },
  { key: "tools", label: "4. What tools or services are involved?", hint: "WhatsApp, email, a notebook, Sheets…", placeholder: "WhatsApp and a paper notebook." },
  { key: "approvals", label: "5. Which actions require your approval?", hint: "Anything that reaches a customer", placeholder: "Every reply before it is sent." },
  { key: "onFailure", label: "6. What should happen if a step fails?", hint: "Retry, notify you, hand off", placeholder: "Tell me in the dashboard so I can answer by hand." },
] as const;

export default function Automations() {
  const query = trpc.workflows.list.useQuery();
  const utils = trpc.useUtils();
  const [, setLocation] = useLocation();
  const [form, setForm] = useState({
    repetitiveTask: "",
    startEvent: "",
    currentSteps: "",
    tools: "",
    approvals: "",
    onFailure: "",
    frequencyPerMonth: 20,
    minutesPerTask: 5,
  });
  const [result, setResult] = useState<{
    id: number;
    summary: { summary: string; missingDetails: string[]; followUpQuestion: string; requirements: string[] };
    missing: string[];
  } | null>(null);

  const design = trpc.workflows.design.useMutation({
    onSuccess: async data => {
      setResult(data);
      toast.success("Workflow drafted. Open it to review the nodes.");
      await utils.workflows.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = automationRequestSchema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Fill in the questions.");
      return;
    }
    design.mutate(parsed.data);
  };

  if (query.isLoading) return <LoadingBlock label="Loading automations…" />;
  if (query.error) return <ErrorBlock message={query.error.message} onRetry={() => query.refetch()} />;

  const workflows = query.data ?? [];

  return (
    <div className="space-y-12">
      <PageHeader
        eyebrow="Automations · 06"
        title="Automations"
        description="Each workflow is stored as structured data — typed nodes and connections you can edit, test and run. Lead Rescue is the one that runs entirely inside LocalLaunch."
      />

      <div className="grid gap-4 md:grid-cols-2">
        {workflows.map(({ workflow, lastRun, timeSaved, missing, awaiting }) => {
          const meta = WORKFLOW_STATUS_META[workflow.status as WorkflowStatus];
          return (
            <Link key={workflow.id} href={`/app/automations/${workflow.id}`}>
              <a className="card-paper lift group flex h-full flex-col gap-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="display-md text-[1.25rem]">{workflow.name}</h2>
                      {workflow.isDefault && <StatusPill tone="info" dot={false}>Default</StatusPill>}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-soft">{workflow.description}</p>
                  </div>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone={meta.tone as Tone}>{meta.label}</StatusPill>
                  {awaiting && <StatusPill tone="warning">Reply awaiting approval</StatusPill>}
                  {missing.length > 0 && (
                    <StatusPill tone="warning">
                      <Unplug className="mr-1 h-3 w-3" /> {missing.join(", ")}
                    </StatusPill>
                  )}
                </div>
                <div className="mt-auto border-t border-line pt-3 text-xs text-ink-soft">
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-ink-faint" />
                    <span className="tnum font-semibold text-ink">≈ {timeSaved.hoursPerMonth} h/month</span> saved
                    <span className="text-ink-faint">(estimate)</span>
                  </p>
                  <p className="mt-1 text-ink-faint">{timeSaved.calculation}</p>
                  {lastRun && (
                    <p className="mt-1 text-ink-faint">
                      Last run #{lastRun.id} · {lastRun.status.replace("_", " ")} ·{" "}
                      {new Date(lastRun.startedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  )}
                </div>
              </a>
            </Link>
          );
        })}
      </div>

      <Section
        title="Design a new automation"
        description="Answer six questions. The designer summarises the request, flags what is missing, and generates an editable workflow."
      >
        <form onSubmit={submit} className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            {QUESTIONS.map(question => (
              <Field key={question.key} label={question.label} hint={question.hint}>
                <Textarea
                  rows={2}
                  value={form[question.key]}
                  placeholder={question.placeholder}
                  onChange={e => setForm({ ...form, [question.key]: e.target.value })}
                  className="bg-paper-2"
                />
              </Field>
            ))}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="How often does this happen?" hint="runs per month">
                <Input
                  type="number"
                  min={0}
                  value={form.frequencyPerMonth}
                  onChange={e => setForm({ ...form, frequencyPerMonth: Number(e.target.value) })}
                />
              </Field>
              <Field label="Minutes per run today" hint="your estimate">
                <Input
                  type="number"
                  min={0}
                  value={form.minutesPerTask}
                  onChange={e => setForm({ ...form, minutesPerTask: Number(e.target.value) })}
                />
              </Field>
            </div>
            <p className="text-xs text-ink-faint">
              Time saved is an estimate: {form.frequencyPerMonth} runs/month × {form.minutesPerTask} min ={" "}
              <span className="tnum font-semibold text-ink-soft">
                {Math.round(((form.frequencyPerMonth * form.minutesPerTask) / 60) * 10) / 10} h/month
              </span>
              .
            </p>
            <Button type="submit" disabled={design.isPending}>
              <Sparkles className="mr-1.5 h-4 w-4" /> {design.isPending ? "Designing…" : "Design the workflow"}
            </Button>
          </div>

          <div className="lg:col-span-4">
            {result ? (
              <div className="card-paper space-y-4 p-5">
                <div>
                  <p className="eyebrow">Summary</p>
                  <p className="mt-2 text-sm leading-relaxed">{result.summary.summary}</p>
                </div>
                {result.summary.missingDetails.length > 0 && (
                  <div>
                    <p className="eyebrow">Missing details</p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-ink-soft">
                      {result.summary.missingDetails.map(item => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {result.summary.followUpQuestion && (
                  <div className="rounded-md border border-clay/25 bg-clay-soft/50 p-3">
                    <p className="text-xs font-semibold text-clay-dark">Follow-up question</p>
                    <p className="mt-1 text-xs text-ink-soft">{result.summary.followUpQuestion}</p>
                  </div>
                )}
                {result.summary.requirements.length > 0 && (
                  <div>
                    <p className="eyebrow">You will need</p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-ink-soft">
                      {result.summary.requirements.map(item => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <Button className="w-full" onClick={() => setLocation(`/app/automations/${result.id}`)}>
                  Open the workflow <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="card-paper h-full p-5">
                <p className="eyebrow">How it works</p>
                <ol className="mt-3 space-y-3 text-sm text-ink-soft">
                  {[
                    "Your answers are summarised and gaps are flagged.",
                    "A typed graph is generated: trigger, condition, AI, action, approval, failure.",
                    "You edit it, run a dry test, then enable it.",
                    "External sends stay disabled until the connector is authorised.",
                  ].map((line, index) => (
                    <li key={line} className="flex gap-3">
                      <span className="tnum text-xs font-semibold text-clay">{String(index + 1).padStart(2, "0")}</span>
                      {line}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </form>
      </Section>

      {workflows.length === 0 && (
        <EmptyState
          title="No automations yet"
          description="Lead Rescue is created automatically when you save your profile."
          action={
            <Button variant="outline" onClick={() => utils.workflows.list.invalidate()}>
              <Plus className="mr-1.5 h-4 w-4" /> Check again
            </Button>
          }
        />
      )}
    </div>
  );
}
