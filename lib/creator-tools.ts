import type { ToolFaq } from "@/lib/content/tool-seo";

/**
 * The creator micro-tools.
 *
 * These are deliberately *not* downloader pages. Every head term in this
 * category ("tiktok downloader", "instagram reels downloader") is held by a
 * DR 80+ site, and a three-week-old domain cannot outrank that on a KD 80
 * query. These pages answer adjacent jobs the download giants do not: what
 * TikTok pays, where a caption may safely sit, what the published cover is,
 * what the caption says, how subtitle cues line up, how to save local audio
 * as WAV, and how to capture a full-resolution PNG frame from a local video.
 * Five tools run entirely in the browser and two look up a public post.
 *
 * `CREATOR_TOOLS` is the single source for the routes, the sitemap entries,
 * /tools, the footer, `llms.txt` and the schema — a tool that exists without an
 * entry here would be an orphan page.
 */
export interface CreatorTool {
  slug: string;
  /** Schema `name` and the label used in cross-links. */
  name: string;
  title: string;
  description: string;
  /** Hero heading, split so the accent line can be gradient-filled. */
  h1Lead: string;
  h1Accent: string;
  eyebrow: string;
  lede: string;
  /** What the tool does, for SoftwareApplication.featureList. */
  features: string[];
  /** Four facts rendered under the tool (term → value). */
  facts: ReadonlyArray<readonly [string, string]>;
  /** Three steps: how to use it. */
  steps: ReadonlyArray<{ title: string; body: string }>;
  faqs: readonly ToolFaq[];
  /** Content revision date, not the build date. */
  updatedAt: string;
  /** Other creator tools linked at the bottom. */
  related: readonly string[];
}

