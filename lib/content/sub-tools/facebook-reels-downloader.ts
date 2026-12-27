import type { SubTool } from "@/lib/content/sub-tool-types";

/**
 * /facebook-reels-downloader — the vertical-reel intent inside Facebook, which
 * behaves unlike a Watch video: reels are 9:16, carry their own audio track,
 * and are usually shared as fb.watch short links rather than /videos/ URLs.
 */
export const entry: SubTool = {
  slug: "facebook-reels-downloader",
  platform: "facebook",
  title: "Facebook Reels Downloader | Save a Public Reel as MP4",
  socialTitle: "Facebook Reels Downloader | Save a Public Reel as MP4",
  description: "Paste a Facebook Reel or fb.watch link and compare the available HD and SD files. See which MP4 to save for a sharper video or a smaller download.",
  keywords: [
    "facebook reels downloader",
    "download facebook reels",
    "fb reels video download",
    "save facebook reel mp4",
    "fb.watch reel downloader",
    "facebook reels download HD",
  ],
  eyebrow: "Facebook · Reels · No login",
  h1Lead: "Facebook Reels.",
  h1Accent: "Straight to MP4.",
  lede: "Copy the link to a public Reel you have permission to save. If you see both HD and SD, compare the file sizes before saving. HD usually keeps more detail, while SD uses less mobile data.",
  chips: ["9:16 vertical", "Original reel audio", "fb.watch links"],
  facts: [
    ["Cost", "Free"],
    ["Aspect", "9:16 vertical"],
    ["Quality", "Up to 1080p"],
    ["Links", "Reels + fb.watch"],
  ],
  steps: [
    {
      title: "Copy the reel, not the page",
      body:
        "Open the Reel itself and choose Share → Copy link. If a shared link opens a profile or a feed, return to the Reel and copy its own address.",
    },
    {
      title: "Choose HD or SD based on the file size",
      body:
        "In our December 27 test of the same public Reel, HD was 720 × 1280 and 3.21 MB. SD was 360 × 640 and 1.00 MB. Both included AAC audio. Other Reels can offer different sizes or a single quality.",
    },
  ],
  faqs: [
    {
      question: "What is the difference between a Facebook reel and a Watch video?",
      answer:
        "A reel is a short vertical clip (9:16) with its own audio track, shared through the reels player and usually linked as fb.watch. A Watch video is a landscape or square upload living on a page or profile, linked as /videos/ or /watch/?v=. The two use different media objects, which is why a reel link fails on tools built only for page videos.",
    },
    {
      question: "Do fb.watch short links work?",
      answer:
        "Yes. fb.watch links are expanded server-side, the reel id is extracted, and the media is resolved in the same request. You do not need to open the link in a browser first or convert it by hand.",
    },
    {
      question: "Can I download a reel from a private group?",
      answer:
        "No. Reels inside private groups are visible only to members, so their media URLs are not public. Public page and profile reels work; anything behind a group membership does not, and no tool can change that without your Facebook session.",
    },
    {
      question: "Is the audio kept?",
      answer:
        "The MP4 retains the audio included in the available stream. If a saved Reel sounds silent, check playback volume and try another offered quality. A missing audio track cannot be restored by changing the file extension.",
    },
    {
      question: "Will the file still be vertical?",
      answer:
        "Yes. Reels are stored as 9:16 and the download preserves that aspect ratio at the resolution Facebook served — 1080×1920 on one of the three reels measured 2026-11-13, 720×1280 on the others. No letterboxing or cropping is applied on our side.",
    },
  ],
  appName: "LAMP TIK Facebook Reels Downloader",
  features: [
    "Facebook Reels saved as 9:16 MP4 up to 1080p",
    "fb.watch and share short links resolved automatically",
    "Original reel audio preserved",
    "No Facebook login required",
    "Works on phone, tablet and desktop browsers",
    "Free for supported public videos",
  ],
  updatedAt: "2026-12-27",
  guides: [{ slug: "measured-video-files-vs-1080p-labels", anchor: "What HD and 1080p labels tell you about a video file" }],
  related: [
    "instagram-reels-to-mp4",
    "instagram-reels-audio",
  ],
};
