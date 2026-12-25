/** Vessels that grow from the right edge behind the login. They say nothing, so a screen reader does not hear of them. */
interface Tip { x: number; y: number; width: number; angle: number; age: number; end: number }

/** Lets them grow on `canvas`. What it gives back stops them. */
export function growVeins(canvas: HTMLCanvasElement) {
  const pen = canvas.getContext("2d")!, still = matchMedia("(prefers-reduced-motion: reduce)");
  let tips: Tip[] = [], frame = 0;
  const step = () => {
    const more: Tip[] = [];
    for (const t of tips) {
      const x = t.x + Math.cos(t.angle) * 5, y = t.y + Math.sin(t.angle) * 5;
      pen.lineWidth = t.width; pen.beginPath(); pen.moveTo(t.x, t.y); pen.lineTo(x, y); pen.stroke();
      const next = { x, y, end: t.end, width: t.width * 0.9955 - 0.004, angle: t.angle + (Math.random() - 0.5) * 0.36 + Math.sin(Math.PI - t.angle) * 0.02, age: t.age + 1 };
      if (next.width < 0.35 || x < canvas.clientWidth * t.end || y < -20 || y > canvas.clientHeight + 20) continue;
      if (next.age > 14 && Math.random() < 0.075) {
        const side = Math.random() < 0.5 ? -1 : 1, part = 0.55 + Math.random() * 0.25;
        more.push({ ...next, width: next.width * part, angle: next.angle + side * (0.45 + Math.random() * 0.4), age: 0 }, { ...next, width: next.width * 0.93, angle: next.angle - side * 0.16, age: 0 });
      } else more.push(next);
    }
    tips = more.slice(0, 160);
  };
  const run = () => { for (let i = 0; i < 3; i++) step(); if (tips.length) frame = requestAnimationFrame(run); };
  const start = () => {
    cancelAnimationFrame(frame);
    const w = canvas.clientWidth, tall = canvas.clientHeight, sharp = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * sharp; canvas.height = tall * sharp;
    pen.scale(sharp, sharp); pen.lineCap = "round"; pen.strokeStyle = getComputedStyle(canvas).color;
    // On a narrow screen there is no room beside the form, so they stay below it.
    const narrow = w < 832, end = narrow ? 0.02 : 0.38;
    tips = (narrow ? [0.86, 0.95] : [0.28, 0.62, 0.9]).map((at, i) => ({ x: w + 6, y: tall * at, angle: Math.PI + (i - 1) * 0.12, width: narrow ? 5 : 11 - i * 2, end, age: 0 }));
    if (still.matches) while (tips.length) step(); else run();
  };
  start();
  let wide = canvas.clientWidth;
  // Phones change the height all the time, when the keyboard or the address bar comes.
  const eyes = new ResizeObserver(() => { if (canvas.clientWidth !== wide) { wide = canvas.clientWidth; start(); } });
  eyes.observe(canvas);
  return () => { eyes.disconnect(); cancelAnimationFrame(frame); };
}
