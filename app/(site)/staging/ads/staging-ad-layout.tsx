"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type AdMode = "filled" | "empty";
type SlotVariant =
  | "leaderboard"
  | "under-tool"
  | "native"
  | "contextual"
  | "sidebar"
  | "footer"
  | "post-download";

const CREATIVE_GRADIENT = {
  backgroundImage:
    "radial-gradient(120% 140% at 0% 0%, rgba(0,242,254,0.16), transparent 55%), radial-gradient(100% 120% at 100% 100%, rgba(124,58,237,0.18), transparent 55%), linear-gradient(110deg, rgba(255,255,255,0.04), rgba(255,255,255,0.01))",
};

const FAQS = [
  {
    q: "Does a sponsored card block the download?",
    a: "No. The file hand-off finishes first. A sponsored recommendation may appear below the completed result and never covers the download controls.",
  },
  {
    q: "What happens when an ad is unavailable?",
    a: "The empty box collapses to a compact first-party card or leaves the layout. There is no permanent 300×250 black box and no ten-second blank reservation.",
  },
  {
    q: "Why is this page private?",
    a: "This route is a staging preview. It exists only on localhost or the configured staging host with the layout experiment switch enabled.",
  },
] as const;

const STEPS = [
  {
    title: "Paste a public link",
    body: "Copy a public video URL. In this preview the field is static and sends no request.",
  },
  {
    title: "Choose the file you want",
    body: "Pick an MP4 video or MP3 audio option when the post offers one.",
  },
  {
    title: "Save it, then carry on",
    body: "The browser hands off the file. Any sponsor recommendation belongs below the result, never over it.",
  },
] as const;

function AdLabel({ note }: { note: string }) {
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[var(--text-3)]">
      <span className="font-semibold uppercase tracking-[0.12em]">Advertisement</span>
      <span>{note}</span>
    </div>
  );
}

function SimCreative({
  kind,
}: {
  kind: "leaderboard" | "rectangle" | "native-a" | "native-b" | "post";
}) {
  if (kind === "leaderboard") {
    return (
      <div
        className="pointer-events-none flex h-full w-full items-center gap-3 px-4 sm:gap-4 sm:px-6"
        style={CREATIVE_GRADIENT}
      >
        <span
          aria-hidden="true"
          className="hidden size-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-base font-semibold text-[var(--text)] sm:grid"
        >
          S
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-2)]">
            Sample sponsor creative
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-[var(--text)] sm:text-base">
            Cloud workflow for video teams — sample offer
          </p>
          <p className="hidden truncate text-xs text-[var(--text-2)] sm:block">
            An approved 728×90 network creative replaces this preview. No link is active in staging.
          </p>
        </div>
        <span className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[var(--glass-border)] bg-white/5 px-3 text-xs font-medium text-[var(--text)]">
          Learn more
        </span>
      </div>
    );
  }

  if (kind === "rectangle") {
    return (
      <div
        className="pointer-events-none flex h-full w-full flex-col justify-between p-4 text-left"
        style={CREATIVE_GRADIENT}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-md border border-white/10 bg-black/20 px-2 py-1 text-xs font-semibold uppercase tracking-[0.1em] text-[var(--text-2)]">
            Sample sponsor
          </span>
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center rounded-xl border border-white/15 bg-white/10 text-sm font-semibold text-[var(--text)]"
          >
            S
          </span>
        </div>
        <div
          aria-hidden="true"
          className="my-2 h-14 rounded-xl border border-white/10"
          style={{
            backgroundImage:
              "radial-gradient(circle at 25% 30%, rgba(0,242,254,.35), transparent 45%), radial-gradient(circle at 80% 70%, rgba(167,139,250,.4), transparent 50%), rgba(255,255,255,.04)",
          }}
        />
        <div>
          <p className="text-sm font-semibold leading-snug text-[var(--text)]">
            Edit faster with ready-made templates
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">
            Simulated 300×250 creative · staging only
          </p>
        </div>
        <span className="mt-2 inline-flex h-8 w-fit items-center rounded-lg border border-[var(--glass-border)] bg-white/5 px-3 text-xs font-medium text-[var(--text)]">
          Explore templates
        </span>
      </div>
    );
  }

  if (kind === "native-a" || kind === "native-b") {
    const copy =
      kind === "native-a"
        ? {
            title: "Trim long recordings without re-encoding",
            body: "Sample native card. A short, useful promotion between content sections.",
          }
        : {
            title: "Back up source clips before you edit",
            body: "Sample native card. Two compact cards replace a tall stacked widget.",
          };
    return (
      <div
        className="pointer-events-none flex items-start gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-4"
        style={CREATIVE_GRADIENT}
      >
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-sm font-semibold text-[var(--text)]"
        >
          S
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-[var(--text)]">{copy.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">{copy.body}</p>
          <p className="mt-2 text-xs font-medium text-[var(--accent-text)]">Sample native creative · no link</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none flex items-center gap-3">
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-sm font-semibold text-[var(--text)]"
      >
        S
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--text)]">Sample sponsor: stock music for edits</p>
        <p className="text-xs leading-relaxed text-[var(--text-2)]">
          Shown after the file hand-off. No link is active in staging.
        </p>
      </div>
      <span className="hidden h-8 shrink-0 items-center rounded-lg border border-[var(--glass-border)] px-3 text-xs font-medium text-[var(--text)] sm:inline-flex">
        View
      </span>
    </div>
  );
}

