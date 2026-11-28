import { ErrorBlock, LoadingBlock, PageHeader, Section } from "@/components/app/PageHeader";
import { StatusPill } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { AUDIO_TRACKS, verticalFor, type AudioTrackKey } from "@shared/domain";
import { Download, Film, Music, Play, RefreshCw, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function PromoStudio() {
  const [language, setLanguage] = useState<"en" | "kn">("en");
  const [audioTrack, setAudioTrack] = useState<AudioTrackKey | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const businessQuery = trpc.business.get.useQuery();
  const business = businessQuery.data?.business;
  const storefrontUrl = business ? `${origin}/s/${business.slug}` : origin;

  const promoQuery = trpc.promo.latest.useQuery(
    { language },
    { refetchInterval: query => (query.state.data?.promo?.status === "rendering" ? 2500 : false) },
  );
  const storyboardQuery = trpc.promo.storyboard.useQuery({ language, storefrontUrl }, { enabled: Boolean(business) });
  const utils = trpc.useUtils();

  const generate = trpc.promo.generate.useMutation({
    onSuccess: async () => {
      toast.success("Rendering 30 seconds of video. This takes about a minute.");
      await utils.promo.latest.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  useEffect(() => {
    if (promoQuery.data?.promo?.status === "ready") {
      void utils.promo.latest.invalidate();
    }
  }, [promoQuery.data?.promo?.status, utils.promo.latest]);

  if (businessQuery.isLoading) return <LoadingBlock label="Loading the promo studio…" />;
  if (businessQuery.error) return <ErrorBlock message={businessQuery.error.message} onRetry={() => businessQuery.refetch()} />;
  if (!business) {
    return <PageHeader eyebrow="Promo · 04" title="No profile yet" description="Set up your business before rendering a promo." />;
  }

  const promo = promoQuery.data?.promo;
  const ffmpegAvailable = promoQuery.data?.ffmpegAvailable ?? true;
  const source = storyboardQuery.data;
  const rendering = promo?.status === "rendering";
  const suggested = verticalFor(business.type).defaultTrack;
  const track: AudioTrackKey = audioTrack ?? (promo?.audioTrack as AudioTrackKey | undefined) ?? suggested;
  const trackMeta = AUDIO_TRACKS[track] ?? AUDIO_TRACKS.warm;

  return (
    <div className="space-y-12">
      <PageHeader
        eyebrow="Promo · 04"
        title="30-second promo"
        description={`A real 720×1280 MP4 with sound: rendered on the server from your approved photos and captions, over a ${trackMeta.label.toLowerCase()} soundtrack.`}
        status={promo ? { label: promo.status === "ready" ? "Ready" : promo.status === "rendering" ? "Rendering" : "Failed", tone: promo.status === "ready" ? "success" : promo.status === "rendering" ? "info" : "danger" } : undefined}
        actions={
          <>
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
            <Button onClick={() => generate.mutate({ language, storefrontUrl, audioTrack: track })} disabled={generate.isPending || rendering || !ffmpegAvailable}>
              {rendering ? "Rendering…" : promo ? <><RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Render again</> : <><Film className="mr-1.5 h-3.5 w-3.5" /> Render video</>}
            </Button>
          </>
        }
      />

      {!ffmpegAvailable && (
        <div className="rounded-md border border-gold/30 bg-gold-soft/60 p-4 text-sm text-ink-soft">
          This runtime has no ffmpeg, so a real MP4 cannot be produced here. The storyboard below is the editable fallback —
          render it with a Manus video tool, and never label a still image as a video.
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="sticky top-6">
            <div className="relative mx-auto w-full max-w-[320px] overflow-hidden rounded-[28px] border border-line bg-ink shadow-sm">
              <div className="aspect-[9/16] w-full">
                {promo?.status === "ready" && promo.url ? (
                  <video key={promo.url} src={promo.url} controls playsInline className="h-full w-full object-cover" />
                ) : rendering ? (
                  <div className="flex h-full flex-col items-center justify-center gap-3 text-paper/80">
                    <span className="h-6 w-6 animate-spin rounded-full border-2 border-paper/30 border-t-paper" />
                    <p className="text-xs">Rendering frames…</p>
                  </div>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-paper/70">
                    <Play className="h-7 w-7" />
                    <p className="text-xs leading-relaxed">
                      {promo?.status === "failed"
                        ? "The last render failed. Read the reason below and try again."
                        : "No video yet. Render one from your approved photos."}
                    </p>
                  </div>
                )}
              </div>
            </div>
            {promo?.status === "ready" && promo.url && (
              <div className="mt-4 flex items-center justify-center gap-3">
                <a href={promo.url} download={`${business.slug}-promo-${language}.mp4`}>
                  <Button variant="outline" size="sm">
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Download MP4
                  </Button>
                </a>
                <a href={promo.url} target="_blank" rel="noreferrer">
                  <Button variant="ghost" size="sm">
                    Open in new tab
                  </Button>
                </a>
              </div>
            )}
            <p className="mt-3 text-center text-xs text-ink-faint">
              {promo?.status === "ready"
                ? `${promo.width}×${promo.height} · ${promo.durationSeconds}s · H.264 MP4 · ${
                    AUDIO_TRACKS[(promo.audioTrack as AudioTrackKey) ?? "warm"]?.label ?? "with audio"
                  }`
                : "720×1280 · 30 fps · 30s · with music"}
            </p>
            {promo?.status === "failed" && promo.error && (
              <p className="mt-3 rounded-md border border-rust/30 bg-rust-soft/50 p-3 text-xs text-rust">{promo.error}</p>
            )}
          </div>
        </div>

        <div className="space-y-8 lg:col-span-7">
          {source && (
            <div className="flex flex-wrap gap-2 text-xs">
              <StatusPill tone={source.approvedPhotoCount >= 3 ? "success" : "warning"}>
                {source.approvedPhotoCount} approved photo{source.approvedPhotoCount === 1 ? "" : "s"}
              </StatusPill>
              <StatusPill tone={source.hasApprovedPromoCaptions ? "success" : "neutral"}>
                {source.hasApprovedPromoCaptions ? "Approved captions" : "Fallback captions from your profile"}
              </StatusPill>
              <StatusPill tone="neutral" dot={false}>
                QR points to /s/{business.slug}
              </StatusPill>
            </div>
          )}

          <Section
            title="Soundtrack"
            description="Original, royalty-free music made for LocalLaunch, mixed into the MP4 with a one-second fade-in and a three-second fade-out. Pick the mood that fits your business."
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(AUDIO_TRACKS) as AudioTrackKey[]).map(key => {
                const item = AUDIO_TRACKS[key];
                const active = key === track;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAudioTrack(key)}
                    aria-pressed={active}
                    className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                      active ? "border-clay/45 bg-clay-soft/30" : "border-line bg-paper-2 hover:border-line-strong"
                    }`}
                  >
                    <span className={`mt-0.5 ${active ? "text-clay" : "text-ink-faint"}`}>
                      {key === "none" ? <VolumeX className="h-4 w-4" /> : <Music className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {item.label}
                        {key === suggested && (
                          <span className="rounded-full bg-sage-soft px-1.5 py-0.5 text-[0.5625rem] font-semibold uppercase tracking-wider text-sage">
                            Suggested
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">{item.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-ink-faint">
              The soundtrack is baked into the MP4, so the file you download plays with sound everywhere — no separate audio file to add.
            </p>
          </Section>

          <Section
            title="Storyboard"
            description="Six scenes, 30 seconds. Captions come from approved content; menu scenes always print the price stored in your profile."
          >
            <ol className="space-y-3">
              {(source?.storyboard ?? []).map(scene => (
                <li key={scene.index} className="flex gap-4 rounded-lg border border-line bg-paper-2 p-3">
                  <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-md bg-paper-3">
                    {scene.photo ? (
                      <img src={`/manus-storage/${scene.photo}`} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-ink text-[0.625rem] font-semibold uppercase tracking-wider text-paper/70">
                        Card
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">
                        Scene {scene.index + 1} · {scene.kind}
                      </p>
                      <span className="tnum text-[0.6875rem] text-ink-faint">{scene.seconds}s</span>
                    </div>
                    <p className="mt-1 truncate font-display text-[1.05rem]">{scene.title}</p>
                    <p className="truncate text-xs text-ink-soft">{scene.caption}</p>
                  </div>
                </li>
              ))}
              {!source && <LoadingBlock label="Preparing the storyboard…" />}
            </ol>
          </Section>

          <div className="card-paper p-5 text-sm leading-relaxed text-ink-soft">
            <p className="font-semibold text-ink">How this stays honest</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs">
              <li>Prices are read from your menu rows, never from AI text.</li>
              <li>Only approved photos and approved captions are used.</li>
              <li>The final card prints your WhatsApp number, address, hours and a QR code to the storefront.</li>
              <li>Rendering happens on the server with ffmpeg and is stored as a real MP4 file.</li>
              <li>The soundtrack is an original instrumental bed mixed in by ffmpeg, not stock audio.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
