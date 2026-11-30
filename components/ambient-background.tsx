/**
 * Aurora canvas.
 *
 * Three slow gradient orbs (cyan → violet → crimson) drift behind a frosted
 * page, over a hairline grid and a static grain tile. Everything is
 * pre-painted and fixed, and only `transform` is animated, so the backdrop
 * never triggers layout or paint work on scroll. Phones keep one static orb
 * and drop the grain (`app/globals.css` neutralises `.animate-aurora` and
 * hides `.noise-layer` under 768px), because a 22s drift over a full screen
 * is exactly the compositor load that band exists to prevent.
 *
 * Colours come from `--mesh-a/b/c`, so the daylight theme swaps in its own
 * wash without touching this component.
 */
export function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-clip"
    >
      <div className="absolute inset-0 bg-[var(--bg)]" />

      {/* Aurora field. Orbs are radial washes with a long falloff, so no
          `blur()` filter (which would cost an offscreen buffer) is needed. */}
      <div
        className="animate-aurora absolute -left-[18%] -top-[22%] size-[74vw] min-w-[520px] rounded-full opacity-90"
        style={{
          background:
            "radial-gradient(closest-side, var(--mesh-a), transparent 72%)",
        }}
      />
      <div
        className="animate-aurora absolute -right-[22%] top-[-8%] hidden size-[68vw] min-w-[480px] rounded-full opacity-80 [animation-delay:-7s] sm:block"
        style={{
          background:
            "radial-gradient(closest-side, var(--mesh-b), transparent 74%)",
        }}
      />
      <div
        className="animate-aurora absolute bottom-[-30%] left-[24%] hidden size-[62vw] min-w-[420px] rounded-full opacity-70 [animation-delay:-14s] sm:block"
        style={{
          background:
            "radial-gradient(closest-side, var(--mesh-c), transparent 76%)",
        }}
      />

      {/* Structure: a hairline grid confined to the hero band. Desktop only —
          a `mask-image` over a 780px band forces an offscreen buffer for the
          whole hero on every paint, which is pure decoration on a phone. */}
      <div className="hairline-grid absolute inset-x-0 top-0 hidden h-[820px] [mask-image:radial-gradient(ellipse_72%_62%_at_50%_0%,black_6%,transparent_76%)] sm:block" />

      {/* Static film grain. A 160px tile, painted once; phones skip it
          entirely (`globals.css` hides `.noise-layer` under 768px). */}
      <div
        className="noise-layer absolute inset-0 mix-blend-overlay"
        style={{
          opacity: "var(--noise-opacity)",
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* Bottom anchor so long pages settle into the canvas. */}
      <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-b from-transparent to-[var(--bg)]" />
    </div>
  );
}
