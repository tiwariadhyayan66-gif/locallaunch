import { StatusPill } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { DAY_LABELS_KN, DAYS, UI_STRINGS, formatPrice, verticalFor } from "@shared/domain";
import { ArrowUpRight, Check, MapPin, MessageCircle, Phone } from "lucide-react";
import { useMemo, useState } from "react";

export type StorefrontData = {
  business: {
    name: string;
    type: string;
    tagline: string | null;
    description: string | null;
    neighborhood: string | null;
    address: string | null;
    hours: { day: string; closed: boolean; open: string; close: string }[];
    phone: string | null;
    whatsapp: string | null;
    language: "en" | "kn";
    slug: string;
    isSample: boolean;
  };
  menu: {
    id: number;
    name: string;
    nameKn: string | null;
    description: string | null;
    price: number;
    category: string;
    isHighlight: boolean;
  }[];
  media: { id: number; url: string; caption: string | null; isHero: boolean }[];
  content: {
    en: {
      headline?: string;
      subhead?: string;
      about?: string;
      highlights?: string[];
      menuIntro?: string;
      closing?: string;
    } | null;
    kn: {
      headline?: string;
      subhead?: string;
      about?: string;
      highlights?: string[];
      menuIntro?: string;
      closing?: string;
    } | null;
  };
};

function waLink(number: string | null, name: string) {
  if (!number) return null;
  const digits = number.replace(/[^0-9]/g, "");
  const text = encodeURIComponent(`Hello ${name}, I found you online.`);
  return `https://wa.me/${digits}?text=${text}`;
}

function todayIndex() {
  return (new Date().getDay() + 6) % 7; // Monday-first
}

