import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ArrowUpRight,
  BookOpen,
  Coffee,
  Inbox,
  LayoutGrid,
  LogOut,
  Menu,
  ShieldCheck,
  Store,
  Video,
  Workflow,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";

const NAV: {
  href: string;
  label: string;
  icon: typeof LayoutGrid;
  index: string;
  group: "Workspace" | "Customers" | "Automate" | "Platform";
  adminOnly?: boolean;
}[] = [
  { href: "/app", label: "Overview", icon: LayoutGrid, index: "01", group: "Workspace" },
  { href: "/app/setup", label: "Business profile", icon: Coffee, index: "02", group: "Workspace" },
  { href: "/app/storefront", label: "Storefront studio", icon: Store, index: "03", group: "Workspace" },
  { href: "/app/promo", label: "Promo video", icon: Video, index: "04", group: "Workspace" },
  { href: "/app/leads", label: "Lead inbox", icon: Inbox, index: "05", group: "Customers" },
  { href: "/app/automations", label: "Automations", icon: Workflow, index: "06", group: "Automate" },
  { href: "/app/guide", label: "Demo guide", icon: BookOpen, index: "07", group: "Platform" },
  { href: "/app/admin", label: "Platform admin", icon: ShieldCheck, index: "08", group: "Platform", adminOnly: true },
];

const GROUPS: ("Workspace" | "Customers" | "Automate" | "Platform")[] = ["Workspace", "Customers", "Automate", "Platform"];

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const businessQuery = trpc.business.get.useQuery(undefined, { enabled: Boolean(user) });
  const business = businessQuery.data?.business;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <div className="flex flex-col items-center gap-4">
          <Wordmark />
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-clay" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <SignedOut />;
  }

  const isAdmin = (user as { role?: string }).role === "admin";
  const items = NAV.filter(item => !item.adminOnly || isAdmin);

  const nav = (
    <nav className="flex flex-col gap-4">
      {GROUPS.map(group => {
        const groupItems = items.filter(item => item.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div key={group}>
            <p className="mb-1 px-3 text-[0.5625rem] font-semibold uppercase tracking-[0.2em] text-ink-faint">{group}</p>
            <div className="flex flex-col gap-0.5">
              {groupItems.map(item => {
                const active = item.href === "/app" ? location === "/app" : location.startsWith(item.href);
                return (
                  <Link key={item.href} href={item.href}>
                    <a
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "group flex items-center gap-3 rounded-md px-3 py-2 text-[0.875rem] transition-colors",
                        active ? "bg-paper-2 text-ink shadow-[inset_0_0_0_1px_var(--color-line)]" : "text-ink-soft hover:bg-paper-2/70 hover:text-ink",
                      )}
                    >
                      <span className={cn("tnum w-5 text-[0.625rem] font-semibold tracking-widest", active ? "text-clay" : "text-ink-faint")}>
                        {item.index}
                      </span>
                      <item.icon className={cn("h-4 w-4", active ? "text-clay" : "text-ink-faint group-hover:text-ink-soft")} />
                      <span className="font-medium">{item.label}</span>
                    </a>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-paper text-ink">
      <div className="mx-auto flex min-h-screen w-full max-w-[1560px]">
        {/* Ledger sidebar */}
        <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col justify-between border-r border-line px-5 py-6 lg:flex">
          <div>
            <Link href="/app">
              <a className="inline-block">
                <Wordmark />
              </a>
            </Link>
            <div className="rule-tick my-6" />
            {nav}
          </div>
          <div className="space-y-4">
            <div className="rule-tick" />
            <div className="space-y-1 px-1">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-ink-faint">Signed in</p>
              <p className="truncate text-sm font-medium">{user.name || "Owner"}</p>
              {business && (
                <p className="truncate text-xs text-ink-soft">
                  {business.name} · /s/{business.slug}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {business?.status === "published" && (
                <Link href={`/s/${business.slug}`}>
                  <a className="inline-flex items-center gap-1 text-xs font-semibold text-clay hover:text-clay-dark">
                    Storefront <ArrowUpRight className="h-3 w-3" />
                  </a>
                </Link>
              )}
              <button
                onClick={() => logout()}
                className="ml-auto inline-flex items-center gap-1 text-xs text-ink-faint transition-colors hover:text-rust"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile header */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-paper/95 px-4 py-3 backdrop-blur lg:hidden">
            <Link href="/app">
              <a>
                <Wordmark compact />
              </a>
            </Link>
            <button
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
          </header>

          {mobileOpen && (
            <div className="fixed inset-0 z-50 bg-paper px-5 py-5 lg:hidden">
              <div className="flex items-center justify-between">
                <Wordmark />
                <button
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line"
                  aria-label="Close menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="rule-tick my-5" />
              {nav}
              <div className="rule-tick my-5" />
              <button onClick={() => logout()} className="text-sm text-ink-soft">
                Sign out
              </button>
            </div>
          )}

          <main className="flex-1 px-4 pb-20 pt-6 sm:px-8 lg:px-12 lg:pt-10">{children}</main>
        </div>
      </div>
    </div>
  );
}

function SignedOut() {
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
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo sign-in failed.");
      setPending(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-6">
      <div className="w-full max-w-sm space-y-6">
        <Wordmark />
        <div>
          <h1 className="display-lg">Sign in to manage your business</h1>
          <p className="lede mt-2 text-sm">Your leads, workflows and run history stay private to your account.</p>
        </div>
        <div className="space-y-3">
          <Button className="w-full" onClick={() => startLogin()}>
            Continue with Manus
          </Button>
          <Button variant="outline" className="w-full" onClick={enterDemo} disabled={pending}>
            {pending ? "Opening demo café…" : "Open the demo café"}
          </Button>
          {error && <p className="text-sm text-rust">{error}</p>}
        </div>
      </div>
    </div>
  );
}
