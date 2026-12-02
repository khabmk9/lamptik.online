"use client";

import { useEffect, useRef, useState } from "react";

import { Glyph } from "@/components/glyph";
import {
  AD_FORMATS,
  adAspect,
  bannerLoaderUrl,
  bannerZone,
  smartlinkUrl,
  smartlinkUrl2,
  type AdFormatId,
} from "@/lib/monetization";
import { nextSmartlinkUrl, notePartnerClick } from "@/lib/smartlink";

/**
 * Visual partner placements.
 *
 * A text row is invisible next to a downloader that already looks like a
 * player, so the two lead units are built as an outstream video frame — poster
 * gradient, pulsing play button, "Ad · 0:05" counter, animated stream bars and
 * a moving scrubber — and the in-content unit is a multi-column promo card.
 * Three rules keep that honest:
 *
 *   - every unit says "Sponsored · Ad" at 12px, and the anchor carries
 *     `rel="sponsored nofollow noopener noreferrer"`;
 *   - the unit never claims to be this site's download. A click opens a
 *     Monetag Smartlink in a new tab; no file exists behind it;
 *   - the whole frame is the anchor, so a tap anywhere on the "player" opens
 *     the partner page. The cooldown in `lib/smartlink.ts` never applies here:
 *     an explicit click on a labelled partner unit is not an automatic trigger.
 *
 * The three in-flow variants are reserved display boxes: the root carries
 * `data-ad-slot` / `data-ad-reserve` and both `--ad-ratio` and
 * `--ad-ratio-mobile`, so `npm run check:ads` can assert the box never
 * collapses (728×90 desktop → 320×50 below 640px; the result unit stays
 * 300×250 at every width). The sticky bar is a 320×50-class bar and is
 * deliberately not tagged as a display slot — the audit measures display
 * units, and a fixed bar cannot honour the rectangle pin.
 *
 * Inside those two banner ratios the box also carries the network creative:
 * the Monetag in-page tag is appended to a host element *inside* the reserved
 * rectangle, so the ad paints where the space was already reserved and the
 * house card underneath stays as the fallback when the network has nothing to
 * serve. Nothing is mounted at document level, so a creative cannot paint over
 * the tool.
 */
export type VisualAdVariant = "under-tool" | "in-content" | "sticky-bottom" | "result";

const COPY = {
  "under-tool": {
    eyebrow: "Sponsored · Ad",
    headline: "Fast stream partner",
    body: "Same public link, a partner player with its own queue — opens in a new tab.",
    cta: "Watch / Open Fast Stream Partner",
  },
  "in-content": {
    eyebrow: "Sponsored · Ad",
    headline: "One server is never enough",
    body: "The partner tool runs its own pipeline: separate queue, separate player, same link.",
    cta: "Open partner player",
  },
  "sticky-bottom": {
    eyebrow: "Sponsored · Ad",
    headline: "Partner stream server",
    body: "One tap, new tab.",
    cta: "Open now",
  },
  result: {
    eyebrow: "Sponsored · Ad",
    headline: "Watch it on the partner player",
    body: "Your file above is already downloading. This opens a partner stream for the same link.",
    cta: "Watch / Open Partner",
  },
} as const;

/**
 * Reserved format for each tagged placement, from `AD_FORMATS`.
 *
 * The two in-flow banners are a 728×90 leaderboard on desktop and a 320×50
 * phone banner below 640px; the result unit is a 300×250 rectangle at every
 * width. Both ratios are published on the root (`--ad-ratio`,
 * `--ad-ratio-mobile`) so `app/globals.css` pins the box before paint: the
 * layout is final whether or not a creative ever loads, which is what keeps
 * CLS at 0. The sticky bar is a 320×50-class bar and is not a display slot.
 */
const FORMAT: Record<
  Exclude<VisualAdVariant, "sticky-bottom">,
  { desktop: AdFormatId; mobile: AdFormatId }
> = {
  "under-tool": { desktop: "leaderboard", mobile: "mobileBanner" },
  "in-content": { desktop: "leaderboard", mobile: "mobileBanner" },
  result: { desktop: "rectangle", mobile: "rectangle" },
};

function hrefFor(secondary: boolean): string {
  return secondary ? smartlinkUrl2 || smartlinkUrl : smartlinkUrl;
}

