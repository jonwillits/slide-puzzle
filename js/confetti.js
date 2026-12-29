// A small, dependency-free confetti burst drawn on a full-screen canvas.

const COLORS = ['#4f9cff', '#ffd60a', '#34d399', '#f87171', '#f0a94b', '#c084fc', '#ffffff'];

export function burstConfetti(canvas, { count = 220, duration = 3200 } = {}) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const resize = () => {
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  const W = () => window.innerWidth, H = () => window.innerHeight;

  const parts = Array.from({ length: count }, () => {
    const fromLeft = Math.random() < 0.5;
    return {
      x: fromLeft ? -10 : W() + 10,
      y: H() * (0.25 + Math.random() * 0.4),
      vx: (fromLeft ? 1 : -1) * (6 + Math.random() * 9),
      vy: -(8 + Math.random() * 9),
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 4,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      wobble: Math.random() * Math.PI * 2,
    };
  });

  const t0 = performance.now();
  let raf;
  const frame = (t) => {
    const elapsed = t - t0;
    ctx.clearRect(0, 0, W(), H());
    const fade = elapsed > duration - 600 ? Math.max(0, (duration - elapsed) / 600) : 1;
    for (const p of parts) {
      p.vy += 0.35;        // gravity
      p.vx *= 0.985;       // drag
      p.wobble += 0.12;
      p.x += p.vx + Math.sin(p.wobble) * 0.8;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.wobble)) + 1);
      ctx.restore();
    }
    if (elapsed < duration) raf = requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, W(), H());
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ctx.clearRect(0, 0, W(), H()); };
}
