import { ErrorBlock, LoadingBlock, PageHeader, Section } from "@/components/app/PageHeader";
import { EmptyState, Field, StatusPill } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { verticalFor } from "@shared/domain";
import {
  BUSINESS_TYPES,
  DAYS,
  DEFAULT_HOURS,
  LANGUAGES,
  businessInputSchema,
  type BusinessInput,
  type MenuItemInput,
} from "@shared/domain";
import { ImagePlus, Star, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

type PhotoDraft = { storageKey: string; caption: string; approved?: boolean };

const emptyItem: MenuItemInput = { name: "", nameKn: "", description: "", price: 0, category: "Drinks", isHighlight: false };

async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not process this image");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.86);
}

export default function Setup() {
  const query = trpc.business.get.useQuery();
  const utils = trpc.useUtils();
  const [, setLocation] = useLocation();
  const fileInput = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<BusinessInput>({
    name: "",
    type: "cafe",
    tagline: "",
    description: "",
    neighborhood: "",
    address: "",
    hours: DEFAULT_HOURS,
    phone: "",
    whatsapp: "",
    language: "en",
  });
  const [menu, setMenu] = useState<MenuItemInput[]>([{ ...emptyItem }]);
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!query.data || loaded) return;
    const { business, menu: items, media } = query.data;
    setProfile({
      name: business.name,
      type: business.type,
      tagline: business.tagline ?? "",
      description: business.description ?? "",
      neighborhood: business.neighborhood ?? "",
      address: business.address ?? "",
      hours: business.hours.length === 7 ? business.hours : DEFAULT_HOURS,
      phone: business.phone ?? "",
      whatsapp: business.whatsapp ?? "",
      language: business.language,
    });
    setMenu(
      items.length > 0
        ? items.map(i => ({
            name: i.name,
            nameKn: i.nameKn ?? "",
            description: i.description ?? "",
            price: i.price,
            category: i.category,
            isHighlight: i.isHighlight,
          }))
        : [{ ...emptyItem }],
    );
    setPhotos(media.map(m => ({ storageKey: m.storageKey, caption: m.caption ?? "", approved: m.approved })));
    setLoaded(true);
  }, [query.data, loaded]);

  const save = trpc.business.saveSetup.useMutation({
    onSuccess: async data => {
      toast.success("Profile saved. Photos you add here still need approval.");
      await utils.business.get.invalidate();
      await utils.dashboard.summary.invalidate();
      setLocation("/app/storefront");
      void data;
    },
    onError: error => toast.error(error.message),
  });

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (photos.length + files.length > 8) {
      toast.error("Keep up to 8 photos. Remove one before adding more.");
      return;
    }
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
          toast.error(`${file.name} is not a JPG, PNG or WebP photo.`);
          continue;
        }
        if (file.size > 12 * 1024 * 1024) {
          toast.error(`${file.name} is over 12 MB.`);
          continue;
        }
        const dataUrl = await shrinkImage(file);
        const response = await fetch("/api/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ dataUrl, contentType: "image/jpeg", filename: file.name }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Upload failed");
        setPhotos(prev => [...prev, { storageKey: data.key, caption: "" }]);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = businessInputSchema.safeParse(profile);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] = issue.message;
      setErrors(next);
      toast.error("Please check the highlighted fields.");
      return;
    }
    const cleanMenu = menu.filter(item => item.name.trim().length > 0);
    const badItem = cleanMenu.find(item => !Number.isFinite(item.price) || item.price < 1);
    if (badItem) {
      toast.error(`Add a rupee price for ${badItem.name}.`);
      return;
    }
    if (photos.length < 3) {
      toast.error("Add at least 3 photos — the storefront and promo need them.");
      return;
    }
    setErrors({});
    save.mutate({
      profile: parsed.data,
      menu: cleanMenu,
      photos: photos.map(p => ({ storageKey: p.storageKey, caption: p.caption })),
    });
  };

  if (query.isLoading) return <LoadingBlock label="Loading your profile…" />;
  if (query.error) return <ErrorBlock message={query.error.message} onRetry={() => query.refetch()} />;

  return (
    <form onSubmit={submit} className="space-y-12">
      <PageHeader
        eyebrow="Setup · 02"
        title={query.data ? "Business profile" : "Set up your business"}
        description="These are the only facts LocalLaunch will ever use. Generated copy is checked against this profile — prices, hours and claims are never invented."
        actions={
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save profile"}
          </Button>
        }
      />

      <Section title="The basics" description="Write it the way you would say it across the counter.">
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Business name" required error={errors.name}>
            <Input value={profile.name} onChange={e => setProfile({ ...profile, name: e.target.value })} placeholder="Kaffa & Co." />
          </Field>
          <Field label="Type">
            <div className="flex gap-2">
              {BUSINESS_TYPES.map(type => (
                <button
                  key={type.value}
                  type="button"
                  onClick={() => setProfile({ ...profile, type: type.value })}
                  className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                    profile.type === type.value ? "border-clay bg-clay-soft text-clay-dark" : "border-line bg-paper-2 text-ink-soft hover:border-line-strong"
                  }`}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Tagline" hint="Optional, one line">
            <Input value={profile.tagline} onChange={e => setProfile({ ...profile, tagline: e.target.value })} placeholder="Filter coffee, slow mornings." />
          </Field>
          <Field label="Preferred language">
            <div className="flex gap-2">
              {LANGUAGES.map(lang => (
                <button
                  key={lang.value}
                  type="button"
                  onClick={() => setProfile({ ...profile, language: lang.value })}
                  className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                    profile.language === lang.value ? "border-clay bg-clay-soft text-clay-dark" : "border-line bg-paper-2 text-ink-soft hover:border-line-strong"
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Description" hint="20+ characters" required error={errors.description}>
            <Textarea
              rows={4}
              value={profile.description}
              onChange={e => setProfile({ ...profile, description: e.target.value })}
              placeholder="A small café / gym / coaching centre in your neighbourhood. What you offer, what makes it yours, how long you have been there."
            />
          </Field>
          <div className="grid gap-5">
            <Field label="Neighbourhood" required error={errors.neighborhood}>
              <Input value={profile.neighborhood} onChange={e => setProfile({ ...profile, neighborhood: e.target.value })} placeholder="Jayanagar 4th Block" />
            </Field>
            <Field label="Full address" hint="Shown on the page">
              <Input value={profile.address} onChange={e => setProfile({ ...profile, address: e.target.value })} placeholder="112, 11th Main Road, Bengaluru 560011" />
            </Field>
          </div>
          <Field label="Phone" required error={errors.phone}>
            <Input value={profile.phone} onChange={e => setProfile({ ...profile, phone: e.target.value })} placeholder="+91 98450 12345" />
          </Field>
          <Field label="WhatsApp number" hint="With country code">
            <Input value={profile.whatsapp} onChange={e => setProfile({ ...profile, whatsapp: e.target.value })} placeholder="+91 98450 12345" />
          </Field>
        </div>
      </Section>

      <Section title="Opening hours" description="Use 24-hour time. These are printed on the page exactly as entered.">
        <div className="overflow-hidden rounded-lg border border-line">
          {DAYS.map((day, index) => {
            const row = profile.hours[index] ?? DEFAULT_HOURS[index];
            const update = (patch: Partial<typeof row>) => {
              const next = [...profile.hours];
              next[index] = { ...row, ...patch };
              setProfile({ ...profile, hours: next });
            };
            return (
              <div key={day} className="flex flex-wrap items-center gap-3 border-b border-line bg-paper-2 px-4 py-2.5 last:border-b-0">
                <span className="w-10 text-sm font-semibold">{day}</span>
                <button
                  type="button"
                  onClick={() => update({ closed: !row.closed })}
                  className={`rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-semibold ${
                    row.closed ? "border-line-strong bg-paper-3 text-ink-soft" : "border-sage/30 bg-sage-soft text-sage"
                  }`}
                >
                  {row.closed ? "Closed" : "Open"}
                </button>
                {!row.closed && (
                  <div className="flex items-center gap-2">
                    <Input type="time" value={row.open} onChange={e => update({ open: e.target.value })} className="h-8 w-[7.5rem] bg-paper" />
                    <span className="text-ink-faint">–</span>
                    <Input type="time" value={row.close} onChange={e => update({ close: e.target.value })} className="h-8 w-[7.5rem] bg-paper" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {errors.hours && <p className="mt-2 text-sm text-rust">{errors.hours}</p>}
      </Section>

      <Section
        title={`${verticalFor(profile.type).offering.en} and prices`}
        description="Prices are used verbatim on the page, in the promo video and in AI drafts. Mark up to three highlights. For a gym or class, list plans and class fees; for a salon, list services."
        aside={
          <Button type="button" variant="outline" size="sm" onClick={() => setMenu([...menu, { ...emptyItem }])}>
            Add item
          </Button>
        }
      >
        <div className="space-y-2">
          {menu.map((item, index) => (
            <div key={index} className="grid gap-2 rounded-lg border border-line bg-paper-2 p-3 md:grid-cols-[1.4fr_1fr_0.6fr_0.9fr_auto_auto]">
              <Input
                placeholder="Item name"
                value={item.name}
                onChange={e => {
                  const next = [...menu];
                  next[index] = { ...item, name: e.target.value };
                  setMenu(next);
                }}
              />
              <Input
                placeholder="Kannada name (optional)"
                value={item.nameKn}
                onChange={e => {
                  const next = [...menu];
                  next[index] = { ...item, nameKn: e.target.value };
                  setMenu(next);
                }}
              />
              <div className="relative">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-ink-faint">₹</span>
                <Input
                  type="number"
                  min={1}
                  className="pl-6"
                  value={Number.isFinite(item.price) ? item.price : ""}
                  onChange={e => {
                    const next = [...menu];
                    next[index] = { ...item, price: Number(e.target.value) };
                    setMenu(next);
                  }}
                />
              </div>
              <Input
                placeholder="Category"
                value={item.category}
                onChange={e => {
                  const next = [...menu];
                  next[index] = { ...item, category: e.target.value };
                  setMenu(next);
                }}
              />
              <button
                type="button"
                title="Mark as highlight"
                onClick={() => {
                  const next = [...menu];
                  next[index] = { ...item, isHighlight: !item.isHighlight };
                  setMenu(next);
                }}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-md border ${
                  item.isHighlight ? "border-gold/40 bg-gold-soft text-gold" : "border-line text-ink-faint hover:text-ink"
                }`}
              >
                <Star className="h-4 w-4" fill={item.isHighlight ? "currentColor" : "none"} />
              </button>
              <button
                type="button"
                title="Remove item"
                onClick={() => setMenu(menu.length === 1 ? [{ ...emptyItem }] : menu.filter((_, i) => i !== index))}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line text-ink-faint hover:border-rust/30 hover:text-rust"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Photos"
        description="3–8 photos. New uploads stay unapproved until you approve them on the Storefront page — the public page only shows approved photos."
        aside={
          <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()} disabled={uploading || photos.length >= 8}>
            <Upload className="mr-1.5 h-3.5 w-3.5" /> {uploading ? "Uploading…" : "Upload photos"}
          </Button>
        }
      >
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={e => handleFiles(e.target.files)}
        />
        {photos.length === 0 ? (
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-line-strong bg-paper-2 py-12 text-sm text-ink-soft transition-colors hover:border-clay/50"
          >
            <ImagePlus className="h-5 w-5 text-ink-faint" />
            Add your first photo
            <span className="text-xs text-ink-faint">JPG, PNG or WebP · up to 8 MB each</span>
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((photo, index) => (
              <figure key={photo.storageKey} className="overflow-hidden rounded-lg border border-line bg-paper-2">
                <div className="relative aspect-[4/3]">
                  <img src={`/manus-storage/${photo.storageKey}`} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos(photos.filter((_, i) => i !== index))}
                    className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-ink/70 text-paper backdrop-blur"
                    aria-label="Remove photo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  {photo.approved ? (
                    <span className="absolute left-2 top-2">
                      <StatusPill tone="success">Approved</StatusPill>
                    </span>
                  ) : (
                    <span className="absolute left-2 top-2">
                      <StatusPill tone="warning">Not approved</StatusPill>
                    </span>
                  )}
                </div>
                <Input
                  value={photo.caption}
                  placeholder="Caption"
                  onChange={e => {
                    const next = [...photos];
                    next[index] = { ...photo, caption: e.target.value };
                    setPhotos(next);
                  }}
                  className="rounded-none border-0 border-t border-line bg-paper-2 text-xs shadow-none focus-visible:ring-0"
                />
              </figure>
            ))}
          </div>
        )}
        {photos.length > 0 && photos.length < 3 && (
          <p className="mt-3 text-sm text-gold">Add at least {3 - photos.length} more photo{photos.length === 2 ? "" : "s"}.</p>
        )}
      </Section>

      {!query.data && (
        <EmptyState
          title="After you save"
          description="LocalLaunch creates your private dashboard, a draft storefront and the Lead Rescue workflow. Nothing is public until you publish."
        />
      )}

      <div className="sticky bottom-4 flex justify-end">
        <Button type="submit" size="lg" disabled={save.isPending} className="shadow-sm">
          {save.isPending ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}
