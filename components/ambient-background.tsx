/**
 * Flat ink canvas.
 *
 * The old backdrop was three drifting radial washes over #050505. It read as
 * "AI product page", it competed with the platform accent for attention, and
 * the two 760px discs animating forever were the most expensive decoration on
 * the page. What is left is one flat colour, a hairline grid that fades out
 * below the fold, and a static grain tile — all pre-painted, zero animation,
 * zero compositing work on scroll.
 */
export function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-clip"
    >
      <div className="absolute inset-0 bg-[var(--bg)]" />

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
