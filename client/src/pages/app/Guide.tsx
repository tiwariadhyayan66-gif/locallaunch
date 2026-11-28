import { PageHeader, Section } from "@/components/app/PageHeader";
import { StatusPill } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { ArrowUpRight } from "lucide-react";
import { Link } from "wouter";

const STEPS = [
  {
    title: "Open the sample café",
    body: "Kaffa & Co. is seeded with a full profile, eight menu items with prices, five approved photos, and English plus Kannada copy.",
    href: "/app",
    cta: "Overview",
  },
  {
    title: "View the storefront",
    body: "The public page shows only approved content. Try the EN / ಕನ್ನಡ toggle — the Kannada page has its own approved copy, not a machine translation shown live.",
    href: "/s/kaffa-co",
    cta: "Open /s/kaffa-co",
    external: true,
  },
  {
    title: "Preview or download the promo",
    body: "A real 720×1280 MP4 rendered with ffmpeg from the approved photos, with your prices on screen, a QR code on the final card and an original music bed mixed in. Pick warm, upbeat or calm before rendering.",
    href: "/app/promo",
    cta: "Promo studio",
  },
  {
    title: "Submit a sample enquiry",
    body: "On the storefront, send an enquiry. It lands in the private inbox; Lead Rescue categorises it and drafts a reply within seconds.",
    href: "/s/kaffa-co#menu",
    cta: "Enquiry form",
    external: true,
  },
  {
    title: "Inspect the AI categorisation and draft",
    body: "Open Leads. You can see the category, the reason, and the draft written only from the approved profile. Edit it if you like.",
    href: "/app/leads",
    cta: "Leads",
  },
  {
    title: "Approve or copy the reply",
    body: "Approving finishes the paused run and schedules a follow-up reminder. 'Copy for WhatsApp' puts the reply on your clipboard — no message is sent automatically.",
    href: "/app/leads",
    cta: "Approve a reply",
  },
  {
    title: "View the workflow run history",
    body: "Open Lead Rescue to see every node: inputs, outputs, timings and errors. Run a fresh dry test, or inspect the paused run from the sample enquiry.",
    href: "/app/automations",
    cta: "Automations",
  },
  {
    title: "Try another vertical",
    body: "Open the gym storefront (/s/iron-yard-fitness) and the coaching centre (/s/scholar-academy). Same product, different language: classes and fees instead of a menu, membership enquiries instead of table bookings.",
    href: "/s/iron-yard-fitness",
    cta: "Open /s/iron-yard-fitness",
    external: true,
  },
  {
    title: "Check the platform admin view",
    body: "The demo owner has admin rights. The admin dashboard lists every business on the instance — café, gym and coaching centre — with enquiries, live automations, promo status and recent runs side by side.",
    href: "/app/admin",
    cta: "Platform admin",
  },
];

export default function Guide() {
  const list = trpc.workflows.list.useQuery();
  const leadRescue = list.data?.find(item => item.workflow.isDefault);

  return (
    <div className="space-y-12">
      <PageHeader
        eyebrow="Demo · 07"
        title="Show the whole product in ten minutes"
        description="This is the path to follow when presenting LocalLaunch. Every step uses real data and real server actions — nothing is a mock-up."
        actions={
          leadRescue && (
            <Link href={`/app/automations/${leadRescue.workflow.id}`}>
              <a>
                <Button>
                  Open Lead Rescue <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </a>
            </Link>
          )
        }
      />

      <ol className="grid gap-4 md:grid-cols-2">
        {STEPS.map((step, index) => (
          <li key={step.title} className="card-paper flex flex-col gap-3 p-5">
            <div className="flex items-baseline justify-between">
              <span className="eyebrow tnum">Step {String(index + 1).padStart(2, "0")}</span>
              {index === 2 && <StatusPill tone="success">Real MP4</StatusPill>}
            </div>
            <h2 className="display-md text-[1.2rem]">{step.title}</h2>
            <p className="text-sm leading-relaxed text-ink-soft">{step.body}</p>
            {step.external ? (
              <a href={step.href} target="_blank" rel="noreferrer" className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-clay hover:text-clay-dark">
                {step.cta} <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            ) : (
              <Link href={step.href}>
                <a className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-clay hover:text-clay-dark">{step.cta} →</a>
              </Link>
            )}
          </li>
        ))}
      </ol>

      <Section title="What is real, and what needs a connection" description="LocalLaunch never reports an action it did not take.">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card-paper p-5">
            <p className="text-sm font-semibold text-sage">Working end to end</p>
            <ul className="mt-2 space-y-1.5 text-sm text-ink-soft">
              <li>Enquiries saved to the owner's private inbox</li>
              <li>AI categorisation and fact-locked draft replies</li>
              <li>Approval step that pauses and resumes a real run</li>
              <li>Editable workflow graph with typed nodes</li>
              <li>Dry tests with node-by-node logs and deduplication</li>
              <li>Server-rendered 30-second MP4 with music, motion and QR</li>
              <li>Six business types: café, bakery, restaurant, gym, coaching centre, salon</li>
              <li>Read-only platform admin view with per-business activity</li>
              <li>Published storefront with EN/KN content and QR code</li>
            </ul>
          </div>
          <div className="card-paper p-5">
            <p className="text-sm font-semibold text-gold">Needs a connection first</p>
            <ul className="mt-2 space-y-1.5 text-sm text-ink-soft">
              <li>Email, WhatsApp Business and Google Sheets sends</li>
              <li>
                Until a connector is authorised, workflows show <span className="font-semibold">needs_connection</span> with setup
                steps, and replies are handed to you to copy.
              </li>
              <li>Follow-up reminders appear in the dashboard; no SMS or email is claimed to be sent.</li>
            </ul>
          </div>
        </div>
      </Section>
    </div>
  );
}
