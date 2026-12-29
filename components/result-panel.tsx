/* eslint-disable @next/next/no-img-element */
"use client";

import { AlertTriangle, Clock3, Download, Music2, RefreshCw, ShieldCheck, Zap } from "lucide-react";
import { Glyph } from "@/components/glyph";
import { useEffect, useRef, useState } from "react";

import { notePartnerClick } from "@/lib/smartlink";
import { allowAds, CONSENT_EVENT, readConsent } from "@/components/consent-mode";
import { trackEvent, type DownloadEventMeta } from "@/lib/analytics";
import { browserCategory } from "@/lib/reliability";
import { formatBytes, formatDuration } from "@/lib/format";
import type { ToastItem } from "@/components/toast";
import { CreatorToolkitBar } from "@/components/creator-toolkit-bar";
import { PlatformIcon } from "@/components/platform-icons";
import { cn } from "@/lib/cn";
import { PLATFORMS } from "@/lib/platforms";
import { ResultAdExperiment } from "@/components/ads/ad-experiment";
import { smartlinkUrl } from "@/lib/monetization";

import { ENGLISH_DOWNLOADER_COPY, type DownloaderCopy } from "@/lib/i18n/ui";

import { isKnownLoaderInterstitialUrl } from "@/lib/youtube-stream-url";
import { SocialShare } from "@/components/social-share";
import type { MediaPayload } from "@/lib/media";
import type { VideoInfo } from "@/lib/tiktok/types";

/**
 * What the resolver actually hands back, per platform — the same numbers the
 * claim gate enforces. Facebook is the one volatile case (the same reel came
 * back 720×1280 twice and 1080×1920 once), hence "or better".
 */
const STREAM_SPEC: Record<string, string> = {
  tiktok: "576×1024",
  youtube: "640×360",
  instagram: "718×1276",
  facebook: "720×1280 or better",
  twitter: "3840×2160",
};

interface ResultPanelProps {
  /** Unified cross-platform payload — drives badges and download links. */
  media: MediaPayload;
  /** Full record (real TikTok data; synthesized for Instagram/Facebook). */
  video: VideoInfo;
  sample?: boolean;
  attemptId?: string;
  onReset: () => void;
  onNotify: (toast: Omit<ToastItem, "id">) => void;
  /** Fire the cache-busting re-resolve (POST /api/fetch {force:true}) for a
      canonical URL — shown on the theater's failure card so an expired
      signed CDN link re-signs itself without re-pasting. */
  onReresolve?: (url: string) => void;
  /** Localized control labels; omitted on English pages. */
  copy?: DownloaderCopy;
}

/**
 * What the last click handed to the browser.
 *
 * The hand-off itself stays instant: the hidden same-origin iframe (or the
 * gesture-born anchor for an IP-bound CDN) starts at 0 ms, and the confirmation
 * line stays in flow without disabling other formats.
 */
interface DownloadStarted {
  attemptId: number;
  kind: string;
  /** Raw upstream CDN URL (the proxy's `u` param) for the never-stuck fallback link. */
  fallbackUrl: string | null;
}

/**
 * SnapTik-style result card — instant resolution, three servers, and zero
 * waiting after a click.
 *
 * The flow (identical on TikTok / Instagram / Facebook / YouTube — every
 * platform page renders this exact component):
 *   0ms — click: a hidden same-origin sandboxed iframe navigates to
 *   `/api/download` inside the same gesture — attachment downloads
 *   only, no script execution, no top-frame movement. Chrome's NATIVE
 *   download manager starts at ~0s —
 *   the old 10-second delayed hand-off died to Chrome twice over: the user
 *   activation had expired and the cross-origin CDN refused iframe
 *   delivery. No post-timeout downloads, ever.
 *   0ms+ — a one-line "in your Downloads tray" confirmation appears in flow and
 *   every button stays live: another format, another server, or the next
 *   video. There is no countdown, no full-screen dialog and no sponsor tab
 *   opened for the visitor. IP-bound converter URLs (loader.to/pacific-cdn
 *   and client-claimed googlevideo links are authorized for the USER'S OWN
 *   IP) open straight from the gesture via a real anchor click — never
 *   through the datacenter proxy, whose IP the CDN rejects (the exact
 *   thing that produced `download.html` instead of an .mp4).
 */
