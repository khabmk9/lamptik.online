/**
 * Below-the-fold SEO content for the three tool routes — and the ONLY place
 * the FAQ copy lives.
 *
 * Why one source: Google's structured-data policy requires every `FAQPage`
 * question and answer to be visible on the page. Rendering the accordion and
 * the JSON-LD from the same array makes that impossible to break.
 */

export type ToolId = "tiktok" | "instagram" | "facebook";

export interface ToolStep {
  title: string;
  body: string;
}

export interface ToolFaq {
  question: string;
  answer: string;
}

export interface ComparisonRow {
  label: string;
  ours: string;
  theirs: string;
}

export interface ToolLink {
  href: string;
  anchor: string;
  note: string;
}

export interface ToolSeo {
  eyebrow: string;
  heading: string;
  lede: string;
  /** One line of framing above the comparison table — unique per platform. */
  comparisonLede: string;
  steps: [ToolStep, ToolStep, ToolStep];
  faqs: ToolFaq[];
  comparison: ComparisonRow[];
  links: ToolLink[];
  /** Short noun used inside schema + table copy ("TikTok videos"). */
  noun: string;
  /** A public sample re-measured for this page, rendered as a dated callout. */
  example?: {
    label: string;
    url: string;
    date: string;
    observed: string;
  };
}

/**
 * No table row is reused between the three tool pages. Duplicate comparison
 * copy across sibling URLs is exactly the thin-content pattern Google
 * discounts, and each platform's real failure modes are different anyway —
 * so each table names its own machinery.
 */
const TIKTOK_ROWS: ComparisonRow[] = [
  {
    label: "play vs wmplay",
    ours: "TikTok publishes two URLs per video — `play` (clean master) and `wmplay` (stamped). We request `play` and never touch the other.",
    theirs: "They fetch the share-sheet `wmplay` copy, then call it watermark-free anyway",
  },
  {
    label: "Overlay removal",
    ours: "Nothing is removed because nothing is added: no logo, no @username, no drifting watermark",
    theirs: "A baked-in logo cropped or blurred out — which also cuts your subject",
  },
  {
    label: "Original sound",
    ours: "The MP3 comes from the video's own audio track (~128 kbps), extracted — not a video re-encode",
    theirs: "Download the MP4, then transcode it to audio: two lossy generations before you press play",
  },
  {
    label: "Best variant selection",
    ours: "The single H.264 file TikTok's play address serves — 576×1024 on the three posts measured 2026-11-13",
    theirs: "A hard 720p30 cap, or the first rendition the API happens to list",
  },
  {
    label: "vt / vm links",
    ours: "Short links are expanded server-side and the ID extracted in the same request",
    theirs: "“Invalid URL” until you open the app and copy a long link by hand",
  },
  {
    label: "Retention",
    ours: "Signed CDN URLs only — no saved links, no media copies, no download counters",
    theirs: "A growing table of every URL pasted in, and often the files themselves",
  },
];

