import { notice, providerState } from "@/lib/provider-status";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LocalizedLanding } from "@/components/seo/localized-landing";
import {
  getPlatformLanding,
  LOCALIZED_PLATFORM_SLUGS,
  PLATFORM_LOCALES,
  platformLanguageAlternates,
} from "@/lib/i18n/platform-landings";
import { siteUrl } from "@/lib/site";

/**
 * Platform landings per language: `/es/instagram-reels-downloader`,
 * `/ar/youtube-downloader`, `/de/facebook-video-downloader` and the rest —
 * three networks across every locale that carries them.
 *
 * The locale roots stay TikTok pages. A query that names one network deserves
 * a page about that network, in the language it was searched in — which is the
 * whole point of a second segment here rather than another paragraph on the
 * root landing.
 *
 * `dynamicParams = false` matters as much as it does one level up: without it,
 * `/de/instagram-reels-downloader` would render a German page that does not
 * exist in content, and `/es/nonsense` would return a soft 404 instead of a
 * real one.
 */
// Unknown tool slugs fall through to notFound() below. dynamicParams=false
// made Next log NoFallbackError for every crawler probe of a bad path.

export function generateStaticParams() {
  return PLATFORM_LOCALES.flatMap((lang) =>
    Object.values(LOCALIZED_PLATFORM_SLUGS).map((tool) => ({ lang, tool })),
  );
}

// Use the language of each hreflang page and avoid promising unrestricted
// downloads while the provider is degraded. The visible notice is unchanged.
const limitedYouTubeDescriptions: Record<string, string> = {
  ar: "تحقّق من توفر فيديوهات YouTube المرخصة بموجب Creative Commons والتي لها نسخة أرشيفية مطابقة. معظم الفيديوهات الأخرى غير متاحة.",
  es: "Comprueba vídeos de YouTube con licencia Creative Commons y una copia de archivo coincidente. La mayoría de los demás no están disponibles.",
  de: "Prüfe YouTube-Videos mit Creative-Commons-Lizenz und passender Archivkopie. Die meisten anderen Videos sind nicht verfügbar.",
  pt: "Verifique vídeos do YouTube com licença Creative Commons e cópia de arquivo correspondente. A maioria dos outros vídeos não está disponível.",
  id: "Periksa video YouTube berlisensi Creative Commons dengan salinan arsip yang cocok. Sebagian besar video lain tidak tersedia.",
  hi: "Creative Commons लाइसेंस और मेल खाती आर्काइव कॉपी वाले YouTube वीडियो की उपलब्धता जाँचें। अधिकांश अन्य वीडियो उपलब्ध नहीं हैं।",
  vi: "Kiểm tra video YouTube có giấy phép Creative Commons và bản lưu trữ phù hợp. Hầu hết video khác không có sẵn.",
  th: "ตรวจสอบวิดีโอ YouTube ที่มีสัญญาอนุญาต Creative Commons และสำเนาในคลังที่ตรงกัน วิดีโออื่นส่วนใหญ่ไม่พร้อมใช้งาน",
  tl: "Tingnan ang mga video sa YouTube na may lisensyang Creative Commons at katugmang kopya sa archive. Karamihan sa ibang video ay hindi available.",
  tr: "Creative Commons lisanslı ve eşleşen arşiv kopyası bulunan YouTube videolarını kontrol edin. Diğer videoların çoğu kullanılamaz.",
  fr: "Vérifiez les vidéos YouTube sous licence Creative Commons avec une copie d’archive correspondante. La plupart des autres sont indisponibles.",
  ur: "Creative Commons لائسنس اور مماثل آرکائیو کاپی والی YouTube ویڈیوز کی دستیابی دیکھیں۔ زیادہ تر دوسری ویڈیوز دستیاب نہیں ہیں۔",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; tool: string }>;
}): Promise<Metadata> {
  const { lang, tool } = await params;
  const entry = getPlatformLanding(lang, tool);
  if (!entry) return {};

  const { copy, platform } = entry;
  const path = `/${lang}/${tool}`;
  const message = notice(platform);
  const description = platform === "youtube" && providerState(platform) === "degraded"
    ? limitedYouTubeDescriptions[lang] ?? (message || copy.description)
    : message ? message + " " + copy.title : copy.description;


  return {
    title: { absolute: copy.title },
    description,
    keywords: copy.keywords,
    // Only the languages that really have this page, so hreflang never points
    // a crawler at a locale root that covers a different platform.
    alternates: {
      canonical: path,
      languages: platformLanguageAlternates(platform),
    },
    openGraph: {
      type: "website",
      url: `${siteUrl}${path}`,
      siteName: "LAMP TIK",
      title: copy.title,
      description,
      locale: copy.htmlLang,
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: copy.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: copy.title,
      description,
      images: ["/opengraph-image"],
    },
    other: { "content-language": copy.htmlLang },
  };
}

export default async function LocalizedPlatformPage({
  params,
}: {
  params: Promise<{ lang: string; tool: string }>;
}) {
  const { lang, tool } = await params;
  const entry = getPlatformLanding(lang, tool);
  if (!entry) notFound();

  return (
    <LocalizedLanding
      copy={entry.copy}
      platform={entry.platform}
      path={`/${lang}/${tool}`}
    />
  );
}
