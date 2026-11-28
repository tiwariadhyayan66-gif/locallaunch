import { ErrorBlock, LoadingBlock, PageHeader, Section, Stat } from "@/components/app/PageHeader";
import { EmptyState, StatusPill, type Tone } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { verticalFor } from "@shared/domain";
import { WORKFLOW_STATUS_META, type WorkflowStatus } from "@shared/domain";
import { ArrowRight, ArrowUpRight, Bell, Check, CircleDashed } from "lucide-react";
import { Link } from "wouter";

const RUN_STATUS: Record<string, { label: string; tone: Tone }> = {
  running: { label: "Running", tone: "info" },
  success: { label: "Success", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  awaiting_approval: { label: "Awaiting approval", tone: "warning" },
  needs_connection: { label: "Needs connection", tone: "warning" },
};

export default function Overview() {
  const query = trpc.dashboard.summary.useQuery();
  const utils = trpc.useUtils();

  if (query.isLoading) return <LoadingBlock label="Reading your business records…" />;
  if (query.error) return <ErrorBlock message={query.error.message} onRetry={() => query.refetch()} />;
  if (!query.data) return null;

  if (!query.data.hasBusiness) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow="Welcome"
          title="Set up your business"
          description="Tell LocalLaunch about your place once. Everything else — the page, the promo, the automation — is built from those facts."
        />
        <EmptyState
          title="No profile yet"
          description="Start with your name, hours, menu and 3–8 photos. It takes about ten minutes."
          action={
            <Link href="/app/setup">
              <a>
                <Button>
                  Start setup <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </a>
            </Link>
          }
        />
      </div>
    );
  }

  const data = query.data;
  const leadWorkflow = data.workflows.find(w => w.isDefault);
  const doneSteps = data.steps.filter(s => s.done).length;
  const statusMeta = leadWorkflow ? WORKFLOW_STATUS_META[leadWorkflow.status as WorkflowStatus] : null;

  return (
    <div className="space-y-12">
      <PageHeader
        eyebrow="Overview"
        title={data.business.name}
        description={`${data.business.neighborhood ?? ""} · /s/${data.business.slug} · ${verticalFor(data.business.type).label}`}
        status={{
          label: data.business.status === "published" ? "Published" : "Draft — not public",
          tone: data.business.status === "published" ? "success" : "neutral",
        }}
        actions={
          <>
            <Link href={`/s/${data.business.slug}`}>
              <a>
                <Button variant="outline">
                  View storefront <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </a>
            </Link>
            <Link href="/app/guide">
              <a>
                <Button>Demo guide</Button>
              </a>
            </Link>
          </>
        }
      />

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Enquiries" value={String(data.counts.leads)} hint={`${data.counts.newLeads} not yet categorised`} />
        <Stat label="Waiting for you" value={String(data.counts.awaiting + data.counts.reminders)} hint="Approvals and follow-ups" />
        <Stat label="Time saved / month" value={`${data.hoursSavedPerMonth}h`} hint="Estimate from your own frequency" />
        <Stat
          label="Lead Rescue"
          value={leadWorkflow ? WORKFLOW_STATUS_META[leadWorkflow.status as WorkflowStatus].label : "—"}
          hint={statusMeta?.description}
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/app/setup", label: "Edit profile & menu", hint: "Hours, prices, photos" },
          { href: "/app/storefront", label: "Review storefront copy", hint: "Approve before publishing" },
          { href: "/app/promo", label: "Render a promo", hint: "30s with music" },
          { href: "/app/automations", label: "Design an automation", hint: "Six questions" },
        ].map(action => (
          <Link key={action.href} href={action.href}>
            <a className="group flex items-center justify-between rounded-lg border border-line bg-paper-2 px-4 py-3 transition-colors hover:border-line-strong">
              <span>
                <span className="block text-sm font-semibold">{action.label}</span>
                <span className="block text-xs text-ink-faint">{action.hint}</span>
              </span>
              <ArrowRight className="h-4 w-4 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-clay" />
            </a>
          </Link>
        ))}
      </div>

      <div className="grid gap-10 lg:grid-cols-12">
        <Section
          className="lg:col-span-7"
          title="Needs you"
          description="Approvals pause the workflow until you decide. Nothing is sent on your behalf."
        >
          {data.awaiting.length === 0 && data.reminders.length === 0 ? (
            <div className="card-paper flex items-center gap-3 px-5 py-6 text-sm text-ink-soft">
              <Check className="h-4 w-4 text-sage" /> Nothing is waiting. New enquiries will appear here.
            </div>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-paper-2">
              {data.awaiting.map(run => (
                <li key={`run-${run.id}`}>
                  <Link href="/app/leads">
                    <a className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-paper">
                      <div>
                        <p className="text-sm font-medium">Draft reply awaiting approval</p>
                        <p className="mt-0.5 text-xs text-ink-soft">
                          Run #{run.id} · {new Date(run.startedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-ink-faint" />
                    </a>
                  </Link>
                </li>
              ))}
              {data.reminders.map(lead => (
                <li key={`lead-${lead.id}`}>
                  <Link href="/app/leads">
                    <a className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-paper">
                      <div>
                        <p className="flex items-center gap-2 text-sm font-medium">
                          <Bell className="h-3.5 w-3.5 text-gold" /> Reminder due: {lead.name}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-soft">{lead.reminderNote || "Follow up with this customer."}</p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-ink-faint" />
                    </a>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          className="lg:col-span-5"
          title="Launch checklist"
          description={`${doneSteps} of ${data.steps.length} steps complete.`}
        >
          <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-paper-3">
            <div
              className="h-full rounded-full bg-clay transition-all"
              style={{ width: `${Math.round((doneSteps / Math.max(1, data.steps.length)) * 100)}%` }}
            />
          </div>
          <ol className="space-y-1">
            {data.steps.map(step => (
              <li key={step.key}>
                <Link href={step.href}>
                  <a className="flex items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-paper-2">
                    {step.done ? (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sage-soft text-sage">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : (
                      <CircleDashed className="h-5 w-5 text-line-strong" />
                    )}
                    <span className={step.done ? "text-ink-soft line-through" : "text-ink"}>{step.label}</span>
                  </a>
                </Link>
              </li>
            ))}
          </ol>
        </Section>
      </div>

      <Section
        title="Recent automation runs"
        description="Every run records each node's input, output, timing and errors."
        aside={
          leadWorkflow && (
            <Link href={`/app/automations/${leadWorkflow.id}`}>
              <a className="text-sm font-semibold text-clay hover:text-clay-dark">Open Lead Rescue →</a>
            </Link>
          )
        }
      >
        {data.recentRuns.length === 0 ? (
          <EmptyState
            title="No runs yet"
            description="Run a dry test on Lead Rescue to see the full node-by-node log."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-paper text-left text-[0.6875rem] uppercase tracking-[0.12em] text-ink-faint">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Run</th>
                  <th className="px-4 py-2.5 font-semibold">Trigger</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Steps</th>
                  <th className="px-4 py-2.5 font-semibold">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-paper-2">
                {data.recentRuns.map(run => (
                  <tr key={run.id}>
                    <td className="px-4 py-3 tnum">#{run.id}</td>
                    <td className="px-4 py-3 capitalize">{run.trigger}</td>
                    <td className="px-4 py-3">
                      <StatusPill tone={RUN_STATUS[run.status]?.tone ?? "neutral"}>{RUN_STATUS[run.status]?.label ?? run.status}</StatusPill>
                    </td>
                    <td className="px-4 py-3 tnum">{run.steps.length}</td>
                    <td className="px-4 py-3 text-ink-soft">
                      {new Date(run.startedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <button onClick={() => utils.dashboard.summary.invalidate()} className="mt-3 text-xs text-ink-faint hover:text-ink">
          Refresh
        </button>
      </Section>
    </div>
  );
}
