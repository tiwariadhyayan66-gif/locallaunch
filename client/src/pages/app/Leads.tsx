import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/app/PageHeader";
import { EmptyState, StatusPill } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import type { Lead, RunStep, WorkflowRun } from "../../../../drizzle/schema";
import { Bell, Check, Copy, Inbox, RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const STATUS_META: Record<string, { label: string; tone: "neutral" | "success" | "warning" | "info" }> = {
  new: { label: "New", tone: "info" },
  awaiting_approval: { label: "Awaiting your approval", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
};

export default function Leads() {
  const query = trpc.leads.list.useQuery();
  const utils = trpc.useUtils();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const leads = query.data?.leads ?? [];
  const runs = query.data?.runs ?? [];
  const selected = leads.find(l => l.id === selectedId) ?? leads[0] ?? null;

  if (query.isLoading) return <LoadingBlock label="Opening your private inbox…" />;
  if (query.error) return <ErrorBlock message={query.error.message} onRetry={() => query.refetch()} />;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Leads · 05"
        title="Private inbox"
        description="Every storefront enquiry lands here. Lead Rescue categorises it and drafts a reply; nothing is sent without your approval."
        actions={
          <Button variant="outline" size="sm" onClick={() => utils.leads.list.invalidate()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      {leads.length === 0 ? (
        <EmptyState
          title="No enquiries yet"
          description="Submit the form on your public storefront — or open the sample café's page — and the enquiry will appear here within seconds."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <ul className="space-y-1.5 lg:col-span-4">
            {leads.map(lead => (
              <li key={lead.id}>
                <button
                  onClick={() => setSelectedId(lead.id)}
                  className={`w-full rounded-lg border px-4 py-3 text-left transition-colors ${
                    selected?.id === lead.id ? "border-clay/40 bg-paper-2" : "border-line bg-paper-2/60 hover:border-line-strong"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate text-sm font-semibold">{lead.name}</p>
                    <span className="tnum shrink-0 text-[0.6875rem] text-ink-faint">
                      {new Date(lead.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-soft">{lead.message}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <StatusPill tone={STATUS_META[lead.status].tone}>{STATUS_META[lead.status].label}</StatusPill>
                    {lead.category && <span className="text-[0.6875rem] text-ink-faint">{lead.category}</span>}
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="lg:col-span-8">
            {selected && (
              <LeadDetail
                key={selected.id}
                lead={selected}
                runs={runs.filter(r => r.leadId === selected.id)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function LeadDetail({ lead, runs }: { lead: Lead; runs: WorkflowRun[] }) {
  const utils = trpc.useUtils();
  const [reply, setReply] = useState(lead.draftReply ?? "");
  const [dirty, setDirty] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setReply(lead.draftReply ?? "");
    setDirty(false);
  }, [lead.id, lead.draftReply]);

  const refresh = async () => {
    await Promise.all([utils.leads.list.invalidate(), utils.dashboard.summary.invalidate()]);
  };

  const saveDraft = trpc.leads.updateDraft.useMutation({
    onSuccess: async () => {
      setDirty(false);
      toast.success("Draft saved.");
      await refresh();
    },
    onError: error => toast.error(error.message),
  });
  const regenerate = trpc.leads.regenerateDraft.useMutation({
    onSuccess: async data => {
      setReply(data.reply);
      toast.success(data.claims.length > 0 ? "New draft ready — check the flagged points." : "New draft ready.");
      await refresh();
    },
    onError: error => toast.error(error.message),
  });
  const approve = trpc.leads.approveReply.useMutation({
    onSuccess: async data => {
      toast.success(
        data.approvedRuns > 0 ? "Approved. Lead Rescue finished the run — copy the reply into WhatsApp." : "Lead marked approved.",
      );
      await refresh();
    },
    onError: error => toast.error(error.message),
  });
  const close = trpc.leads.close.useMutation({
    onSuccess: async () => {
      toast.success("Lead closed.");
      await refresh();
    },
  });
  const dismiss = trpc.leads.dismissReminder.useMutation({
    onSuccess: async () => {
      toast.success("Reminder dismissed.");
      await refresh();
    },
  });

  const copy = async () => {
    await navigator.clipboard.writeText(reply);
    setCopied(true);
    toast.success("Reply copied — paste it into WhatsApp.");
    setTimeout(() => setCopied(false), 2000);
  };

  const awaiting = runs.some(r => r.status === "awaiting_approval");
  const latestRun = runs[0];

  return (
    <div className="space-y-6">
      <div className="card-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Inbox className="h-4 w-4 text-ink-faint" />
              <h2 className="display-md text-[1.35rem]">{lead.name}</h2>
            </div>
            <p className="mt-1 text-xs text-ink-soft">
              {[lead.phone, lead.email].filter(Boolean).join(" · ") || "No contact details"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={STATUS_META[lead.status].tone}>{STATUS_META[lead.status].label}</StatusPill>
            {lead.category && <StatusPill tone="neutral" dot={false}>{lead.category}</StatusPill>}
          </div>
        </div>

        <p className="mt-4 whitespace-pre-line border-l-2 border-line-strong pl-4 text-[0.95rem] leading-relaxed">{lead.message}</p>
        {lead.categoryReason && <p className="mt-3 text-xs text-ink-faint">Categorised because: {lead.categoryReason}</p>}

        {lead.reminderDueAt && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-gold/30 bg-gold-soft/50 px-3 py-2">
            <p className="flex items-center gap-2 text-xs text-ink-soft">
              <Bell className="h-3.5 w-3.5 text-gold" /> {lead.reminderNote || "Follow-up reminder due"}
            </p>
            <button onClick={() => dismiss.mutate({ id: lead.id })} className="text-ink-faint hover:text-ink" aria-label="Dismiss reminder">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="card-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Draft reply</p>
            <p className="mt-1 text-xs text-ink-soft">Written from your approved profile only. Edit freely before approving.</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => regenerate.mutate({ id: lead.id })} disabled={regenerate.isPending}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> {regenerate.isPending ? "Drafting…" : "Draft again"}
          </Button>
        </div>
        <Textarea
          className="mt-3 min-h-[170px] bg-paper-2 text-[0.95rem] leading-relaxed"
          value={reply}
          placeholder="No draft yet. Use 'Draft again' to write one."
          onChange={e => {
            setReply(e.target.value);
            setDirty(true);
          }}
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {dirty && (
            <Button variant="outline" size="sm" onClick={() => saveDraft.mutate({ id: lead.id, reply })} disabled={saveDraft.isPending}>
              Save draft
            </Button>
          )}
          <Button size="sm" onClick={() => approve.mutate({ id: lead.id })} disabled={!reply.trim() || approve.isPending}>
            <Check className="mr-1.5 h-3.5 w-3.5" /> Approve reply
          </Button>
          <Button size="sm" variant="outline" onClick={copy} disabled={!reply.trim()}>
            {copied ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />} Copy for WhatsApp
          </Button>
          {lead.status !== "closed" && (
            <button onClick={() => close.mutate({ id: lead.id })} className="ml-auto text-xs text-ink-faint hover:text-rust">
              Close lead
            </button>
          )}
        </div>
        <p className="mt-3 text-[0.6875rem] leading-relaxed text-ink-faint">
          No WhatsApp or email connector is configured, so LocalLaunch does not send anything. Approving closes the approval
          step and hands you the reply to paste.
        </p>
      </div>

      {latestRun && (
        <div className="card-paper p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="eyebrow">Lead Rescue run #{latestRun.id}</p>
            <StatusPill tone={latestRun.status === "success" ? "success" : latestRun.status === "awaiting_approval" ? "warning" : latestRun.status === "failed" ? "danger" : "info"}>
              {latestRun.status.replace("_", " ")}
            </StatusPill>
          </div>
          <ol className="mt-4 space-y-2">
            {(latestRun.steps as RunStep[]).map((step, index) => (
              <li key={`${step.nodeId}-${index}`} className="flex gap-3 text-sm">
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    step.status === "success"
                      ? "bg-sage"
                      : step.status === "waiting"
                        ? "bg-gold"
                        : step.status === "failed" || step.status === "needs_connection"
                          ? "bg-rust"
                          : "bg-line-strong"
                  }`}
                />
                <div className="min-w-0">
                  <p className="font-medium">
                    {step.label} <span className="ml-1 text-[0.6875rem] font-normal uppercase tracking-wider text-ink-faint">{step.status}</span>
                  </p>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-ink-soft">{step.output}</p>
                </div>
              </li>
            ))}
          </ol>
          {awaiting && (
            <Button className="mt-4" size="sm" onClick={() => approve.mutate({ id: lead.id })} disabled={approve.isPending}>
              Approve and finish the run
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