export const TOOL_SEO: Record<ToolId, ToolSeo> = {
  tiktok: {
    eyebrow: "How it works",
    heading: "How to download a TikTok video without a watermark",
    lede: "Use a public post you have permission to save. You can check the available formats without installing an app.",
    comparisonLede:
      "A watermark added by the creator remains in the video. Check the available file and its sound before you use it in an edit.",
    noun: "TikTok videos",
    steps: [
      {
        title: "Copy the public video link",
        body: "In TikTok, tap Share, then Copy link. Paste it above. If a short link opens the app instead of the video, copy the full address from a browser.",
      },
      {
        title: "Choose video or sound",
        body: "Choose MP4 to keep the picture and sound together. If only MP4 appears, the post has no separate audio option available here.",
      },
      {
        title: "Find the saved file",
        body: "Open Downloads in your browser. On iPhone, open the MP4 in Files, tap Share and choose Save Video to add it to Photos.",
      },
    ],
    faqs: [
      {
        question: "How do I download a TikTok video without a watermark?",
        answer:
          "Copy the video link in TikTok, paste it into the field at the top of this page, and choose Download Video. LAMP TIK requests the original source stream from TikTok's CDN rather than the watermarked copy the share sheet saves, so the file arrives clean.",
      },
      {
        question: "Is this TikTok downloader really free?",
        answer:
          "Yes. No payment or account is required. Ads help fund the service. Temporary request limits can apply during busy periods.",
      },
      {
        question: "What video quality can I download?",
        answer:
          "You get the file TikTok's play address serves — 576×1024 on the three posts measured 2026-11-13 — whatever the upload's own size. The result panel shows the exact quality, codec and byte size before you download, so there are no surprises.",
      },
      {
        question: "Do vt.tiktok.com and vm.tiktok.com short links work?",
        answer:
          "Yes. Paste the short link exactly as TikTok's share sheet gives it. Our server follows the redirect chain, extracts the video ID, and resolves the stream. If a redirect is blocked, the short link goes to the extractor directly.",
      },
      {
        question: "Why is the download called “no watermark” if the video is the same file?",
        answer:
          "The tool looks for a playback file without a platform watermark. It cannot remove text or a logo that the creator embedded in the video.",
      },
      {
        question: "Can I download on iPhone, Android and PC without an app?",
        answer:
          "Yes. LAMP TIK runs in Safari, Chrome, Firefox and Edge. On iPhone the MP4 lands in Files; on Android it saves to Downloads or Gallery; on desktop it goes to your normal downloads folder. Nothing to install and no extension needed.",
      },
    ],
    comparison: TIKTOK_ROWS,
    links: [
      {
        href: "/youtube-downloader",
        anchor: "YouTube video downloader",
        note: "Check availability for public videos and Shorts. Support is limited.",
      },
      {
        href: "/tiktok-mp3-downloader",
        anchor: "TikTok MP3 downloader",
        note: "Save the post's original sound track when TikTok exposes it.",
      },
      {
        href: "/tiktok-video-download-iphone",
        anchor: "Save a TikTok on iPhone",
        note: "The Files → Photos steps, with no app or Shortcut.",
      },
      {
        href: "/vt-tiktok-com-downloader",
        anchor: "vt.tiktok.com short-link downloader",
        note: "How shared vt and vm links are expanded before download.",
      },
      {
        href: "/tiktok-photo-downloader",
        anchor: "TikTok photo and slideshow downloader",
        note: "Photo-mode posts save as individual images, not a video.",
      },
      {
        href: "/instagram-reels-downloader",
        anchor: "Instagram Reels downloader",
        note: "Save IG Reels and videos in original HD MP4.",
      },
      {
        href: "/facebook-video-downloader",
        anchor: "Facebook video downloader HD",
        note: "Save public Reels and Watch videos in the available quality.",
      },
      {
        href: "/guides/download-tiktok-video-without-watermark",
        anchor: "Download a TikTok video without a watermark",
        note: "The full walkthrough, start to finish.",
      },
      {
        href: "/guides/download-tiktok-audio-as-mp3",
        anchor: "Download TikTok audio as MP3",
        note: "Extract the original sound at ~128 kbps.",
      },
      {
        href: "/guides/why-tiktok-video-quality-drops-after-upload",
        anchor: "Why a TikTok video looks soft after upload",
        note: "The delivery ladder, export settings, and how to verify the damage.",
      },
      {
        href: "/guides/is-downloading-tiktok-videos-legal",
        anchor: "Is downloading videos legal, and is the tool safe?",
        note: "Copyright, enforcement, and browser vs APK.",
      },
    ],
  },

  instagram: {
    eyebrow: "How it works",
    heading: "How to save an Instagram Reel as MP4",
    lede: "Use a public video post. Private accounts and login-only Reels are unsupported.",
    comparisonLede:
      "Instagram serves one master file per Reel. The differences between downloaders are about whether they hand you that master intact — resolution, audio track, and whether the file plays offline at all.",
    noun: "Instagram Reels",
    example: {
      label: "One public Reel, measured end to end",
      url: "https://www.instagram.com/reel/DeTUk4sDSp-/",
      date: "2026-12-23",
      observed:
        "The resolver read this public Reel as a 718×1276 progressive MP4 with its audio track included. The result panel prints the exact dimensions, codec and byte size before you download; Instagram can serve different renditions to different posts, so a Reel uploaded smaller will show its own smaller size.",
    },
    steps: [
      {
        title: "Copy the Reel link",
        body: "Open the original public Reel or video post. Use Share and Copy link. A profile link alone does not identify a video.",
      },
      {
        title: "Check for audio",
        body: "Choose MP4 to keep the available soundtrack. If Instagram has muted the original Reel, downloading it cannot restore that sound.",
      },
      {
        title: "Save the Reel",
        body: "Check your browser downloads first. On Android, open Files and look in Downloads if the video has not appeared in Gallery.",
      },
    ],
    faqs: [
      {
        // Measured LOW-KD GAP: "instagram reels downloader without watermark
        // hd free" and "... online". Each answer states a limit, because the
        // pages already ranking promise HD for photo-only posts they cannot
        // return.
        question: "Is this Instagram Reels downloader free, HD and watermark-free?",
        answer:
          "All three, and none of them come from post-processing: Instagram serves Reels as a progressive MP4 with the audio already muxed in and no logo burned on, so the file here is that stream untouched. Three public reels measured on 2026-11-13 came back at 718×1276, 720×1280 and 576×1024 — a 720p-class rendition, not the 1080×1920 the player draws. There is no online queue and no credit system: the resolver runs server-side inside your request, and the panel prints the exact dimensions, codec and byte size before the button appears. Photo-only posts and carousels are the one thing it refuses, because there is no video stream to hand you.",
      },
      {
        question: "How do I download an Instagram Reel without a watermark?",
        answer:
          "Open the Reel, tap ••• → Copy link, then paste it into the field above and choose Download HD MP4. Instagram's own stream has no watermark, so the saved file is clean without any extra processing.",
      },
      {
        question: "Do I need to log in or connect my Instagram account?",
        answer:
          "No. LAMP TIK only reads public posts, so there is no login, no OAuth screen and no cookie from your account involved. Private accounts cannot be downloaded, by design — that protects other people's content.",
      },
      {
        // Distinct from the FAQ above on purpose: that one covers the label,
        // this one the container — the two questions editors actually ask.
        question: "Does the downloaded Reel keep its audio in the same file?",
        answer:
          "The resolver prefers a progressive MP4 with picture and sound multiplexed together, so a normal Reel plays in QuickTime, Windows Media Player and every NLE without a second download. Downloaders that read the DASH manifest instead often hand you a video-only track and leave the audio behind. If only a silent H.264 file is available, the result panel says so before you download; it does not promise audio that the source did not provide.",
      },
      {
        question: "What quality do Instagram Reels download in?",
        answer:
          "The MP4 Instagram serves to the resolver: three public Reels measured on 2026-11-13 came back at 718×1276, 720×1280 and 576×1024 — 9:16 vertical, H.264, audio included. Instagram's own player draws 1080×1920, but that is not the file it hands out, so this page does not label it Full HD.",
      },
      {
        question: "Do Instagram share links work, and what does a carousel do?",
        answer:
          "Shared Reel links such as instagram.com/share/reel/… are normalized to the public post before resolving, so the copy from the share sheet works like the address-bar link. A photo-only carousel has no video stream and is refused with an explanation; when a carousel contains a video post, that post's MP4 downloads normally. A private or deleted post still fails because there is no public media to read.",
      },
      {
        question: "Can I download IGTV videos, photo posts and carousels?",
        answer:
          "IGTV and /tv links download normally. Photo posts and carousels have no video stream, so the tool tells you that clearly instead of handing you a broken file. Video posts inside a carousel download as their MP4.",
      },
      {
        question: "Is downloading Instagram videos allowed?",
        answer:
          "For your own content, yes. For other people's, only with their permission — downloading does not grant you rights to republish, and Instagram's terms still apply. LAMP TIK is independent and not affiliated with Meta.",
      },
      {
        question: "Does it work on iPhone and Android?",
        answer:
          "Yes. On iPhone, Safari saves to Files (long-press the file to move it into Photos). On Android, it lands in Downloads or Gallery. No app, no shortcut, no extension — just the browser you already have.",
      },
      {
        question: "Where does an Instagram Reel download to on iPhone?",
        answer:
          "To Files → On My iPhone → Downloads. Safari cannot write into the camera roll on its own, so the second step is Open Files → long-press the MP4 → Share → Save Video. It then plays from Photos like any recorded clip, with the original audio.",
      },
      {
        question: "Why do other Reels downloaders ask me to log in?",
        answer:
          "Because they read Instagram through your session, or ask for your cookies to get past rate limits — which hands an unrelated site access to your account. This one requests the public post server-side, so a login is never needed and no session of yours exists to leak.",
      },
    ],
    comparison: [
      {
        label: "video_versions",
        ours: "We read Instagram's `video_versions` and take the progressive MP4 that already carries picture and sound in one file",
        theirs: "They pull from the DASH manifest and hand you a video-only stream — then quietly ship no audio at all",
      },
      {
        label: "DASH and HEVC",
        ours: "Only progressive H.264 MP4 is accepted; HEVC, AV1 and VP9 candidates are skipped. If only a silent H.264 file exists, the panel warns that no audio track was found",
        theirs: "A video-only DASH stream with no audio, or an HEVC file Safari refuses to open",
      },
      {
        label: "Audio sync",
        ours: "The original track keeps its native offset, so lip-sync survives on long Reels and slowed audio",
        theirs: "Audio joined after the fact — a few frames of drift by the last beat",
      },
      {
        label: "Reel quality",
        ours: "The best progressive MP4 Instagram exposes for that post, untouched — never upscaled, never re-compressed. The panel prints its real dimensions and byte size",
        theirs: "A screen recording of the player, or a small rendition labelled Full HD",
      },
      {
        label: "Login wall",
        ours: "Public posts resolve with no session, no cookie and no account link",
        theirs: "“Log in to continue”, or an extension that reads your logged-in feed",
      },
      {
        label: "Photo posts",
        ours: "Carousels and photo-only posts are detected up front and explained — never a fake .mp4",
        theirs: "A “download” that writes a 0-byte file no player will open",
      },
    ],
    links: [
      {
        href: "/youtube-downloader",
        anchor: "YouTube video downloader",
        note: "Check availability for public videos and Shorts. Support is limited.",
      },
      {
        href: "/",
        anchor: "TikTok video downloader without watermark",
        note: "Check a public TikTok link for MP4 or MP3.",
      },
      {
        href: "/facebook-video-downloader",
        anchor: "Facebook video downloader HD",
        note: "Reels, Watch uploads and fb.watch links.",
      },
      {
        href: "/instagram-reels-audio",
        anchor: "Instagram Reels audio: save the Reel with its sound",
        note: "Save the Reel's original AAC audio inside the MP4, then make an MP3 locally with VLC or ffmpeg.",
      },
      {
        href: "/ur/instagram-reels-downloader",
        anchor: "Instagram Reels downloader in Urdu",
        note: "The same Reels tool with Urdu instructions — same original HD file.",
      },
      {
        href: "/guides/why-tiktok-video-quality-drops-after-upload",
        anchor: "Why a saved Reel is already a re-encode",
        note: "What each hop costs, and how to repurpose without another one.",
      },
      {
        href: "/guides/download-tiktok-audio-as-mp3",
        anchor: "What a Reel's audio track actually contains",
        note: "M4A vs MP3, and the bitrate ceiling Instagram serves.",
      },
      {
        href: "/guides/is-downloading-tiktok-videos-legal",
        anchor: "Are browser downloaders safer than apps?",
        note: "Why nothing needs installing.",
      },
      {
        href: "/guides/is-downloading-tiktok-videos-legal",
        anchor: "Is downloading videos legal?",
        note: "Copyright, fair use and personal use, plainly.",
      },
      {
        // Search Console listed /twitter-video-downloader as "Discovered -
        // currently not indexed" with four inbound links in the whole site.
        // The two platform pages Google does crawl every other day are the
        // shortest path to it, so each one links it in prose.
        href: "/twitter-video-downloader",
        anchor: "Twitter / X video downloader",
        note: "Videos and GIFs from any x.com post, at the resolution X published.",
      },
    ],
  },

  facebook: {
    eyebrow: "How it works",
    heading: "How to download a Facebook video in HD",
    lede: "Start with a public video. Private groups and login-only posts are unsupported.",
    comparisonLede:
      "Facebook videos are where most downloaders quietly fail: redirect chains, size ceilings and silent quality downgrades. These are the differences you notice on the actual file.",
    noun: "Facebook videos",
    example: {
      label: "One public Facebook Reel, measured end to end",
      url: "https://www.facebook.com/reel/2166091230582141/",
      date: "2026-12-23",
      observed:
        "The resolver read this public Reel as a 720×1280 MP4. Facebook picks a rendition per request — the same URL can return a different size — so the result panel reports the width, height and byte size actually received instead of guessing from the label.",
    },
    steps: [
      {
        title: "Copy a public Facebook video link",
        body: "Use Share and Copy link on the video. If fb.watch fails, open the original Watch video in a browser and paste its full address.",
      },
      {
        title: "Select the available quality",
        body: "Choose HD for a larger picture or SD to use less data. If HD is missing, the public source may only offer SD.",
      },
      {
        title: "Check the download",
        body: "Open the browser downloads list. If a saved link has expired, paste the original Facebook post again to request a fresh file.",
      },
    ],
    faqs: [
      {
        // SERP-verified cluster: "iphone fb video downloader app", "best iphone
        // facebook video downloader", "... app iphone free". The existing iPhone
        // answer covers the Files→Photos mechanics; this one answers the app
        // question the App Store listings dodge.
        question: "Which iPhone Facebook video downloader app should I use — or do I need one?",
        answer:
          "You do not need one: Safari is the better tool for this on iPhone, and the \"free iPhone Facebook video downloader\" apps mostly wrap the same public request while asking for photo-library and network permissions. Paste the fb.watch or /videos/ link into Safari, tap Download HD MP4, and the file saves to Files → On My iPhone → Downloads. Long-press it there → Share → Save Video to move it into the camera roll. No watermark is added at any point, because Facebook's own stream carries none.",
      },
      {
        // Measured 2026-11-13: the same public reel came back 1080×1920 once and
        // 360×640 on the next read. The page's "up to" is that observation, not
        // a hedge — and the panel, not the label, is what tells you which file
        // you got.
        question: "What resolution is a Facebook download, and why does it change?",
        answer:
          "Facebook picks a rendition per request. Three public reels measured on 2026-11-13 came back up to 1080×1920, and one of them returned 360×640 on a second read of the same URL — the highest-bandwidth variant Facebook exposed in that moment was a smaller one. That is why this page says \"up to HD\" instead of naming one number, and why the result panel prints the exact width, height and byte size it received before you save. Nothing is upscaled to make the label look better.",
      },
      {
        question: "How do I download a Facebook video in HD?",
        answer:
          "Copy the video's link, paste it above and choose Download HD MP4. When Facebook exposes an HD variant we serve that; otherwise you get the highest-bitrate SD stream available, and the panel shows which one you are getting.",
      },
      {
        question: "Can I download long Facebook videos?",
        answer:
          "Public long videos can be large, but there is no guaranteed size limit. The proxy streams bytes with backpressure, and files above the hand-off threshold are redirected to the CDN after a media probe. If a file is too large or the source refuses, the result is an error, not a truncated file.",
      },
      {
        question: "Do fb.watch and share links work?",
        answer:
          "Yes. fb.watch/xxxxx and facebook.com/share/v/ links redirect several times; the server follows the chain to the canonical video URL before extracting the stream, so short links behave exactly like full ones.",
      },
      {
        question: "Why does a Facebook video sometimes fail?",
        answer:
          "Private, friends-only, group-restricted and region-locked videos have no public stream to fetch — that is a permission boundary, not a bug. Age-gated posts can also require a login cookie we deliberately never use. A public link can still return a temporary provider error; retry once with a fresh link, then paste the full video address if the issue repeats.",
      },
      {
        question: "Why did my Facebook video save without sound?",
        answer:
          "A public Facebook upload can be silent at the source, or the only rendition exposed can be video-only. The resolver rejects known video-only candidates and prefers a muxed H.264 + AAC file. When only a silent H.264 file is available, the result panel warns “Video only. No audio track was found” before you download, so you can decide instead of discovering it after saving. Downloading cannot add audio that Facebook did not publish; use an original post or source that carries sound if you need it.",
      },
      {
        question: "Is the downloaded file watermarked?",
        answer:
          "No. Facebook's own video files carry no watermark or logo overlay, and we never re-encode, so the MP4 you save is the file Facebook's player streams — original resolution, original audio.",
      },
      {
        question: "Do I need an account or an app to download Facebook videos?",
        answer:
          "Neither. LAMP TIK works in any modern browser on iPhone, Android, Windows and macOS with no login. Nothing is installed and no Facebook credentials are ever requested.",
      },
      {
        // Autocomplete, not a difficulty score: "iphone facebook video
        // downloader" (and its shortcut/app variants) is suggested in every
        // country we harvest, and the page answered nothing about iPhones.
        question: "Does the Facebook video downloader work on iPhone?",
        answer:
          "In Safari, choose an available MP4 and open the Downloads list. In Files, open the saved video, tap Share and choose Save Video if offered. Check free space and try a fresh link if a large transfer expires.",
      },
      {
        question: "What if the fb.watch link no longer opens?",
        answer:
          "fb.watch is a shortener, so the link points at the post rather than at the video itself, and a shortener can expire or stop resolving once the original post is deleted. Open the video in Facebook and share it again for a fresh link — a full /videos/ URL pasted from the address bar works too.",
      },
      {
        // Tier-1 map #11: «save facebook reel to camera roll iphone shortcut».
        // The shortcut in the query is an iOS Shortcuts recipe; the point of
        // the answer is that Safari needs no recipe at all.
        question: "How do I save a Facebook reel to my iPhone Camera Roll without a Shortcut?",
        answer:
          "Paste the reel's share link here and tap Download — Safari writes the MP4 into Files → On My iPhone → Downloads, and two taps in Files (long-press the file → Share → Save Video) put it in the Camera Roll. No Shortcuts app, no profile to install and no extension: iOS shortens a website's reach into Photos on purpose, which is why every downloader ends in the same Files step. If the reel is vertical, keep the file as it arrives — cropping it before saving only loses pixels.",
      },
      {
        // Tier-1 map #12: «download facebook video high bitrate original quality».
        question: "Does the download keep the bitrate Facebook served, or is it re-compressed?",
        answer:
          "It keeps it. The file is the rendition Meta's own CDN hands to its player — the resolver probes every candidate stream, keeps the highest muxed H.264 + AAC one, and the bytes are proxied to your browser without an encoder in the path. Nothing is re-compressed, so the bitrate you get is the bitrate Facebook published; if the uploader only ever sent a 360p source, that is the ceiling and no tool can lift it. The panel prints the resolution and bitrate of each rendition so an SD fallback is never labelled HD.",
      },
    ],
    comparison: [
      {
        label: "Candidate checking",
        ours: "Candidates from `progressive_url` and `playable_url` are checked for a muxed H.264 + AAC stream before one is offered",
        theirs: "One guessed rendition, and a spinner forever when the guess was wrong",
      },
      {
        label: "Silent VP9",
        ours: "VP9 candidates that ship without an audio track are rejected — you always get muxed H.264 + AAC",
        theirs: "A “successful” download that plays silently in QuickTime and not at all on older Androids",
      },
      {
        label: "Public Watch & Reels",
        ours: "Public Watch pages, page videos and Reels resolve; friends-only and group posts say so plainly",
        theirs: "“Enter your Facebook password to continue” — the shape of a credential phish",
      },
      {
        label: "Long uploads",
        ours: "The file streams through the proxy without being buffered in memory, and an expired CDN link can be re-resolved and retried",
        theirs: "“File too large”, or a connection that dies at 80% and restarts from zero",
      },
      {
        label: "fb.watch chains",
        ours: "fb.watch and /share/v/ redirects are followed server-side — one paste, canonical URL found for you",
        theirs: "You must dig the /videos/ permalink out of the page source first",
      },
      {
        label: "HD honesty",
        ours: "HD requested first, SD as fallback, and the panel tells you which one you actually received",
        theirs: "A 360p rendition quietly labelled “HD”, with the real bitrate hidden",
      },
    ],
    links: [
      {
        href: "/youtube-downloader",
        anchor: "YouTube video downloader",
        note: "Check availability for public videos and Shorts. Support is limited.",
      },
      {
        href: "/",
        anchor: "TikTok video downloader without watermark",
        note: "Check a public TikTok link for MP4 or MP3.",
      },
      {
        href: "/instagram-reels-downloader",
        anchor: "Instagram Reels downloader",
        note: "Original-quality Reels at the resolution Instagram published.",
      },
      {
        href: "/ur/facebook-video-downloader",
        anchor: "Facebook video downloader in Urdu",
        note: "This page in Urdu — same public-link resolver and the same measured quality rules.",
      },
      {
        href: "/guides/why-tiktok-video-quality-drops-after-upload",
        anchor: "Why a long Facebook upload arrives in SD",
        note: "The rendition ladder, and what a downloader can and cannot fix.",
      },
      {
        href: "/guides/download-tiktok-audio-as-mp3",
        anchor: "TikTok audio bitrate and sound quality",
        note: "What compression really costs you.",
      },
      {
        href: "/guides/download-tiktok-video-without-watermark",
        anchor: "What “without a watermark” actually means",
        note: "What compression really costs you.",
      },
      {
        href: "/guides/is-downloading-tiktok-videos-legal",
        anchor: "Browser downloaders vs APK apps",
        note: "The smallest attack surface, explained.",
      },
      {
        href: "/twitter-video-downloader",
        anchor: "Twitter / X video downloader",
        note: "The fifth surface — same browser, no login, original MP4.",
      },
      {
        href: "/download-facebook-live-video",
        anchor: "Download a Facebook Live replay after it ends",
        note: "A finished broadcast is an ordinary video object — full length, one MP4.",
      },
      {
        href: "/facebook-reels-downloader",
        anchor: "Facebook Reels downloader (9:16, own audio)",
        note: "Vertical reels and fb.watch links, saved as the original rendition.",
      },
    ],
  },
};
