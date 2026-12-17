import { ADSTERRA_SOCIAL_BAR } from "@/lib/monetization";

/** Rendered once after the visitor enables third-party ads. */
export function SocialBarAd() {
  if (!ADSTERRA_SOCIAL_BAR.src) return null;

  return (
    <script
      src={ADSTERRA_SOCIAL_BAR.src}
      data-cfasync="false"
      async
    />
  );
}
