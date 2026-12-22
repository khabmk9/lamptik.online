// Public, build-time operating modes. No polling or claims about live uptime.
const settings: Record<string, string | undefined> = {
  youtube: process.env.NEXT_PUBLIC_YOUTUBE_STATE,
  instagram: process.env.NEXT_PUBLIC_INSTAGRAM_STATE,
  facebook: process.env.NEXT_PUBLIC_FACEBOOK_STATE,
  tiktok: process.env.NEXT_PUBLIC_TIKTOK_STATE,
};

// Operating defaults (2026-12-22):
// TikTok and Facebook have verified complete transfers on prior staging and
// locally. Instagram transferred 4.50 MB locally but previously failed on
// DigitalOcean staging (two 104-byte error responses); re-verify on staging
// before claiming live host availability. YouTube remains in degraded mode for
// public Creative Commons videos with a matching authorized archive copy.
const DEFAULT_STATES: Record<string, string> = {
  youtube: "degraded",
};

export function providerState(name: string) {
  const mode = settings[name];
  if (mode === "available" || mode === "degraded" || mode === "maintenance" || mode === "unavailable") return mode;
  return DEFAULT_STATES[name] ?? "available";
}

export function paused(name: string) {
  const state = providerState(name);
  return state === "maintenance" || state === "unavailable";
}

export function notice(name: string) {
  const label = ({ youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook" } as Record<string,string>)[name] ?? "This provider";
  switch (providerState(name)) {
    case "maintenance": return label + " downloads are paused for maintenance.";
    case "unavailable": return label + " downloads are temporarily unavailable. Please try again later.";
    case "degraded": return name === "youtube"
      ? "YouTube: public Creative Commons videos with a matching archive copy can be downloaded. Most other videos are unavailable on this server right now."
      : label + " downloads may be slow or fail.";
    default: return "";
  }
}

export function pauseResponse(name: string, attachment = false) {
  const headers = { "Cache-Control": "no-store", "X-LampTik-Provider-State": providerState(name) };
  return attachment ? new Response(null, {status: 503, headers}) :
    Response.json({ok: false, error: {code: "PROVIDER_PAUSED", message: notice(name)}}, {status: 503, headers});
}

export function modeLabel(name: string) {
  switch (providerState(name)) {
    case "maintenance": return "Maintenance";
    case "unavailable": return "Paused";
    case "degraded": return "Limited";
    default: return "";
  }
}