/**
 * Whether the frame currently in force is the phone one.
 *
 * `null` until the first effect runs, because the banner tag is not mounted
 * before the real breakpoint is known: `--ad-ratio-mobile` swaps a 728×90
 * leaderboard for a 320×50 strip below 640px, and a phone should not request a
 * creative it would only clip. It also keeps server-rendered HTML free of any
 * third-party request.
 */
function usePhoneFrame(): boolean | null {
  const [phone, setPhone] = useState<boolean | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const sync = () => setPhone(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  return phone;
}

/**
 * The network creative, mounted inside the reserved rectangle.
 *
 * The tag is appended to this host — not to `document.body` — so whatever it
 * renders starts inside a box whose size was fixed before the request:
 * `data-ad-reserve` + `--ad-ratio` already pinned the height, so a creative
 * that arrives late, fails or hangs shifts nothing. `[contain:paint]` keeps a
 * creative's own fixed positioning local to the frame.
 *
 * The script is created directly and appended to the frame body, never through
 * `next/script` or an HTML injection:
 *   - `async` so it never blocks the frame that is already painted;
 *   - `data-cfasync="false"` so Cloudflare Rocket Loader leaves it alone (it
 *     otherwise defers and rewrites the tag, and an ad loader that runs after
 *     a rewritten `window` cannot find its own config);
 *   - `data-zone` set through the attribute so the tag reads the same zone
 *     whether it looks at `dataset` or `getAttribute`.
 *
 * `onFill` fires once if the network actually inserts a sized element. The
 * frame then drops the house card underneath, so the reserved box shows the
 * creative instead of the fallback card behind it — and a blocked, empty or
 * silent zone keeps the fallback, with the height `--ad-ratio` already fixed
 * (CLS stays 0 either way).
 *
 * The host is `pointer-events-none` and only its children opt back in, so an
 * empty frame still lets a tap through to the partner card. The script is never
 * removed once inserted: pulling a live tag aborts its request mid-flight and
 * leaves the frame blank until the next mount.
 */
function BannerCreative({ zone, onFill }: { zone: string; onFill: () => void }) {
  const host = useRef<HTMLDivElement | null>(null);
  /** Latest callback without re-running (and so re-inserting) the tag. */
  const fillRef = useRef(onFill);
  fillRef.current = onFill;

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    if (!node.querySelector("script[data-zone]")) {
      const script = document.createElement("script");
      script.async = true;
      script.setAttribute("data-cfasync", "false");
      script.setAttribute("data-zone", zone);
      script.src = bannerLoaderUrl;
      node.appendChild(script);
    }

    /** A real creative: any non-script child with a painted size. */
    const hasCreative = (): boolean =>
      [...node.children].some((child) => {
        if (child.tagName === "SCRIPT") return false;
        const rect = child.getBoundingClientRect();
        return rect.width > 1 && rect.height > 1;
      });

    const observer = new MutationObserver(() => {
      if (!hasCreative()) return;
      observer.disconnect();
      fillRef.current();
    });
    // `subtree` covers a creative that is inserted empty and then populated,
    // which is how every iframe-based loader behaves.
    observer.observe(node, { childList: true, subtree: true, attributes: true });
    if (hasCreative()) fillRef.current();

    return () => observer.disconnect();
  }, [zone]);

  return (
    <div
      ref={host}
      data-ad-creative="monetag"
      className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden [contain:paint] [&>*]:pointer-events-auto"
    />
  );
}

/** Four bars that read as a live stream, not a static icon. */
function StreamBars({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`flex items-end gap-[3px] ${className}`}>
      {[10, 16, 7, 13].map((height, index) => (
        <span
          key={height + index}
          className="w-[3px] rounded-full bg-[var(--accent-text)]/80 animate-pulse"
          style={{ height, animationDelay: `${index * 180}ms`, animationDuration: "1200ms" }}
        />
      ))}
    </span>
  );
}

