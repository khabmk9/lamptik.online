import type { SubTool } from "@/lib/content/sub-tool-types";

export const entry: SubTool = {
  slug: "download-videos-united-states",
  platform: "tiktok",
  title: "Where TikTok Downloads Go on iPhone and PC | US Guide",
  socialTitle: "Find a TikTok Download on iPhone or Windows",
  description: "Saved a TikTok but can’t find it? Check Safari’s download location, move an MP4 from Files to Photos, or open the exact folder in Chrome or Edge on Windows.",
  keywords: [
    "where do TikTok downloads go",
    "TikTok video in Files but not Photos",
    "find TikTok downloads on Windows",
    "save TikTok video to Photos on iPhone",
  ],
  eyebrow: "United States · Safari, Chrome and Edge",
  h1Lead: "Find a saved TikTok",
  h1Accent: "on iPhone or PC.",
  lede: "Already tapped Download? Check the browser you used before saving another copy. Safari can put the file in iCloud Drive, while Chrome or Edge can show you the exact folder on a Windows PC.",
  chips: ["iPhone Files", "Windows Downloads", "MP4 or photos"],
  facts: [
    ["Video", "MP4 when available"],
    ["iPhone", "Files → Browse"],
    ["Windows", "Ctrl + J"],
    ["Price", "Free"],
  ],
  steps: [
    {
      title: "Check the download status",
      body:
        "For a new save, copy the link to a public TikTok you have permission to save, paste it above and choose an available file. If you already started a download, open Safari’s Downloads list or press Ctrl + J in Chrome or Edge on Windows. Wait for the progress indicator to finish.",
    },
    {
      title: "Open the finished file",
      body:
        "On iPhone, open the MP4 from the download list and tap Share → Save Video if offered. On Windows, choose Show in folder beside the finished download. That opens its actual location even if you chose a different folder when saving.",
    },
  ],
  notes: [
    {
      title: "When the iPhone Downloads folder looks empty",
      body:
        "Open Settings → Apps → Safari → Downloads. Check which location is selected. In Files, tap Browse, open iCloud Drive or On My iPhone, then open Downloads. If Safari shows a custom folder, browse to that folder instead.",
    },
    {
      title: "When Windows shows two copies",
      body:
        "Look at the download times and open the completed file from the browser list. If a filename ends in .crdownload, the browser has not finished writing it. Check progress or use Resume if available. Renaming the file to .mp4 will not complete the transfer.",
    },
    {
      title: "When a post has several pictures",
      body:
        "A swipeable TikTok post can contain separate images and a soundtrack. Save the pictures you want with the photo tool. If a separate sound option appears, it saves an audio file. Playing a single picture will not play that soundtrack.",
    },
  ],
  faqs: [
    {
      question: "Why is my TikTok in Files but missing from Photos?",
      answer:
        "Safari can save a video as a document. Open the completed MP4 in Files and choose Share → Save Video if available. For a picture, use Save Image. An audio-only file stays in Files.",
    },
    {
      question: "How do I find the video if I forgot its filename?",
      answer:
        "Check the browser’s download list for the time you saved it. On iPhone, check Recents in Files. On Windows, open the containing folder from Chrome or Edge and sort by Date modified.",
    },
    {
      question: "Why did I get sound but no picture?",
      answer:
        "Check the file extension. An MP3 contains audio only. Return to the original public post and choose MP4 if it is offered. For a photo post, save the slides individually.",
    },
    {
      question: "Can I open a private post with this tool?",
      answer:
        "No. Use a public post you own or have permission to save. LampTik does not need your TikTok password.",
    },
  ],
  appName: "LampTik – Save TikTok Videos on iPhone and Windows",
  features: [
    "Public TikTok link input",
    "Available video and audio options",
    "Guidance for Safari, Chrome and Edge",
  ],
  updatedAt: "2027-01-01",
  related: ["tiktok-video-download-iphone", "tiktok-photo-downloader", "tiktok-video-for-capcut"],
  relatedHeading: "Choose a task",
  guides: [
    {
      slug: "is-downloading-tiktok-videos-legal",
      anchor: "Is downloading TikTok videos legal?",
    },
    { slug: "download-tiktok-video-without-watermark" },
    {
      slug: "why-tiktok-video-quality-drops-after-upload",
      anchor: "Why a download cannot add detail",
    },
  ],
};
