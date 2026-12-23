import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/** One owned GSAP context; no global selectors, scroll hijacking or hidden CSS. */
export function startLandingMotion(root: HTMLElement): () => void {
  let observer: IntersectionObserver | undefined;
  const context = gsap.context(() => {
    if (root.dataset.motionEntered !== "true") {
      const entrance = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => { root.dataset.motionEntered = "true"; },
      });
      // Pages share this entrance but not every page has every part.
      const enter = (selector: string, vars: gsap.TweenVars, at: number) => {
        const targets = root.querySelectorAll(selector);
        if (targets.length) entrance.from(targets, vars, at);
      };
      enter("[data-hero-intro]", { y: 12, opacity: 0, duration: 0.55 }, 0);
      enter("[data-hero-line]", { yPercent: 112, stagger: 0.09, duration: 0.92 }, 0.04);
      enter("[data-hero-details]", { y: 16, opacity: 0, duration: 0.72 }, 0.2);
      enter("[data-hero-print]", { y: 26, opacity: 0, rotation: 1.4, duration: 0.98, clearProps: "transform,opacity" }, 0.14);
      enter("[data-hero-control]", { y: 10, opacity: 0, duration: 0.6, clearProps: "transform,opacity" }, 0.46);
    }

    // Gentle scroll-linked travel for large illustrated layers. These are
    // decorative CSS transforms only; the page still scrolls natively.
    root.querySelectorAll<HTMLElement>("[data-scroll-parallax]").forEach((node) => {
      const from = Number(node.dataset.scrollFrom ?? 0);
      const to = Number(node.dataset.scrollTo ?? -10);
      gsap.fromTo(
        node,
        { yPercent: from },
        {
          yPercent: to,
          ease: "none",
          scrollTrigger: {
            trigger: node.closest("section") ?? node,
            start: "top bottom",
            end: "bottom top",
            scrub: 0.65,
          },
        },
      );
    });

    root.querySelectorAll<SVGPathElement>("[data-thread-path]").forEach((path) => {
      gsap.fromTo(
        path,
        { strokeDashoffset: 1 },
        {
          strokeDashoffset: 0,
          ease: "none",
          scrollTrigger: {
            trigger: path.closest("section") ?? path,
            start: "top 70%",
            end: "bottom 55%",
            scrub: 0.5,
          },
        },
      );
    });

    // Start only upon intersection: unseen or JS-failed content is never hidden.
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const node = entry.target as HTMLElement;
        observer?.unobserve(node);
        if (node.dataset.revealed === "true") continue;
        node.dataset.revealed = "true";
        context.add(() => {
          gsap.from(node, {
            y: 22,
            opacity: 0.25,
            duration: 0.82,
            ease: "power3.out",
            clearProps: "transform,opacity",
          });
        });
      }
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
    root.querySelectorAll<HTMLElement>("[data-motion-reveal]").forEach((node) => observer?.observe(node));
  }, root);

  return () => {
    observer?.disconnect();
    context.revert();
    root.dataset.motionEntered = "true";
  };
}

export function animateCapture(image: HTMLImageElement): () => void {
  const tween = gsap.fromTo(
    image,
    { opacity: 0.5, y: 5 },
    { opacity: 1, y: 0, duration: 0.42, ease: "power3.out", clearProps: "transform,opacity" },
  );
  return () => { tween.revert(); };
}
