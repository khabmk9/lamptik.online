// Public, build-time operating modes. No polling or claims about live uptime.
const settings: Record<string, string | undefined> = {
  youtube: process.env.NEXT_PUBLIC_YOUTUBE_STATE,
  instagram: process.env.NEXT_PUBLIC_INSTAGRAM_STATE,
  facebook: process.env.NEXT_PUBLIC_FACEBOOK_STATE,
  tiktok: process.env.NEXT_PUBLIC_TIKTOK_STATE,
};

// Option B default: YouTube is gated by the datacenter-IP bot check and
// Instagram failed DigitalOcean staging twice, so both stay unavailable
// unless a build explicitly opts them in after a verified repair. TikTok and
// Facebook remain available. The notice is rendered before the URL field.
const DEFAULT_UNAVAILABLE = new Set(["youtube", "instagram"]);

export function providerState(name: string) {
  const mode = settings[name];
  if (mode === "available" || mode === "degraded" || mode === "maintenance" || mode === "unavailable") return mode;
  return (mode || DEFAULT_UNAVAILABLE.has(name)) ? "unavailable" : "available";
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
    case "degraded": return label + " downloads may be slow or fail.";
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
