import { Eyebrow, RuleTick, Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "wouter";

const HERO = "/manus-storage/async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-1.webp";
const COUNTER = "/manus-storage/async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-2.webp";
const BUNS = "/manus-storage/async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-3.webp";
const STOREFRONT = "/manus-storage/async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-5.webp";

export default function Landing() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [pending, setPending] = useState(false);
  const utils = trpc.useUtils();

  const openDemo = async () => {
    setPending(true);
    try {
      if (!user) {
        const response = await fetch("/api/demo/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ origin: window.location.origin }),
        });
        if (!response.ok) throw new Error("Demo sign-in failed");
        await utils.auth.me.invalidate();
      }
      setLocation("/app");
    } catch {
      setLocation("/login");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-line">
        <div className="container flex h-16 items-center justify-between">
          <Wordmark />
          <nav className="flex items-center gap-5 text-sm">
            <a href="#how" className="hidden text-ink-soft transition-colors hover:text-ink sm:block">
              How it works
            </a>
            <Link href="/s/kaffa-co">
              <a className="hidden items-center gap-1 text-ink-soft transition-colors hover:text-ink sm:inline-flex">
                Sample café <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </Link>
            <Button size="sm" onClick={() => (user ? setLocation("/app") : setLocation("/login"))}>
              {user ? "Open dashboard" : "Sign in"}
            </Button>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="container grid gap-10 py-12 lg:grid-cols-12 lg:gap-8 lg:py-20">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <Eyebrow>For cafés, gyms, coaching centres &amp; salons in India</Eyebrow>
            <h1 className="display-xl mt-5 max-w-[15ch] text-balance">
              Your shop, on the internet, in your own words.
            </h1>
            <p className="lede mt-6 max-w-[46ch]">
              LocalLaunch turns the details you already keep — hours, your menu or class list, prices, photos — into a
              public storefront, a 30-second promo with music, and an assistant that drafts replies to enquiries.
              Nothing goes live until you say yes.
            </p>
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={openDemo} disabled={pending} className="group">
              {pending ? "Opening…" : "Walk through the live demo"}
              <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Button>
            <Link href="/s/kaffa-co">
              <a className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-semibold text-ink-soft hover:text-ink">
                See the live sample page <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </Link>
          </div>
          <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-line pt-6">
            {[
              ["3–8", "photos, one page"],
              ["30s", "vertical promo"],
              ["1", "workflow running"],
            ].map(([value, label]) => (
              <div key={label}>
                <dt className="font-display text-2xl tnum">{value}</dt>
                <dd className="mt-1 text-xs text-ink-soft">{label}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="lg:col-span-5">
          <div className="photo-frame aspect-[4/5]">
            <img src={HERO} alt="Morning light inside a neighbourhood café" className="h-full w-full object-cover" loading="eager" />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-ink-faint">
            <span>Kaffa &amp; Co., Jayanagar 4th Block</span>
            <span className="tnum">12° 55′ N</span>
          </div>
        </div>
      </section>

      {/* Three pillars */}
      <section className="border-y border-line bg-paper-2">
        <div className="container grid gap-px py-14 md:grid-cols-3">
          {[
            {
              n: "01",
              title: "A storefront that sounds like you",
              body: "Copy is drafted from your approved profile only — prices, hours and claims are never invented. You read it, edit it, approve it.",
            },
            {
              n: "02",
              title: "A promo you can actually post",
              body: "A real 30-second 9:16 MP4, rendered from your photos with readable captions and your exact menu prices, in English or Kannada.",
            },
            {
              n: "03",
              title: "Automations with a human in the loop",
              body: "Describe a repetitive task; get an editable workflow with typed steps. Lead Rescue categorises each enquiry and drafts a reply for your approval.",
            },
          ].map(pillar => (
            <article key={pillar.n} className="px-0 py-6 md:px-8 md:py-0">
              <span className="eyebrow tnum">{pillar.n}</span>
              <h2 className="display-md mt-3 text-[1.35rem]">{pillar.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">{pillar.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Photo band */}
      <section className="container py-16">
        <div className="grid items-end gap-6 lg:grid-cols-12">
          <div className="photo-frame aspect-[5/4] lg:col-span-7">
            <img src={COUNTER} alt="Filter coffee served in a steel dabara" className="h-full w-full object-cover" loading="lazy" />
          </div>
          <div className="lg:col-span-5">
            <div className="photo-frame aspect-[4/3]">
              <img src={BUNS} alt="Cardamom buns on a bakery tray" className="h-full w-full object-cover" loading="lazy" />
            </div>
            <blockquote className="mt-8 border-l border-clay pl-5">
              <p className="font-display text-[1.5rem] leading-snug">
                “Nothing goes live until you say yes.”
              </p>
              <footer className="mt-3 text-xs uppercase tracking-[0.16em] text-ink-faint">The rule behind every screen</footer>
            </blockquote>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-line">
        <div className="container grid gap-10 py-16 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Eyebrow>How it works</Eyebrow>
            <h2 className="display-lg mt-4">Six steps, one afternoon.</h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-soft">
              Built for a shop owner, not a marketing team. Every screen shows what is approved, what is waiting,
              and what has actually run.
            </p>
            <Button className="mt-6" variant="outline" onClick={openDemo}>
              Try it with sample data
            </Button>
          </div>
          <ol className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:col-span-8">
            {[
              ["Enter your details", "Name, hours, your menu or classes and prices, contact number, 3–8 photos."],
              ["Review the copy", "AI drafts from your facts; anything unsupported is flagged for you."],
              ["Publish the page", "One link, one QR code, a WhatsApp button and an enquiry form."],
              ["Render the promo", "A real MP4 with music, motion and captions in English or Kannada."],
              ["Describe a task", "Six questions; the designer returns an editable workflow."],
              ["Approve each reply", "Lead Rescue pauses before anything reaches a customer."],
            ].map(([title, body], index) => (
              <li key={title} className="border-t border-line pt-4">
                <span className="eyebrow tnum">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="mt-2 text-[1.05rem] font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{body}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="container pb-16">
          <div className="rounded-lg border border-line bg-paper-2 p-5">
            <p className="eyebrow">Same product, other businesses</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                { href: "/s/kaffa-co", label: "Café", name: "Kaffa & Co.", note: "Menu, hours, Kannada page" },
                { href: "/s/iron-yard-fitness", label: "Gym", name: "Iron Yard Fitness", note: "Plans, class fees, trials" },
                { href: "/s/scholar-academy", label: "Coaching centre", name: "Scholar Academy", note: "Batches, fees, demo class" },
              ].map(example => (
                <a
                  key={example.href}
                  href={example.href}
                  className="group rounded-md border border-line bg-paper px-4 py-3 transition-colors hover:border-line-strong"
                >
                  <span className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-clay">{example.label}</span>
                  <span className="mt-1 block font-display text-[1.05rem]">{example.name}</span>
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-ink-soft">
                    {example.note} <ArrowUpRight className="h-3 w-3 text-ink-faint transition-transform group-hover:-translate-y-0.5" />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Closing */}
      <section className="border-t border-line bg-ink text-paper">
        <div className="container grid items-center gap-8 py-16 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <Eyebrow className="text-paper/50">The demo café</Eyebrow>
            <h2 className="display-lg mt-4 text-paper">Kaffa &amp; Co. is already set up.</h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-paper/70">
              A published storefront, an approved English and Kannada page, a rendered promo, one enquiry waiting for
              approval, and Lead Rescue running live. Open it and follow the same path a real owner would.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button onClick={openDemo} className="bg-paper text-ink hover:bg-paper-2">
                Open the demo dashboard
              </Button>
              <Link href="/s/kaffa-co">
                <a className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-paper/80 hover:text-paper">
                  Public sample page <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="photo-frame aspect-[4/3] border border-paper/10">
              <img src={STOREFRONT} alt="Café shopfront on a quiet Bengaluru street" className="h-full w-full object-cover" loading="lazy" />
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-paper">
        <div className="container flex flex-col gap-3 py-8 text-xs text-ink-faint sm:flex-row sm:items-center sm:justify-between">
          <Wordmark compact />
          <p>Made for cafés, gyms, coaching centres and salons. No payments, no delivery, no noise.</p>
        </div>
        <RuleTick />
      </footer>
    </div>
  );
}