function HouseFallback({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/tools"
      className={`group flex h-full w-full items-center gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-3 transition-colors hover:border-[var(--glass-border-hover)] ${
        compact ? "" : "sm:p-4"
      }`}
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-sm font-semibold text-[var(--accent-text)]"
      >
        ↗
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[var(--text)]">LampTik creator tools</span>
        <span className="block text-xs leading-relaxed text-[var(--text-2)]">
          Estimate export size, extract audio or fix subtitle timing.
        </span>
      </span>
      <span className="hidden shrink-0 text-xs font-medium text-[var(--accent-text)] sm:inline">Open</span>
    </Link>
  );
}

function ResponsiveSponsor({
  variant,
  mode,
  className = "",
}: {
  variant: "under-tool" | "contextual";
  mode: AdMode;
  className?: string;
}) {
  const filled = mode === "filled";
  return (
    <aside
      aria-label="Advertisement"
      data-staging-ad={variant}
      className={className}
    >
      <AdLabel
        note={filled ? "staging preview · 300×250 mobile / 728×90 desktop" : "staging preview · house fallback"}
      />
      <div
        className={
          filled
            ? "relative mx-auto aspect-[300/250] w-full max-w-[300px] overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] sm:aspect-[728/90] sm:max-w-[728px]"
            : "mx-auto w-full max-w-[728px]"
        }
      >
        {filled ? (
          <>
            <div className="h-full w-full sm:hidden">
              <SimCreative kind="rectangle" />
            </div>
            <div className="hidden h-full w-full sm:block">
              <SimCreative kind="leaderboard" />
            </div>
          </>
        ) : (
          <HouseFallback compact />
        )}
      </div>
    </aside>
  );
}

export function StagingAdSlot({
  variant,
  mode,
  className = "",
}: {
  variant: SlotVariant;
  mode: AdMode;
  className?: string;
}) {
  const filled = mode === "filled";

  if (variant === "leaderboard") {
    return (
      <aside aria-label="Advertisement" data-staging-ad="leaderboard" className={className}>
        <AdLabel note={filled ? "staging preview · desktop 728×90" : "staging preview · house fallback"} />
        <div
          className={
            filled
              ? "relative mx-auto aspect-[728/90] w-full max-w-[728px] overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)]"
              : "mx-auto w-full max-w-[728px]"
          }
        >
          {filled ? <SimCreative kind="leaderboard" /> : <HouseFallback compact />}
        </div>
      </aside>
    );
  }

  if (variant === "under-tool" || variant === "contextual") {
    return <ResponsiveSponsor variant={variant} mode={mode} className={className} />;
  }

  if (variant === "native") {
    return (
      <aside aria-label="Advertisement" data-staging-ad="native" className={className}>
        <AdLabel note={filled ? "staging preview · two native cards" : "staging preview · house fallback"} />
        {filled ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <SimCreative kind="native-a" />
            <SimCreative kind="native-b" />
          </div>
        ) : (
          <div className="max-w-xl">
            <HouseFallback compact />
          </div>
        )}
      </aside>
    );
  }

  if (variant === "sidebar") {
    return (
      <aside aria-label="Advertisement" data-staging-ad="sidebar" className={className}>
        <AdLabel note={filled ? "desktop sidebar · 300×250" : "house fallback"} />
        <div
          className={
            filled
              ? "aspect-[300/250] w-full max-w-[300px] overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)]"
              : "w-full max-w-[300px]"
          }
        >
          {filled ? <SimCreative kind="rectangle" /> : <HouseFallback compact />}
        </div>
        <p className="mt-2 max-w-[300px] text-xs leading-relaxed text-[var(--text-3)]">
          Shown only at 1280px and wider, where the content column keeps a readable measure.
        </p>
      </aside>
    );
  }

  if (variant === "footer") {
    return (
      <aside aria-label="Advertisement" data-staging-ad="footer" className={className}>
        <AdLabel note={filled ? "staging preview · footer 728×90" : "staging preview · house fallback"} />
        <div
          className={
            filled
              ? "relative mx-auto aspect-[728/90] w-full max-w-[728px] overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)]"
              : "mx-auto w-full max-w-[728px]"
          }
        >
          {filled ? <SimCreative kind="leaderboard" /> : <HouseFallback compact />}
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Sponsored recommendation"
      data-staging-ad="post-download"
      className={className}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[var(--text-3)]">
        <span className="font-semibold uppercase tracking-[0.12em]">Sponsored recommendation</span>
        <span>{filled ? "shown after hand-off · never blocks the file" : "house fallback"}</span>
      </div>
      <div
        className={
          filled
            ? "pointer-events-none mt-2 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-3"
            : "mt-2"
        }
      >
        {filled ? <SimCreative kind="post" /> : <HouseFallback compact />}
      </div>
    </aside>
  );
}

