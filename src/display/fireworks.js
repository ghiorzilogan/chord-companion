/**
 * A light ambient particle system: every time a chord is played, a burst of
 * dots sprays outward in that chord's own colours, like a firework, then
 * fades. Purely decorative, runs on a fixed overlay canvas, never blocks
 * input (pointer-events: none).
 */
export class Fireworks {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._running = true;
    this._loop();
  }

  _resize() {
    this.canvas.width = window.innerWidth * this.dpr;
    this.canvas.height = window.innerHeight * this.dpr;
  }

  /**
   * @param {string[]} colors - CSS colour strings to draw particles from
   * @param {{x:number,y:number}} [origin] - 0..1 fractional viewport position; random if omitted
   */
  burst(colors, origin) {
    if (!colors || !colors.length) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = (origin?.x ?? Math.random() * 0.6 + 0.2) * w;
    const cy = (origin?.y ?? Math.random() * 0.35 + 0.12) * h;
    const count = 30;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = (1.6 + Math.random() * 2.8) * this.dpr;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 55 + Math.random() * 35,
        size: (1.6 + Math.random() * 2.2) * this.dpr,
      });
    }
    // Cap total particle count so a flurry of fast chord changes doesn't pile up.
    if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
  }

  stop() {
    this._running = false;
  }

  _loop() {
    if (!this._running) return;
    requestAnimationFrame(() => this._loop());
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!this.particles.length) return;

    this.particles = this.particles.filter((p) => p.life < p.maxLife);
    for (const p of this.particles) {
      p.vy += 0.028 * this.dpr;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.life++;
      const t = p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, p.size * (1 - t * 0.5)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
