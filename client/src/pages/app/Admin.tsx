import { ErrorBlock, LoadingBlock, PageHeader, Section, Stat } from "@/components/app/PageHeader";
import { EmptyState, StatusPill, type Tone } from "@/components/brand";
import { trpc } from "@/lib/trpc";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { Link } from "wouter";

const RUN_TONE: Record<string, Tone> = {
  running: "info",
  success: "success",
  failed: "danger",
  awaiting_approval: "warning",
  needs_connection: "warning",
};

const LEAD_TONE: Record<string, Tone> = {
  new: "neutral",
  awaiting_approval: "warning",
  approved: "success",
  closed: "neutral",
};

export default function Admin() {
  const query = trpc.admin.overview.useQuery(undefined, { retry: false });

  if (query.isLoading) return <LoadingBlock label="Reading platform records…" />;
  if (query.error) {
    if (query.error.data?.code === "FORBIDDEN") {
      return (
        <div className="mx-auto max-w-lg py-20 text-center">
          <ShieldCheck className="mx-auto h-8 w-8 text-ink-faint" />
          <h1 className="display-lg mt-4">Platform admin only</h1>
          <p className="mt-2 text-sm text-ink-soft">
            This dashboard lists every business on the instance. Sign in with an admin account — the demo owner has
            admin rights — to open it.
          </p>
        </div>
      );
    }
    return <ErrorBlock message={query.error.message} onRetry={() => query.refetch()} />;
  }
  if (!query.data) return null;

  const data = query.data;
  const maxVertical = Math.max(1, ...data.byVertical.map(v => v.count));

  return (
    <div className="space-y-12">
      <PageHeader
        eyebrow="Platform · Admin"
        title="Every business, at a glance"
        description="Oversight for the operator of this LocalLaunch instance: who is on the platform, how each storefront is doing, and what the automations have actually run. Read-only — owners still control their own content."
        actions={
          <StatusPill tone="success" dot>
            Live data
          </StatusPill>
        }
      />

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Businesses" value={String(data.totals.businesses)} hint={`${data.totals.published} published`} />
        <Stat label="Enquiries" value={String(data.totals.leads)} hint={`${data.totals.leadsThisWeek} in the last 7 days`} />
        <Stat label="Waiting for owners" value={String(data.totals.awaiting)} hint="Draft replies paused at approval" />
        <Stat
          label="Automations live"
          value={`${data.totals.liveWorkflows}/${data.totals.workflows}`}
          hint={`${data.totals.failedRunsThisWeek} failed runs this week`}
        />
      </div>

      <Section title="Mix by business type" description="LocalLaunch is vertical-agnostic — the same pipeline serves every kind of neighbourhood business.">
        <div className="card-paper space-y-3 p-5">
          {data.byVertical.map(vertical => (
            <div key={vertical.type} className="flex items-center gap-3 text-sm">
              <span className="w-36 shrink-0 text-ink-soft">{vertical.label}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper-3">
                <div
                  className="h-full rounded-full bg-clay/70"
                  style={{ width: `${(vertical.count / maxVertical) * 100}%` }}
                />
              </div>
              <span className="tnum w-6 text-right font-semibold">{vertical.count}</span>
            </div>
          ))}
          <p className="pt-1 text-xs text-ink-faint">
            {data.totals.promosReady} promo videos rendered · {data.totals.runs} workflow runs recorded · {data.totals.owners} owner accounts
          </p>
        </div>
      </Section>

      <Section title="Businesses" description="Newest first. Each row shows the owner, the vertical, publishing state and how much activity the business has.">
        {data.businesses.length === 0 ? (
          <EmptyState title="No businesses yet" description="The first owner to finish setup will appear here." />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-paper text-left text-[0.6875rem] uppercase tracking-[0.12em] text-ink-faint">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Business</th>
                  <th className="px-4 py-2.5 font-semibold">Type</th>
                  <th className="px-4 py-2.5 font-semibold">Owner</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Leads</th>
                  <th className="px-4 py-2.5 font-semibold">Live flows</th>
                  <th className="px-4 py-2.5 font-semibold">Promo</th>
                  <th className="px-4 py-2.5 font-semibold">Storefront</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-paper-2">
                {data.businesses.map(business => (
                  <tr key={business.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{business.name}</p>
                      <p className="text-xs text-ink-faint">
                        /s/{business.slug}
                        {business.isSample ? " · sample" : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-ink-soft">{business.typeLabel}</td>
                    <td className="px-4 py-3 text-ink-soft">{business.ownerName}</td>
                    <td className="px-4 py-3">
                      <StatusPill tone={business.status === "published" ? "success" : "neutral"}>
                        {business.status === "published" ? "Published" : "Draft"}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-3 tnum">
                      {business.leads}
                      <span className="ml-1 text-xs text-ink-faint">({business.leadsThisWeek} new)</span>
                    </td>
                    <td className="px-4 py-3 tnum">
                      {business.liveWorkflows}/{business.workflows}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill tone={business.promoStatus === "ready" ? "success" : "neutral"} dot={false}>
                        {business.promoStatus === "none" ? "—" : business.promoStatus}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-3">
                      {business.status === "published" && (
                        <a
                          href={`/s/${business.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-clay hover:text-clay-dark"
                        >
                          Open <ArrowUpRight className="h-3 w-3" />
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="grid gap-10 lg:grid-cols-2">
        <Section title="Recent enquiries" description="Across every business, newest first.">
          {data.recentLeads.length === 0 ? (
            <EmptyState title="No enquiries yet" description="Storefront enquiries land here in real time." />
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-paper-2">
              {data.recentLeads.map(lead => (
                <li key={lead.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{lead.name}</p>
                    <p className="text-xs text-ink-faint">
                      {lead.businessName} · {lead.category ?? "not categorised"} ·{" "}
                      {new Date(lead.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  </div>
                  <StatusPill tone={LEAD_TONE[lead.status] ?? "neutral"}>{lead.status.replace("_", " ")}</StatusPill>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Recent automation runs" description="Every node is logged per run.">
          {data.recentRuns.length === 0 ? (
            <EmptyState title="No runs yet" description="Dry tests and live enquiries will show here." />
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-paper-2">
              {data.recentRuns.map(run => (
                <li key={run.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {run.workflowName} <span className="text-xs font-normal text-ink-faint">· {run.businessName}</span>
                    </p>
                    <p className="text-xs text-ink-faint">
                      Run #{run.id} · {run.trigger} ·{" "}
                      {new Date(run.startedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  </div>
                  <StatusPill tone={RUN_TONE[run.status] ?? "neutral"}>{run.status.replace("_", " ")}</StatusPill>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <p className="text-xs text-ink-faint">
        Need the owner view?{" "}
        <Link href="/app">
          <a className="font-semibold text-clay">Back to your business</a>
        </Link>
        .
      </p>
    </div>
  );
}
