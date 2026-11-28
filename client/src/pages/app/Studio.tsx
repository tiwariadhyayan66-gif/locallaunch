import { ErrorBlock, LoadingBlock, PageHeader, Section } from "@/components/app/PageHeader";
import { EmptyState, Field, StatusPill } from "@/components/brand";
import { StorefrontView, type StorefrontData } from "@/components/storefront/StorefrontView";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";

import type { ContentDraft, ContentPayload } from "../../../../drizzle/schema";
import { Check, Copy, Download, ExternalLink, Languages, RefreshCw, Star } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

const STATUS: Record<string, { label: string; tone: "neutral" | "success" | "warning" | "info" }> = {
  draft: { label: "Draft", tone: "neutral" },
  needs_review: { label: "Needs review", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
};

export default function Studio() {
  const businessQuery = trpc.business.get.useQuery();
  const contentQuery = trpc.content.list.useQuery();
  const utils = trpc.useUtils();
  const [language, setLanguage] = useState<"en" | "kn">("en");

  const publish = trpc.business.publish.useMutation({
    onSuccess: async () => {
      toast.success("Storefront published. Your link is live.");
      await Promise.all([utils.business.get.invalidate(), utils.dashboard.summary.invalidate()]);
    },
    onError: error => toast.error(error.message),
  });
  const unpublish = trpc.business.unpublish.useMutation({
    onSuccess: async () => {
      toast.success("Storefront unpublished. The public link now shows a private notice.");
      await utils.business.get.invalidate();
    },
  });
  const generate = trpc.content.generateStorefront.useMutation({
    onSuccess: async result => {
      toast.success(result.claims.length > 0 ? "Draft ready — some claims need your review." : "Draft ready for review.");
      await utils.content.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  const generatePromo = trpc.content.generatePromoCaptions.useMutation({
    onSuccess: async result => {
      toast.success(result.claims.length > 0 ? "Promo captions drafted — check the flagged claims." : "Promo captions drafted.");
      await utils.content.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const business = businessQuery.data?.business;
  const media = businessQuery.data?.media ?? [];
  const drafts = contentQuery.data ?? [];
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const storefrontUrl = business ? `${origin}/s/${business.slug}` : "";

  const storefrontDraft = drafts.find(d => d.kind === "storefront" && d.language === language);
  const promoDraft = drafts.find(d => d.kind === "promo" && d.language === language);

  if (businessQuery.isLoading) return <LoadingBlock label="Loading the storefront studio…" />;
  if (businessQuery.error) return <ErrorBlock message={businessQuery.error.message} onRetry={() => businessQuery.refetch()} />;
  if (!business) {
    return (
      <div className="space-y-8">
        <PageHeader eyebrow="Storefront · 03" title="No profile yet" description="Complete setup before writing the page." />
        <EmptyState title="Start with setup" description="The storefront is generated from your approved profile facts." />
      </div>
    );
  }

  const approvedDrafts = drafts.filter(d => d.status === "approved");
  const approvedPhotos = media.filter(m => m.approved);

  return (
    <div className="space-y-12">
      <PageHeader
        eyebrow="Storefront · 03"
        title="Your public page"
        description="AI drafts the copy from your profile. Nothing is published until you approve the copy and at least one photo."
        status={{
          label: business.status === "published" ? "Published" : "Draft",
          tone: business.status === "published" ? "success" : "neutral",
        }}
        actions={
          <>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Preview
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[92vh] max-w-[440px] overflow-y-auto p-0">
                <DialogHeader className="px-4 pt-4">
                  <DialogTitle className="font-display text-lg">Mobile preview</DialogTitle>
                </DialogHeader>
                <div className="scale-[0.98] origin-top">
                  <PreviewFrame />
                </div>
              </DialogContent>
            </Dialog>
            {business.status === "published" ? (
              <Button variant="outline" onClick={() => unpublish.mutate()} disabled={unpublish.isPending}>
                Unpublish
              </Button>
            ) : (
              <Button onClick={() => publish.mutate()} disabled={publish.isPending}>
                {publish.isPending ? "Publishing…" : "Publish storefront"}
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-8">
          <Section
            title="Approved copy"
            description="Edit anything before approving. Translations are drafted from the approved original and need their own approval."
            aside={
              <div className="flex items-center rounded-full border border-line p-0.5 text-xs font-semibold">
                {(["en", "kn"] as const).map(code => (
                  <button
                    key={code}
                    onClick={() => setLanguage(code)}
                    className={language === code ? "rounded-full bg-ink px-3 py-1 text-paper" : "rounded-full px-3 py-1 text-ink-soft"}
                  >
                    {code === "en" ? "English" : "ಕನ್ನಡ"}
                  </button>
                ))}
              </div>
            }
          >
            {storefrontDraft ? (
              <DraftEditor draft={storefrontDraft} key={storefrontDraft.id} />
            ) : (
              <EmptyState
                title={`No ${language === "en" ? "English" : "Kannada"} copy yet`}
                description="Generate a draft from your approved profile. You can edit every line before approving."
                action={
                  <Button onClick={() => generate.mutate({ language })} disabled={generate.isPending}>
                    {generate.isPending ? "Writing…" : "Write the copy"}
                  </Button>
                }
              />
            )}

            <div className="mt-6 rounded-lg border border-line bg-paper-2 p-4">
              <p className="text-sm font-semibold">Promo captions · {language === "en" ? "English" : "Kannada"}</p>
              <p className="mt-1 text-xs text-ink-soft">
                These six captions are burned into the 30-second video. They must be approved before the renderer will use them.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <StatusPill tone={promoDraft ? STATUS[promoDraft.status].tone : "neutral"}>
                  {promoDraft ? STATUS[promoDraft.status].label : "Not drafted"}
                </StatusPill>
                <Button size="sm" variant="outline" onClick={() => generatePromo.mutate({ language })} disabled={generatePromo.isPending}>
                  {generatePromo.isPending ? "Writing…" : promoDraft ? "Write again" : "Write captions"}
                </Button>
                {promoDraft && promoDraft.status !== "approved" && <PromoApprove id={promoDraft.id} />}
              </div>
              {promoDraft?.payload.promoCaptions && (
                <ol className="mt-3 space-y-1 text-xs text-ink-soft">
                  {promoDraft.payload.promoCaptions.map((caption, index) => (
                    <li key={index} className="flex gap-2">
                      <span className="tnum text-ink-faint">{index + 1}.</span>
                      <span>
                        <span className="font-semibold text-ink">{caption.title}</span> — {caption.body}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </Section>

          <Section
            title="Photos on the page"
            description={`${approvedPhotos.length} of ${media.length} approved. The hero photo is used first on the page and in the promo.`}
          >
            {media.length === 0 ? (
              <EmptyState title="No photos yet" description="Upload 3–8 photos in Setup." />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {media.map(photo => (
                  <figure key={photo.id} className="overflow-hidden rounded-lg border border-line bg-paper-2">
                    <div className="relative aspect-[4/3]">
                      <img src={`/manus-storage/${photo.storageKey}`} alt={photo.caption ?? ""} className="h-full w-full object-cover" />
                      {photo.isHero && (
                        <span className="absolute left-2 top-2">
                          <StatusPill tone="info" dot={false}>
                            Hero
                          </StatusPill>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 border-t border-line px-2 py-1.5">
                      <button
                        onClick={async () => {
                          await utils.client.media.update.mutate({ id: photo.id, approved: !photo.approved });
                          await utils.business.get.invalidate();
                        }}
                        className={`inline-flex items-center gap-1 text-[0.6875rem] font-semibold ${
                          photo.approved ? "text-sage" : "text-gold"
                        }`}
                      >
                        <Check className="h-3 w-3" /> {photo.approved ? "Approved" : "Approve"}
                      </button>
                      <button
                        onClick={async () => {
                          await utils.client.media.setHero.mutate({ id: photo.id });
                          await utils.business.get.invalidate();
                          toast.success("Hero photo updated.");
                        }}
                        className={`inline-flex items-center gap-1 text-[0.6875rem] font-semibold ${photo.isHero ? "text-clay" : "text-ink-faint hover:text-ink"}`}
                      >
                        <Star className="h-3 w-3" fill={photo.isHero ? "currentColor" : "none"} /> Hero
                      </button>
                    </div>
                  </figure>
                ))}
              </div>
            )}
          </Section>
        </div>

        <aside className="space-y-8 lg:col-span-4">
          <ShareCard url={storefrontUrl} published={business.status === "published"} slug={business.slug} />
          <div className="card-paper space-y-3 p-5">
            <p className="text-sm font-semibold">Publishing rules</p>
            <ul className="space-y-2 text-xs leading-relaxed text-ink-soft">
              <li className="flex gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" /> At least one menu item with a price
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" /> At least one approved photo
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" /> Approved storefront copy in at least one language
              </li>
            </ul>
            <p className="border-t border-line pt-3 text-xs text-ink-faint">
              {approvedDrafts.length} approved draft{approvedDrafts.length === 1 ? "" : "s"} · {approvedPhotos.length} approved photo
              {approvedPhotos.length === 1 ? "" : "s"}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function PreviewFrame() {
  const businessQuery = trpc.business.get.useQuery();
  const contentQuery = trpc.content.list.useQuery();
  const data = businessQuery.data;
  if (!data) return <LoadingBlock label="Building preview…" />;
  const approved = (lang: "en" | "kn") =>
    contentQuery.data?.find(d => d.kind === "storefront" && d.language === lang && d.status === "approved")?.payload ?? null;
  const preview: StorefrontData = {
    business: {
      name: data.business.name,
      type: data.business.type,
      tagline: data.business.tagline,
      description: data.business.description,
      neighborhood: data.business.neighborhood,
      address: data.business.address,
      hours: data.business.hours,
      phone: data.business.phone,
      whatsapp: data.business.whatsapp,
      language: data.business.language,
      slug: data.business.slug,
      isSample: data.business.isSample,
    },
    menu: data.menu.map(m => ({
      id: m.id,
      name: m.name,
      nameKn: m.nameKn,
      description: m.description,
      price: m.price,
      category: m.category,
      isHighlight: m.isHighlight,
    })),
    media: data.media.filter(m => m.approved).map(m => ({ id: m.id, url: `/manus-storage/${m.storageKey}`, caption: m.caption, isHero: m.isHero })),
    content: { en: approved("en") as StorefrontData["content"]["en"], kn: approved("kn") as StorefrontData["content"]["kn"] },
  };
  return (
    <div className="pointer-events-none origin-top scale-[0.62] -mb-[38%] w-[160%]">
      <StorefrontView data={preview} preview />
    </div>
  );
}

function ShareCard({ url, published, slug }: { url: string; published: boolean; slug: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, { margin: 1, width: 512, color: { dark: "#221D19", light: "#FCFAF6" } })
      .then(data => active && setQr(data))
      .catch(() => active && setQr(null));
    return () => {
      active = false;
    };
  }, [url]);

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    toast.success("Share link copied.");
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="card-paper p-5">
      <p className="eyebrow">Share</p>
      <p className="mt-2 break-all text-sm font-medium">/s/{slug}</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="outline" onClick={copy} className="flex-1">
          {copied ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />} Copy link
        </Button>
        <a href={`/s/${slug}`} target="_blank" rel="noreferrer">
          <Button size="sm" variant="outline">
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </a>
      </div>
      {qr ? (
        <div className="mt-5 flex flex-col items-center gap-2 rounded-md border border-line bg-paper-2 p-4">
          <img src={qr} alt="QR code for the storefront" className="h-40 w-40" />
          <p className="text-center text-xs text-ink-soft">Scan to open the menu</p>
          <a href={qr} download={`${slug}-qr.png`} className="inline-flex items-center gap-1 text-xs font-semibold text-clay">
            <Download className="h-3.5 w-3.5" /> Download PNG
          </a>
        </div>
      ) : (
        <p className="mt-5 text-xs text-ink-faint">QR code unavailable in this browser.</p>
      )}
      {!published && (
        <p className="mt-3 text-xs text-gold">The QR points to a page that is not published yet. Publish first, then print it.</p>
      )}
    </div>
  );
}

function PromoApprove({ id }: { id: number }) {
  const utils = trpc.useUtils();
  const approve = trpc.content.approve.useMutation({
    onSuccess: async () => {
      toast.success("Promo captions approved.");
      await utils.content.list.invalidate();
    },
  });
  return (
    <Button size="sm" onClick={() => approve.mutate({ id })} disabled={approve.isPending}>
      Approve captions
    </Button>
  );
}

function DraftEditor({ draft }: { draft: ContentDraft }) {
  const utils = trpc.useUtils();
  const [payload, setPayload] = useState<ContentPayload>(draft.payload);
  const [dirty, setDirty] = useState(false);

  const save = trpc.content.update.useMutation({
    onSuccess: async () => {
      setDirty(false);
      toast.success("Changes saved as a draft.");
      await utils.content.list.invalidate();
    },
  });
  const approve = trpc.content.approve.useMutation({
    onSuccess: async () => {
      toast.success("Copy approved. It is now used on the storefront.");
      await utils.content.list.invalidate();
    },
  });
  const unapprove = trpc.content.unapprove.useMutation({
    onSuccess: async () => {
      toast.success("Copy moved back to draft.");
      await utils.content.list.invalidate();
    },
  });
  const translate = trpc.content.translate.useMutation({
    onSuccess: async () => {
      toast.success("Translation drafted. Review it before approving.");
      await utils.content.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const set = (patch: Partial<ContentPayload>) => {
    setPayload({ ...payload, ...patch });
    setDirty(true);
  };
  const locked = draft.status === "approved";
  const target = draft.language === "en" ? "kn" : "en";

  const headlineRef = useMemo(() => payload.headline ?? "", [payload.headline]);

  return (
    <div className="card-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <StatusPill tone={STATUS[draft.status].tone}>{STATUS[draft.status].label}</StatusPill>
          <span className="text-xs text-ink-faint">{draft.language === "en" ? "English" : "ಕನ್ನಡ"}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {dirty && (
            <Button size="sm" variant="outline" onClick={() => save.mutate({ id: draft.id, payload })} disabled={save.isPending}>
              Save changes
            </Button>
          )}
          {locked ? (
            <Button size="sm" variant="outline" onClick={() => unapprove.mutate({ id: draft.id })}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Move to draft
            </Button>
          ) : (
            <Button size="sm" onClick={() => approve.mutate({ id: draft.id })} disabled={approve.isPending}>
              Approve copy
            </Button>
          )}
          {locked && (
            <Button size="sm" variant="outline" onClick={() => translate.mutate({ sourceId: draft.id, target })} disabled={translate.isPending}>
              <Languages className="mr-1.5 h-3.5 w-3.5" /> {translate.isPending ? "Translating…" : target === "kn" ? "Translate to Kannada" : "Translate to English"}
            </Button>
          )}
        </div>
      </div>

      {draft.claims.length > 0 && (
        <div className="mt-4 rounded-md border border-gold/30 bg-gold-soft/60 p-3">
          <p className="text-xs font-semibold text-gold">Claims that need your confirmation</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ink-soft">
            {draft.claims.map(claim => (
              <li key={claim}>{claim}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5 space-y-4">
        <Field label="Headline">
          <Input value={headlineRef} onChange={e => set({ headline: e.target.value })} disabled={locked} />
        </Field>
        <Field label="Subhead">
          <Textarea rows={2} value={payload.subhead ?? ""} onChange={e => set({ subhead: e.target.value })} disabled={locked} />
        </Field>
        <Field label="About">
          <Textarea rows={6} value={payload.about ?? ""} onChange={e => set({ about: e.target.value })} disabled={locked} />
        </Field>
        <Field label="Highlights" hint="Up to three short lines">
          <div className="space-y-2">
            {[0, 1, 2].map(index => (
              <Input
                key={index}
                value={payload.highlights?.[index] ?? ""}
                placeholder={`Highlight ${index + 1}`}
                disabled={locked}
                onChange={e => {
                  const highlights = [...(payload.highlights ?? [])];
                  highlights[index] = e.target.value;
                  set({ highlights: highlights.filter(Boolean) });
                }}
              />
            ))}
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Intro line above the priced list">
            <Input value={payload.menuIntro ?? ""} onChange={e => set({ menuIntro: e.target.value })} disabled={locked} />
          </Field>
          <Field label="Closing line">
            <Input value={payload.closing ?? ""} onChange={e => set({ closing: e.target.value })} disabled={locked} />
          </Field>
        </div>
      </div>
    </div>
  );
}
