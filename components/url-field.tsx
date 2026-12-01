"use client";

import { ArrowRight, ClipboardPaste, Link2, Loader2, X, Zap } from "lucide-react";
import {
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";

import type { ToastItem } from "@/components/toast";
import { PlatformIcon } from "@/components/platform-icons";
import { cn } from "@/lib/cn";
import { detectLink, extractLinkText, type DetectedLink } from "@/lib/detect";
import { isTruncatedYouTubeId, YOUTUBE_TRUNCATED_ID_MESSAGE } from "@/lib/youtube-id";
import { smartlinkUrl } from "@/lib/monetization";
import { openSmartlink } from "@/lib/smartlink";
import { PLATFORMS, type Platform } from "@/lib/platforms";
import { ENGLISH_DOWNLOADER_COPY, type DownloaderCopy } from "@/lib/i18n/ui";

interface UrlFieldProps {
  /** Owned by the parent (focus management) but the state lives HERE. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** Programmatic value set from outside (sample link, reset). */
  seed: { value: string; nonce: number };
  /** Fetch in progress — disables input and shows the busy CTA. */
  busy: boolean;
  /** Server/submit error owned by the parent, shown inline. */
  error: string | null;
  /** Machine code behind `error` — a live video gets no partner/retry offer. */
  errorCode?: string | null;
  /** The page's platform — the default accent until a pasted link wins. */
  platform: Platform;
  /** Valid video link (any platform) ready to resolve. */
  onSubmitUrl: (url: string) => void;
  /** Inline recovery after a failed resolve (skips the ad gate). */
  onRetry?: () => void;
  onNotify: (toast: Omit<ToastItem, "id">) => void;
  /** Localized control labels. Omitted on English pages, which keep their
   *  per-platform placeholder and the copy they already had. */
  copy?: DownloaderCopy;
}

/**
 * A paste can carry a whole share sheet, a tracking wrapper, or the contents
 * of a 200 KB document. Detection is a set of regexes over every character of
 * the value, so a hostile or merely huge clipboard is clipped to a URL-sized
 * window BEFORE it reaches the parser — the difference between a one-frame
 * paste and a frozen field on a mid-range phone.
 */
const MAX_PASTED_CHARS = 4_096;

function clipPastedText(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > MAX_PASTED_CHARS ? trimmed.slice(0, MAX_PASTED_CHARS) : trimmed;
}

/**
 * Run the resolve once the pasted text has had a turn to commit.
 *
 * `startTransition` lowers the priority of an UPDATE, but the function handed
 * to it still runs synchronously in the same event turn — so the parent's
 * submit work (state, analytics, history bookkeeping) was competing with the
 * far more urgent job of showing the pasted link. One macrotask boundary is
 * enough to let the field paint first; it costs a few milliseconds before the
 * request starts, against a resolve measured in hundreds.
 */
function afterPasteCommit(task: () => void): void {
  if (typeof window === "undefined") {
    task();
    return;
  }
  window.setTimeout(task, 0);
}

/**
 * The URL input is intentionally isolated from the rest of the downloader:
 * typing or pasting only re-renders this small component — never the whole
 * page, the result panel, or the toast stack. Keystroke latency stays at one
 * frame on mobile.
 *
 * Three rules keep that promise on a slow phone:
 *   1. The controlled `input` value stays an URGENT update, so the caret and
 *      the painted character never wait behind a derivation.
 *   2. Detection reads a `useDeferredValue` copy of the value. That is React's
 *      own debounce lane: the keystroke or paste paints first, the badge /
 *      accent / platform validation follows in a low-priority render, and a
 *      long URL cannot stretch the input's frame.
 *   3. The pasted TEXT is committed as an urgent update (it is what the visitor
 *      is looking at, and it must paint in the same frame as the gesture),
 *      while the resolve it triggers runs inside `startTransition`. The panel's
 *      loading state is therefore rendered after the link is on screen, never
 *      in front of it.
 *
 * Multi-platform: detection runs against TikTok / Instagram / Facebook /
 * YouTube shapes. A link from ANY platform is greeted (badge + accent shift),
 * never rejected — /api/fetch resolves all of them.
 */
export function UrlField({
  inputRef,
  seed,
  busy,
  error,
  errorCode,
  platform,
  onSubmitUrl,
  onRetry,
  onNotify,
  copy,
}: UrlFieldProps) {
  const t = copy ?? ENGLISH_DOWNLOADER_COPY;
  // A page can arrive with a link already chosen (the playlist browser) —
  // it is shown, not submitted: the visitor keeps the final click.
  const [input, setInput] = useState(seed.value);
  const [isPasting, setIsPasting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);


  /**
   * Live detection, one render behind the field: null until the deferred text
   * contains a supported video link. Submit still validates the LIVE value
   * (`detectLink(input)` in the handlers below), so deferring can never make a
   * bad link look good — it only keeps the keystroke off the critical path.
   */
  const deferredInput = useDeferredValue(input);
  const detected = useMemo(() => detectLink(deferredInput), [deferredInput]);
  /** Accent priority: detected platform > page platform. */
  const accent = detected?.platform ?? platform;
  const accentConfig = PLATFORMS[accent];

  const seedNonce = useRef(seed.nonce);
  /** Tap-to-paste fires at most once per mount (see `handleFocusAutopaste`). */
  const clipboardTriedRef = useRef(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  // Apply programmatic value changes (sample link / reset) from the parent.
  useEffect(() => {
    if (seed.nonce === seedNonce.current) return;
    seedNonce.current = seed.nonce;
    setInput(seed.value);
    setLocalError(null);
  }, [seed]);

  /** A short YouTube id is a typo, not a provider failure: answer before fetch. */
  function warnTruncatedYouTube(): void {
    setLocalError(YOUTUBE_TRUNCATED_ID_MESSAGE);
    onNotify({
      kind: "error",
      title: "Incomplete YouTube link",
      description: "Re-copy the link from YouTube's Share menu so the full 11-character id is included.",
    });
    inputRef.current?.focus();
  }

  function submitLink(link: DetectedLink) {
    if (link.isPhoto) {
      setLocalError("Photo posts can’t be downloaded as video.");
      onNotify({
        kind: "error",
        title: "That’s a photo post",
        description: "LAMP TIK downloads video posts only.",
      });
      return;
    }
    setLocalError(null);
    onSubmitUrl(link.url);
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    if (isTruncatedYouTubeId(input)) {
      warnTruncatedYouTube();
      return;
    }

    const link = detectLink(input);
    if (!link) {
      setLocalError("That isn’t a TikTok, Instagram, Facebook, or YouTube video link.");
      onNotify({
        kind: "error",
        title: "Invalid video link",
        description:
          "Expected a TikTok, Instagram, Facebook, or YouTube video or share link (reels, fb.watch, Shorts, youtu.be…).",
      });
      inputRef.current?.focus();
      return;
    }

    submitLink(link);
  }

  // In-field paste: fill AND auto-fetch the moment a valid link from ANY
  // platform lands — mobile users never see a keyboard, so the extra tap
  // must disappear.
  async function handlePasteFromClipboard() {
    setIsPasting(true);
    try {
      if (!navigator.clipboard?.readText) throw new Error("unsupported");
      const text = await navigator.clipboard.readText();
      // Sponsored trigger for the paste click, AFTER the read so the clipboard
      // permission is never raced by a tab opening, and before any further
      // await so the click's transient activation still covers `window.open`.
      // Capped in `lib/smartlink.ts` (one open per 90 s, ten per day): a
      // visitor pasting five links is not taxed five times. The resolve and
      // the download stay in THIS tab.
      openSmartlink();
      if (!text.trim()) {
        onNotify({
          kind: "info",
          title: "Clipboard is empty",
          description: "Copy a video link first, then paste it here.",
        });
        return;
      }

      const pasted = clipPastedText(text);
      const link = detectLink(pasted);
      const value = extractLinkText(pasted);
      // Urgent: the pasted text paints in this frame. Only the resolve below is
      // low priority, so the panel can never keep the link off screen.
      setInput(value);
      setLocalError(null);
      inputRef.current?.focus();

      if (link) {
        startTransition(() => {
          onNotify({
            kind: "success",
            title: "Link pasted",
            description: `Fetching the clean ${PLATFORMS[link.platform].videoNoun} stream…`,
          });
        });
        afterPasteCommit(() => submitLink(link));
      } else if (isTruncatedYouTubeId(pasted)) {
        warnTruncatedYouTube();
      } else {
        onNotify({
          kind: "error",
          title: "No supported video link in the clipboard",
          description: "Copy a TikTok, Instagram, Facebook, or YouTube video link, then try again.",
        });
      }
    } catch {
      inputRef.current?.focus();
      onNotify({
        kind: "error",
        title: "Clipboard access blocked",
        description: "Allow clipboard permission, or paste manually with Ctrl/Cmd + V.",
      });
    } finally {
      setIsPasting(false);
    }
  }

  /**
   * Tap-to-paste. A phone keyboard makes pasting a two-step chore — long-press,
   * then Paste — so the FIRST focus of an empty field quietly asks the
   * clipboard for a link and, when one is there, fills and fetches it.
   *
   * Deliberately narrow: once per mount, only while the field is still empty,
   * only for a recognised video link, and every failure is silent. A browser
   * that needs a clipboard permission prompt must never turn one tap on the
   * input into a dialog, and typing is never overwritten (`inputRef` is read
   * again after the await, so a fast typist wins).
   */
  async function handleFocusAutopaste() {
    if (clipboardTriedRef.current) return;
    clipboardTriedRef.current = true;
    if (busy || input.trim() || !navigator.clipboard?.readText) return;

    try {
      const text = await navigator.clipboard.readText();
      // The visitor may have started typing while the clipboard was read.
      if (!text.trim() || inputRef.current?.value) return;
      const pasted = clipPastedText(text);
      const link = detectLink(pasted);
      if (!link) return;

      // Text first (urgent), resolve second (after this event turn).
      setInput(extractLinkText(pasted));
      setLocalError(null);
      startTransition(() => {
        onNotify({
          kind: "success",
          title: "Link pasted",
          description: `Fetching the clean ${PLATFORMS[link.platform].videoNoun} stream…`,
        });
      });
      afterPasteCommit(() => submitLink(link));
    } catch {
      // Blocked, empty or unsupported: the field simply stays idle.
    }
  }

  // Native paste (long-press / Ctrl+V into the field): same auto-fetch rule.
  function handleInputPaste(event: React.ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    if (!text.trim()) return;
    // Same sponsored trigger as the paste button, synchronously inside the
    // paste event: the gesture is live and no tab opens before the text lands.
    openSmartlink();

    const pasted = clipPastedText(text);
    const link = detectLink(pasted);
    const value = extractLinkText(pasted);

    event.preventDefault();
    // The text is urgent (it paints in this frame); the resolve is not.
    setInput(value);
    setLocalError(null);

    if (link) {
      startTransition(() => {
        onNotify({
          kind: "success",
          title: "Link pasted",
          description: `Fetching the clean ${PLATFORMS[link.platform].videoNoun} stream…`,
        });
      });
      afterPasteCommit(() => submitLink(link));
    } else if (isTruncatedYouTubeId(pasted)) {
      warnTruncatedYouTube();
    }
  }

  function handleInputChange(value: string) {
    setInput(value);
    if (localError) setLocalError(null);
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && input) {
      event.preventDefault();
      handleInputChange("");
    }
  }

  const displayError = localError ?? error;

  /** Glowing platform badge — icon + mandated detection copy. The pop-in is
   *  a CSS keyframe (`badge-pop`); reduced motion is flattened globally in
   *  globals.css, so no JS branch is needed. */
  const renderBadge = (key: string) => (
    <span key={key} className="tool-badge badge-pop">
      <PlatformIcon platform={accent} className="size-3.5" />
      {accentConfig.detectedLabel}
    </span>
  );

  /** Desktop status detail under the field (the badge lives in the bar). */
  const statusDetail = detected
    ? detected.platform === "tiktok" && detected.videoId
      ? `Detected TikTok ${detected.isShort ? "short link" : "video"} · id ${detected.videoId.slice(0, 8)}…`
      : `Detected ${accentConfig.videoNoun}${detected.isShort ? " short link" : " link"} · ready to fetch`
    : "TikTok · Instagram · Facebook · YouTube";

  return (
    <form onSubmit={handleFormSubmit} noValidate data-accent={accent}>
      <label htmlFor="video-url" className="sr-only">
        {t.inputLabel}
      </label>

      <div
        className={cn(
          "field tool-field min-h-[56px] gap-2 px-3 py-1.5 sm:h-14 sm:px-3.5",
          displayError && "border-[var(--err)] shadow-[0_0_0_4px_var(--err-soft)]",
        )}
      >
        {detected ? (
          // sm+: badge replaces the link icon inside the bar.
          <span key="badge-in-bar" className="hidden shrink-0 sm:inline-flex">
            {renderBadge("badge-in-bar")}
          </span>
        ) : (
          <span
            key="link-icon"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--field)] text-[var(--text-3)]"
          >
            <Link2 className="size-4" />
          </span>
        )}

        <input
          ref={inputRef}
          id="video-url"
          name="url"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
          value={input}
          onChange={(event) => handleInputChange(event.target.value)}
          onFocus={handleFocusAutopaste}
          onKeyDown={handleInputKeyDown}
          onPaste={handleInputPaste}
          placeholder={copy?.placeholder ?? accentConfig.placeholder}
          aria-invalid={Boolean(displayError)}
          aria-describedby="url-status"
          className="h-11 min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:font-normal placeholder:text-[var(--text-3)] disabled:cursor-not-allowed disabled:opacity-50"
        />

        {input && !busy ? (
          <button
            type="button"
            onClick={() => {
              handleInputChange("");
              inputRef.current?.focus();
            }}
            aria-label="Clear link"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--text-3)] transition-colors duration-200 hover:bg-[var(--field-strong)] hover:text-[var(--text)]"
          >
            <X className="size-4" />
          </button>
        ) : null}

        {/* The label is visible on phones too. An icon-only square read as
            decoration next to a 54px primary CTA, and Clarity's dead-click
            list was full of taps that landed beside it. A bordered button that
            says "Paste" is the affordance; `type="button"` keeps it out of
            form submission, and the handler fills the field and submits in one
            tap when the clipboard holds a supported link. */}
        <button
          type="button"
          onClick={handlePasteFromClipboard}
          disabled={isPasting || busy}
          aria-busy={isPasting}
          aria-label={t.pasteHint}
          title={t.pasteHint}
          className="btn btn-ghost h-9 shrink-0 gap-1.5 border border-[var(--glass-border)] bg-[var(--field)] px-2 text-xs sm:h-10 sm:px-2.5 sm:text-sm"
        >
          {isPasting ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <ClipboardPaste className="size-3.5" />
          )}
          <span className="whitespace-nowrap">{t.paste}</span>
        </button>
      </div>

      {/* Status line: live feedback — badge on mobile (<sm, where the bar
          can't fit the full copy), platform detail on sm+. */}
      <div
        id="url-status"
        aria-live="polite"
        className="mt-1.5 flex min-h-[16px] items-center justify-between gap-3 px-0.5 text-sm sm:mt-2 sm:min-h-[18px]"
      >
        <span
          title={displayError ?? undefined}
          className={cn(
            "min-w-0",
            displayError ? "text-[var(--err)]" : "truncate",
            !displayError && !detected && "text-[var(--text-3)]",
            !displayError && detected && "text-[var(--text-2)]",
          )}
        >
          {displayError ? (
            displayError
          ) : detected ? (
            <>
              <span className="sm:hidden">{renderBadge("badge-in-strip")}</span>
              <span className="hidden sm:inline">{statusDetail}</span>
            </>
          ) : (
            <>
              {/* Phones get a short, never-truncated prompt; the full four
                  platform list only renders where it fits. */}
              <span className="sm:hidden">{t.idleHint}</span>
              <span className="hidden sm:inline">{statusDetail}</span>
            </>
          )}
        </span>
        {displayError && error && onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 rounded-lg border border-[var(--err)]/35 bg-[var(--err-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--err)] transition-colors hover:border-[var(--err)]/60"
          >
            Retry now
          </button>
        ) : (
          <span className="micro hidden shrink-0 items-center gap-1 text-[var(--text-3)] sm:flex">
            ⌘V paste
          </span>
        )}
      </div>

      {/* A provider-blocked YouTube video must never be a dead end: the ad
          gate stays intact, but the visitor can verify the link on the source
          page from the same screen. Rendered only for a server failure with an
          identified video id, never for a local typo. Traffic never leaves for
          a competitor downloader. */}
      {error && detected?.platform === "youtube" && detected.videoId ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <a
            href={`https://www.youtube.com/watch?v=${encodeURIComponent(detected.videoId)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
          >
            Watch on YouTube <span aria-hidden="true">↗</span>
          </a>
          {smartlinkUrl && errorCode !== "VIDEO_LIVE" ? (
            <a
              href={smartlinkUrl}
              target="_blank"
              rel="sponsored nofollow noopener noreferrer"
              // No cap and no handler: an intentional click on a labelled
              // partner link is the one case the automatic trigger's cooldown
              // must never suppress. A plain anchor also keeps it working in
              // in-app browsers that swallow window.open.
              data-testid="youtube-fallback-sponsor"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--field)] px-2.5 text-sm font-medium text-[var(--text-2)] transition-colors hover:border-[var(--glass-border-hover)] hover:text-[var(--text)]"
            >
              Try external mirror
              <span aria-hidden="true">↗</span>
            </a>
          ) : null}
        </div>
      ) : null}

      {error && errorCode !== "VIDEO_LIVE" && smartlinkUrl && detected?.platform === "youtube" && detected.videoId ? (
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-3)]">
          <span className="font-semibold uppercase tracking-wide">Sponsored</span> — the
          mirror button opens a partner page in a new tab; no file leaves this page and
          no download starts from it.
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy || !isHydrated}
        aria-busy={busy}
        className={cn(
          "btn btn-primary tool-cta group mt-2 h-[52px] w-full gap-2.5 px-5 text-base font-semibold tracking-tight sm:mt-3 sm:h-[54px]",
          busy && "opacity-70",
        )}
      >
        {busy ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            {t.analyzing}
          </>
        ) : (
          <>
            <span className="grid size-6 place-items-center rounded-full bg-white/15">
              <Zap className="size-3.5" fill="currentColor" strokeWidth={0} />
            </span>
            <span className="whitespace-nowrap">
              <span className="sm:hidden">{t.submitShort}</span>
              <span className="hidden sm:inline">{t.submit}</span>
            </span>
            <ArrowRight className="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
          </>
        )}
      </button>
    </form>
  );
}
