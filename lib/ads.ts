/**
 * Static advertising configuration.
 *
 * Ad delivery is the Adsterra banner and Smartlink in `lib/monetization.ts`;
 * the push stack is unregistered, so there is nothing to configure here.
 * This module only holds the site-verification token the crawler files need.
 *
 * Ezoic's ads.txt manager and the route that proxied it are gone
 * (2026-12-03): the manager answered `404` for this domain, so the route
 * could only ever publish a missing seller declaration.
 *
 * Every read is a static `process.env.NEXT_PUBLIC_*` member expression so
 * Next.js can inline it at build time.
 */

export const googleSiteVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || null;

export const adsContactEmail =
  process.env.NEXT_PUBLIC_ADS_CONTACT_EMAIL?.trim() || null;
