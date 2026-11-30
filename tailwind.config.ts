import type { Config } from "tailwindcss";

/**
 * LAMP TIK design system — "ink & bone".
 * One warm near-black canvas (#0b0b0b), bone ink (#f4f1ea), one amber signal
 * (#e9a13b). Flat surfaces, hairlines, a single typeface (Manrope) and
 * compositor-only motion. Saturation is reserved for the platform the visitor
 * is actually using (`data-accent`), so the chrome never competes with it.
 */
const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx,mdx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: "var(--accent)",
          text: "var(--accent-text)",
          soft: "var(--accent-soft)",
        },
        violet: {
          DEFAULT: "var(--violet)",
          text: "var(--violet-text)",
          soft: "var(--violet-soft)",
        },
        magenta: { DEFAULT: "#FE0979", text: "var(--magenta-text)" },
        ok: "var(--ok)",
        warn: "var(--warn)",
        err: "var(--err)",
      },
      fontFamily: {
        // One self-hosted variable font (Inter). System stacks for display
        // variants — zero extra woff2 downloads, zero render blocking.
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      letterSpacing: {
        label: "0.16em",
        tightest: "-0.05em",
        headline: "-0.038em",
      },
      // Strict 4-value radius system: lg 8 · xl 12 · 2xl 16 · full.
      // `panel`/`card`/`control` are aliases into that set, never new values.
      borderRadius: {
        panel: "16px",
        card: "16px",
        control: "12px",
        pill: "999px",
      },
      boxShadow: {
        panel:
          "inset 0 1px 0 0 var(--highlight), 0 32px 80px -48px var(--shadow)",
        glass:
          "0 1px 0 0 var(--highlight) inset, 0 24px 64px -40px rgba(0,0,0,0.9)",
        glow: "0 12px 40px -14px var(--glow-cyan)",
        "glow-violet": "0 12px 40px -14px var(--glow-violet)",
        focus: "0 0 0 3px var(--accent-soft)",
      },
      keyframes: {
        sweep: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(340%)" },
        },
        blink: {
          "0%, 50%": { opacity: "1" },
          "51%, 100%": { opacity: "0" },
        },
        pulse: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.35" },
        },
        // Platform-detection badge: breathes the current accent's glow.
        glow: {
          "0%, 100%": { boxShadow: "0 0 14px -5px var(--tool-glow)" },
          "50%": { boxShadow: "0 0 26px -2px var(--tool-glow)" },
        },
        // Slow mesh drift — transform only, compositor-friendly.
        aurora: {
          "0%, 100%": { transform: "translate3d(0,0,0) scale(1)" },
          "50%": { transform: "translate3d(0,-2.5%,0) scale(1.06)" },
        },
        // Button sheen: one pass on hover, never on a loop.
        sheen: {
          from: { transform: "translateX(-160%) skewX(-12deg)" },
          to: { transform: "translateX(320%) skewX(-12deg)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        sweep: "sweep 1.15s cubic-bezier(0.4, 0, 0.2, 1) infinite",
        blink: "blink 1.1s steps(1) infinite",
        pulse: "pulse 2.4s ease-in-out infinite",
        glow: "glow 2.6s ease-in-out infinite",
        aurora: "aurora 22s ease-in-out infinite",
        float: "float 7s ease-in-out infinite",
        shimmer: "shimmer 1.8s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
