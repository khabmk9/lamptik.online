import type { SubTool } from "@/lib/content/sub-tool-types";

/**
 * Country intent, German edition — in English, on purpose.
 *
 * The site already has a German-language landing at /de. This page is the
 * English-language answer for readers in Germany, and its job is to name the
 * two blocks that are genuinely German: the UrhG private-copy rule under §53,
 * and a licensing-driven region lock that people routinely misdiagnose as a
 * broken downloader. It mounts the YouTube downloader, the platform where both
 * of those bite hardest.
 */
export const entry: SubTool = {
  slug: "download-videos-germany",
  platform: "youtube",
  title: "YouTube Downloads in Germany | Check Available Formats",
  socialTitle: "YouTube Downloads in Germany | Check Available Formats",
  description: "Check whether a video you own or have permission to save has a supported download. See which formats are available in Germany.",
  keywords: [
    "youtube downloader germany",
    "youtube video herunterladen",
    "YouTube Creative Commons download Germany",
    "youtube to mp3 germany",
    "tiktok video herunterladen",
    "tiktok video download ohne wasserzeichen",
    "youtube video downloader kostenlos",
  ],
  eyebrow: "Germany · YouTube · Limited availability",
  h1Lead: "YouTube video downloader,",
  h1Accent: "check available formats.",
  lede: "LampTik can only offer a download for eligible Creative Commons videos with a matching authorised archive copy. Most YouTube links have no download here. Check the licence before you reuse a file.",
  chips: ["Creative Commons", "Archive copy required", "No app"],
  facts: [
    ["Copyright basis", "UrhG · §53 private copies"],
    ["DRM", "§95a — not bypassed"],
    ["Audio", "When available"],
    ["Price", "Free"],
  ],
  steps: [
    {
      title: "Check one video at a time",
      body:
        "Copy the public link for a video you have permission to save. For a playlist, open the individual video first. Paste its link above to check availability.",
    },
    {
      title: "Read the available options",
      body:
        "A video can play on YouTube and still have no matching archive copy. If an MP4 is listed, play the saved file to check the sound. For audio alone, look for a separate option.",
    },
  ],
  notes: [
    {
      title: "UrhG in plain terms",
      body:
        "German copyright is stricter than US fair use. Section 44a permits temporary, incidental reproductions that are part of a lawful use. Section 53 permits private copies for personal use, including for a small circle of people you know personally, but not public distribution and not copies made from an obviously unlawful source. Section 95a separately prohibits circumventing technical protection measures, so breaking DRM is its own violation regardless of what §53 would allow. This is the framework, not legal advice for your case.",
    },
    {
      title: "\"In deinem Land nicht verfügbar\" is not a bug",
      body:
        "That message means YouTube geo-restricted the upload — music licensing, sports rights and broadcaster deals are the usual causes, and the GEMA-era blockades made the wording famous in Germany. The resolver reports the block; it does not route around it through another country. A VPN can change the region the server sees, and it still does not make the file yours to use, which is why this page does not offer one.",
    },
    {
      title: "Two German-language details worth knowing",
      body:
        "The site's German landing lives at /de and explains the same resolver in German — useful if the query was typed in German. And the privacy questions German readers ask first are answered on the site itself rather than in a banner: no account, no app install, no login handed to a third party, and the ad and consent setup is described in the privacy page instead of being buried.",
    },
  ],
  faqs: [
    {
      question: "Is downloading a YouTube video legal in Germany?",
      answer:
        "Section 53 UrhG allows private copies for personal use, and downloading from what is obviously an unlawful source is excluded; uploading, sharing or monetising the copy is outside the exception entirely. Section 95a prohibits circumventing DRM as a separate matter. Widely done and rarely pursued is not the same as permitted — the framework is described here, not applied to your situation.",
    },
    {
      question: "Can this get around a region-locked video?",
      answer:
        "No. When YouTube answers that a video is unavailable in your country, the resolver reports that answer rather than proxying the request through another region. The restriction is part of the licence the uploader agreed to; a downloader that claims to bypass it is either failing quietly or doing something you should not rely on.",
    },
    {
      question: "Why is my MP3 not 320 kbps?",
      answer:
        "Converting audio to a higher bitrate cannot restore details lost in the original recording or compression. Check the source format before converting.",
    },
    {
      question: "Do I need to install anything in Germany, or accept cookies?",
      answer:
        "Nothing to install — the download runs in the browser you already have open. The site's consent banner is there for the advertising and analytics parts, and the tool itself works without granting it; refusing consent does not disable the download.",
    },
    {
      question: "Does it work for ARD, ZDF or other German broadcasters?",
      answer:
        "No. Those players use DRM and, for much of their catalogue, a time-limited availability window that is enforced server-side. This page handles public, unencrypted streams — YouTube, TikTok, Instagram and Facebook — and says so rather than offering a button that cannot work.",
    },
    {
      question: "Wie lade ich ein YouTube-Video in Deutschland herunter?",
      answer:
        "Füge den öffentlichen Link oben ein. Nur für geeignete Creative-Commons-Videos mit einer passenden autorisierten Archivkopie ist ein Download möglich. Regionalsperren und DRM werden nicht umgangen.",
    },
  ],
  appName: "LAMP TIK - YouTube Video Downloader (MP4 & MP3)",
  features: [
    "Availability checks for eligible Creative Commons videos",
    "Formats depend on the authorised archive copy",
    "Guidance on regional restrictions",
    "TikTok, Reels and Facebook from one page",
    "No app, account or install",
    "Free to use",
  ],
  updatedAt: "2026-12-28",
  related: ["youtube-shorts-downloader", "youtube-video-download-iphone"],
  relatedHeading: "Choose a task",
  guides: [
    {
      slug: "download-tiktok-audio-as-mp3",
      anchor: "How bitrate affects sound quality",
    },
    { slug: "is-downloading-tiktok-videos-legal" },
    { slug: "why-tiktok-video-quality-drops-after-upload" },
  ],
};
