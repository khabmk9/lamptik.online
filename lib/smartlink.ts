import {
  SMARTLINK_DAY_MS,
  SMARTLINK_MAX_PER_DAY,
  SMARTLINK_MAX_PER_WINDOW,
  SMARTLINK_WINDOW_MS,
  smartlinkUrl,
} from "@/lib/monetization";

/**
 * Client-side frequency cap for the click-triggered Adsterra Smartlink.
 *
 * Stored in `localStorage`, not a cookie and not the server: the decision
 * has to survive a page reload and a returning visitor, and the site's
 * privacy page promises that nothing about a download is sent anywhere. A
 * timestamp list is the whole record — no identifier, no network call.
 *
 * Failure mode is "closed": private-mode Safari and blocked storage throw
 * on read, so the tab simply does not open. That is the safe direction for
 * a monetization trigger.
 */
const STORAGE_KEY = "lamptik:smartlink:v1";

function readStamps(now: number): number[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
      .filter((value) => value <= now && now - value < SMARTLINK_DAY_MS);
  } catch {
    return [];
  }
}

function writeStamps(stamps: number[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stamps));
  } catch {
    // Storage blocked: the cap cannot be remembered, so nothing opens.
  }
}

/** True when the visitor has not hit the 90-second or daily cap yet. */
export function smartlinkAllowed(now = Date.now()): boolean {
  if (typeof window === "undefined" || !smartlinkUrl) return false;
  const stamps = readStamps(now);
  const inWindow = stamps.filter((stamp) => now - stamp < SMARTLINK_WINDOW_MS).length;
  return inWindow < SMARTLINK_MAX_PER_WINDOW && stamps.length < SMARTLINK_MAX_PER_DAY;
}

/**
 * Open a tab and cut the opener link.
 *
 * `window.open(url, "_blank", "noopener")` is the tempting form, but any
 * feature string makes Chrome return `null` even when the tab opened —
 * which previously read as "blocked", so the cap never stamped and the
 * trigger looked dead. Opening without features returns a real Window (the
 * only way to tell a blocked popup from a successful one) and
 * `opener = null` gives the same isolation.
 */
function openFreshTab(url: string): boolean {
  const opened = window.open(url, "_blank");
  if (!opened) return false;
  try {
    opened.opener = null;
  } catch {
    // Cross-origin already: nothing to sever.
  }
  return true;
}

/**
 * Explicit partner click: no frequency cap.
 *
 * The cap exists so a download is not taxed every time. A visitor pressing
 * a button that says "Partner" is asking for that tab, and suppressing the
 * tab there is what makes a partner placement pointless. Still records the
 * stamp so the automatic download-click trigger knows the partner surface
 * was just shown.
 */
export function openPartnerLink(url: string, now = Date.now()): boolean {
  if (!url || !openFreshTab(url)) return false;
  writeStamps([...readStamps(now), now]);
  return true;
}

/**
 * Automatic trigger from a download or paste click, capped.
 *
 * Called after the file hand-off has been dispatched, so the gesture is
 * still live for the browser's popup blocker and the download is already
 * in flight.
 */
export function openSmartlink(now = Date.now()): boolean {
  if (!smartlinkAllowed(now)) return false;
  // A blocked popup is not an open: recording the stamp there would burn
  // the visitor's allowance without ever showing them the page.
  if (!openFreshTab(smartlinkUrl)) return false;
  writeStamps([...readStamps(now), now]);
  return true;
}

/**
 * First focus or click on the URL field: ONE partner tab per browser.
 *
 * A visitor's very first touch of the input is the moment they intend to
 * paste a link, so the Smartlink opens then — inside that real gesture, and
 * once per browser (`localStorage`, not a cookie): a tab on every focus
 * would be the adware pattern.
 *
 * This claim deliberately does NOT stamp the automatic-trigger budget: the
 * download button keeps its own trigger, otherwise typing a link would
 * silently spend the 90-second window and the main button would never open
 * anything. The file hand-off is untouched either way — this runs on focus,
 * long before the download is dispatched.
 */
const INPUT_FOCUS_KEY = "lamptik:input-focus:v1";

export function openInputFocusSmartlink(): boolean {
  if (typeof window === "undefined" || !smartlinkUrl) return false;
  try {
    if (window.localStorage.getItem(INPUT_FOCUS_KEY) === "1") return false;
  } catch {
    // Storage blocked: no claim, so nothing opens. The safe direction.
    return false;
  }
  if (!openFreshTab(smartlinkUrl)) return false;
  try {
    window.localStorage.setItem(INPUT_FOCUS_KEY, "1");
  } catch {
    // Claimed for this pageview only.
  }
  return true;
}

/**
 * Record that a labelled partner unit was clicked.
 *
 * Explicit partner/in-content/sticky clicks are never capped — the visitor
 * pressed a button that says "Partner" — so this does not consult the cap
 * and never prevents the navigation. A plain anchor still performs the tab
 * open, which is immune to popup blockers and in-app browsers that
 * suppress `window.open`.
 */
export function notePartnerClick(url: string, now = Date.now()): void {
  if (!url) return;
  writeStamps([...readStamps(now), now]);
}
