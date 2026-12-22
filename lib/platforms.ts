/**
 * Client-safe platform registry: labels, routes, brand accents, and the
 * per-platform copy used by the switcher, the detection badge, and the tool
 * CTA. Pure data — no server imports (this module ships to the browser).
 */
export type Platform = "tiktok" | "instagram" | "facebook" | "youtube";

export interface PlatformConfig {
  id: Platform;
  /** Human name: "TikTok" | "Instagram" | "Facebook". */
  name: string;
  /** Switcher label on desktop; mobile uses `shortLabel`. */
  switcherLabel: string;
  shortLabel: string;
  /** Route of the dedicated downloader page. */
  path: string;
  /** Detection badge copy, e.g. "Instagram Reel Detected ⚡". */
  detectedLabel: string;
  /** Input placeholder for this platform's page. */
  placeholder: string;
  /** Micro tag in the tool panel header. */
  panelTag: string;
  /** Result-card badge pill label. */
  pillLabel: string;
  /** How the platform's videos are described in toasts / status copy. */
  videoNoun: string;
  /** Small solid brand dot (decorative — contrast never matters here). */
  dotHex: string;
  /** One-line blurb used in cross-page "more downloaders" links. */
  blurb: string;
  /** Desktop submit label. TikTok alone promises no watermark. */
  submitLabel: string;
  /** Phone-width submit label. */
  submitShortLabel: string;
}

/**
 * One tested public sample per platform. Every page inserts a link for its own
 * platform, so clicking "Try a sample" never switches the detected provider.
 */
export const PLATFORM_SAMPLE_URLS: Record<Platform, string> = {
  tiktok: "https://www.tiktok.com/@tiktok/video/7106594312292453675",
  instagram: "https://www.instagram.com/reel/DeTUk4sDSp-/",
  facebook: "https://www.facebook.com/reel/2166091230582141/",
  youtube: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
};

export const PLATFORMS: Record<Platform, PlatformConfig> = {
  tiktok: {
    id: "tiktok",
    name: "TikTok",
    switcherLabel: "TikTok",
    shortLabel: "TikTok",
    path: "/",
    detectedLabel: "TikTok Stream Detected ⚡",
    placeholder: "Paste a TikTok video link…",
    panelTag: "TikTok · MP4 + MP3",
    pillLabel: "TikTok",
    videoNoun: "TikTok video",
    dotHex: "#00f2fe",
    blurb: "Check a public TikTok video or vt/vm link for MP4 and MP3 options.",
    submitLabel: "Download Without Watermark",
    submitShortLabel: "Download",
  },
  instagram: {
    id: "instagram",
    name: "Instagram",
    switcherLabel: "Instagram Reels",
    shortLabel: "Reels",
    path: "/instagram-reels-downloader",
    detectedLabel: "Instagram Reel Detected ⚡",
    placeholder: "Paste an Instagram Reel link…",
    panelTag: "Instagram Reels · HD",
    pillLabel: "Instagram Reel",
    videoNoun: "Instagram Reel",
    dotHex: "#dc2743",
    blurb: "Save a public Reel or video post as MP4 with its available audio.",
    submitLabel: "Download Instagram Reel",
    submitShortLabel: "Download",
  },
  youtube: {
    id: "youtube",
    name: "YouTube",
    switcherLabel: "YouTube",
    shortLabel: "YouTube",
    path: "/youtube-downloader",
    detectedLabel: "YouTube Video Detected ⚡",
    placeholder: "Paste a YouTube link (watch, Shorts, youtu.be)…",
    panelTag: "YouTube · MP4 + MP3",
    pillLabel: "YouTube",
    videoNoun: "YouTube video",
    dotHex: "#ff0033",
    blurb: "Check a public YouTube or Shorts link for a downloadable file. Availability varies by video.",
    submitLabel: "Check YouTube File",
    submitShortLabel: "Check",
  },
  facebook: {
    id: "facebook",
    name: "Facebook",
    switcherLabel: "Facebook HD",
    shortLabel: "Facebook",
    path: "/facebook-video-downloader",
    detectedLabel: "Facebook HD Video Detected ⚡",
    placeholder: "Paste a Facebook video link…",
    panelTag: "Facebook · HD video",
    pillLabel: "Facebook HD",
    videoNoun: "Facebook video",
    dotHex: "#1877f2",
    blurb: "Check public Facebook videos, Reels and fb.watch links for SD or HD downloads.",
    submitLabel: "Download Facebook Video",
    submitShortLabel: "Download",
  },
};

export const PLATFORM_LIST: readonly Platform[] = ["tiktok", "instagram", "facebook", "youtube"];

export function isPlatform(value: unknown): value is Platform {
  return value === "tiktok" || value === "instagram" || value === "facebook" || value === "youtube";
}