export function StorefrontView({ data, preview = false }: { data: StorefrontData; preview?: boolean }) {
  const { business, menu, media, content } = data;
  const hasKn = Boolean(content.kn);
  const [language, setLanguage] = useState<"en" | "kn">(business.language === "kn" && hasKn ? "kn" : "en");
  const copy = content[language] ?? content.en ?? null;
  const t = UI_STRINGS[language];
  const vertical = verticalFor(business.type);
  const kn = language === "kn";
  const hero = media.find(m => m.isHero) ?? media[0];
  const secondary = media.filter(m => m.id !== hero?.id).slice(0, 4);
  const highlights = menu.filter(m => m.isHighlight).slice(0, 3);
  const today = todayIndex();

  const categories = useMemo(() => {
    const map = new Map<string, typeof menu>();
    for (const item of menu) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [menu]);

  return (
    <div className="min-h-screen bg-paper-2 text-ink">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-line/80 bg-paper-2/92 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-[1.15rem] leading-none">{business.name}</span>
            <span className="hidden text-[0.6875rem] uppercase tracking-[0.16em] text-ink-faint sm:inline">
              {business.neighborhood}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {preview && <StatusPill tone="info">Preview</StatusPill>}
            {hasKn && (
              <div className="flex items-center rounded-full border border-line p-0.5 text-[0.6875rem] font-semibold">
                {(["en", "kn"] as const).map(code => (
                  <button
                    key={code}
                    onClick={() => setLanguage(code)}
                    className={
                      language === code
                        ? "rounded-full bg-ink px-2.5 py-1 text-paper"
                        : "rounded-full px-2.5 py-1 text-ink-soft hover:text-ink"
                    }
                  >
                    {code === "en" ? "EN" : "ಕನ್ನಡ"}
                  </button>
                ))}
              </div>
            )}
            {waLink(business.whatsapp ?? business.phone, business.name) && (
              <a
                href={waLink(business.whatsapp ?? business.phone, business.name)!}
                target="_blank"
                rel="noreferrer"
                className="hidden items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-paper transition-opacity hover:opacity-90 sm:inline-flex"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-5xl gap-8 px-5 pb-12 pt-10 md:grid-cols-12 md:gap-10 md:pt-16">
        <div className="flex flex-col justify-center md:col-span-6">
          <p className="eyebrow">{business.type === "bakery" ? (kn ? "ಬೇಕರಿ" : "Bakery") : kn ? "ಕೆಫೆ" : "Café"} · {business.neighborhood}</p>
          <h1 className="display-xl mt-4 text-[clamp(2.2rem,5vw,3.4rem)]">{copy?.headline || business.name}</h1>
          <p className="lede mt-4 max-w-[40ch] text-[1rem]">
            {copy?.subhead || business.tagline || business.description}
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {waLink(business.whatsapp ?? business.phone, business.name) && (
              <a
                href={waLink(business.whatsapp ?? business.phone, business.name)!}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-clay px-5 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-clay-dark"
              >
                <MessageCircle className="h-4 w-4" /> {t.whatsapp}
              </a>
            )}
            <a
              href="#menu"
              className="inline-flex items-center gap-2 rounded-full border border-line-strong px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-ink"
            >
              {vertical.offering[language]} <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-xs text-ink-soft">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" /> {t.today}: {business.hours[today]?.closed ? t.closed : `${business.hours[today]?.open} – ${business.hours[today]?.close}`}
            </span>
            {business.address && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" /> {business.address}
              </span>
            )}
          </div>
        </div>
        {hero && (
          <div className="md:col-span-6">
            <div className="photo-frame aspect-[4/5] md:aspect-[5/6]">
              <img src={hero.url} alt={hero.caption || business.name} className="h-full w-full object-cover" />
            </div>
            {hero.caption && <p className="mt-2 text-[0.6875rem] text-ink-faint">{hero.caption}</p>}
          </div>
        )}
      </section>

      {/* Highlights */}
      {highlights.length > 0 && (
        <section className="border-y border-line bg-paper">
          <div className="mx-auto grid max-w-5xl gap-px px-5 py-8 sm:grid-cols-3">
            {highlights.map(item => (
              <div key={item.id} className="flex items-baseline justify-between gap-4 py-3 sm:block sm:py-0 sm:pr-6">
                <p className="font-display text-[1.15rem]">{kn && item.nameKn ? item.nameKn : item.name}</p>
                <p className="tnum mt-1 text-sm text-ink-soft">{formatPrice(item.price)}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* About + secondary photos */}
      {copy?.about && (
        <section className="mx-auto grid max-w-5xl gap-8 px-5 py-14 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="eyebrow">{t.about}</p>
          </div>
          <div className="md:col-span-7">
            <p className="font-display text-[1.35rem] leading-[1.5] text-ink">{copy.about}</p>
            {copy.highlights && copy.highlights.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft">
                {copy.highlights.map(line => (
                  <li key={line} className="inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-sage" /> {line}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {secondary.length > 0 && (
        <section className="mx-auto max-w-5xl px-5 pb-14">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {secondary.map(photo => (
              <figure key={photo.id} className="photo-frame aspect-square">
                <img src={photo.url} alt={photo.caption || business.name} className="h-full w-full object-cover" loading="lazy" />
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Menu */}
      <section id="menu" className="border-t border-line bg-paper">
        <div className="mx-auto max-w-5xl px-5 py-14">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="display-lg">{vertical.offering[language]}</h2>
            {copy?.menuIntro && <p className="max-w-sm text-sm text-ink-soft">{copy.menuIntro}</p>}
          </div>
          <div className="mt-8 grid gap-x-12 gap-y-10 md:grid-cols-2">
            {categories.map(([category, items]) => (
              <div key={category}>
                <p className="eyebrow border-b border-line pb-2">{category}</p>
                <ul className="mt-2">
                  {items.map(item => (
                    <li key={item.id} className="flex items-baseline gap-3 border-b border-line/70 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[0.95rem] font-medium">{kn && item.nameKn ? item.nameKn : item.name}</p>
                        {item.description && <p className="mt-0.5 text-xs text-ink-faint">{item.description}</p>}
                      </div>
                      <span className="tnum text-sm font-semibold">{formatPrice(item.price)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {menu.length === 0 && <p className="mt-6 text-sm text-ink-soft">The {vertical.offering.en.toLowerCase()} is being updated.</p>}
        </div>
      </section>

      {/* Hours + enquiry */}
      <section className="border-t border-line">
        <div className="mx-auto grid max-w-5xl gap-12 px-5 py-14 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="eyebrow">{t.hours}</p>
            <ul className="mt-4 space-y-1.5">
              {DAYS.map((day, index) => {
                const row = business.hours.find(h => h.day === day);
                return (
                  <li
                    key={day}
                    className={`flex items-baseline justify-between border-b border-line/70 pb-1.5 text-sm ${
                      index === today ? "font-semibold text-ink" : "text-ink-soft"
                    }`}
                  >
                    <span>{kn ? DAY_LABELS_KN[day] : day}</span>
                    <span className="tnum">{row?.closed ? t.closed : `${row?.open} – ${row?.close}`}</span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-6 space-y-2 text-sm text-ink-soft">
              {business.address && (
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" /> {business.address}
                </p>
              )}
              {business.phone && (
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-ink-faint" /> {business.phone}
                </p>
              )}
            </div>
          </div>
          <div className="md:col-span-7">
            <EnquiryForm slug={business.slug} language={language} businessName={business.name} businessType={business.type} />
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-paper">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-5 py-6 text-xs text-ink-faint sm:flex-row sm:items-center sm:justify-between">
          <p>
            {business.name} · {business.neighborhood}
          </p>
          <p className="flex items-center gap-2">
            {copy?.closing && <span className="text-ink-soft">{copy.closing}</span>}
            <span className="text-ink-faint/70">·</span>
            <a href="/" className="hover:text-ink">
              {t.poweredBy}
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}

function EnquiryForm({
  slug,
  language,
  businessName,
  businessType,
}: {
  slug: string;
  language: "en" | "kn";
  businessName: string;
  businessType: string;
}) {
  const t = UI_STRINGS[language];
  const vertical = verticalFor(businessType);
  const [form, setForm] = useState({ name: "", phone: "", email: "", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<{ workflowRan: boolean } | null>(null);
  const submit = trpc.leads.submit.useMutation({
    onSuccess: data => setSent({ workflowRan: data.workflowRan }),
    onError: error => setErrors({ form: error.message }),
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (form.name.trim().length < 2) next.name = "Please share your name";
    if (form.message.trim().length < 10) next.message = "Tell us a little more";
    if (!form.phone.trim() && !form.email.trim()) next.phone = "Add a phone number or email so we can reply";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    submit.mutate({
      slug,
      input: {
        name: form.name,
        phone: form.phone || undefined,
        email: form.email || undefined,
        message: form.message,
        language,
      },
    });
  };

  if (sent) {
    return (
      <div className="card-paper flex h-full flex-col justify-center gap-3 p-8">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-sage-soft text-sage">
          <Check className="h-4 w-4" />
        </span>
        <h3 className="display-md text-[1.25rem]">{t.sent}</h3>
        <p className="text-sm text-ink-soft">
          {sent.workflowRan
            ? "Lead Rescue has already categorised your message and drafted a reply for the owner to approve."
            : `The owner of ${businessName} will see your message in their private inbox.`}
        </p>
        <button
          className="mt-2 self-start text-sm font-semibold text-clay hover:text-clay-dark"
          onClick={() => {
            setSent(null);
            setForm({ name: "", phone: "", email: "", message: "" });
          }}
        >
          Send another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="card-paper space-y-4 p-6 sm:p-8">
      <div>
        <h2 className="display-md text-[1.4rem]">{t.enquiry}</h2>
        <p className="mt-1 text-sm text-ink-soft">{vertical.enquiryHint[language]}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Input
            placeholder={t.name}
            aria-label={t.name}
            value={form.name}
            onChange={e => setForm({ ...form, name: e.target.value })}
            className="bg-paper-2"
          />
          {errors.name && <p className="mt-1 text-xs text-rust">{errors.name}</p>}
        </div>
        <div>
          <Input
            placeholder={t.phone}
            aria-label={t.phone}
            value={form.phone}
            onChange={e => setForm({ ...form, phone: e.target.value })}
            className="bg-paper-2"
          />
          {errors.phone && <p className="mt-1 text-xs text-rust">{errors.phone}</p>}
        </div>
      </div>
      <Input
        placeholder={t.email}
        aria-label={t.email}
        value={form.email}
        onChange={e => setForm({ ...form, email: e.target.value })}
        className="bg-paper-2"
      />
      <div>
        <Textarea
          placeholder={t.message}
          aria-label={t.message}
          rows={4}
          value={form.message}
          onChange={e => setForm({ ...form, message: e.target.value })}
          className="bg-paper-2"
        />
        {errors.message && <p className="mt-1 text-xs text-rust">{errors.message}</p>}
      </div>
      {errors.form && <p className="text-sm text-rust">{errors.form}</p>}
      <Button type="submit" disabled={submit.isPending} className="w-full sm:w-auto">
        {submit.isPending ? "Sending…" : t.send}
      </Button>
      <p className="text-[0.6875rem] leading-relaxed text-ink-faint">
        Your enquiry is saved in the café's private inbox and never shown publicly.
      </p>
    </form>
  );
}