export function VisualAdSlot({
  variant,
  secondary = false,
  className = "",
}: {
  variant: VisualAdVariant;
  /** Use NEXT_PUBLIC_SMARTLINK_URL_2 when configured; falls back to primary. */
  secondary?: boolean;
  className?: string;
}) {
  const copy = COPY[variant];
  const [href, setHref] = useState(hrefFor(secondary));
  const [dismissed, setDismissed] = useState(false);
  const [guardVisible, setGuardVisible] = useState(true);
  /** The network painted a creative into the frame — the house card steps aside. */
  const [filled, setFilled] = useState(false);
  const phoneFrame = usePhoneFrame();

  // Rotation between the two account links. Initial href is the primary, so
  // SSR/hydration match; after mount the next trigger's link is chosen from the
  // stamp count. `secondary` units always point at the second link when set.
  useEffect(() => {
    if (!smartlinkUrl) return;
    setHref(secondary ? smartlinkUrl2 || smartlinkUrl : nextSmartlinkUrl());
  }, [secondary]);

  useEffect(() => {
    if (variant !== "sticky-bottom") return;
    try {
      if (window.sessionStorage.getItem("lamptik:sticky-ad:v1") === "hidden") {
        setDismissed(true);
      }
    } catch {
      // Storage blocked: show the bar; the × still works for this pageview.
    }

    // A bottom bar must never sit over the tool. While any ad-guard region
    // (tool or result panel) is on screen the bar stays out of the way; it
    // appears once the visitor has scrolled into the reading part of the page.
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
      { rootMargin: "0px 0px -10% 0px", threshold: 0 },
    );
    for (const guard of guards) observer.observe(guard);
    return () => observer.disconnect();
  }, [variant]);

  if (!href) return null;
  if (variant === "sticky-bottom" && (dismissed || guardVisible)) return null;

  // No preventDefault anywhere: the anchor opens the tab. Recording the click
  // only updates rotation parity and can never cancel it.
  const onPartnerClick = () => notePartnerClick(href);

  const dismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem("lamptik:sticky-ad:v1", "hidden");
    } catch {
      // Ignore: dismissal still applies to this render.
    }
  };

  if (variant === "sticky-bottom") {
    return (
      <div
        role="complementary"
        aria-label="Sponsored partner"
        className="fixed inset-x-0 bottom-0 z-40 px-2 pb-[calc(8px+env(safe-area-inset-bottom))] sm:px-4"
        data-ad-unit="sticky-bottom"
        data-ad-format={AD_FORMATS.mobileBanner.label}
      >
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 rounded-xl border border-white/15 bg-[var(--glass-bg)] px-3 shadow-[0_10px_40px_rgba(0,0,0,0.35),0_0_35px_-18px_var(--glow-cyan)] backdrop-blur-2xl">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
            <Glyph name="arrow-up-right" className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-3)]">
              {copy.eyebrow}
            </p>
            <p className="truncate text-sm font-medium text-[var(--text)]">{copy.headline}</p>
          </div>
          <a
            href={href}
            target="_blank"
            rel="sponsored nofollow noopener noreferrer"
            onClick={onPartnerClick}
            className="btn btn-primary h-9 shrink-0 px-3 text-xs font-semibold"
          >
            {copy.cta}
          </a>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close sponsored bar"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  const videoFrame = variant === "under-tool" || variant === "result";
  const format = FORMAT[variant];
  // The two frame shapes the banner zone serves: 300×250 at every width, and
  // the 728×90 leaderboard above 640px. The 320×50 phone strip is too small for
  // the tag, so there the house card is the whole unit.
  const showBanner =
    Boolean(bannerZone) && (variant === "result" || phoneFrame === false);

  return (
    <div
      data-ad-slot={variant}
      data-ad-reserve={variant}
      data-ad-unit={variant}
      data-ad-format={`${AD_FORMATS[format.desktop].label} desktop · ${AD_FORMATS[format.mobile].label} phone`}
      style={
        {
          "--ad-ratio": adAspect(format.desktop),
          "--ad-ratio-mobile": adAspect(format.mobile),
        } as React.CSSProperties
      }
      className={`ad-reserve relative w-full overflow-hidden rounded-xl border border-white/15 bg-white/[0.03] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_0_35px_-20px_var(--glow-cyan)] backdrop-blur-2xl ${
        variant === "result" ? "mx-auto max-w-[340px]" : ""
      } ${className}`}
      aria-label="Sponsored partner"
    >
      <a
        href={href}
        target="_blank"
        rel="sponsored nofollow noopener noreferrer"
        onClick={onPartnerClick}
        aria-hidden={filled || undefined}
        tabIndex={filled ? -1 : undefined}
        /* Once the network has really painted, the house card must not sit
           behind it: an iframe creative is often transparent, so the fallback
           copy shows through and the frame reads as "the ad never loaded".
           `invisible` keeps the box (the ratio is on the parent) and
           `pointer-events-none` stops a tap from opening the partner link
           under the creative. */
        className={`group absolute inset-0 flex flex-row items-center justify-center gap-2 p-2 text-left sm:gap-4 sm:p-4 ${
          filled ? "invisible pointer-events-none" : ""
        }`}
      >
        {videoFrame ? (
          <>
            {/* Poster: a dim two-tone gradient so the white play glyph reads as
                a video surface in both themes, without an image request. */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,var(--accent-soft),transparent_60%),linear-gradient(120deg,rgba(0,0,0,0.28),transparent)]"
            />
            <span className="absolute left-2 top-2 z-10 hidden items-center gap-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-xs font-medium text-white/90 sm:flex">
              <span className="size-1.5 animate-pulse rounded-full bg-red-500" />
              Ad · 0:05
            </span>
            {/* Scrubber along the bottom edge: the one cue that says "video". */}
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 z-10 h-[3px] bg-white/15">
              <span className="block h-full w-2/3 animate-pulse bg-[var(--accent)]" />
            </span>

            <span className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full border border-white/25 bg-black/45 text-white shadow-lg sm:size-12">
              <span className="absolute inset-0 hidden animate-ping rounded-full bg-white/10 sm:block" style={{ animationDuration: "2600ms" }} />
              <svg viewBox="0 0 24 24" aria-hidden="true" className="relative ml-0.5 size-4 fill-current sm:size-5">
                <path d="M8 5.5v13l11-6.5-11-6.5Z" />
              </svg>
            </span>

            <span className="relative z-10 min-w-0 flex-1">
              <span className="hidden items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-3)] sm:flex">
                {copy.eyebrow}
                <StreamBars />
              </span>
              <span className="block truncate text-sm font-semibold leading-snug text-[var(--text)] sm:mt-0.5 sm:whitespace-normal sm:text-base">
                {copy.headline}
              </span>
            </span>

            <span className="btn btn-primary relative z-10 h-8 shrink-0 gap-1.5 rounded-full px-2.5 text-xs font-semibold sm:h-10 sm:px-4 sm:text-sm">
              <span aria-hidden="true" className="hidden sm:inline">▶</span>
              <span className="hidden sm:inline">{copy.cta}</span>
              <Glyph name="arrow-up-right" className="size-3.5" />
              <span className="sr-only sm:hidden">{copy.cta}</span>
            </span>
          </>
        ) : (
          <>
            {/* In-content: a three-part promo card. The two graphic tiles give
                it the density of a display creative instead of a text strip. */}
            <span className="hidden shrink-0 items-center gap-1.5 sm:flex">
              <span className="grid size-9 place-items-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-current">
                  <path d="M8 5.5v13l11-6.5-11-6.5Z" />
                </svg>
              </span>
              <span className="grid size-9 place-items-center rounded-lg border border-[var(--glass-border)] text-[var(--accent-text)]">
                <Glyph name="arrow-up-right" className="size-4" />
              </span>
            </span>

            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-3)]">
                  {copy.eyebrow}
                </span>
                <StreamBars />
                <span className="rounded-full border border-[var(--glass-border)] px-1.5 py-0.5 text-xs font-medium text-[var(--text-3)]">
                  New
                </span>
              </span>
              <span className="mt-0.5 block text-sm font-semibold leading-snug text-[var(--text)] sm:text-base">
                {copy.headline}
              </span>
            </span>

            <span className="btn btn-primary h-8 shrink-0 gap-1.5 rounded-full px-2.5 text-xs font-semibold sm:h-10 sm:px-4 sm:text-sm">
              <span className="hidden sm:inline">{copy.cta}</span>
              <Glyph name="arrow-up-right" className="size-3.5" />
              <span className="sr-only sm:hidden">{copy.cta}</span>
            </span>
          </>
        )}
      </a>
      {showBanner && (
        <BannerCreative zone={bannerZone} onFill={() => setFilled(true)} />
      )}
    </div>
  );
}
