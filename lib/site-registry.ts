import { GUIDE_LIST } from "@/lib/content/guides";
import { TOOL_GROUP_SLUG_COUNT } from "@/lib/content/tool-groups";
import {
  LOCALIZED_PLATFORMS,
  PLATFORM_LOCALES,
} from "@/lib/i18n/platform-landings";
import { LOCALE_CODES } from "@/lib/i18n/types";
import { PLATFORM_LIST } from "@/lib/platforms";

/**
 * One place for every countable site fact. Pages render these numbers instead
 * of hand-typing them, so platform, language, localized-page, tool and guide
 * counts cannot drift apart again.
 */
export const SITE_COUNTS = {
  /** Shared multi-platform downloaders: TikTok, Instagram, Facebook, YouTube. */
  platforms: PLATFORM_LIST.length,
  /** X / Twitter has its own resolver and is counted as an extra surface. */
  downloaderSurfaces: PLATFORM_LIST.length + 1,
  /** Locale roots (`/es`, `/de`, …), each a localized TikTok landing. */
  languageRoots: LOCALE_CODES.length,
  /** Languages that carry the three localized platform pages. */
  localizedPlatformLocales: PLATFORM_LOCALES.length,
  /** Localized Instagram + Facebook + YouTube pages. */
  localizedPlatformPages: PLATFORM_LOCALES.length * LOCALIZED_PLATFORMS.length,
  /** Grouped sub-tools on `/tools`. */
  tools: TOOL_GROUP_SLUG_COUNT,
  /** Long-form guides under `/guides`. */
  guides: GUIDE_LIST.length,
} as const;
