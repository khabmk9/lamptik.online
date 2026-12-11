import type { LandingCopy } from "@/lib/i18n/types";

/**
 * Brazilian Portuguese landing page (`/pt`).
 *
 * Written in pt-BR — the variant that carries the volume in Brazil and reads
 * naturally in Portugal too. "Vídeo" (not "video"), "celular" for phone, and
 * "marca d'água" as the search demand spells it.
 */
export const pt: LandingCopy = {
  code: "pt",
  htmlLang: "pt-BR",
  dir: "ltr",
  title: "Baixar vídeo do TikTok sem marca d'água — MP4",
  description:
    "Cole o link de um vídeo público do TikTok, de um Reel do Instagram ou de um vídeo do Facebook para ver os formatos disponíveis. Grátis, sem instalar app.",
  keywords: [
    "baixar vídeo do tiktok sem marca d'água",
    "baixar reels do instagram",
    "baixar vídeo do facebook",
    "youtube para mp3",
    "baixar vídeo tiktok hd",
    "baixar vídeos sem marca d'água",
  ],
  eyebrow: "Grátis · Sem marca d'água · Sem instalar nada",
  h1Lead: "Baixe vídeos do TikTok",
  h1Accent: "sem marca d'água, em MP4.",
  lede:
    "Cole um link público e escolha um dos arquivos disponíveis. Para vídeos e Shorts do YouTube, a disponibilidade varia de um link para outro.",
  chips: ["TikTok, Reels, Facebook e YouTube", "MP4 e MP3", "Sem conta e sem app"],
  tool: {
    heading: "Cole o link e baixe",
    note:
      "O botão de download aparece assim que o servidor confere o arquivo original. Nada fica salvo nos nossos servidores.",
  },
  facts: [
    ["Preço", "Grátis"],
    ["Conta", "Não precisa"],
    ["Qualidade máxima", "MP4"],
    ["Formatos", "MP4 e MP3"],
  ],
  stepsHeading: "Como baixar um vídeo em três passos",
  steps: [
    {
      title: "Copie o link do vídeo",
      body:
        "No TikTok, toque em Compartilhar → Copiar link. No Instagram, no Facebook ou no YouTube, use o mesmo menu Compartilhar. Links curtos como vt.tiktok.com e youtu.be também funcionam.",
    },
    {
      title: "Cole no campo acima",
      body:
        "O campo lê a área de transferência com um toque. A plataforma é detectada sozinha, então você não precisa escolher nada antes de colar.",
    },
    {
      title: "Escolha MP4 ou MP3 e salve",
      body:
        "Escolha o formato exibido. No Android, procure o arquivo na pasta Downloads. No iPhone, abra Arquivos e procure a pasta Downloads no iCloud Drive ou em No Meu iPhone, conforme os ajustes do Safari.",
    },
  ],
  faqHeading: "Perguntas frequentes",
  faqs: [
    {
      question: "Como baixar um vídeo do TikTok sem marca d'água?",
      answer:
        "Copie o link do vídeo no TikTok, cole no campo acima e toque em Baixar MP4. Pedimos a versão original que o TikTok guarda na CDN dele, e não a cópia com logotipo que o menu Compartilhar gera — por isso o arquivo chega limpo e sem cortes.",
    },
    {
      question: "Meus links ou meus vídeos ficam salvos?",
      answer:
        "Não. O link é processado em memória só para localizar o arquivo e depois é descartado: não criamos histórico, não guardamos cópia do vídeo e não pedimos conta. O download vai da CDN direto para o seu aparelho.",
    },
    {
      question: "Funciona no iPhone e no Android pelo navegador?",
      answer:
        "Sim. Funciona no Safari do iPhone e do iPad, no Chrome do Android e em qualquer navegador de computador. No iPhone o arquivo vai para o app Arquivos; de lá você pode movê-lo para Fotos.",
    },
    {
      question: "Preciso instalar um app ou fazer cadastro?",
      answer:
        "Não. Tudo acontece no navegador, sem cadastro, sem limite de downloads, sem versão paga e sem app para instalar.",
    },
  ],
  cta: {
    heading: "Salve seu próximo vídeo em MP4.",
    body:
      "Sem conta, sem app e sem armazenamento: apenas o arquivo original, no seu aparelho.",
    button: "Abrir o baixador",
  },
  otherToolsHeading: "Mais ferramentas por plataforma",
  footerNote:
    "Esta página está em português; as ferramentas abaixo estão em inglês e funcionam igual em qualquer país.",
};
