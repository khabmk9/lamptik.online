"use client";

import { modeLabel } from "@/lib/provider-status";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { LanguageSwitcher } from "@/components/language-switcher";
import { Logo } from "@/components/logo";
import { PlatformIcon } from "@/components/platform-icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/cn";
import type { Platform } from "@/lib/platforms";

/**
 * One click to every surface: TikTok / Instagram Reels / Facebook / YouTube,
 * plus Guides. All four platforms are open to every visitor — nothing is
 * gated behind an install.
 *
 * Visual contract: a compact bar that floats off the top edge, sized to its
 * content, with the current destination marked by a hairline that sweeps in
 * from the left. The surface is translucent so page content stays faintly
 * visible behind it; everything below the bar is flat.
 */
const NAV = [
  { href: "/", label: "TikTok", short: "TikTok", platform: "tiktok" as Platform },
  {
    href: "/instagram-reels-downloader",
    label: "Instagram",
    short: "Reels",
    platform: "instagram" as Platform,
  },
  {
    href: "/facebook-video-downloader",
    label: "Facebook",
    short: "Facebook",
    platform: "facebook" as Platform,
  },
  {
    href: "/youtube-downloader",
    label: "YouTube",
    short: "YouTube",
    platform: "youtube" as Platform,
  },
  { href: "/guides", label: "Guides", short: "Guides", platform: null },
] as const;