function ToolPreview({
  mode,
  downloaded,
  onSimulate,
}: {
  mode: AdMode;
  downloaded: boolean;
  onSimulate: () => void;
}) {
  return (
    <div className="panel p-4 sm:p-5" data-ad-guard="tool">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-[var(--text-2)]">Staging tool preview</p>
        <span className="rounded-full border border-[var(--glass-border)] px-2 py-0.5 text-xs text-[var(--text-3)]">
          No network request
        </span>
      </div>
      <label htmlFor="staging-video-link" className="sr-only">
        Public video link
      </label>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          id="staging-video-link"
          type="url"
          readOnly
          value="https://www.tiktok.com/@creator/video/0000000000000000000"
          className="field h-12 min-w-0 flex-1 px-3 text-sm text-[var(--text-2)]"
          aria-describedby="staging-tool-note"
        />
        <button type="button" onClick={onSimulate} className="btn btn-primary tool-cta h-12 shrink-0 px-5">
          Simulate hand-off
        </button>
      </div>
      <p id="staging-tool-note" className="mt-2 text-xs leading-relaxed text-[var(--text-3)]">
        Layout preview only. This button does not download a file and sends no request.
      </p>

      {downloaded && (
        <div
          className="result-reveal mt-4 rounded-xl border border-[var(--glass-border)] bg-[var(--field)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ok)]">
            <span aria-hidden="true">✓</span>
            File handed off (simulated)
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">
            The download action finishes first. This optional recommendation appears below it and never
            replaces or covers the file controls.
          </p>
          <div className="mt-3">
            <StagingAdSlot variant="post-download" mode={mode} />
          </div>
        </div>
      )}
    </div>
  );
}

function MobileBottomBar({ mode }: { mode: AdMode }) {
  const [dismissed, setDismissed] = useState(false);
  const [guardVisible, setGuardVisible] = useState(true);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem("lamptik:staging-ad-bottom:v1") === "hidden") {
        setDismissed(true);
      }
    } catch {
      // Storage blocked: dismissal still applies for this render.
    }
  }, []);

  useEffect(() => {
    if (mode !== "filled" || dismissed) return;
    const guards = Array.from(document.querySelectorAll("[data-ad-guard]"));
    if (!guards.length) {
      setGuardVisible(false);
      return;
    }
    const visible = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target);
          else visible.delete(entry.target);
        }
        setGuardVisible(visible.size > 0);
      },
      { threshold: 0.05 },
    );
    for (const guard of guards) observer.observe(guard);
    return () => observer.disconnect();
  }, [mode, dismissed]);

  if (mode !== "filled" || dismissed || guardVisible) return null;

  function dismiss() {
    setDismissed(true);
    try {
      window.sessionStorage.setItem("lamptik:staging-ad-bottom:v1", "hidden");
    } catch {
      // Dismissal still applies to this render.
    }
  }

  return (
    <div
      role="complementary"
      aria-label="Sponsored placement"
      data-staging-ad="mobile-bottom"
      className="fixed inset-x-0 bottom-0 z-40 px-2 pb-[calc(8px+env(safe-area-inset-bottom))] sm:hidden"
    >
      <div className="mx-auto flex max-w-md items-center gap-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-sunken)] p-2 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        <div className="min-w-0 flex-1 px-1">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-3)]">
            Advertisement · staging
          </p>
          <p className="truncate text-sm font-semibold text-[var(--text)]">Sample sponsor bar</p>
        </div>
        <Link
          href="/tools"
          className="btn btn-secondary inline-flex min-h-11 shrink-0 items-center px-3 text-xs font-semibold"
        >
          Open tools
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss sponsored bar"
          className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl text-lg text-[var(--text-2)] hover:text-[var(--text)]"
        >
          ×
        </button>
      </div>
    </div>
  );
}

