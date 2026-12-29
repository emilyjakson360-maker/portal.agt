import { useEffect, useRef } from "react";

type Particle = {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
};

export function AuthParticles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const drawingSurface = (() => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const context = canvas.getContext("2d");
      return context ? { canvas, context } : null;
    })();
    if (!drawingSurface) {
      console.error("Could not initialize the login particle canvas.");
      return;
    }
    const { canvas, context } = drawingSurface;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let particles: Particle[] = [];
    let width = 0;
    let height = 0;
    let pointerX = 0;
    let pointerY = 0;
    let pointerActive = false;
    let frameId: number | undefined;

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const count = Math.min(58, Math.max(24, Math.round((width * height) / 13000)));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 2 + Math.random() * 1.7,
        vx: (Math.random() - 0.5) * 0.32,
        vy: (Math.random() - 0.5) * 0.32,
      }));
    }

    function draw(animate: boolean) {
      context.clearRect(0, 0, width, height);

      particles.forEach((particle, index) => {
        if (animate) {
          particle.vx *= 0.995;
          particle.vy *= 0.995;
          if (pointerActive) {
            const dx = particle.x - pointerX;
            const dy = particle.y - pointerY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance > 0 && distance < 165) {
              const force = (1 - distance / 165) * 0.18;
              particle.vx += (dx / distance) * force;
              particle.vy += (dy / distance) * force;
              particle.vx = Math.max(-1.1, Math.min(1.1, particle.vx));
              particle.vy = Math.max(-1.1, Math.min(1.1, particle.vy));
            }
          }
          particle.x += particle.vx;
          particle.y += particle.vy;
          if (particle.x < 0 || particle.x > width) particle.vx *= -1;
          if (particle.y < 0 || particle.y > height) particle.vy *= -1;
        }

        for (let otherIndex = index + 1; otherIndex < particles.length; otherIndex += 1) {
          const other = particles[otherIndex];
          if (!other) continue;
          const dx = particle.x - other.x;
          const dy = particle.y - other.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance < 140) {
            context.strokeStyle = `rgba(23, 58, 112, ${(1 - distance / 140) * 0.28})`;
            context.lineWidth = 0.9;
            context.beginPath();
            context.moveTo(particle.x, particle.y);
            context.lineTo(other.x, other.y);
            context.stroke();
          }
        }

        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = "rgba(23, 58, 112, 0.68)";
        context.fill();
      });

      if (animate) frameId = window.requestAnimationFrame(() => draw(true));
    }

    function restart() {
      if (frameId !== undefined) window.cancelAnimationFrame(frameId);
      draw(!motionPreference.matches);
    }

    function handlePointerMove(event: PointerEvent) {
      const bounds = canvas.getBoundingClientRect();
      pointerX = event.clientX - bounds.left;
      pointerY = event.clientY - bounds.top;
      pointerActive = true;
    }

    function handlePointerLeave() {
      pointerActive = false;
    }

    const observer = new ResizeObserver(() => {
      resize();
      restart();
    });
    const surface = canvas.parentElement;
    observer.observe(canvas);
    surface?.addEventListener("pointermove", handlePointerMove);
    surface?.addEventListener("pointerleave", handlePointerLeave);
    motionPreference.addEventListener("change", restart);

    return () => {
      observer.disconnect();
      surface?.removeEventListener("pointermove", handlePointerMove);
      surface?.removeEventListener("pointerleave", handlePointerLeave);
      motionPreference.removeEventListener("change", restart);
      if (frameId !== undefined) window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