export const CREATOR_TOOLS: readonly CreatorTool[] = [
  {
    slug: "tiktok-money-calculator",
    name: "TikTok Money & Creator Rewards Calculator",
    title: "TikTok Money Calculator 2026 — Creator RPM by Country",
    description:
      "Estimate what TikTok pays per 1,000 qualified views: Creator Rewards RPM by country and niche, brand deal rates, and the views behind $1,000 a month.",
    h1Lead: "What TikTok pays,",
    h1Accent: "per thousand views.",
    eyebrow: "Creator Rewards · 2026 rates",
    lede:
      "The Creator Rewards Program pays on qualified views — not on every play — and the rate swings by country and niche. Enter your numbers to see the realistic monthly range, the brand-deal value of the same audience, and how many views $1,000 a month needs.",
    features: [
      "Creator Rewards RPM estimate by country and niche",
      "Brand sponsorship rate estimate for the same view count",
      "Reverse calculator: views needed for a monthly income target",
      "No login, no account, nothing sent to a server",
    ],
    facts: [
      ["Program", "Creator Rewards (2026)"],
      ["Payout basis", "Qualified views only"],
      ["Typical RPM", "$0.20 – $1.80 / 1k"],
      ["Data", "Public creator reports"],
    ],
    steps: [
      {
        title: "Enter the views on one video",
        body: "Use a single video's play count, not the account total. Creator Rewards is paid per video, and a 3-second skip is not a qualified view.",
      },
      {
        title: "Pick the audience country and niche",
        body: "RPM is set by where the viewers are, not where you are. A US finance audience can pay five times what a global entertainment audience does for the same plays.",
      },
      {
        title: "Read the range, not a single number",
        body: "The result is a low-to-high band because TikTok does not publish a fixed RPM. Treat the low end as the conservative case and the high end as a good month.",
      },
    ],
    faqs: [
      {
        question: "How much does TikTok pay per 1,000 views in 2026?",
        answer:
          "Creator Rewards pays somewhere between $0.20 and $1.80 per 1,000 qualified views depending on the audience country and the niche. A United States finance audience sits at the top of that range; a global entertainment audience sits near the bottom. Views that scroll past in under a few seconds, or come from ineligible regions, are not paid at all.",
      },
      {
        question: "What is a qualified view in the Creator Rewards Program?",
        answer:
          "A qualified view is a play that meets TikTok's minimum watch-time and eligibility rules — roughly a full watch of a short video, from an eligible country, on a video over one minute long. It is always lower than the public play count, which is why this calculator asks for an engagement rate and discounts the raw views before applying an RPM.",
      },
      {
        question: "Do brand deals pay more than Creator Rewards?",
        answer:
          "Usually yes, by a wide margin. A sponsored post is priced on reach and audience quality rather than on a platform-set RPM, so the same 100,000 views can be worth a few dollars in Creator Rewards and several hundred in a brand deal. The calculator shows both numbers side by side so the gap is visible.",
      },
      {
        question: "Why does the calculator show a range instead of one figure?",
        answer:
          "Because TikTok does not publish a rate card. The range comes from creator-reported earnings across countries and niches, and the true number for any single video depends on watch time, audience location, and the month's pool. A single precise number would be invented.",
      },
      {
        // LOW-KD GAP: "how is tiktok money calculator", "how do you calculate
        // money on a calculator" — the SERP answers "what is RPM", not the
        // arithmetic, so this states the arithmetic.
        question: "How does a TikTok money calculator get from views to dollars?",
        answer:
          "By multiplying, never by looking anything up: (views ÷ 1000) × the RPM you supply for your country and niche, then the engagement and qualification discounts. Creator Rewards pays on qualified views over one second, so 100,000 raw views are not 100,000 paid views — a step most earnings estimates skip. That is also why two calculators disagree about the same video: one is quoting a US average, the other your own inputs.",
      },
      {
        // The arithmetic is `views × RPM ÷ 1000`; this answers the part the
        // other FAQs skip — which side of the payout the visitor controls.
        question: "Why does the same video pay differently in another country?",
        answer:
          "Creator Rewards is priced against the audience, not the creator: views from countries where the program pays more are worth more per thousand, and views from ineligible regions are worth nothing in this calculation. Moving your audience mix by ten percent can change the estimate more than doubling the view count with the same mix. That is also why the calculator asks for the audience country separately from your niche, and why a single worldwide RPM would be an invented average.",
      },
      {
        question: "How many views do I need to make $1,000 a month?",
        answer:
          "At a $1.00 RPM and a 60% qualification rate you need roughly 1.7 million qualified views a month. The reverse calculator on this page does that arithmetic for your own country and niche, including the engagement discount.",
      },
    ],
    updatedAt: "2026-11-07",
    related: [
      "tiktok-safe-zone-checker",
      "tiktok-caption-hashtag-extractor",
      "video-thumbnail-downloader",
    ],
  },
  {
    slug: "tiktok-safe-zone-checker",
    name: "9:16 Safe Zone Checker for TikTok, Reels & Shorts",
    title: "TikTok, Reels & Shorts Safe Zone Checker — 1080×1920 Overlay",
    description:
      "See exactly where TikTok, Reels and Shorts hide your text: a pixel-accurate 9:16 overlay for captions, the right-side action rail and the top bar.",
    h1Lead: "Where the interface",
    h1Accent: "eats your caption.",
    eyebrow: "9:16 · 1080 × 1920",
    lede:
      "TikTok, Reels and Shorts each cover a different part of a vertical frame with buttons, captions and search bars. Load a frame, switch the platform overlay, and place your text where the app cannot hide it.",
    features: [
      "Pixel-accurate 9:16 overlays for three platforms",
      "Local image preview — the file never leaves the browser",
      "Toggle each danger zone independently",
      "Exact 1080×1920 coordinates for editors",
    ],
    facts: [
      ["Frame", "1080 × 1920 (9:16)"],
      ["Platforms", "TikTok · Reels · Shorts"],
      ["Upload", "Stays in the browser"],
      ["Cost", "Free, no account"],
    ],
    steps: [
      {
        title: "Load a frame from your edit",
        body: "Export a still from the timeline, or paste a direct image URL. The image is drawn locally — nothing is uploaded, so an unreleased client video stays private.",
      },
      {
        title: "Switch between TikTok, Reels and Shorts",
        body: "The interface chrome is not the same on the three apps. TikTok reserves a taller right rail; Shorts reserves more at the bottom for the title and channel row.",
      },
      {
        title: "Keep text out of the red bands",
        body: "Anything under a red band is covered on a real phone. Move the caption up, or shorten it until it clears the bottom band at the pixel values printed on each zone.",
      },
    ],
    faqs: [
      {
        // LOW-KD GAP: "capcut tiktok safe zone", "tiktok safe zone template",
        // "tiktok safe zone png". Editors search for the template before they
        // know what the numbers are, so the answer gives them the numbers.
        question: "Can I check the TikTok safe zone in CapCut before exporting?",
        answer:
          "Yes, and it is the cheapest place to catch a caption that will be covered. CapCut's 9:16 canvas is 1080×1920 — the same frame this checker measures — so export a still at the frame you care about and drop it here with the TikTok overlay on. Keep the text inside the central 1080×1420 and it clears both the right-hand action rail and the bottom caption block. The overlay coordinates are printed in pixels, which is what you need to build a reusable CapCut template or a PNG guide layer for Premiere and Resolve.",
      },
      {
        question: "What is a safe zone in a 9:16 video?",
        answer:
          "The safe zone is the part of a 1080×1920 frame that the app's own interface never covers. Everything outside it can be hidden by the right-side action buttons, the bottom caption and music row, or the top search bar, so text and logos belong inside the middle area.",
      },
      {
        question: "Is the TikTok safe zone the same as Reels and Shorts?",
        answer:
          "No. TikTok reserves the widest right-hand rail; Instagram Reels keeps a similar rail but a taller bottom caption block; YouTube Shorts uses a shorter right rail and a bottom band that includes the channel row. A frame laid out for one app can lose text on another, which is why this checker draws each overlay separately.",
      },
      {
        question: "Does the checker upload my video?",
        answer:
          "No. The file is read with the browser's own file API and drawn as an image element in the page. There is no upload request, no server copy and no storage — closing the tab discards it.",
      },
      {
        // The bands are percentages of a 1080×1920 frame, not a secret spec:
        // TikTok redesigns its chrome, so a pinned pixel table would go stale.
        question: "How were these safe-zone bands measured?",
        answer:
          "Each band is derived from where the app's own interface sits on a full-screen 9:16 post, then expressed as a percentage of a 1080×1920 frame and printed in pixels for your editor. Nothing here comes from an official TikTok template, because none is published: the layouts are observed, and they shift when the app redesigns its chrome. Treat the numbers as the current placement and re-check the overlay after a major app update rather than trusting a screenshot from last year.",
      },
      {
        question: "What pixel sizes do the overlays use?",
        answer:
          "Every band is defined in percentages of a 1080×1920 frame and printed in pixels, so the same numbers work in Premiere, CapCut, DaVinci Resolve or After Effects. The right rail is about 216px wide on TikTok, the bottom caption band about 346px tall.",
      },
    ],
    updatedAt: "2026-11-07",
    related: [
      "tiktok-money-calculator",
      "tiktok-caption-hashtag-extractor",
      "video-thumbnail-downloader",
    ],
  },
  {
    slug: "video-thumbnail-downloader",
    name: "HD Video Thumbnail & Cover Downloader",
    title: "Video Thumbnail Downloader — TikTok, Reels, YouTube, X",
    description:
      "Paste a TikTok, Instagram, YouTube or X link and save its cover image at the highest resolution the platform serves — plus the video, watermark-free.",
    h1Lead: "The cover image,",
    h1Accent: "at full resolution.",
    eyebrow: "TikTok · Reels · YouTube · X",
    lede:
      "A thumbnail is a separate image on every platform, and the one in the share preview is usually a downscaled copy. Paste a link and this page returns the largest cover it can find, ready to save as a poster or a reference frame.",
    features: [
      "Highest-resolution cover for five platforms",
      "One-click image download",
      "Watermark-free video and audio links on the same card",
      "Works with share-sheet short links",
    ],
    facts: [
      ["Platforms", "TikTok · IG · FB · YT · X"],
      ["Output", "JPG / WebP cover"],
      ["Max size", "Platform maximum"],
      ["Account", "Not required"],
    ],
    steps: [
      {
        title: "Paste the post link",
        body: "Any shape works: a full tiktok.com URL, a vt.tiktok.com short link, an /reel/ link, a youtu.be link or an x.com status URL.",
      },
      {
        title: "Wait for the cover to resolve",
        body: "The server reads the post's own metadata and returns the largest image it publishes. No screenshot and no upscaling is involved.",
      },
      {
        title: "Download the image or the video",
        body: "The image saves as a normal download. The same card also offers the video and its audio, so one paste covers both jobs.",
      },
    ],
    faqs: [
      {
        // LOW-KD GAP: "youtube thumbnail downloader online / 4k / hd". YouTube
        // tops out at 1280×720 for covers, so the honest answer is a ceiling,
        // not a promise of 4K.
        question: "Is this a YouTube thumbnail downloader that returns 4K, or only HD?",
        answer:
          "It returns the largest file YouTube actually publishes: maxresdefault (1280×720) when that rendition exists, then sddefault, then hqdefault. YouTube does not expose a 4K cover as a separate asset, so a page selling a \"4K thumbnail downloader\" is either upscaling a 1280-wide JPEG or screenshotting the player. The card here names the rendition you received — SD 640×480 included — instead of calling an upscale 4K.",
      },
      {
        question: "Is the downloaded thumbnail the original quality?",
        answer:
          "It is the largest copy the platform publishes for that post, which is usually 1080 pixels wide on TikTok and up to 1280 on YouTube. If the platform only exposes a smaller preview, that is the ceiling — this tool never upscales an image and calls it HD.",
      },
      {
        question: "Can I use a creator's thumbnail in my own video?",
        answer:
          "Only with permission or under a licence that allows it. The image belongs to the creator and the platform's terms still apply. Downloading your own cover, or a frame for commentary and review, is the normal use.",
      },
      {
        question: "Why does a YouTube link return a different size than TikTok?",
        answer:
          "Each platform stores covers differently. YouTube exposes several fixed renditions (maxresdefault, sddefault, hqdefault) and the largest one is not always generated; TikTok returns the cover embedded in the post metadata.",
      },
      {
        // A real failure mode of every thumbnail URL scheme: the largest name
        // exists but is not the largest image.
        question: "Why did maxresdefault return a tiny grey image?",
        answer:
          "Because the name is not a guarantee. YouTube only generates maxresdefault when the uploaded cover is large enough; when it is not, the same URL can answer with a small grey placeholder instead of a full-size frame. The extractor checks the bytes it actually received and falls back to sddefault or hqdefault rather than labelling a placeholder 4K. If every rendition looks soft, the source cover was uploaded soft — no tool can recover detail that was never stored.",
      },
      {
        question: "Does this work for private or deleted posts?",
        answer:
          "No. The resolver only reads public metadata, so a private, region-locked or deleted post returns an error instead of an image.",
      },
    ],
    updatedAt: "2026-11-07",
    related: [
      "tiktok-caption-hashtag-extractor",
      "tiktok-safe-zone-checker",
      "tiktok-money-calculator",
    ],
  },
  {
    slug: "tiktok-caption-hashtag-extractor",
    name: "TikTok & Reels Caption and Hashtag Extractor",
    title: "TikTok Caption & Hashtag Extractor — Copy Post Metadata",
    description:
      "Paste a TikTok, Reel or Short and get the full caption, author handle, every hashtag, the audio track and clean MP4/MP3 downloads — with one-click copy.",
    h1Lead: "The caption, the tags,",
    h1Accent: "and the audio track.",
    eyebrow: "Captions · Hashtags · Audio",
    lede:
      "Researching a niche means reading what already works. Paste a post and this page returns its caption, its hashtags as a clean list, the sound it used and a download of the video — without screenshots or copy-paste gymnastics.",
    features: [
      "Full caption and title text",
      "Every hashtag extracted and de-duplicated",
      "Author handle and audio track name",
      "Copy buttons for caption and hashtag list",
    ],
    facts: [
      ["Platforms", "TikTok · Reels · Shorts"],
      ["Output", "Captions + hashtags"],
      ["Copy", "One click"],
      ["Storage", "Nothing saved"],
    ],
    steps: [
      {
        title: "Paste the post link",
        body: "A full URL or a short share link both work — the short link is expanded on the server before the metadata is read.",
      },
      {
        title: "Read the caption and the tag list",
        body: "Hashtags are pulled out of the caption into a separate list, de-duplicated, and kept in the order they were written.",
      },
      {
        title: "Copy, or download the source",
        body: "Copy the whole caption, copy only the tags, or take the MP4 and MP3 to study the edit. Nothing is stored on the server.",
      },
    ],
    faqs: [
      {
        // LOW-KD GAP: "tiktok hashtag generator", "... tools", "... to go viral".
        // Generators invent tags; extracting the tags a real audience was served
        // is the defensible version of the same search intent.
        question: "Can this extractor work as a TikTok hashtag generator?",
        answer:
          "It is the research half of one, and the better half. Paste ten posts that over-performed in your niche and each card returns the caption with its hashtags split out, de-duplicated and in the order they were written, so the tags that repeat across winners stand out from the noise. A generator invents combinations nobody searched for; this gives you the tags a real audience was already served, and you still write the caption yourself.",
      },
      {
        question: "Can I copy a caption and reuse it on my own post?",
        answer:
          "You can copy the text, but reusing another creator's caption verbatim is a bad idea for reach and for originality rules. The usual workflow is to read ten captions in a niche, note the hooks and structures, and write your own.",
      },
      {
        question: "Does the extractor find hashtags hidden in the caption?",
        answer:
          "Yes. TikTok keeps hashtags inside the caption string rather than a separate field, so the tool parses the text, pulls every #token out, de-duplicates the list and shows the remaining caption without them stripped away.",
      },
      {
        question: "Why is the caption sometimes empty?",
        answer:
          "A post can genuinely have no caption, and some reposted or photo-mode posts return only a title. If the API returns an error instead, the post is private, deleted or region-locked.",
      },
      {
        question: "Does the extractor read text burned into the video?",
        answer:
          "No, and that distinction matters: it reads the caption field, the hashtag tokens and the audio title the platform stores with the post. Text painted onto the frames is pixels, not metadata, so a post whose message lives only in an on-screen caption returns an empty caption here. Nothing is OCR'd server-side, which is also why private and region-locked posts return an error instead of a guess.",
      },
      {
        question: "Does this show the audio track name?",
        answer:
          "Yes, when the platform exposes it — TikTok returns the sound's title, which is what you need to find the original track or credit the sound.",
      },
    ],
    updatedAt: "2026-11-07",
    related: [
      "video-thumbnail-downloader",
      "tiktok-safe-zone-checker",
      "tiktok-money-calculator",
    ],
  },
  {
    slug: "subtitle-timing-editor",
    name: "Subtitle Timing Editor (SRT & WebVTT)",
    title: "Subtitle Timing Editor — Shift SRT & VTT Cues | LampTik",
    description:
      "Shift every subtitle cue earlier or later with millisecond precision, convert SRT to WebVTT and back, and download the retimed file — all in your browser.",
    h1Lead: "Shift every subtitle cue.",
    h1Accent: "Keep the words in sync.",
    eyebrow: "SRT · WebVTT · Browser only",
    lede:
      "A title card ran two seconds long, a clip lost its intro, or the audio was retimed after export. Instead of dragging every cue by hand, shift the whole file by one offset, convert between SRT and WebVTT, and check the new end time before you post.",
    features: [
      "Shift all cues earlier or later by a custom millisecond offset",
      "Convert between SubRip (.srt) and WebVTT (.vtt)",
      "Millisecond-accurate timing with negative-start protection",
      "Runs locally — subtitle files never leave the tab",
    ],
    facts: [
      ["Formats", "SRT · WebVTT"],
      ["Precision", "1 millisecond"],
      ["Max file", "2 MB"],
      ["Upload", "None — stays local"],
    ],
    steps: [
      {
        title: "Load or paste the subtitles",
        body: "Choose an .srt or .vtt file from your device, or paste the cue text straight into the box. The file is read in this tab and never sent to a server.",
      },
      {
        title: "Enter the shift",
        body: "Positive numbers move every cue later; negative numbers move them earlier. Use the quick half-second and one-second buttons for small corrections.",
      },
      {
        title: "Pick the output format and save",
        body: "Choose SRT or WebVTT, check the new end time and preview, then copy the result or download it as a file.",
      },
    ],
    faqs: [
      {
        question: "How do I shift subtitles by one second?",
        answer:
          "Enter 1 to move every cue one second later, or -1 to move it one second earlier, then download the file. The quick buttons step by 0.5 and 1 second, and the number field accepts any offset between -3600 and +3600 seconds. Each timestamp is rounded to the nearest millisecond, so a shift does not accumulate drift across a long file.",
      },
      {
        question: "Can it convert SRT to WebVTT?",
        answer:
          "Yes. SubRip uses a comma before the milliseconds and numbers each cue; WebVTT uses a dot, starts with a WEBVTT header and does not require cue numbers. The editor writes the timing and cue text in the format you choose. WebVTT cue settings after the end timestamp, such as align:start or position:10%, and STYLE, REGION or NOTE blocks are not carried into the output because this tool edits timing and text only.",
      },
      {
        question: "Why does it reject a large negative shift?",
        answer:
          "Subtitle files cannot have a cue that starts before 00:00:00. If the first cue would move below zero, the editor stops and asks for a smaller negative shift instead of silently clipping it, because clipping would change that cue's duration and desynchronise it from the video.",
      },
      {
        question: "Does shifting fix overlapping or badly timed cues?",
        answer:
          "No. This is a uniform offset: every cue moves by the same amount and keeps its original duration. If individual cues overlap or a single line is late, adjust those cues in your editor first, then use this tool for a global offset.",
      },
      {
        question: "Are my subtitle files uploaded?",
        answer:
          "No. The file is read with the browser's local File API and the parsing, shifting and export happen in the page. Nothing is sent to LampTik's server, and no account is needed.",
      },
    ],
    updatedAt: "2026-12-22",
    related: [
      "tiktok-caption-hashtag-extractor",
      "video-frame-extractor",
      "tiktok-safe-zone-checker",
    ],
  },
  {
    slug: "audio-extractor",
    name: "Video to WAV Audio Extractor",
    title: "Video to WAV Audio Extractor — Save Owned Audio Locally | LampTik",
    description:
      "Extract the audio track from an owned video or audio file as uncompressed 16-bit WAV in your browser, with preview and duration details. No upload, no account.",
    h1Lead: "Pull the audio out.",
    h1Accent: "Save it as WAV.",
    eyebrow: "Local file · WAV export",
    lede:
      "Need the voice-over, music bed or reference track from a clip you own? Decode the audio in your browser and save a standard PCM WAV that opens in every editor — without uploading the video anywhere.",
    features: [
      "Decode the audio track from a local video or audio file",
      "Export 16-bit PCM WAV at the browser's working sample rate",
      "Preview the extracted audio before saving",
      "No upload, no account, no server processing",
    ],
    facts: [
      ["Output", "WAV · 16-bit PCM"],
      ["Channels", "Mono or stereo"],
      ["Max clip", "15 minutes"],
      ["Upload", "None — stays local"],
    ],
    steps: [
      {
        title: "Choose an owned video or audio file",
        body: "Pick an MP4, WebM, MOV, MP3, WAV or another file the browser can decode. The file stays on your device and is read into this tab.",
      },
      {
        title: "Extract the audio track",
        body: "The browser decodes the audio and converts it to 16-bit PCM WAV at its working sample rate (commonly 44.1 or 48 kHz). Mono stays mono; stereo stays stereo.",
      },
      {
        title: "Preview and download",
        body: "Listen to the extracted track in the page, check the duration, sample rate and file size, then save the WAV with one click.",
      },
    ],
    faqs: [
      {
        question: "Does this convert MP4 to MP3?",
        answer:
          "No. It saves uncompressed WAV instead. A browser does not include a built-in MP3 encoder, and adding one would mean downloading a separate encoding library; WAV needs no extra dependency, is lossless, and opens in Premiere, Audition, DaVinci Resolve, CapCut and most audio editors. The browser may resample the track to its working rate (usually 44.1 or 48 kHz) while decoding. You can convert the WAV to MP3 in the editor you already use if you need a smaller file.",
      },
      {
        question: "Why is the WAV file larger than the source audio?",
        answer:
          "WAV stores uncompressed 16-bit samples. Stereo at 44.1 kHz costs about 176 kB per second, roughly 10.6 MB for a minute, while AAC in an MP4 is usually 10 to 20 times smaller. The upside is that the extracted audio has no extra lossy encoding step.",
      },
      {
        question: "Which video files work?",
        answer:
          "It depends on what your browser can decode: MP4 with AAC or MP3 audio, WebM, WAV and OGG generally work in current Chrome, Edge, Firefox and Safari. Unsupported codecs, damaged files and DRM-protected media return a clear error instead of a silent or broken file.",
      },
      {
        question: "Is there a length limit?",
        answer:
          "Yes. Files up to 250 MB and decoded audio up to 15 minutes are accepted so the WAV buffer does not exhaust memory on a phone or a modest laptop. Trim longer videos first, or extract a shorter section.",
      },
      {
        question: "Is my video uploaded to a server?",
        answer:
          "No. The file is decoded with the browser's Web Audio API in the page. Nothing is sent to LampTik, no account is required, and the download is created in the tab.",
      },
    ],
    updatedAt: "2026-12-22",
    related: [
      "video-frame-extractor",
      "subtitle-timing-editor",
      "video-thumbnail-downloader",
    ],
  },
  {
    slug: "video-frame-extractor",
    name: "Video Frame Extractor (PNG)",
    title: "Video Frame Extractor — Save a PNG Frame from a Video | LampTik",
    description:
      "Pick any timestamp in a local video and save that frame as a full-resolution PNG poster or thumbnail. Browser-only with no upload and no account.",
    h1Lead: "Grab any frame.",
    h1Accent: "Save it as a PNG.",
    eyebrow: "Local video · PNG frame",
    lede:
      "A good frame can become a thumbnail, a poster, a reference or a still for a carousel. Scrub to the timestamp you want and export the frame at the video's native resolution — without installing another app or uploading your clip.",
    features: [
      "Scrub to any timestamp in a local video",
      "Export a full-resolution PNG at native video size",
      "See the exact width, height and capture time",
      "Runs in the tab — no upload, no server",
    ],
    facts: [
      ["Output", "PNG image"],
      ["Resolution", "Native video frame"],
      ["Formats", "Browser-supported MP4 / WebM / MOV"],
      ["Upload", "None — stays local"],
    ],
    steps: [
      {
        title: "Choose a local video",
        body: "Pick an MP4, WebM or MOV that your browser can play. The file stays on your device; only its metadata is read to set the timeline.",
      },
      {
        title: "Scrub to the frame",
        body: "Drag the timeline or type the exact second you want. The clip stays paused until you capture, so you can fine-tune the moment.",
      },
      {
        title: "Capture and download PNG",
        body: "The frame is drawn at the video's native width and height, then saved as a lossless PNG you can reuse as a poster or thumbnail.",
      },
    ],
    faqs: [
      {
        question: "How is this different from the thumbnail downloader?",
        answer:
          "The thumbnail downloader looks up the cover image a platform publishes for a post link. This frame extractor works on a video file you already have and lets you choose any moment in it, so you can capture a product shot, a reaction or a clean background that never appears in the platform cover.",
      },
      {
        question: "Is the exported frame the exact frame I picked?",
        answer:
          "The browser seeks to the timestamp you enter and draws the decoded frame at that position. Exact frame accuracy depends on how the video was encoded: long-GOP files can land on the nearest decodable frame within a fraction of a second, while short clips with frequent keyframes land closer. Check the preview before saving.",
      },
      {
        question: "Why does my video fail to load?",
        answer:
          "The browser can only decode formats it supports and cannot read DRM-protected files. MP4 with H.264 video is the safest option across Chrome, Firefox and Safari; WebM works in Chrome and Firefox. A file that fails here will also fail to preview in most browsers without a codec pack.",
      },
      {
        question: "Does the frame keep the original resolution?",
        answer:
          "Yes. The canvas is sized to the video's native width and height, so a 1080×1920 export produces a 1080×1920 PNG and a 4K source produces a 4K frame. The page only scales the preview on screen.",
      },
      {
        question: "Is my video uploaded?",
        answer:
          "No. The video is loaded from a local object URL and drawn to a canvas in the page. Nothing is sent to a server, and no account is needed.",
      },
    ],
    updatedAt: "2026-12-22",
    related: [
      "audio-extractor",
      "video-thumbnail-downloader",
      "subtitle-timing-editor",
    ],
  },
];

export const CREATOR_TOOL_MAP: Readonly<Record<string, CreatorTool>> = Object.fromEntries(
  CREATOR_TOOLS.map((tool) => [tool.slug, tool]),
);

export function getCreatorTool(slug: string): CreatorTool | undefined {
  return CREATOR_TOOL_MAP[slug];
}