export function ResultPanel({
  media,
  video,
  sample = false,
  attemptId,
  onReset,
  onNotify,
  onReresolve,
  copy,
}: ResultPanelProps) {
  const t = copy ?? ENGLISH_DOWNLOADER_COPY;
  /** Optional sponsored link, separate from file hand-off. */
  const sponsorUrl = smartlinkUrl;
  const [previewFailed, setPreviewFailed] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [started, setStarted] = useState<DownloadStarted | null>(null);
  const [handoffError, setHandoffError] = useState<string | null>(null);
  const handoffToken = useRef(0);
  useEffect(() => {
    setHandoffError(null);
    handoffToken.current += 1;
  }, [media.canonicalUrl, attemptId]);
  /**
   * Same-file guard: a double tap (or a second tap on the same format after
   * the confirmation line appears) starts ONE transfer. The previous 1.5 s
   * window was shorter than Chrome's start latency, so a second tap could
   * hand the same URL to the download manager twice. Five seconds covers the
   * hand-off while a different format/server (different href) stays instant.
   */
  const handoffLocksRef = useRef(new Map<string, number>());
  const isDuplicateHandoff = (href: string): boolean => {
    const now = Date.now();
    for (const [key, at] of handoffLocksRef.current) {
      if (now - at > 5000) handoffLocksRef.current.delete(key);
    }
    if (handoffLocksRef.current.has(href)) return true;
    handoffLocksRef.current.set(href, now);
    return false;
  };
  const platform = media.platform;
  const viewed = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (attemptId && !sample && viewed.current !== attemptId) {
      viewed.current = attemptId;
      trackEvent("result_view", { platform, attempt_id: attemptId });
    }
  }, [attemptId, sample, platform]);
  const platformConfig = PLATFORMS[platform];

  /** Same-origin attachment URL for any https upstream (SSRF-checked server-side). */
  const proxyHref = (
    kind: "video" | "audio",
    upstream: string,
    server: "1" | "2" = "2",
  ) =>
    `/api/download?${new URLSearchParams({
      kind,
      u: upstream,
      id: media.id,
      author: media.author,
      platform,
      server,
      // The saved file is named after the video, not after this site (see
      // `filenameFor` in /api/download). The server sanitises and caps it.
      title: media.title,
      ...(attemptId && readConsent() === "granted" ? { attempt: attemptId } : {}),
    }).toString()}`;

  /** Raw upstream CDN URL embedded in a same-origin proxy href (`u` param)
   *  so the theater always has a never-stuck fallback link of last resort. */
  const rawUpstreamOf = (href: string): string | null => {
    if (!href) return null;
    if (!href.startsWith("/api/download")) return href; // already a raw CDN link
    const params = new URLSearchParams(href.split("?")[1] ?? "");
    return params.get("u") ?? params.get("url") ?? href;
  };

  /** Server 01: always the proxy attachment (direct CDN upstream when known). */
  const directUpstream = media.videoDirect ?? null;
  /** Inline preview: the raw stream the resolver returned, not the attachment
   *  proxy (Content-Disposition would make the <video> element fail). When the
   *  payload only carries `/api/download?u=…`, unwrap the `u` parameter. */
  const previewHref = media.videoHd ?? video.downloads.video ?? "";
  const previewSrc =
    directUpstream ??
    (previewHref.startsWith("/api/download")
      ? new URLSearchParams(previewHref.split("?")[1] ?? "").get("u") ?? ""
      : previewHref);
  const previewPoster = media.thumbnail ?? video.thumbnail ?? undefined;
  const server01Href = directUpstream
    ? proxyHref("video", directUpstream, "1")
    : (media.videoHd ?? video.downloads.video ?? "");
  /** YouTube payloads carry IP-bound converter CDN URLs (loader.to's
   *  pacific-cdn / client-claimed googlevideo) — these only answer the
   *  browser's own IP, so Server 01 and MP3 open them DIRECTLY from the
   *  real user gesture instead of routing through /api/download on Vercel
   *  (whose datacenter IP gets HTML error pages → `download.html`).
   *  TikTok / Instagram / Facebook CDNs are public and keep the proxy,
   *  which forces `Content-Disposition: attachment` for free. */
  const youtubeDirectVideo =
    platform === "youtube" && directUpstream ? directUpstream : null;
  const youtubeDirectAudio =
    platform === "youtube" && media.audioDirect ? media.audioDirect : null;
  /** Server 02: the SD rendition proxy — or the alternate transport when
   *  Server 01 rides the provider's own CDN. */
  const server02Href =
    media.videoSd && media.videoSd !== server01Href
      ? media.videoSd
      : directUpstream
        ? (media.videoHd ?? video.downloads.video ?? "")
        : "";
  const showServer02 = Boolean(server02Href && server02Href !== server01Href);
  /** Audio: proxy attachment covers both direct and proxied upstreams. */
  const mp3Href = media.audioDirect
    ? proxyHref("audio", media.audioDirect, "2")
    : (media.audioMp3 ?? "");
  const mp3Url = mp3Href || null;
  /**
   * Label with the container the user will actually receive. `/api/download`
   * names the file from the upstream content type, so a bridge stream saves as
   * `.m4a` (AAC) — calling that button "MP3" was a promise the file did not
   * keep. Unknown containers fall back to the neutral word "Audio".
   */
  const audioFormatLabel = media.audioFormat === "m4a" ? "M4A" : media.audioFormat === "mp3" ? "MP3" : "Audio";
  /**
   * A true MP3, encoded by the bridge's ffmpeg on first request. Offered as a
   * SECOND audio button: the source track keeps its original quality, and the
   * MP3 exists for players that cannot open AAC.
   */
  const encodedMp3Href = media.audioMp3Encoded ?? null;
  const encodedMp3Url = encodedMp3Href || null;

  const size = formatBytes(media.videoHdBytes ?? media.videoSdBytes ?? video.byteSize);
  const isAudioUnavailable = !mp3Url && platform === "tiktok";

  /**
   * GA4 parameters per button, computed beside the hrefs they describe so the
   * event can never drift from what was actually handed to the browser.
   * `delivery` distinguishes a direct CDN gesture from the same-origin proxy
   * and from the bridge encode.
   */
  const videoMeta: DownloadEventMeta = {
    format: "mp4",
    delivery: youtubeDirectVideo ? "direct" : "proxy",
    quality: "hd",
  };
  const server02Meta: DownloadEventMeta = {
    format: "mp4",
    delivery: "proxy",
    quality: media.videoSd && media.videoSd !== server01Href ? "sd" : "hd",
  };
  const audioMeta: DownloadEventMeta = {
    format:
      media.audioFormat === "m4a" ? "m4a" : media.audioFormat === "mp3" ? "mp3" : "audio",
    delivery: youtubeDirectAudio ? "direct" : "proxy",
  };
  const encodedMp3Meta: DownloadEventMeta = { format: "mp3", delivery: "bridge" };

  const codecBadge =
    media.videoCodec === "h264" ? (
      <span
        className="tool-pill"
        title="H.264 + AAC — plays in every phone gallery, WhatsApp status, and editor."
      >
        <ShieldCheck className="size-3 text-[var(--ok)]" />
        H.264
      </span>
    ) : media.videoCodec === "hevc" || media.videoCodec === "vp9" || media.videoCodec === "vp8" ? (
      <span
        className="tool-pill"
        title={`This clip is ${media.videoCodec.toUpperCase()} — some phone galleries cannot play it.`}
      >
        <AlertTriangle className="size-3 text-[var(--warn)]" />
        {media.videoCodec.toUpperCase()}
      </span>
    ) : null;

    /* ------------------------------------------------------------------
   * Hand-off, then one line of feedback. No timer, no gate, no second tab.
   *
 * t = 0ms → the hidden same-origin iframe hands the file to Chrome's
 *   download manager in the SAME gesture as the click, and the buttons stay
 *   live. There is nothing to wait for: the visitor can start the next
 *   download, or the audio of this one, immediately.
 * ---------------------------------------------------------------- */

  function rejectKnownYouTubeInterstitial(url: string | null): boolean {
    if (platform !== "youtube" || !url || !isKnownLoaderInterstitialUrl(url)) return false;
    setStarted(null);
    onNotify({
      kind: "error",
      title: "This YouTube stream is stale",
      description: "Refreshing the video link before starting another download.",
    });
    onReresolve?.(media.canonicalUrl);
    return true;
  }

  /**
   * The one and only download click handler — order is load-bearing.
   * 1. The file hand-off fires in THE SAME GESTURE (hidden iframe to the
   *    same-origin attachment stream) — Chrome's native download manager
   *    starts at ~0s. Downloads never wait for a timer again.
   *
   */
  function startDownload(
    kind: string,
    href: string,
    meta: DownloadEventMeta,
    fallbackUrl: string | null = null,
  ) {
    if (!href) return;
    if (rejectKnownYouTubeInterstitial(rawUpstreamOf(href))) return;
    // A duplicate click on the same file inside 5s is one hand-off, not two
    // downloads. A different format/server has a different href and still
    // starts immediately.
    if (isDuplicateHandoff(href)) {
      onNotify({
        kind: "info",
        title: "Already started",
        description: "This file is already in progress — check your browser downloads.",
      });
      return;
    }
    setHandoffError(null);
    // Click intent, not completion: the browser owns the transfer once it
    // starts, so no client code can observe the last byte (see the privacy
    // page — nothing about the file is tracked).
    if (!sample) trackEvent("format_selected", { platform, ...meta, attempt_id: attemptId });
    const frame = document.createElement("iframe");
    frame.style.display = "none";
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("title", "Starting download");
    frame.setAttribute(
      "sandbox",
      // Downloads (attachment navigations) only — NO allow-scripts and NO
      // allow-top-navigation: even a 302 to an external CDN cannot execute a
      // script in our frame or move the top-level tab. The CDN's own
      // `Content-Disposition: attachment` is what reaches Chrome's download
      // manager; an HTML ad response is dead on arrival here.
      "allow-downloads allow-same-origin",
    );
    // A successful attachment leaves the frame without a new document.
    // A load event is advisory only. Never re-probe the original signed URL
    // after the GET may already have recovered it using a replacement.
    const token = ++handoffToken.current;
    if (platform === "tiktok" && !sample && href.startsWith("/api/download")) {
      frame.addEventListener("load", () => {
        if (token === handoffToken.current && frame.isConnected) setHandoffError(kind);
      }, { once: true });
    }
    frame.src = href;
    document.body.appendChild(frame);
    // Live until the proxied stream has had its full 300s window — removing
    // the frame earlier aborts a still-streaming download.
    window.setTimeout(() => frame.remove(), 300_000);
    if (!sample)
      trackEvent("download_handoff", {
        platform,
        ...meta,
        attempt_id: attemptId,
        browser: browserCategory(navigator.userAgent),
      });
    setStarted({
      attemptId: Date.now(),
      kind,
      fallbackUrl: fallbackUrl ?? rawUpstreamOf(href),
    });
    onNotify({
      kind: "success",
      title: "Download requested",
      description: `${kind} was handed to your browser.`,
    });
  }

  /**
   * DIRECT user-gesture hand-off for IP-bound CDN URLs (YouTube converter
   * downloads). loader.to's pacific-cdn and claimed googlevideo links are
   * authorized for THIS browser's IP — proxying them through the server's
   * datacenter IP is what produced `download.html` instead of the .mp4.
   * The synchronously-clicked anchor rides the REAL gesture into _blank:
   * the current lamptik.online tab NEVER navigates away, the CDN's own
   * `Content-Disposition: attachment` hands the file to Chrome's download
   * manager.
   */
  function startDownloadDirect(kind: string, directUrl: string, meta: DownloadEventMeta) {
    if (!directUrl) return;
    if (rejectKnownYouTubeInterstitial(directUrl)) return;
    if (isDuplicateHandoff(directUrl)) return;
    if (!sample) trackEvent("format_selected", { platform, ...meta, attempt_id: attemptId });
    const anchor = document.createElement("a");
    anchor.href = directUrl;
    // Keep the origin tab in place. Known job URLs are rejected before this
    // point; if a provider changes behavior and returns HTML, a same-tab
    // navigation is still the wrong failure mode. A new tab is therefore
    // required, and the browser's download manager owns attachment handling.
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => anchor.remove(), 30_000);
    if (!sample)
      trackEvent("download_handoff", {
        platform,
        ...meta,
        attempt_id: attemptId,
        browser: browserCategory(navigator.userAgent),
      });
    setStarted({
      attemptId: Date.now(),
      kind,
      fallbackUrl: directUrl,
    });
    onNotify({
      kind: "success",
      title: "Download requested",
      description: `${kind} was handed to your browser — check the Downloads tray for the file.`,
    });
  }

  return (
    /* Order is CSS, not markup: on a phone the buttons come before the banner.
       Measured at 390×844, the 300×250 sat between the title and the primary
       button and put 288px of ad — a third of the screen — in front of the one
       control the visitor came for. Desktop has the room, so there the banner
       keeps its place above the buttons. */
    <div data-accent={platform} data-ad-guard="result" className="relative flex flex-col">
      {/* Compact header: thumbnail left, title + @author right. */}
      <div className="order-1 flex items-start gap-3">
        <div className="relative size-[86px] shrink-0 overflow-hidden rounded-xl border border-[var(--glass-border)] bg-[var(--bg-sunken)] sm:size-24">
          {video.thumbnail && !thumbnailFailed ? (
            <img
              src={media.thumbnail ?? video.thumbnail}
              alt={`Thumbnail for: ${media.title.slice(0, 80)}`}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              onError={() => setThumbnailFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="grid h-full place-items-center text-[var(--text-3)]">
              <Music2 className="size-6" />
            </div>
          )}
          <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded-md bg-black/70 px-1 py-0.5 font-mono text-xs tabular-nums text-white">
            <Clock3 className="size-2.5" />
            {formatDuration(video.duration)}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <h2
            className="line-clamp-2 text-base font-semibold leading-snug tracking-tight"
            title={media.title}
          >
            {media.title}
          </h2>
          <p className="mt-1 truncate text-sm text-[var(--text-2)]">
            <span className="font-medium text-[var(--accent-text)]">@{media.author}</span>
            {video.author.nickname && video.author.nickname !== media.author ? (
              <span className="text-[var(--text-3)]"> · {video.author.nickname}</span>
            ) : null}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="tool-pill">
              <PlatformIcon platform={platform} className="size-3" />
              {platformConfig.pillLabel}
            </span>
            {codecBadge}
          </div>
        </div>
      </div>

      {((platform === "instagram" && media.hasAudio !== true) ||
        (platform === "facebook" && media.hasAudio === false)) && (
        <p role="status" className="my-2 text-sm text-amber-300">
          {media.hasAudio === false
            ? "Video only. No audio track was found in the available file."
            : "Audio could not be verified. Check playback before sharing."}
        </p>
      )}
      {/* Verified stream spec. The numbers are the measurements the claim gate
          enforces (`scripts/check-claims.mjs`), not marketing: a visitor who
          has been promised "1080p HD" by every other downloader gets the real
          rendition that is about to land in their tray, with the platform's
          ceiling stated instead of hidden. */}
      <div className="order-3 mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-relaxed text-[var(--text-3)] sm:order-4">
        {media.archive ? (
          <span className="min-w-0 break-words">
            {media.archive.height}p MP4 · {media.author} ·{" "}
            <a className="underline" href={`https://archive.org/details/youtube-${media.id}`} target="_blank" rel="noopener noreferrer">Internet Archive copy</a>
            {" "}· Listed as{" "}
            <a className="underline" href={`https://creativecommons.org/licenses/by/${media.archive.license}/`} target="_blank" rel="noopener noreferrer">CC BY {media.archive.license}</a>
            . Credit the creator if you reuse this file.
          </span>
        ) : (
          <>
        <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0 text-[var(--ok)]" />
        <span className="font-medium text-[var(--text-2)]">Typical format</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">{STREAM_SPEC[platform]}</span>
        <span aria-hidden="true">·</span>
        <span>Quality varies by source</span>
          </>
        )}
      </div>

      {started ? (
        /* A browser hand-off cannot confirm file completion. */
        <div
          role="status"
          aria-live="polite"
          className="order-2 mt-3 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-sunken)] px-4 py-3 sm:order-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold">{started.kind} requested</p>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-3)]">
              Check your browser downloads for progress. If nothing appears, try another available format.
            </p>
            {handoffError ? (
              <p role="alert" className="mt-1.5 text-xs leading-relaxed text-[var(--warn)]">
                Check your browser’s downloads. If the {handoffError} did not start, wait a moment and refresh the link below.
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setStarted(null)}
            className="shrink-0 text-xs text-[var(--text-3)] underline-offset-4 hover:underline"
          >
            Hide
          </button>

          <div className="min-w-0 basis-full">
            {/* Never-stuck fallback: if Chrome's tray shows nothing, one click
                on the RAW CDN attachment URL still starts the file — handed
                from a real user gesture, so no activation can block it. */}
            {started.fallbackUrl ? (
              <p className="text-center text-xs">
                <a
                  href={started.fallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--accent-text)] underline underline-offset-4 hover:underline"
                >
                  Didn&apos;t start automatically? Click here for Direct Stream ↗
                </a>
              </p>
            ) : null}

            {onReresolve ? (
              <p className="mt-1 text-center text-xs">
                <button
                  type="button"
                  onClick={() => onReresolve(media.canonicalUrl)}
                  className="text-[var(--text-3)] underline-offset-4 hover:underline"
                >
                  Refresh download link
                </button>
              </p>
            ) : null}

            {!sample && !handoffError && allowAds() && sponsorUrl.startsWith("https://") ? (
              <PostSaveOffer key={started.attemptId} label={t.sponsored}>
                <SaveTip />
              </PostSaveOffer>
            ) : <SaveTip />}
          </div>
        </div>
      ) : null}



      <div className="order-4 mt-3 grid gap-2 sm:order-5">
          {/* SnapTik-style stacked action buttons: full-width. Each button
              routes through the same-origin proxy attachment — Chrome's own
              download manager does the receiving, never an inline tab. */}
          {/* Server 01 — primary: IP-bound converter CDN URLs open DIRECTLY
              from the real user gesture (no datacenter proxy hop); public
              TikTok/IG/FB CDNs keep the forced-attachment proxy stream. */}
          <button
            type="button"
            onClick={() =>
              youtubeDirectVideo
                ? startDownloadDirect("Server 01", youtubeDirectVideo, videoMeta)
                : startDownload("Server 01", server01Href, videoMeta, rawUpstreamOf(server01Href))
            }
            className="btn btn-primary tool-cta h-[52px] w-full gap-3 px-4 text-sm font-semibold"
          >
            <Download className="size-4 shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col items-start">
              {/* The label has to describe the file, not the intent. YouTube
                  hands back a 640×360 muxed stream (measured 2026-11-13, see
                  scripts/check-claims.mjs), so "HD" there is a false claim on
                  the one control every visitor reads. Every other platform's
                  resolver returns 720p-class or better, so their HD label
                  stays. */}
              <span>
                {video.quality === "hd" &&
                platform !== "youtube" &&
                platform !== "tiktok"
                  ? t.downloadHd
                  : t.downloadVideo}
              </span>
              <span className="text-xs font-normal text-white/75">
                {media.archive ? "Internet Archive · MP4" : directUpstream ? "Server 01 — Direct CDN" : "Server 01"}
              </span>
            </span>
            {size ? <span className="shrink-0 font-mono text-xs tabular-nums text-white/85">{size}</span> : null}
          </button>

          {/* Server 02 — backup transport (other upstream or SD rendition). */}
          {showServer02 ? (
            <button
              type="button"
              onClick={() => startDownload("Server 02", server02Href, server02Meta, rawUpstreamOf(server02Href))}
              className="btn btn-secondary h-[52px] w-full gap-3 border-[color-mix(in_srgb,var(--ok)_35%,transparent)] bg-[color-mix(in_srgb,var(--ok)_12%,var(--field))] px-4 text-sm font-medium text-[var(--ok)] hover:border-[color-mix(in_srgb,var(--ok)_50%,transparent)]"
            >
              <Download className="size-4 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col items-start">
                <span>
                  {directUpstream ? "Download Video (Server 02 — Backup CDN)" : "Download Fast MP4 (SD)"}
                </span>
                <span className="text-xs font-normal text-[var(--text-3)]">Same-origin proxy stream</span>
              </span>
              {media.videoSdBytes ? (
                <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--text-3)]">
                  {formatBytes(media.videoSdBytes)}
                </span>
              ) : null}
            </button>
          ) : null}

          {/* Audio — IP-bound converter links open directly from the
              gesture, everything else rides the forced-attachment proxy so
              the music file lands in the Downloads tray, never an inline
              player. */}
          {mp3Url ? (
            <button
              type="button"
              onClick={() =>
                youtubeDirectAudio
                  ? startDownloadDirect(`${audioFormatLabel} audio`, youtubeDirectAudio, audioMeta)
                  : startDownload(`${audioFormatLabel} audio`, mp3Href, audioMeta, rawUpstreamOf(mp3Href))
              }
              className="btn btn-ghost h-12 w-full gap-3 rounded-full border border-[var(--glass-border)] px-4 text-sm font-medium hover:border-[var(--glass-border-hover)]"
            >
              <Music2 className="size-4 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col items-start">
                <span>
                  {t.downloadAudio} ({audioFormatLabel})
                </span>
                <span className="text-xs font-normal text-[var(--text-3)]">Original sound track</span>
              </span>
            </button>
          ) : isAudioUnavailable ? (
            <>
              <button
                type="button"
                disabled
                className="btn btn-ghost h-12 w-full rounded-full px-4 text-sm"
                title="No audio stream was exposed for this video."
              >
                <Music2 className="size-4" />
                Audio unavailable
              </button>
              <p className="text-xs leading-relaxed text-[var(--text-3)]">
                This post exposes no separate audio stream. Save the MP4 and extract its sound on
                your device, or try again if the post was just published.
              </p>
            </>
          ) : null}

          {/* Real MP3 — the bridge downloads the audio pick and encodes it with
              ffmpeg on the first click, then serves the cached file. Its size
              is bigger than the AAC source, so it stays a secondary option. */}
          {encodedMp3Url ? (
            <button
              type="button"
              onClick={() => startDownload("MP3 audio", encodedMp3Url, encodedMp3Meta, rawUpstreamOf(encodedMp3Url))}
              className="btn btn-ghost h-12 w-full gap-3 rounded-full border border-[var(--glass-border)] px-4 text-sm font-medium hover:border-[var(--glass-border-hover)]"
            >
              <Music2 className="size-4 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col items-start">
                <span>
                  {t.downloadAudio} (MP3)
                </span>
                <span className="text-xs font-normal text-[var(--text-3)]">
                  Encoded on our bridge — plays in any MP3 player
                </span>
              </span>
            </button>
          ) : null}

          {/* Preview the resolved file in place. */}
          {previewSrc && !previewFailed ? (
            <div className="relative mt-1 overflow-hidden rounded-xl border border-[var(--glass-border)] bg-black">
              <video
                src={previewSrc}
                poster={previewPoster}
                controls
                playsInline
                preload="metadata"
                onError={() => setPreviewFailed(true)}
                className="max-h-[340px] w-full object-contain"
              />
            </div>
          ) : null}

          <ResultAdExperiment className="mt-1" />

          {/* Second pageview from the same visit: the creator tools sit
              right under a visitor who has already saved a file. */}
          <CreatorToolkitBar className="mt-1" />

          {/* ONE banner in this panel, above the button stack.

              There used to be two 300×250s — "sandwiched" around the buttons
              the way SnapTik does it. On a phone that put a second rectangle
              between the save options and the partner card, so the panel read
              as an ad page with a downloader attached. The top slice stays
              because it sits on the line a thumb travels between "is this my
              video?" and "save it"; the bottom one is gone and the creator
              tools move straight up under the buttons. */}

          {/* Reset — instantly clears and re-focuses the link input. */}
          <button
            type="button"
            onClick={onReset}
            className="btn btn-ghost group h-11 w-full gap-2 px-4 text-sm"
          >
            <RefreshCw className="size-3.5 transition-transform duration-300 group-hover:rotate-180" />
            {t.another}
          </button>
      </div>

      {media.videoHd && (
        <details className="order-7 my-2 text-sm text-[var(--text-2)]">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">Video playing without sound?</summary>
          <p>Play the saved MP4, tap the speaker icon and turn up media volume. Check whether audio is going to Bluetooth headphones.</p>
          <p className="mt-2">{media.hasAudio === false
            ? "This file has no audio track. Unmuting cannot restore it."
            : "Compare it with the original post. Some versions omit music even when the original plays it."}</p>
        </details>
      )}
      {video.musicTitle ? (
        <p className="order-5 mt-2 flex items-center gap-1.5 text-xs text-[var(--text-3)]">
          <Music2 className="size-3 shrink-0" />
          <span className="truncate" title={video.musicTitle}>
            {video.musicTitle}
          </span>
        </p>
      ) : null}

      <div className="order-6 mt-3">
        {/* Compact: the chips alone. The titled card was 144px of a phone
            screen asking for a share before the visitor had watched the file. */}
        <SocialShare compact />
      </div>

      <p
        className={cn(
          "order-7 mt-2.5 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--text-3)]",
        )}
      >
        <ShieldCheck className="mt-px size-3.5 shrink-0 text-[var(--ok)]" />
        <span>
          Check your browser’s Downloads for progress. On iPhone, open the MP4 in Files → Downloads,
          then tap Share → Save Video to add it to Photos. On Android, open Files → Downloads.
          On Windows, press Ctrl+J.
        </span>
      </p>

    </div>
  );
}

