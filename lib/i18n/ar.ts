import type { LandingCopy } from "@/lib/i18n/types";

/**
 * Arabic landing page — Saudi Arabia, the UAE and the wider Gulf.
 *
 * Written as native Modern Standard Arabic for the query cluster
 * «تنزيل فيديو تيك توك بدون علامة مائية» rather than translated word for
 * word, and kept free of dialect so it reads correctly in Riyadh and Dubai
 * alike. Brand names stay in Latin script, which is how Gulf users type them.
 */
export const ar: LandingCopy = {
  code: "ar",
  htmlLang: "ar",
  dir: "rtl",
  title: "تحميل فيديوهات تيك توك بصيغة MP4 | LampTik",
  description:
    "الصق رابط فيديو عام من تيك توك لعرض صيغ التنزيل المتاحة. اختر الصيغة المناسبة واحفظ الفيديو من المتصفح دون تثبيت تطبيق.",
  keywords: [
    "تنزيل فيديو تيك توك بدون علامة مائية",
    "تحميل ريلز انستقرام",
    "تحميل فيديو فيسبوك",
    "تنزيل فيديوهات يوتيوب",
    "تحويل فيديو تيك توك الى mp3",
    "تنزيل فيديو تيك توك بجودة عالية",
  ],
  eyebrow: "مجاني · بدون تطبيق · بدون علامة مائية",
  // Platform-named on purpose. "نزّل أي فيديو" matched an Instagram query
  // closely enough that Google served this TikTok landing for it at position 2
  // while /ar/instagram-reels-downloader — the page written for that query —
  // collected no impressions at all. The dedicated page only gets the query
  // once this one stops claiming every platform.
  h1Lead: "نزّل فيديوهات TikTok",
  h1Accent: "بصيغة MP4.",
  lede: "الصق الرابط واحصل على الملف الأصلي في ثوانٍ — بدون علامة مائية، وبدون حساب، ومن متصفح جوالك على Android أو iPhone.",
  chips: ["MP4", "بدون علامة مائية", "صوت MP3"],
  tool: {
    heading: "أداة التنزيل",
    note: "الصق رابط TikTok أو Instagram أو Facebook أو YouTube في الأعلى.",
  },
  facts: [
    ["السعر", "مجاني بالكامل"],
    ["الحساب", "غير مطلوب"],
    ["الجودة", "MP4"],
    ["المنصات", "TikTok وInstagram وFacebook"],
  ],
  stepsHeading: "كيف تنزّل الفيديو في ثلاث خطوات",
  steps: [
    {
      title: "انسخ رابط الفيديو",
      body: "من تطبيق TikTok أو Instagram أو Facebook أو YouTube اضغط «مشاركة» ثم «نسخ الرابط»، أو انسخ العنوان من شريط المتصفح. روابط المشاركة القصيرة مثل vt.tiktok.com وfb.watch تعمل أيضًا.",
    },
    {
      title: "الصق الرابط في الأداة",
      body: "يتعرّف الموقع على المنصة تلقائيًا ويطلب نسخة المصدر الأصلية من خوادمها — لا نسخة المشاركة التي يضيف إليها التطبيق الشعار — ثم يتحقق من أن الملف فيديو حقيقي قبل أن يعرض لك أزرار التنزيل.",
    },
    {
      title: "اختر الجودة واحفظ الملف",
      body: "اضغط «تنزيل MP4» أو «SD MP4» أو «MP3»، وسيُحفظ الملف باسمه الأصلي في مجلد التنزيلات على جهازك، لتبقى مكتبتك منظّمة وقابلة للبحث.",
    },
  ],
  faqHeading: "أسئلة شائعة",
  faqs: [
    {
      question: "هل التنزيل مجاني فعلًا؟",
      answer:
        "نعم، كل التنزيلات مجانية وغير محدودة — MP4 وMP3 — بلا اشتراك وبلا بطاقة بنكية وبلا حد أقصى للعدد. الموقع يعتمد على الإعلانات بدلًا من الاشتراكات.",
    },
    {
      question: "هل أحتاج إلى تثبيت تطبيق؟",
      answer:
        "لا. الأداة تعمل داخل المتصفح على Android وiPhone والكمبيوتر مباشرة — لا يوجد تطبيق لتثبيته ولا حساب لإنشائه.",
    },
    {
      question: "كيف يصل الفيديو بدون علامة مائية؟",
      answer:
        "نطلب نسخة المصدر النظيفة من خوادم المنصة بدل النسخة التي يطبع عليها التطبيق الشعار، لذلك لا نضطر إلى قصّ الصورة أو تمويهها، ويصل الفيديو بجودته الكاملة.",
    },
    {
      question: "هل تُحفظ روابطي أو فيديوهاتي على موقعكم؟",
      answer:
        "لا. لا نحتفظ بالملفات ولا بسجل الروابط: التنزيل يجري من خوادم المنصة إلى جهازك، والنسخة المحفوظة تبقى في مساحة التخزين في هاتفك فقط.",
    },
  ],
  cta: {
    heading: "ابدأ التنزيل الآن",
    body: "الصق أول رابط واحصل على نسخة نظيفة بجودة عالية — بلا تسجيل وبلا انتظار.",
    button: "العودة إلى الأداة",
  },
  otherToolsHeading: "أدوات أخرى باللغة الإنجليزية",
  footerNote: "هذه الصفحة بالعربية، بينما تعمل أدوات المنصات باللغة الإنجليزية.",
};
