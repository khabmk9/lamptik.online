import type { SubTool } from "@/lib/content/sub-tool-types";

/**
 * Country intent, Australian edition.
 *
 * Mounts the TikTok downloader: Australia is one of the markets where short
 * links and photo posts dominate the download question, and the failure people
 * hit there — a vt.tiktok.com redirect that never resolves, or a slideshow
 * with no obvious save button — is specific enough to answer directly.
 *
 * Legally Australia has fair dealing under the Copyright Act 1968 (Cth) rather
 * than a general fair use, so the note names the specific purposes rather than
 * recycling the US fair-use paragraph.
 */
export const entry: SubTool = {
  slug: "download-videos-australia",
  platform: "tiktok",
  title: "Download Videos in Australia - TikTok MP4 or MP3, No App",
  socialTitle: "Download TikTok Videos in Australia - MP4 or MP3, No App",
  description:
    "Save TikTok videos as MP4 or MP3 in Australia. Paste a public link; the file the platform serves downloads directly. No app, no login.",
  keywords: [
    "download tiktok video australia",
    "tiktok downloader australia mp4",
    "save tiktok video without app australia",
    "download videos in australia",
    "instagram reels downloader australia",
    "youtube downloader australia free",
    "facebook video downloader australia",
  ],
  eyebrow: "Australia · TikTok first, all four platforms",
  h1Lead: "Downloading videos",
  h1Accent: "in Australia.",
  lede:
    "TikTok first — this page mounts the TikTok downloader, because short links and photo posts are where Australian links most often fail. Reels, YouTube and Facebook are available from the same site when their platforms expose a public stream. Paste a public link to download the file the platform serves; no app, no account, and no login form asking for a password it has no business holding.",
  chips: ["Australian English", "MP4 or MP3", "No app"],
  facts: [
    ["Copyright basis", "Copyright Act 1968 (Cth)"],
    ["Fair dealing", "Specific purposes only"],
    ["Best quality", "576×1024 measured"],
    ["Price", "Free"],
  ],
  steps: [
    {
      title: "Use the full link when a short one stalls",
      body:
        "A vt.tiktok.com or vm.tiktok.com short link redirects to the post. If the redirect fails, open the link in your browser and copy the full tiktok.com/@creator/video/… address. Check that the post is still public.",
    },
    {
      title: "Choose MP4 or MP3, not a renamed file",
      body:
        "Choose MP4 to keep the video and its sound. Choose MP3 for sound alone when the post offers an audio file. Renaming an MP4 to .mp3 does not convert it.",
    },
  ],
  notes: [
    {
      title: "Australia has fair dealing, not fair use",
      body:
        "The Copyright Act 1968 (Cth) allows fair dealing for research or study, criticism or review, parody or satire, reporting news and professional advice. There is no general fair-use defence the way the US has, so a use that does not fit one of those purposes needs its own licence. A description of the framework, not legal advice.",
    },
    {
      title: "The TikTok shapes that cannot be opened",
      body:
        "Private accounts, friends-only posts and removed videos sit behind a session or no longer exist, so there is no public stream for the resolver to ask for — the page says that rather than presenting a download button that will fail. TikTok also drops the video when a creator deletes a post, and the old permalink then returns the page instead of the file.",
    },
    {
      title: "Photo posts and slideshows",
      body:
        "TikTok photo mode and slideshows are a separate shape from a video: each slide is an image and the sound is a separate track. The photo downloader on this site saves the images and the audio as separate files, because that is what the platform actually serves.",
    },
  ],
  faqs: [
    {
      question: "How do I download a TikTok video in Australia?",
      answer:
        "Copy the post link from TikTok, paste it above and choose an available file. When the platform serves a file with audio, it plays with sound in QuickTime, VLC or Photos without a second track to merge.",
    },
    {
      question: "Why does a short link fail?",
      answer:
        "Because a vt.tiktok.com or vm.tiktok.com link redirects to the post. If the redirect fails, open the link in your browser and copy the full tiktok.com/@creator/video/… address. Check that the post is still public.",
    },
    {
      question: "Is downloading a video legal in Australia?",
      answer:
        "The Copyright Act 1968 (Cth) has fair dealing for specific purposes such as research or study, criticism or review, parody or satire and reporting news. There is no general fair-use defence. Republishing a full clip unchanged is not fair dealing. Not legal advice for a particular use.",
    },
    {
      question: "Why is the file so large?",
      answer:
        "TikTok serves the file it published, and HD renditions are not re-compressed for downloaders. A longer video at the higher measured size is simply big. If size matters more than detail, the standard-definition rendition is a fraction of it.",
    },
    {
      question: "Can I get the audio only?",
      answer:
        "Yes. The MP3 route takes the audio track from the same link, so a clip you only want to listen to does not need the video downloaded first. On iPhone the audio lands in Files rather than Photos, because Photos does not index music.",
    },
  ],
  appName: "LAMP TIK - Video Downloader for Australia",
  features: [
    "TikTok MP4 when the platform exposes a public stream",
    "Short link support (vt.tiktok.com, vm.tiktok.com)",
    "Photo mode and slideshow downloads where the platform serves them",
    "MP3 extraction when the platform offers an audio track",
    "Reels, YouTube and Facebook from the same site when available",
    "Free, no account, no app",
  ],
  related: [
    "download-videos-united-kingdom",
    "download-videos-canada",
    "download-videos-united-states",
    "download-videos-germany",
  ],
  relatedHeading: "The same page for another country",
  guides: [
    { slug: "download-tiktok-video-without-watermark" },
    { slug: "is-downloading-tiktok-videos-legal", anchor: "The legal question, in plain terms" },
    { slug: "why-tiktok-video-quality-drops-after-upload" },
  ],
};
