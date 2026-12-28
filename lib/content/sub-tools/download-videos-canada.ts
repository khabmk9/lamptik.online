import type { SubTool } from "@/lib/content/sub-tool-types";

/**
 * Country intent, Canadian edition.
 *
 * Mounts the Facebook downloader: Canada is one of the markets where the
 * long-form Watch upload and the page-posted clip still dominate the download
 * question, and the failure people hit there — a page URL instead of a post
 * permalink, or a login-walled group — is specific enough to answer directly.
 *
 * Legally this is the one country in the cluster with a genuine user-generated
 * content exception (s.29.21), so the note names it rather than recycling the
 * fair-dealing paragraph from the UK page.
 */
export const entry: SubTool = {
  slug: "download-videos-canada",
  platform: "facebook",
  title: "Facebook Videos in Canada | Compare HD and SD File Sizes",
  socialTitle: "Facebook Videos in Canada | Compare HD and SD File Sizes",
  description: "Compare Facebook Reel sizes before saving an MP4 in Canada. Our test used 3.21 MB for HD and 1.00 MB for SD, with audio in both files.",
  keywords: [
    "download facebook video canada",
    "facebook video downloader canada hd",
    "download videos in canada",
    "save facebook video without app canada",
    "tiktok downloader canada",
    "instagram reels downloader canada",
    "youtube downloader canada free",
  ],
  eyebrow: "Canada · Facebook first, all four platforms",
  h1Lead: "Downloading videos",
  h1Accent: "in Canada.",
  lede: "Saving on mobile data? In our test, the same Facebook Reel used 3.21 MB in HD and 1.00 MB in SD. Both files included audio. Check the sizes on your own link before deciding which version to keep.",
  chips: ["Canadian English", "Compare available sizes", "No app"],
  facts: [
    ["Copyright basis", "Copyright Act · s.29"],
    ["Mashups", "s.29.21, non-commercial"],
    ["Video quality", "Depends on post"],
    ["Price", "Free"],
  ],
  steps: [
    {
      title: "Get a post permalink, not a page address",
      body:
        "A Facebook share card (fb.watch/xxxx) works as-is; the server follows the redirect chain and pulls the video ID out of it, so you never have to expand the short link by hand. A page or group address does not work, because a homepage has no video attached to it — you need the post itself: /videos/<id>, /reel/<id> or the permalink from the post's timestamp menu. The page detects the difference and names it instead of failing silently.",
    },
    {
      title: "Compare sizes and check sound",
      body:
        "In our example, choosing SD saved 2.21 MB on one Reel. If you need to read small captions, try HD when available. Play the finished file with the volume up before using it in an edit.",
    },
  ],
  notes: [
    {
      title: "Canada has a real user-generated content exception",
      body:
        "Section 29 of the Copyright Act is fair dealing for research, private study, education, parody or satire. Section 29.21 goes further and covers non-commercial user-generated content — the mashup or remix case — provided the copy is not itself infringing, the use is non-commercial, and the source is credited where reasonable. Section 41.27 is the anti-circumvention provision, so breaking a DRM layer is a separate wrong from copying. A description of the framework, not legal advice.",
    },
    {
      title: "The Facebook shapes that cannot be opened",
      body:
        "Private groups, friends-only posts and Marketplace listings sit behind a session, so there is no public stream for the resolver to ask for — the page says that rather than presenting a download button that will fail. Facebook also drops the video when a page removes a post or a rights holder files a claim, and the old permalink then returns the page instead of the file.",
    },
    {
      title: "French, if that is the language of the question",
      body:
        "The site's French landing covers the same resolver in French, for readers in Quebec and elsewhere. It is a translated landing page rather than a translated copy of this one: the mechanics are identical, the explanation is in French, and no page here assumes which province you are in.",
    },
  ],
  faqs: [
    {
      question: "How do I download a Facebook video in Canada?",
      answer:
        "Copy a public Facebook link you have permission to save, paste it above and choose HD if listed. Check the saved file for sound. If only SD appears, renaming it will not improve the resolution.",
    },
    {
      question: "Why does a page or group link fail?",
      answer:
        "Because a page address points at a feed, not a video. The resolver needs a post permalink such as /videos/<id> or /reel/<id>. Private groups and friends-only posts fail for a different reason — they require a login to read at all — and this site does not accept logins, so those are refused rather than attempted.",
    },
    {
      question: "Is downloading a video legal in Canada?",
      answer:
        "The Copyright Act has fair dealing under s.29 and, unusually, a non-commercial user-generated content exception under s.29.21 that covers mashups and remixes when the source is credited and the use is not commercial. Republishing a full clip unchanged is not that exception. Breaking DRM is separately prohibited by s.41.27. Not legal advice for a particular use.",
    },
    {
      question: "Why is the file so large?",
      answer:
        "Longer videos and higher bitrates can increase file size. Compare any listed HD and SD options before saving over mobile data.",
    },
    {
      question: "Can I get the audio only?",
      answer:
        "Look for a separate audio option. If one is available, save the track and check Downloads in Files on iPhone.",
    },
  ],
  appName: "LAMP TIK - Video Downloader for Canada",
  features: [
    "Facebook HD Watch videos, page posts and Reels",
    "fb.watch and /share/ links unwrapped server-side",
    "Sound checks for saved files",
    "Instagram, TikTok and YouTube from the same page",
    "Audio options when available",
    "Free, no account, no app",
  ],
  updatedAt: "2026-12-28",
  related: ["facebook-reels-downloader", "download-facebook-live-video"],
  relatedHeading: "Choose a task",
  guides: [
    { slug: "download-tiktok-video-without-watermark" },
    { slug: "is-downloading-tiktok-videos-legal", anchor: "The legal question, in plain terms" },
    { slug: "why-tiktok-video-quality-drops-after-upload" },
  ],
};