function isCurrent(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  /**
   * Space above the floating bar while a top-anchored ad strip is up.
   *
   * The Adsterra Social Bar is not ours to move: its script appends a fixed
   * iframe to `<html>` and decides where it paints (measured 2026-12-03:
   * 351×150 at `top: 10` on a 390px phone, 527×150 at `top: 10` on
   * desktop). On a phone that unit covered the whole header — the logo, the
   * App button, the theme toggle and the platform row all hit-tested to the
   * ad frame — so a visitor could not navigate until it went away. This bar
   * therefore measures any top-anchored fixed element that is a strip rather
   * than a viewport layer and holds its own content below it, exactly as the
   * consent bar lifts above a bottom strip. With no such strip it keeps
   * `pt-3 sm:pt-4`.
   *
   * Padding, not `top`: the offset has to hold at scroll 0, where the sticky
   * element has not started sticking yet, and while it is pinned. One padding
   * value gives both, and the scrim grows with the box, so the strip sits on
   * the fade instead of on the content.
   */
  // Reserve the Social Bar clearance from the first client render when ads are
  // consented, so the header does not shift after hydration. The Social Bar
  // mounts later (consent-gated, after hydration) and measures ~168 px;
  // starting at that value keeps the first paint stable. A lazy initializer
  // runs during hydration, before paint, so no CLS is recorded.
  const [clearance, setClearance] = useState(() => {
    if (typeof window === "undefined") return 0;
    try {
      const consent = localStorage.getItem("lamptik-consent-v2");
      const adChoice = localStorage.getItem("lamptik-ad-choice-v2");
      if (consent === "granted" && adChoice === "granted") return 168;
    } catch {}
    return 0;
  });
  const foundStripRef = useRef(clearance > 0);

  useEffect(() => {
    const measure = () => {
      const vh = window.innerHeight;
      let drop = 0;
      for (const el of Array.from(document.documentElement.children)) {
        if (!(el instanceof HTMLElement)) continue;
        if (el === document.body || el === document.head) continue;
        const style = getComputedStyle(el);
        if (style.position !== "fixed" || style.visibility === "hidden") continue;
        if (style.display === "none") continue;
        const box = el.getBoundingClientRect();
        // A strip pinned to the top edge: wide and tall enough to be an ad
        // strip (not the app's own 60×24 corner badge, which also sits in
        // the top gutter), shorter than half the screen, and starting in
        // the top gutter.
        if (box.width < 160 || box.height < 40 || box.height > vh / 2) continue;
        if (box.top > 32) continue;
        drop = Math.max(drop, Math.round(box.bottom) + 8);
      }
      if (drop > 0) {
        foundStripRef.current = true;
        setClearance(drop);
      }
      // Do not collapse to 0 here: the initial reservation (above) must
      // survive until we are sure the strip will not mount, otherwise the
      // header shifts and records CLS.
    };

    measure();
    const observer = new MutationObserver(measure);
    observer.observe(document.documentElement, { childList: true });
    window.addEventListener("resize", measure);
    const scan = window.setInterval(measure, 1000);
    const stop = window.setTimeout(() => {
      window.clearInterval(scan);
      // If no strip was ever found, the Social Bar did not mount (failure or
      // blocker). Remove the reservation then; this is a late, non-initial
      // shift and only happens in the failure case.
      if (!foundStripRef.current) setClearance(0);
    }, 20_000);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.clearTimeout(stop);
      window.clearInterval(scan);
    };
  }, []);
  /** The tool the visitor is on, for GA4's `platform_switch` event. The
   *  delegated listener in `components/google-analytics.tsx` reads the
   *  `data-platform` / `data-platform-from` attributes rendered below. */
  const activePlatform =
    NAV.find((item) => item.platform && isCurrent(pathname, item.href))?.platform ?? null;

  return (
    <header
      className="sticky top-0 z-[2147483647] isolate pt-3 sm:pt-4"
      style={clearance ? { paddingTop: clearance } : undefined}
      suppressHydrationWarning
    >
      {/* Scrim: fades the page out behind the floating bar so content never
          shows through the gutter above a sticky header. */}
      <div
        aria-hidden="true"
        className="header-scrim pointer-events-none absolute inset-x-0 top-0 -z-10 h-[calc(100%+0.5rem)]"
      />
      <div className="mx-auto w-full max-w-6xl px-3 sm:px-6">
        <div className="glass relative rounded-2xl shadow-[0_24px_60px_-48px_rgba(0,0,0,0.95),0_0_40px_-24px_var(--glow-cyan)]">
          {/* Lit top edge: one gradient hairline, the only glow on the bar. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)]/60 to-transparent opacity-70"
          />
          <div className="flex h-[54px] items-center justify-between gap-2 pl-3 pr-2 sm:h-14 sm:pl-4 sm:pr-2.5">
            <Logo />

            <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
              {NAV.map((item) => {
                const active = isCurrent(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    aria-current={active ? "page" : undefined}
                    data-accent={item.platform ?? undefined}
                    data-platform={item.platform ?? undefined}
                    data-platform-from={activePlatform ?? "direct"}
                    className={cn(
                      "group relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors duration-300",
                      active
                        ? "text-[var(--text)]"
                        : "text-[var(--text-2)] hover:text-[var(--text)]",
                    )}
                  >
                    {item.platform ? (
                      <PlatformIcon
                        platform={item.platform}
                        className={cn(
                          "size-[15px] shrink-0 transition-colors duration-300",
                          active ? "text-[var(--tool-ink)]" : "text-[var(--text-3)]",
                        )}
                      />
                    ) : null}
                    <span className="whitespace-nowrap">{item.label}{item.platform && modeLabel(item.platform) && <span className="ml-1 text-xs">({modeLabel(item.platform)})</span>}</span>
                    {/* Neon hairline that sweeps in from the left — transform only. */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-x-3 bottom-0.5 h-px origin-left bg-[image:var(--tool-grad)] shadow-[0_0_10px_0_var(--tool-glow)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                        active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100",
                      )}
                    />
                  </Link>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Language is a first-class destination, not a footer secret:
                  the switcher opens all eleven roots from every page, and its
                  links are in the server HTML so a crawl finds them. */}
              <LanguageSwitcher />
              {/* Corner badge for the off-store clients. It lives beside the
                  theme toggle instead of inside NAV: a sixth full-size nav
                  item pushed the desktop row past 1152px, and this is a
                  secondary surface, not a platform page. Hidden under 375px,
                  where the row would overflow the bar; the footer still
                  links /apps under Company. */}
              <Link
                href="/apps"
                prefetch={true}
                aria-current={isCurrent(pathname, "/apps") ? "page" : undefined}
                className={cn(
                  "hidden h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-300 min-[375px]:inline-flex sm:px-3 sm:text-sm",
                  isCurrent(pathname, "/apps")
                    ? "border-[var(--glass-border-hover)] bg-[var(--field-strong)] text-[var(--text)]"
                    : "border-transparent text-[var(--text-2)] hover:border-[var(--glass-border)] hover:text-[var(--text)]",
                )}
              >
                <span aria-hidden="true" className="text-[13px] leading-none">
                  📲
                </span>
                <span className="hidden whitespace-nowrap sm:inline">App &amp; Extension</span>
                <span className="whitespace-nowrap sm:hidden">App</span>
              </Link>
              <ThemeToggle />
            </div>
          </div>

          {/* Mobile: platform switchers as one swipeable row — every
              destination stays a single tap away. */}
          <nav
            aria-label="Downloader platforms"
            className="nav-strip border-t border-[var(--glass-border)] lg:hidden"
          >
            {NAV.map((item) => {
              const active = isCurrent(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  aria-current={active ? "page" : undefined}
                  data-accent={item.platform ?? undefined}
                  data-platform={item.platform ?? undefined}
                  data-platform-from={activePlatform ?? "direct"}
                  className={cn(
                    // Compact on phones so all five destinations fit one
                    // 390px row; the row still swipes on 320px screens.
                    "shrink-0 whitespace-nowrap rounded-full px-1.5 py-1.5 text-xs transition-colors duration-300 sm:px-2.5 sm:text-sm",
                    active
                      ? item.platform
                        ? "tool-pill px-1.5 py-1.5 sm:px-2.5"
                        : "bg-[var(--field-strong)] text-[var(--text)]"
                      : "text-[var(--text-2)]",
                  )}
                >
                  {item.short}{item.platform && modeLabel(item.platform) && <span className="ml-1 text-xs">({modeLabel(item.platform)})</span>}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
