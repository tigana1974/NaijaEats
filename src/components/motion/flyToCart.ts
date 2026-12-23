import { prefersReducedMotion } from "./env";

/**
 * Sends a dish photo from its card to the nearest visible cart icon (Anime.js),
 * then nudges the icon. If no cart icon is on screen, only the toast shows.
 */
export async function flyToCart(from: Element, imageUrl?: string | null) {
  const target = [...document.querySelectorAll<HTMLElement>("[data-cart-target]")].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
  });
  if (!target) return;

  // Measure before awaiting: the card may re-render once the cart changes.
  const start = from.getBoundingClientRect();
  const { animate } = await import("animejs");
  const nudge = () => animate(target, { scale: [1, 1.18, 1], duration: 320, ease: "outQuad" });

  if (!imageUrl || prefersReducedMotion()) {
    if (!prefersReducedMotion()) nudge();
    return;
  }

  const end = target.getBoundingClientRect();
  const size = 56;
  const ghost = document.createElement("img");
  ghost.src = imageUrl;
  ghost.alt = "";
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${start.left + start.width / 2 - size / 2}px`,
    top: `${start.top + start.height / 2 - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "999px",
    objectFit: "cover",
    pointerEvents: "none",
    zIndex: "80",
    boxShadow: "0 10px 24px -8px rgba(0,0,0,.45)",
  });
  document.body.appendChild(ghost);

  // Different easings per axis bend the straight line into a toss.
  animate(ghost, {
    x: {
      to: end.left + end.width / 2 - (start.left + start.width / 2),
      ease: "outSine",
    },
    y: {
      to: end.top + end.height / 2 - (start.top + start.height / 2),
      ease: end.top > start.top ? "inBack(1.4)" : "outBack(1.2)",
    },
    scale: { to: 0.3, ease: "inQuad" },
    duration: 520,
    onComplete: () => {
      ghost.remove();
      nudge();
    },
  });
}
