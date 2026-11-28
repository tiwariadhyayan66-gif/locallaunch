import { Eyebrow, Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "wouter";

const PHOTO = "/manus-storage/async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-5.webp";

export default function Login() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enterDemo = async () => {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/demo/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ origin: window.location.origin }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Demo sign-in failed.");
      }
      await utils.auth.me.invalidate();
      setLocation("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo sign-in failed.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-2">
      <div className="flex flex-col justify-between px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Link href="/">
            <a>
              <Wordmark />
            </a>
          </Link>
          <Link href="/">
            <a className="inline-flex items-center gap-1 text-xs text-ink-soft hover:text-ink">
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </a>
          </Link>
        </div>

        <div className="mx-auto w-full max-w-sm py-16">
          <Eyebrow>Owner sign in</Eyebrow>
          <h1 className="display-lg mt-4">Manage your business, privately.</h1>
          <p className="lede mt-3 text-sm">
            Leads, workflow settings, photos and run history are visible only to the signed-in owner.
          </p>

          <div className="mt-8 space-y-3">
            {user ? (
              <Button className="w-full" onClick={() => setLocation("/app")}>
                Continue to dashboard
              </Button>
            ) : (
              <Button className="w-full" onClick={() => startLogin()}>
                Continue with Manus
              </Button>
            )}
            <Button variant="outline" className="w-full" onClick={enterDemo} disabled={pending}>
              {pending ? "Opening the demo café…" : "Use the demo account"}
            </Button>
            {error && <p className="text-sm text-rust">{error}</p>}
          </div>

          <div className="mt-8 rounded-md border border-line bg-paper-2 p-4">
            <p className="text-[0.8125rem] font-semibold">Demo account</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">
              One click signs you in as Meera Rao of Kaffa &amp; Co., a seeded sample café with a published page, an
              enquiry waiting for approval and Lead Rescue running live. No signup, no password.
            </p>
          </div>
        </div>

        <p className="text-xs text-ink-faint">LocalLaunch · For cafés, gyms, coaching centres and salons in India</p>
      </div>

      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <img src={PHOTO} alt="Café shopfront in the morning" className="absolute inset-0 h-full w-full object-cover opacity-90" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 to-transparent p-10">
          <p className="max-w-sm font-display text-[1.6rem] leading-snug text-paper">
            “Every reply waits for me. That is the part I trust.”
          </p>
          <p className="mt-3 text-xs uppercase tracking-[0.16em] text-paper/60">Meera Rao · Kaffa &amp; Co.</p>
        </div>
      </div>
    </div>
  );
}
