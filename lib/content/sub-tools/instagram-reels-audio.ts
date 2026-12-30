import type { SubTool } from "@/lib/content/sub-tool-types";

export const entry: SubTool = {
  slug: "instagram-reels-audio",
  platform: "instagram",
  title: "Instagram Reels Audio Download | Extract WAV from MP4",
  socialTitle: "Instagram Reels Audio Download | Extract WAV from MP4",
  description: "Save a public Instagram Reel as MP4, check for sound, then extract WAV in your browser or make an MP3 in VLC. Learn what to check if the clip is silent.",
  keywords: [
    "Instagram Reel audio download",
    "download audio from Instagram Reel",
    "instagram reel audio extractor",
    "instagram reel audio save",
    "Instagram Reels audio extraction",
    "download Reels audio copy paste",
    "Instagram original audio",
    "save Reel sound",
    "Instagram audio download no login",
    "instagram reels audio not working",
  ],
  eyebrow: "Instagram Reels",
  h1Lead: "Instagram Reels",
  h1Accent: "audio download",
  lede: "Paste a public Reel link to save its video first. The audio tool exports WAV. For MP3, follow the VLC steps below.",
  chips: ["MP4 by link", "WAV from a file", "MP3 guide"],
  facts: [
    ["Audio track", "Inside MP4 if available"],
    ["Audio export", "WAV in browser"],
    ["Works with", "Reels and video posts"],
    ["Price", "Free"],
  ],
  steps: [
    {
      title: "Save the Reel and check the sound",
      body: "In Instagram, tap Share → Copy link. Paste the link here and save the MP4 if offered. Our 43.83-second test clip contained AAC audio. If yours sounds silent, unmute the player and check the audio track menu in VLC. Without a track, you need a different source file.",
    },
    {
      title: "Choose WAV for editing or MP3 for a smaller file",
      body: "Open the WAV extractor and select the saved video. Preview the sound before saving. For MP3 instead, open the original MP4 in VLC on Windows and choose Media → Convert / Save → Add → Convert / Save → Audio - MP3. Choose a new .mp3 filename and select Start.",
    },
  ],
  notes: [
    {
      title: "If the Reel is silent in Instagram first",
      body: "Play the Reel in the Instagram app with sound on. If it is muted there, or shows that the audio is unavailable, downloading the post cannot restore the missing track. Choose a public Reel that plays sound before saving.",
    },
    {
      title: "If the Reel plays sound but the saved MP4 is silent",
      body: "Open the MP4 in VLC and check Audio → Audio Track. If no track is listed, try saving the public Reel again. If a track is listed, raise the volume or select the track manually. The extractor can only export audio that exists in the saved file.",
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
        "The link gives you an MP4 when available. The browser extractor saves WAV. For MP3, convert the saved video in VLC.",
    },
    {
      question: "What FFmpeg command converts my Reel to MP3?",
      answer:
        "If you already use FFmpeg, run this in the folder containing reel.mp4: ffmpeg -i reel.mp4 -vn -c:a libmp3lame -q:a 2 sound.mp3. This converts the audio locally.",
    },
    {
      question: "Does the download remove the Instagram watermark or username?",
      answer:
        "Any text, logo or username already embedded in the video stays there. An overlay drawn by the Instagram app may look different in the saved file.",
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
    {
      question: "Why is my Instagram Reel silent after downloading?",
      answer:
        "First play the Reel in Instagram and confirm it has sound. If the original plays, check the saved MP4 in VLC and open Audio → Audio Track. If there is no track, the public stream may be silent or unavailable; try saving it again. If the original Reel is silent or says the audio is unavailable, this tool cannot add sound that Instagram is not serving.",
    },
    {
      question: "Can I extract audio from a Reel on iPhone?",
      answer:
        "Save the public Reel as MP4 first. On iPhone, open the saved video with the audio extractor in Safari. The WAV saves as a download, usually in Files, where you can open it in an editor that supports WAV. For MP3, use VLC on a desktop or another converter you trust.",
    },
  ],
  appName: "LAMP TIK Instagram Reel Audio Downloader",
  features: [
    "Save the Reel with audio when available",
    "Check the saved MP4 for sound before converting",
    "Works with public Reels, video posts and IGTV links",
    "No Instagram login and no app",
    "Clear local route from the saved MP4 to MP3",
  ],
  updatedAt: "2026-12-30",
  related: ["instagram-reels-to-mp4", "tiktok-mp3-downloader", "youtube-mp3-320kbps"],
  guides: [
    { slug: "instagram-reels-audio-download", anchor: "Save the Reel, then make the MP3" },
    { slug: "download-tiktok-audio-as-mp3", anchor: "M4A, MP3 and the bitrate ceiling" },
  ],
};
