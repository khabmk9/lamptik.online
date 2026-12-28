import type { SubTool } from "@/lib/content/sub-tool-types";

/**
 * Device intent, written for the question people actually type — "how do I
 * download a TikTok video on my iPhone" — rather than for the bare keyword.
 *
 * Two facts decide this page: iOS will not let Safari write into the camera
 * roll, and TikTok's own Save button stamps the username onto the file. Both
 * are answered in the first sentence and again as their own FAQ, because they
 * are the two things a visitor arrives already stuck on.
 */
export const entry: SubTool = {
  slug: "tiktok-video-download-iphone",
  platform: "tiktok",
  title: "How to Download TikTok Videos on iPhone and Save to Photos",
  socialTitle: "How to Find a TikTok Download on iPhone and Save It to Photos",
  description: "Save a TikTok MP4 in Safari, find it in Files or iCloud Drive, then add it to Photos. Check the Safari download folder if your video is missing.",
  keywords: [
    "how to download tiktok video on iphone",
    "download tiktok video iphone",
    "tiktok downloader iphone",
    "save tiktok to camera roll",
    "tiktok video to photos",
    "tiktok no watermark iphone",
    "download tiktok video on iphone without app",
    "why can't i save tiktok videos on my iphone",
  ],
  eyebrow: "TikTok on iPhone — watermark-free, nothing to install",
  h1Lead: "How to download a TikTok video",
  h1Accent: "on iPhone.",
  lede: "Can’t find the video? Open Settings → Apps → Safari → Downloads to see which folder Safari uses. In Files, tap Browse and open that location. If you chose Other, check the folder you selected.",
  chips: ["Safari on iOS", "No watermark", "MP4 + MP3"],
  facts: [
    ["Sample video", "576×1024"],
    ["Lands in", "Safari’s chosen folder"],
    ["To Photos", "Share → Save Video"],
    ["Price", "Free"],
  ],
  steps: [
    {
      title: "Copy the link in TikTok, paste it in Safari",
      body:
        "For a public video you have permission to save, tap Share → Copy link. Paste the link in Safari on this page. Choose Download Video if an MP4 is available and wait for it to finish.",
    },
    {
      title: "Copy the MP4 from Files to Photos",
      body:
        "Open Files → Browse. Look in iCloud Drive → Downloads or On My iPhone → Downloads, depending on your Safari settings. Open the MP4, tap Share and choose Save Video. Keep the original until you can play the copy in Photos.",
    },
  ],
  notes: [
    {
      title: "Example MP4 from a public post (December 23, 2026)",
      body: "In the 23 Dec 2026 check, a public 2025 TikTok post (tiktok.com/@leokellr/video/7554076781209242902) resolved to a 576×1024 MP4. The result panel prints the exact resolution, codec and byte count before you tap Download, so you know what lands in Files before saving. Photo-mode posts have no MP4 to resolve — use the TikTok photo downloader for those links.",
    },
  ],
  faqs: [
    {
      question: "How do I download a TikTok video on my iPhone?",
      answer:
        "Copy the link to a video you have permission to save. Paste it here in Safari and choose Download Video. When the download finishes, open the MP4 in Files and tap Share → Save Video.",
    },
    {
      question: "Why is there no Save video option in TikTok?",
      answer:
        "The creator may have disabled downloads. Ask for permission or an original copy. A public link does not guarantee an available file.",
    },
    {
      question: "Where does the TikTok video go on iPhone?",
      answer:
        "Check Settings → Apps → Safari → Downloads. It shows whether Safari saves to iCloud Drive, On My iPhone or a custom folder. Open that location in Files. To add the MP4 to Photos, tap Share → Save Video.",
    },
    {
      question: "How do I download a TikTok without the username tag on iPhone?",
      answer:
        "The username tag and the bouncing logo are the same overlay: TikTok draws both while it plays the share-sheet copy of a post. Saving through Safari asks the resolver for the source file instead, so neither is in the MP4 — there is nothing to crop or blur afterwards. That is also why the file looks smaller than the version you see in the app: the overlay and its animation are not part of the media.",
    },
    {
      question: "Will it have the TikTok watermark?",
      answer:
        "No. The tool requests the source stream TikTok's player uses, not the stamped copy the share menu produces. Nothing is cropped or blurred out — the watermark was simply never in the file.",
    },
    {
      question: "Why did the same TikTok link stop working the next day?",
      answer:
        "Because TikTok signs its CDN addresses with a short expiry — minutes, rarely more than a few hours — so a link that resolved yesterday is dead today even though the video is still online. This page never stores those addresses: it re-resolves the post on every request and asks TikTok for a freshly signed one, which is why pasting the same tiktok.com link a week later still works. Your saved MP4 is unaffected — Safari wrote the file, not the link.",
    },
    {
      question: "Do I need an app or a Shortcut?",
      answer:
        "No. Everything happens in Safari. There is no profile to trust, no shortcut to install, and no app that needs broad photo-library permissions — which is the main reason people go looking for one and regret it.",
    },
    {
      question: "Can I save just the sound as MP3?",
      answer:
        "Yes. The MP3 button extracts the post's audio track and saves it to Files. On iPhone, audio stays in Files because Photos does not index music — that is iOS behaviour, not a failed download.",
    },
    {
      question: "Why did the download fail on a private or deleted video?",
      answer:
        "Private, friends-only and deleted posts expose no public stream. The page detects that case and says so instead of handing you an empty file. If the video plays in TikTok but fails here, wait a minute and retry — TikTok rate-limits anonymous requests during traffic spikes.",
    },
    {
      question: "Why does Safari open the video instead of saving it?",
      answer:
        "Safari may preview a video in a tab. If the Share menu offers Save to Files, choose a folder you can find again. Wait for the transfer to finish before opening the saved MP4.",
    },
    {
      question: "Does this work in Chrome or Firefox on iPhone too?",
      answer:
        "Other browsers may use different download menus. Check the browser’s downloads list or use Share → Save to Files if available. Safari’s download settings apply to Safari.",
    },
  ],
  appName: "LAMP TIK TikTok Downloader for iPhone",
  features: [
    "Watermark-free MP4 from the source stream",
    "MP3 audio extraction in the same page",
    "Accepts full and vt.tiktok.com short links",
    "Saves through Safari with no app or Shortcut",
    "Instructions for iCloud Drive and local Downloads folders",
    "Free, no account",
  ],
  updatedAt: "2026-12-29",
  related: ["tiktok-mp3-downloader", "vt-tiktok-com-downloader", "tiktok-photo-downloader"],
  guides: [
    { slug: "download-tiktok-video-without-watermark", anchor: "TikTok without the logo on iPhone and Android" },
    { slug: "why-tiktok-video-quality-drops-after-upload" },
    { slug: "is-downloading-tiktok-videos-legal", anchor: "Browser downloaders vs APK apps" },
  ],
};
