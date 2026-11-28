import { Wordmark } from "@/components/brand";
import { StorefrontView, type StorefrontData } from "@/components/storefront/StorefrontView";
import { trpc } from "@/lib/trpc";
import { ArrowLeft } from "lucide-react";
import { useEffect } from "react";
import { Link } from "wouter";
import NotFound from "./NotFound";

export default function Storefront({ params }: { params: { slug: string } }) {
  const query = trpc.storefront.get.useQuery({ slug: params.slug }, { retry: false });

  useEffect(() => {
    if (query.data) document.title = `${query.data.business.name} — ${query.data.business.neighborhood ?? "India"}`;
  }, [query.data]);

  if (query.isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper-2">
        <Wordmark />
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-clay" />
        <p className="text-sm text-ink-soft">Opening the storefront…</p>
      </div>
    );
  }

  if (query.error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper-2 px-6 text-center">
        <Wordmark />
        <p className="text-sm text-rust">This page could not be loaded: {query.error.message}</p>
        <button onClick={() => query.refetch()} className="text-sm font-semibold text-clay">
          Try again
        </button>
      </div>
    );
  }

  if (!query.data) {
    return (
      <div className="min-h-screen bg-paper-2">
        <div className="mx-auto max-w-lg px-6 py-24 text-center">
          <Wordmark />
          <h1 className="display-lg mt-8">This storefront is not published yet.</h1>
          <p className="lede mt-3 text-sm">
            The owner has not approved and published this page. If this is your business, sign in to finish setup.
          </p>
          <div className="mt-6 flex items-center justify-center gap-4">
            <Link href="/login">
              <a className="text-sm font-semibold text-clay">Owner sign in</a>
            </Link>
            <Link href="/">
              <a className="inline-flex items-center gap-1 text-sm text-ink-soft">
                <ArrowLeft className="h-3.5 w-3.5" /> LocalLaunch
              </a>
            </Link>
          </div>
        </div>
        <div className="hidden">
          <NotFound />
        </div>
      </div>
    );
  }

  return <StorefrontView data={query.data as StorefrontData} />;
}