function SaveTip() {
  return (
    <p className="mt-1.5 text-center text-xs leading-relaxed text-[var(--text-3)]">
      Next time, type <span className="font-mono text-[var(--text-2)]">lamptik.online/</span>
      {" "}before a TikTok or Shorts link to check available formats.
    </p>
  );
}

// This is a voluntary Adsterra Direct Link. Rendering it does not request
// a creative, count a paid impression, or open a window.
const offerKey = "lt:partner-last-visible";
const offerInterval = 10 * 60_000;
function PostSaveOffer({ children, label }: { children: React.ReactNode; label: string }) {
  const [visible, setVisible] = useState(false);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el || !allowAds() || document.hidden || !window.IntersectionObserver) return;
    let expiry: number | undefined;
    let stopped = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (stopped || entry.intersectionRatio < 0.5 || !allowAds() || document.hidden) return;
      observer.disconnect();
      const now = Date.now();
      try {
        if (now - Number(sessionStorage.getItem(offerKey) ?? 0) < offerInterval) return;
        sessionStorage.setItem(offerKey, String(now));
      } catch { return; }
      stopped = true;
      setVisible(true);
      expiry = window.setTimeout(() => setVisible(false), 10_000);
    }, { threshold: 0.5 });
    const stop = () => {
      stopped = true;
      observer.disconnect();
      window.clearTimeout(expiry);
    };
    const revoke = () => {
      if (document.hidden || !allowAds()) {
        stop();
        setVisible(false);
      }
    };
    observer.observe(el);
    window.addEventListener(CONSENT_EVENT, revoke);
    window.addEventListener("storage", revoke);
    document.addEventListener("visibilitychange", revoke);
    return () => {
      stop();
      window.removeEventListener(CONSENT_EVENT, revoke);
      window.removeEventListener("storage", revoke);
      document.removeEventListener("visibilitychange", revoke);
    };
  }, []);

  return (
    <div ref={host} className="mt-2 grid min-h-[100px] min-w-0">
      <div className={cn("col-start-1 row-start-1 self-center", visible && "invisible")}>{children}</div>
      {visible && (
        <aside aria-label={label} className="col-start-1 row-start-1 flex flex-wrap items-center justify-between gap-x-2 rounded-xl border border-cyan-400/30 bg-gradient-to-r from-slate-950 via-indigo-950 to-cyan-950 px-3 py-1 text-white">
          <span className="flex min-w-0 items-center gap-1 text-xs font-semibold uppercase tracking-wide text-cyan-200">
            <Zap aria-hidden="true" className="size-4 shrink-0" />{label}
          </span>
          <button type="button" onClick={() => setVisible(false)} className="min-h-11 min-w-11 text-sm underline">Close</button>
          <a href={smartlinkUrl} target="_blank" rel="sponsored nofollow noopener noreferrer"
            data-sponsor-placement="post-handoff-link" onClick={() => notePartnerClick(smartlinkUrl)}
            className="flex min-h-11 basis-full items-center justify-between gap-2 border-t border-white/20 text-sm font-semibold underline">
            Visit partner in a new tab
            <Glyph name="arrow-up-right" aria-hidden="true" className="size-4 shrink-0" />
          </a>
        </aside>
      )}
    </div>
  );
}
