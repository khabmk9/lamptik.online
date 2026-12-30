import type { SubTool } from "@/lib/content/sub-tool-types";

/**
 * Photo-mode intent. A TikTok slideshow is not a video: it has no playable
 * stream, which is why the video resolver deliberately rejects it. The copy
 * here explains that mechanic instead of pretending the video flow covers it.
 *
 * The query is usually phrased as a how-to — "how do I save a TikTok
 * slideshow" — so both the H1 and the first FAQ answer the procedure, and the
 * WebP question (the one that surprises people after the save) is answered
 * before they hit it.
 */
export const entry: SubTool = {
  slug: "tiktok-photo-downloader",
  platform: "tiktok",
  toolKind: "photo",
  title: "TikTok Photo Downloader | Save Slideshow Images and Sound",
  socialTitle: "Save TikTok slideshow photos and sound separately",
  description: "Paste a public TikTok photo link, choose individual JPG or WebP slides and save the soundtrack separately when available. No screen recording needed.",
  keywords: [
    "tiktok photo downloader",
    "tiktok slideshow downloader",
    "tiktok slideshow downloader no watermark",
    "tiktok slideshow pictures",
    "tiktok photo slideshow download",
    "how to save tiktok photos",
    "download tiktok slideshow images",
    "tiktok photo mode download",
    "save tiktok carousel photos",
    "tiktok images without watermark",
  ],
  eyebrow: "TikTok photo mode — every slide, one at a time",
  h1Lead: "TikTok photo",
  h1Accent: "downloader",
  lede: "Paste a public slideshow link. Pick the photos you want and save the sound separately if available.",
  chips: ["No watermark", "Original image format", "Up to 35 slides"],
  facts: [
    ["Source", "Photo-mode post"],
    ["Saved as", "Original JPG / WebP"],
    ["Slides per post", "Up to 35"],
    ["Price", "Free"],
  ],
  steps: [
    {
      title: "Paste the photo post link",
      body:
        "Copy the post in TikTok (Share then Copy link) and paste it here. Both /@user/photo/… links and vt.tiktok.com short links work. The resolver asks for the post's image set, not a stream, and keeps the slides in the order the creator published them.",
    },
    {
      title: "Tap the slides you actually want",
      body:
        "Each thumbnail is a separate download: the file is named after the post and the slide number, so a 12-photo carousel does not become twelve files called image. Nothing is re-encoded, so a WebP slide stays WebP at its original resolution rather than being flattened to a lower-quality JPEG.",
    },
  ],
  notes: [
    {
      title: "How to keep the photos in order",
      body: "If you want slides 2, 5 and 8 from a carousel, save those three thumbnails. Sort the files by slide number before importing them into an editor. Sorting by download time can put the last slide first. Add the separate sound file only if you have permission to use it.",
    },
    {
      title: "Photo post or video post? Check the URL",
      body: "A slideshow URL contains /photo/ and returns an ordered image list. The video downloader rejects that link by design because there is no MP4 to resolve; this page saves each slide separately in the JPG or WebP file TikTok serves. If the post is a normal /video/ link, use the TikTok video downloader instead. Each slide keeps its own resolution, so a 12-slide post is 12 small downloads rather than one archive.",
    },
  ],
  faqs: [
    {
      question: "How do I save a TikTok slideshow to my phone?",
      answer:
        "Tap Share → Copy link on the post, paste it above, then tap each slide in the grid. Every tap saves that image to your usual downloads folder — Files on iPhone, Downloads or Gallery on Android. There is no ZIP and no batch button, because each slide is written at its own original resolution.",
    },
    {
      question: "Why does the normal TikTok downloader reject this link?",
      answer:
        "Because there is nothing to download as video. TikTok's photo mode exposes an image list, not an MP4, and the video resolver only handles real streams. This page uses the image list, which keeps both tools honest instead of making the video downloader pretend to succeed.",
    },
    {
      question: "Can I save all the slides at once?",
      answer:
        "Not as a ZIP. Every slide is saved individually from its own button, which is what keeps each file at the original resolution without repacking it. Most carousels are under fifteen slides, so it is a handful of taps rather than a batch job.",
    },
    {
      question: "Why do some slides save as WebP instead of JPG?",
      answer:
        "Because that is the format TikTok serves for that image. WebP opens in every current phone gallery, Chrome, Safari and Windows Photos. Converting it to JPG here would re-encode the picture and lose detail, so the original container is kept.",
    },
    {
      question: "Does the post's sound come with the photos?",
      answer:
        "Not inside the images, because images carry no audio. When the post has a soundtrack, a separate Save the original sound button appears and downloads TikTok's audio track, so you can keep the photos and the sound without screen-recording either.",
    },
    {
      question: "Do private or friends-only photo posts work?",
      answer:
        "No. TikTok only returns images for posts that are public at the moment you paste the link. A private post answers with a clear error rather than an empty grid, and deleting the link from your side does not make it public.",
    },
    {
      question: "Is there a watermark on the saved photos?",
      answer:
        "No. The slides are the clean image files the post serves to a browser, not a screenshot of the TikTok player, so the username overlay and the moving watermark never enter the file.",
    },
    {
      question: "Can I turn a TikTok slideshow into an MP4 video?",
      answer:
        "Not on this page, and not by renaming the images. This tool saves the original still images; TikTok does not publish a ready-made video file for a photo post. To make a slideshow video, import the saved slides into a free editor such as CapCut, set the timing, and add the original sound from the post's audio button. Each slide keeps its full resolution that way instead of being flattened first.",
    },
    {
      question: "Why is there no ZIP download for the whole slideshow?",
      answer:
        "A ZIP would repack the images without changing them, but it also hides which slide is which until you unpack it. This page saves each slide as its own numbered file in post order, so you can pick only the pictures you want on a phone. Every file stays in the original JPG or WebP container TikTok served.",
    },
    {
      question: "What resolution are the saved TikTok slideshow photos?",
      answer:
        "Each slide is saved at the resolution TikTok serves for that image. The tool does not upscale, sharpen or re-encode it. If TikTok returns a smaller image for that post, the saved file has the same size.",
    },
    {
      question: "Can I download all photos from a TikTok profile at once?",
      answer:
        "No. This page works from one public photo-post link and does not browse a profile or collect its posts. Open the slideshow you want, tap Share then Copy link, and paste that link here. Repeat for each post.",
    },
  ],
  appName: "LAMP TIK TikTok Photo Downloader",
  features: [
    "Save every slide of a TikTok photo-mode post",
    "Original image resolution and container (JPG or WebP)",
    "Up to 35 slides per carousel",
    "Optional original-sound download for the post",
    "No watermark, no app, no account",
  ],
  updatedAt: "2026-12-30",
  related: [
    "tiktok-mp3-downloader",
    "vt-tiktok-com-downloader",
    "tiktok-video-download-iphone",
  ],
  guides: [
    { slug: "download-tiktok-video-without-watermark" },
    { slug: "is-downloading-tiktok-videos-legal" },
  ],
};
