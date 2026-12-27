import type { SubTool } from "@/lib/content/sub-tool-types";

/**
 * /tiktok-mp3-downloader
 *
 * Search intent: "tiktok to mp3", "extract tiktok sound". The page has to
 * answer the one thing every visitor wonders after a bad conversion — why the
 * file they got sounds muffled — so the copy is built around the difference
 * between pulling the source audio track and re-encoding a video.
 */
export const entry: SubTool = {
  slug: "tiktok-mp3-downloader",
  platform: "tiktok",
  title: "TikTok to MP3 Downloader | Save Audio from a Video Link",
  socialTitle: "TikTok to MP3 Downloader | Save Audio from a Video Link",
  description: "Paste a public TikTok link to check available audio formats. Choose MP3 or M4A when offered and save the sound without downloading the video.",
  keywords: [
    "tiktok mp3 download without watermark",
    "tiktok mp3 downloader",
    "tiktok to mp3",
    "extract tiktok sound",
    "tiktok audio download",
    "download tiktok sound without video",
    "tiktok mp3 320kbps",
    "tiktok mp3 converter online",
  ],
  eyebrow: "TikTok to MP3 - free, no app required",
  h1Lead: "TikTok sounds.",
  h1Accent: "Save the available audio.",
  lede: "Paste a link to a public post you have permission to save. Look for Download Audio and check the format in brackets. If you see only video options, this post has no separate audio file available here.",
  chips: ["Original audio track", "MP3 + M4A", "No watermark"],
  facts: [
    ["Output", "MP3 / M4A audio"],
    // Measured reality: TikTok serves AAC around 128–256 kbps. "Up to 320"
    // was a number no upload can reach here; the row now names the ceiling
    // that exists rather than the one people search for.
    ["Bitrate", "Best the post carries (often 128–256)"],
    ["Source", "Original audio track"],
    ["Price", "Free, no sign-up"],
  ],
  steps: [
    {
      title: "Paste the video link",
      body:
        "Copy the post in TikTok (Share, then Copy link) and paste it above. Full tiktok.com URLs plus vt.tiktok.com and vm.tiktok.com short links resolve in the same request - the redirect is followed server-side, so you never have to open a browser tab just to reveal the real URL.",
    },
    {
      title: "Check the file type before saving",
      body:
        "Choose MP3 if your editor requires it. If you see M4A, check whether your editor accepts that format before converting it. Renaming an M4A file to .mp3 does not convert the audio.",
    },
  ],
  faqs: [
    {
      question: "Does this really give me a 320 kbps TikTok MP3?",
      answer:
        "It gives you the best audio that exists for that post. Many TikToks are uploaded with 128 kbps AAC, and no converter can invent detail that was never recorded - a tool that hands you a \"320 kbps\" file from a 128 kbps source has simply inflated the bitrate. When the creator uploaded a higher-quality track, that is what you receive.",
    },
    {
      question: "Why do some TikTok MP3s sound muffled?",
      answer:
        "Usually because they are a second-generation copy: the converter downloaded the watermarked MP4, played it back, and re-recorded the audio. Each of those steps loses high frequencies. LAMP TIK extracts the audio track from the source stream in one pass, so there is no re-encode and no added noise.",
    },
    {
      question: "Can I save just the sound without the video file?",
      answer:
        "Yes. Choose Download MP3 audio and only the audio is transferred - the video is never written to your device, which also makes it much faster on mobile data.",
    },
    {
      question: "Do I need to install anything for MP3 downloads?",
      answer:
        "No. Audio extraction runs entirely in the browser on this page — no app, no extension, no sign-up is required for any format here.",
    },
    {
      question: "Whose audio am I downloading, and can I repost it?",
      answer:
        "The sound belongs to the creator and often to a third-party rights holder. Download it for personal use - offline listening, edits you have permission to make - and credit the creator. Republishing someone else's audio commercially needs their permission.",
    },
  ],
  appName: "LAMP TIK TikTok to MP3 Converter",
  features: [
    "Extract the original TikTok audio track",
    "MP3 and M4A at the rate the post carries (128–256 kbps measured)",
    "No video re-encode, no added noise",
    "Works with vt.tiktok.com and vm.tiktok.com short links",
    "No watermark, no account, no app required",
  ],
  updatedAt: "2026-12-27",
  guides: [{ slug: "download-tiktok-audio-as-mp3", anchor: "How to choose between MP3 and M4A for a TikTok sound" }],
  related: ["tiktok-video-download-iphone", "vt-tiktok-com-downloader", "tiktok-photo-downloader"],
  formatGuide: "audio",
};
