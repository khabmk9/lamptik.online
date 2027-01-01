import type { LandingCopy } from "@/lib/i18n/types";

/**
 * Spanish landing page (`/es`).
 *
 * Written in Spain-neutral Spanish so it reads naturally in Madrid, Mexico
 * and Miami alike: "descargar" (not "bajar"), "vídeo" alongside "video" where
 * the search demand uses it, and no regionalisms that would look foreign to
 * either audience.
 */
export const es: LandingCopy = {
  code: "es",
  htmlLang: "es",
  dir: "ltr",
  title: "Descargar videos de TikTok sin marca de agua | LampTik",
  description:
    "Pega un enlace público de TikTok y guarda el video en MP4 sin instalar apps. Aprende a encontrar el archivo en iPhone o Android y a guardar fotos del carrusel.",
  keywords: [
    "descargar videos de tiktok sin marca de agua",
    "tiktok sin marca",
    "descargar tiktok sin marca de agua hd",
    "descargar tiktok sin marca de agua telegram",
    "descargar reels de instagram",
    "descargar videos de facebook",
    "youtube a mp3",
    "descargar video tiktok hd",
    "bajar videos de tiktok online gratis",
    "descargar videos de tiktok online gratis",
    "descargar tiktok sin marca de agua mp4",
  ],
  eyebrow: "Gratis · Sin marca de agua · Sin instalar nada",
  h1Lead: "Descarga videos de TikTok",
  h1Accent: "sin marca de agua, en MP4.",
  lede:
    "Pega el enlace de una publicación pública que tengas permiso de guardar. Los formatos disponibles dependen de la publicación.",
  chips: ["TikTok, Reels, Facebook y YouTube", "MP4 y MP3", "Sin cuenta ni app"],
  tool: {
    heading: "Pega el enlace y descarga",
    note:
      "El botón de descarga aparece en cuanto el servidor verifica el archivo original. Nada se guarda en nuestros servidores.",
  },
  facts: [
    ["Precio", "Gratis"],
    ["Cuenta", "No hace falta"],
    ["Calidad", "MP4"],
    ["Formatos", "MP4 y MP3"],
  ],
  stepsHeading: "Cómo descargar un video en tres pasos",
  steps: [
    {
      title: "Copia el enlace del video",
      body:
        "En TikTok toca Compartir → Copiar enlace. En Instagram, Facebook o YouTube usa el mismo menú Compartir. Los enlaces cortos como vt.tiktok.com o youtu.be también funcionan. Si el video te llegó por WhatsApp o Telegram, el enlace ya está dentro del mensaje: cópialo desde ahí.",
    },
    {
      title: "Pégalo en el cuadro de arriba",
      body:
        "El cuadro lee el enlace del portapapeles con un solo toque. La plataforma se detecta sola, así que no tienes que elegir nada antes de pegar.",
    },
    {
      title: "Elige el formato y guarda el archivo",
      body:
        "Elige MP4 para guardar el video. Si aparece MP3 y solo necesitas el sonido, elige esa opción. Abre el archivo en Descargas para comprobar el resultado.",
    },
  ],
  faqHeading: "Preguntas frecuentes",
  faqs: [
    {
      question: "¿Cómo descargo un video de TikTok sin marca de agua?",
      answer:
        "En TikTok, toca Compartir → Copiar enlace. Pega el enlace arriba y elige MP4. Si está disponible la versión sin la marca que añade TikTok al compartir, podrás guardarla. Los logotipos que el creador incluyó en el video se conservan.",
    },
    {
      question: "¿Puedo descargar un TikTok que me llegó por Telegram o WhatsApp?",
      answer:
        "Si recibiste un enlace de TikTok, cópialo desde el chat y pégalo arriba. Si solo ves un video adjunto, abre el menú del mensaje para guardarlo en el teléfono. Para usar LampTik necesitas el enlace de la publicación original.",
    },
    {
      question: "¿Cómo compruebo si el TikTok sin marca de agua está en HD?",
      answer:
        "Abre los detalles del MP4 en tu teléfono y busca la resolución. En un video vertical, 720 × 1280 corresponde a HD y 1080 × 1920 a Full HD. Si ves 576 × 1024, el archivo tiene menos resolución. Quitar una marca de agua no añade detalle. LampTik guarda la versión disponible sin ampliarla.",
    },
    {
      question: "¿Se guardan mis enlaces o mis videos?",
      answer:
        "No. El enlace se procesa en memoria para resolver el archivo y se descarta; no creamos historial, no guardamos copias del video y no necesitamos ninguna cuenta. La descarga va del CDN directamente a tu dispositivo.",
    },
    {
      question: "¿Dónde encuentro el video descargado en iPhone o Android?",
      answer:
        "En iPhone, abre Archivos → Explorar → Descargas. Si no lo ves, revisa iCloud Drive y En mi iPhone. Abre el MP4 y toca Compartir → Guardar video para pasarlo a Fotos. En Android, abre Chrome → ⋮ → Descargas y toca el archivo.",
    },
    {
      question: "¿Cómo puedo descargar imágenes de TikTok si la publicación tiene música?",
      answer:
        "Si puedes deslizar el dedo para cambiar de foto, es un carrusel. Copia el enlace de la publicación, ábrelo en TikTok Photo Downloader y elige la imagen que quieres guardar. La música se reproduce en TikTok y no forma parte de la foto descargada.",
    },
    {
      question: "¿Cómo descargo el audio de un Reel de Instagram en MP3?",
      answer:
        "Instagram no publica el audio como archivo suelto: el sonido va dentro del MP4 del Reel. Copia el enlace, guarda el MP4 con el descargador de Reels y comprueba que se oye. Si necesitas MP3, convierte el archivo con VLC en tu computadora. Para obtener WAV, abre el MP4 en Audio Extractor. Si el archivo no contiene una pista de audio, convertirlo no recuperará la música.",
    },
    {
      question: "¿Tengo que instalar una app o registrarme?",
      answer:
        "No necesitas instalar una app ni crear una cuenta para descargar desde el navegador.",
    },
  ],
  cta: {
    heading: "Guarda tu próximo video en MP4.",
    body:
      "Sin cuenta, sin app y sin almacenamiento: solo el archivo original, en tu dispositivo.",
    button: "Abrir el descargador",
  },
  otherToolsHeading: "Más herramientas por plataforma",
  footerNote:
    "Esta página está en español. Las herramientas de creador están solo en inglés y funcionan igual en cualquier país.",
};