export function StagingAdLayout({ initialMode = "filled" }: { initialMode?: AdMode }) {
  const [mode, setMode] = useState<AdMode>(initialMode);
  const [downloaded, setDownloaded] = useState(false);

  const modeButton = (value: AdMode, label: string) => {
    const active = mode === value;
    return (
      <button
        key={value}
        type="button"
        aria-pressed={active}
        onClick={() => setMode(value)}
        className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors ${
          active
            ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
            : "text-[var(--text-2)] hover:text-[var(--text)]"
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div data-staging-ad-layout="" data-ad-mode={mode} className="pb-16 sm:pb-0">
      <div className="shell pt-3 sm:pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2.5 sm:px-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-[var(--text)]">
              Staging preview · advertising layout
            </p>
            <p className="text-xs leading-relaxed text-[var(--text-2)]">
              Private local route. Production stays off. These placements make no third-party ad request.
            </p>
          </div>
          <div
            role="group"
            aria-label="Inventory simulation"
            className="flex shrink-0 items-center gap-1 rounded-full border border-[var(--glass-border)] bg-[var(--field)] p-1"
          >
            {modeButton("filled", "Filled ads")}
            {modeButton("empty", "Empty inventory")}
          </div>
        </div>
      </div>

      <div className="shell mt-4 hidden lg:block">
        <StagingAdSlot variant="leaderboard" mode={mode} />
      </div>

      <section className="relative pb-8 pt-4 sm:pb-12 sm:pt-6">
        <div className="shell grid items-start gap-5 lg:grid-cols-12 lg:gap-8">
          <div className="min-w-0 lg:col-span-5">
            <div className="flex items-center gap-2 text-xs text-[var(--text-3)]">
              <Link href="/tools" className="hover:underline">
                Tools
              </Link>
              <span aria-hidden="true">/</span>
              <span>TikTok Downloader</span>
            </div>
            <p className="eyebrow mt-4">
              <span aria-hidden="true" className="eyebrow-dot" />
              Free · No app or account required
            </p>
            <h1 className="heading-1 mt-3 text-[2.15rem] sm:text-5xl">
              TikTok video downloader{" "}
              <span className="text-gradient mt-1 block">without the watermark.</span>
            </h1>
            <p className="pretty mt-4 max-w-lg text-sm leading-relaxed text-[var(--text-2)] sm:text-base">
              Paste a public link and choose the MP4 or MP3 option the post offers. The tool comes first;
              sponsored units stay clearly labelled and out of the way.
            </p>
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[var(--text-3)]">
              {["MP4 when offered", "MP3 original sound", "vt/vm short links"].map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="text-[var(--accent-text)]">
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 lg:col-span-7">
            <ToolPreview mode={mode} downloaded={downloaded} onSimulate={() => setDownloaded(true)} />
          </div>
        </div>

        <div className="shell mt-6 sm:mt-8">
          <StagingAdSlot variant="under-tool" mode={mode} />
        </div>
      </section>

      <section className="border-t border-[var(--line)] py-8 sm:py-10">
        <div className="shell grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px] xl:gap-10">
          <div className="min-w-0 max-w-3xl">
            <p className="eyebrow">
              <span aria-hidden="true" className="eyebrow-dot" />
              How it works
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Three short steps.</h2>
            <ol className="mt-4 space-y-2.5">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="flex gap-3 rounded-xl border border-[var(--glass-border)] bg-[var(--field)] p-3.5"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] font-mono text-sm font-bold text-[var(--accent-text)]"
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold tracking-tight text-[var(--text)]">{step.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--text-2)]">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-6">
              <StagingAdSlot variant="native" mode={mode} />
            </div>

            <section className="mt-8" aria-labelledby="staging-size-title">
              <h2 id="staging-size-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Know the size before you save.
              </h2>
              <p className="pretty mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                Bitrate and duration decide file size more than the quality label. Multiply the video
                bitrate by the length, add the audio track, then convert megabits to megabytes. The{" "}
                <Link href="/tools" className="underline">
                  bitrate estimator
                </Link>{" "}
                does the arithmetic in your browser.
              </p>

              <div className="mt-5">
                <StagingAdSlot variant="contextual" mode={mode} />
              </div>

              <h3 className="mt-8 text-lg font-semibold tracking-tight text-[var(--text)]">
                Common questions
              </h3>
              <div className="mt-3 divide-y divide-[var(--line)] rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4">
                {FAQS.map((item) => (
                  <details key={item.q}>
                    <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-3 text-sm font-semibold">
                      {item.q}
                      <span aria-hidden="true" className="text-[var(--text-3)]">
                        +
                      </span>
                    </summary>
                    <p className="pb-4 text-sm leading-relaxed text-[var(--text-2)]">{item.a}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>

          <aside className="hidden xl:block" aria-label="Sidebar advertisement">
            <div className="sticky top-24">
              <StagingAdSlot variant="sidebar" mode={mode} />
            </div>
          </aside>
        </div>
      </section>

      <section className="border-t border-[var(--line)] py-6">
        <div className="shell">
          <StagingAdSlot variant="footer" mode={mode} />
        </div>
      </section>

      <MobileBottomBar mode={mode} />
    </div>
  );
}
