import { useEffect, useRef, useState } from 'react';

function createFlake() {
  return {
    x: Math.random(),
    y: Math.random(),
    depth: Math.random(),
    phase: Math.random() * Math.PI * 2,
  };
}

function SnowCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const flakes: ReturnType<typeof createFlake>[] = [];
    let width = 0;
    let height = 0;
    const resize = () => {
      width = Math.max(1, canvas.clientWidth);
      height = Math.max(1, canvas.clientHeight);
      const scale = Math.min(window.devicePixelRatio, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      // Normalized positions keep the same flakes in view when mobile browser bars move.
      const count = Math.min(170, Math.max(45, Math.round(width * height / 11_000)));
      while (flakes.length < count) flakes.push(createFlake());
      flakes.length = count;
    };

    let frame: number;
    let previous = performance.now();
    const draw = (now: number) => {
      const elapsed = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#70a18e';
      for (const flake of flakes) {
        const { depth, phase } = flake;
        flake.y = (flake.y + elapsed * (28 + 57 * depth) / (height + 8)) % 1;
        const sway = Math.sin(now * 0.00065 + phase) * (6 + 16 * depth);
        ctx.globalAlpha = 0.45 + 0.4 * depth;
        ctx.beginPath();
        ctx.arc(flake.x * width + sway, flake.y * (height + 8) - 4, 1 + 2.6 * depth, 0, Math.PI * 2);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };

    resize();
    draw(previous);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    />
  );
}

export default function BackgroundSnowfall() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setActive(!motion.matches && !document.hidden);
    update();
    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      motion.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return active ? <SnowCanvas /> : null;
}
