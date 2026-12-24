import { consentSignals, gtagCommand } from "@/lib/gtag";

const CONSENT_KEY = "lamptik-consent-v2";

/**
 * Fired on window whenever the visitor changes their decision. Ad loaders
 * listen for it so a third-party script is only ever injected *after* an
 * explicit accept — never on the initial render.
 */
export const CONSENT_EVENT = "lamptik:consent";

/**
 * Google Consent Mode v2 defaults. Runs before any Google script so ad
 * requests start in a compliant "denied" state; the on-page consent bar
 * upgrades the state to "granted" when the visitor accepts.
 *
 * Note (documented in the privacy policy): for EEA/UK personalized ads,
 * Google additionally requires a Google-certified CMP (e.g. Funding
 * Choices). This implementation keeps all visitors in the safe default and
 * never grants without an explicit action.
 */
export function ConsentModeScript() {
  const code = [
    "try{if(localStorage.getItem('lamptik-ad-choice-v2')==='granted'){document.documentElement.dataset.displayAds='on';document.documentElement.style.setProperty('--lamptik-header-pad','168px')}}catch(e){}",
    "window.dataLayer=window.dataLayer||[];",
    "function gtag(){dataLayer.push(arguments);}",
    "gtag('consent','default',{",
    "ad_storage:'denied',ad_user_data:'denied',",
    "ad_personalization:'denied',analytics_storage:'denied'",
    "});",
    "window.__lamptikConsentKey=" + JSON.stringify(CONSENT_KEY) + ";",
    // Returning visitor who already accepted: re-grant BEFORE the Google tag
    // loads, otherwise every later page view would start denied again.
    "try{if(localStorage.getItem(" + JSON.stringify(CONSENT_KEY) + ")==='granted'){",
    "gtag('consent','update',{",
    "ad_storage:'denied',ad_user_data:'denied',",
    "ad_personalization:'denied',analytics_storage:'granted'",
    "});}}catch(e){}",
  ].join("");

  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}

export type ConsentDecision = "granted" | "denied";

export function readConsent(): ConsentDecision | null {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

export const AD_KEY = "lamptik-ad-choice-v2";

export function allowAds(): boolean {
  try { return localStorage.getItem(AD_KEY) === "granted"; }
  catch { return false; }
}

export function writeConsent(decision: ConsentDecision, ads: ConsentDecision): void {
  try {
    localStorage.setItem(AD_KEY, ads);
    localStorage.setItem(CONSENT_KEY, decision);
    if (decision === "denied") localStorage.removeItem("lamptik-visit-day");
  } catch {
    // Storage blocked: decision applies to this page view only.
  }
  const adsAllowed = allowAds();
  document.documentElement.dataset.displayAds = adsAllowed ? "on" : "off";
  // Hold the pre-painted Social Bar reservation immediately on acceptance
  // (inside the click gesture, so the header move is input-excluded in CLS)
  // instead of jumping once the network strip arrives. The header still
  // refines the value to the measured strip height or releases it when a strip
  // is dismissed, and the pre-paint script uses the same 168px default.
  try {
    if (adsAllowed) document.documentElement.style.setProperty("--lamptik-header-pad", "168px");
    else document.documentElement.style.removeProperty("--lamptik-header-pad");
  } catch {
    // CSS variable blocked: the header measurement still runs.
  }
  pushConsent(decision);
  try {
    window.dispatchEvent(new CustomEvent<ConsentDecision>(CONSENT_EVENT, { detail: decision }));
  } catch {
    // CustomEvent unavailable: listeners simply keep their initial state.
  }
}

/**
 * Push one Consent Mode v2 update. Positional args, because that is the only
 * shape gtag.js reads: `gtag('consent','update',{…})`.
 */
export function pushConsent(decision: ConsentDecision): void {
  gtagCommand("consent", "update", { ...consentSignals(false), analytics_storage: decision });
}
