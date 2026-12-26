/**
 * Group definitions for the /tools hub: task groups and the slugs they list.
 *
 * Pure data with NO content imports, so a client component (the site footer)
 * can show the tool count from the same list the hub renders without pulling
 * every sub-tool's copy into the browser bundle. `groups.ts` resolves these
 * slugs against `SUB_TOOL_MAP` and drops any group whose entries are missing.
 */
export interface ToolGroup {
  id: string;
  /** Heading phrased as the task, not the platform. */
  title: string;
  /** One sentence a visitor can decide from. */
  intent: string;
  slugs: readonly string[];
}

export const TOOL_GROUPS: readonly ToolGroup[] = [
  {
    id: "video",
    title: "Save the video",
    intent:
      "Full-resolution MP4 with the watermark untouched — the stream the platform published, not a re-encode of it.",
    slugs: [
      "youtube-to-mp4-1080p",
      "youtube-shorts-downloader",
      "facebook-reels-downloader",
      "instagram-reels-to-mp4",
      // A finished live broadcast is the same job with a longer file.
      "download-facebook-live-video",
    ],
  },
  {
    id: "editing",
    title: "Edit it somewhere else",
    intent:
      "The download is the file an editor accepts: H.264 MP4 with its audio muxed in, so CapCut or Premiere opens it without a transcode first.",
    slugs: ["tiktok-video-for-capcut"],
  },
  {
    id: "photos",
    title: "Save a photo post",
    intent:
      "TikTok photo mode has no video stream at all. This page reads the slides instead and saves each image at the resolution TikTok serves.",
    slugs: ["tiktok-photo-downloader"],
  },
  {
    id: "audio",
    title: "Save the sound",
    intent:
      "MP3 and M4A taken from the source audio track, so a 128 kbps upload stays 128 kbps instead of being padded to a fake 320.",
    slugs: [
      "youtube-to-mp3",
      "youtube-shorts-to-mp3",
      "youtube-music-to-mp3",
      "youtube-mp3-320kbps",
      "tiktok-mp3-downloader",
      "instagram-reels-audio",
    ],
  },
  {
    id: "playlists",
    title: "Work through a playlist",
    intent:
      "A playlist is a list, not a file. This page lists the videos in order and opens each one in the same single-video downloader.",
    slugs: ["youtube-playlist-downloader"],
  },
  {
    // The crawl path for the country cluster. Without a group the four pages
    // would exist only in the sitemap and in each other's cards, which is the
    // orphan shape the parity check in scripts/check-content-links.mjs exists
    // to catch.
    id: "regions",
    title: "By country",
    intent:
      "The same four platforms, answered for one market: the copyright rules that actually apply there, and the links the platform refuses to serve from it.",
    slugs: [
      "download-videos-united-states",
      "download-videos-united-kingdom",
      "download-videos-canada",
      "download-videos-germany",
      "download-videos-australia",
    ],
  },
  {
    id: "access",
    title: "iPhone and short links",
    intent:
      "The two things that actually block a download: the device you are on, and the shape of the URL. Login walls and \"without an app\" variants belong on the platform pages themselves.",
    slugs: [
      "youtube-video-download-iphone",
      "tiktok-video-download-iphone",
      "vt-tiktok-com-downloader",
    ],
  },
];

/**
 * Slugs grouped on the hub. The footer and home-page link label use this
 * number instead of a hand-typed one ("All 15 tools" / "All 18 tools" used to
 * disagree with the hub's own "21 tools" chip); the hub itself counts the
 * resolved entries in `GROUPED_TOOL_COUNT`.
 */
export const TOOL_GROUP_SLUG_COUNT = TOOL_GROUPS.reduce(
  (total, group) => total + group.slugs.length,
  0,
);
