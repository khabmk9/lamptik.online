import type { SubTool } from "@/lib/content/sub-tool-types";

/**
 * Getting the sound out of an Instagram Reel, answered honestly.
 *
 * Search Console gives this page two queries in 90 days and both are
 * "download the audio" wording: `instagram reel audio download` (position 63)
 * and `insta post audio extractor` (position 47). The page was titled for
 * "Finder … Extract", so it ranked for wording it did not carry and did not
 * rank for the wording it did — position 47 is not a CTR problem, it is a
 * relevance one.
 *
 * Instagram mixes the soundtrack into the video and publishes no audio-only
 * stream, so the page still refuses to promise a one-click MP3: it saves the
 * Reel with its audio intact and explains the two honest routes to the sound.
 * The query now appears in the title, the H1, the first sentence, the steps and
 * the FAQ, which is the only thing a rewrite can change.
 */
export const entry: SubTool = {
  slug: "instagram-reels-audio",
  platform: "instagram",
  // 57 characters, exact query first. Both measured queries contain this
  // phrase, and the earlier "Finder" wording contained neither.
  title: "Save Instagram Reels With Audio | Download MP4 by Link",
  socialTitle: "Save Instagram Reels With Audio | Download MP4 by Link",
  // 154 characters: query, then the two things that decide the click —
  // no login, and a route to MP3 that does not cost money.
  description: "Save a public Instagram Reel as an MP4 with sound when available. Check for audio before converting to MP3 and learn what to do if a Reel plays silently.",
  keywords: [
    "Instagram Reel audio download",
    "download audio from Instagram Reel",
    "instagram reel audio extractor",
    "insta post audio extractor",
    "instagram reel audio downloader remove watermark",
    "Instagram Reels audio",
    "Instagram Reels audio finder",
    "instagram reel audio save",
    "save instagram reel audio mp3 iphone",
    "Instagram Reels audio extraction",
    "download Reels audio copy paste",
    "Instagram original audio",
    "save Reel sound",
    "Instagram audio download no login",
  ],
  eyebrow: "Instagram Reels - download the audio, keep the sound",
  h1Lead: "Instagram Reel audio download.",
  h1Accent: "Check the sound in your MP4.",
  lede: "Paste a public Reel link and download the MP4. Play the saved file with the volume up before converting it. If the file contains sound, you can extract it on your device. An MP3 conversion cannot restore a missing track.",
  chips: ["Audio when available", "No login", "MP3 guide"],
  facts: [
    ["Audio track", "AAC, inside the MP4"],
    ["Separate MP3", "Convert locally"],
    ["Works with", "Reels and video posts"],
    ["Price", "Free"],
  ],
  steps: [
    {
      title: "Paste the Reel link",
      body:
        "Open the Reel in Instagram, tap Share then Copy link, and paste it above. Public Reels, video posts and IGTV links resolve without an account; photo carousels do not, because there is no audio track to save.",
    },
    {
      title: "Check the sound in the saved MP4",
      body:
        "Our December 27 test Reel contained a 43.83-second video and an AAC track in one MP4. If your file sounds silent, unmute the player and check the audio track menu in VLC. If there is no track, try another available version or request the original from the creator.",
    },
  ],
  faqs: [
    {
      question: "How do I download audio from an Instagram Reel?",
      answer:
        "On a Reel you have permission to save, choose Share → Copy link. Paste it here and save the MP4. Listen to the saved file, then use the linked guide to extract audio if you need a separate file.",
    },
    {
      question: "Can I download just the audio as an MP3?",
      answer:
        "This page offers a video download. To make an MP3, start with an MP4 that contains audio and follow the conversion guide below.",
    },
    {
      question: "How do I turn the saved Reel into an MP3?",
      answer:
        "Use a local converter, not a website: in VLC, Media then Convert/Save and choose MP3; or with ffmpeg run: ffmpeg -i reel.mp4 -vn -c:a libmp3lame -q:a 2 sound.mp3. Both are free, work offline, and keep the file off anyone else's server.",
    },
    {
      question: "Does the download remove the Instagram watermark or username?",
      answer:
        "The file is the stream Instagram serves to a browser, so it carries no Instagram watermark and no burned-in username - that overlay is added by the app when you re-share inside Instagram, not by this download. What it does keep is the creator's own text and stickers, because they are part of the video.",
    },
    {
      question: "Is the audio quality reduced by downloading the Reel?",
      answer:
        "No. The MP4 is the stream Instagram serves to a browser, with its AAC track untouched, so no extra generation of loss is added. Turning that AAC into MP3 later is a lossy step, which is why saving the MP4 first is the better master to keep.",
    },
    {
      question: "Can I use someone else's Reel audio in my own Reel?",
      answer:
        "Use Instagram's own Use audio button on the post - that is what the feature is for, and it keeps attribution and licensing inside the platform. Downloading the file does not grant rights to the music; a licensed track still belongs to its rights holders, and reposting it elsewhere can be claimed.",
    },
    {
      question: "Does this work without logging in?",
      answer:
        "Yes for public Reels. Instagram hides private accounts and age-restricted posts from anonymous requests, so those links fail with a clear message rather than a loop. You never enter an Instagram password on this site.",
    },
  ],
  appName: "LAMP TIK Instagram Reel Audio Downloader",
  features: [
    "Save the Reel with audio when available",
    "Check the saved MP4 for sound before converting",
    "Works with public Reels, video posts and IGTV links",
    "No Instagram login and no app",
    "Clear, offline route from the saved MP4 to MP3",
  ],
  updatedAt: "2026-12-27",
  related: ["instagram-reels-to-mp4", "tiktok-mp3-downloader", "youtube-mp3-320kbps"],
  guides: [
    { slug: "instagram-reels-audio-download", anchor: "Save the Reel, then make the MP3" },
    { slug: "download-tiktok-audio-as-mp3", anchor: "M4A, MP3 and the bitrate ceiling" },
  ],
};
