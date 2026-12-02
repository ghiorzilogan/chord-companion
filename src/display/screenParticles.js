/**
 * A glow/bloom particle engine for the hardware's embedded screen. Draws
 * additively ("lighter" blend) so overlapping sparks bloom into bright
 * cores instead of just stacking flat dots, and fades previous frames by
 * erasing alpha (not painting black) so the screen's own CSS background
 * — not a flat canvas colour — stays visible underneath.
 *
 * Idle: a few slow embers drift upward on their own.
 * burst(colors): one coordinated explosion per note, each launched from
 * its own spot along the bottom of the screen, with a core flash, a
 * shockwave ring, radiating sparks, and glowing debris with trails.
 */
export class ScreenParticles {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.rings = [];
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(canvas);
    this._resize();
    this._running = true;
    this._lastEmber = 0;
    this._loop();
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.round(rect.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * this.dpr));
  }

  /** @param {string[]} colors - one CSS colour per note, in launch order */
  burst(colors) {
    if (!colors || !colors.length) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const n = colors.length;

    colors.forEach((color, i) => {
      const x = w * ((i + 1) / (n + 1));
      const y = h * (0.94 - Math.random() * 0.04);
      const delay = i * 3; // frames — slightly staggered so it reads as one coordinated chord, not simultaneous noise

      this.rings.push({ x, y, r: 0, maxR: Math.min(w, h) * (0.22 + Math.random() * 0.06), color, life: 0, maxLife: 34, delay });

      const sparkCount = 26 + Math.floor(Math.random() * 10);
      for (let s = 0; s < sparkCount; s++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
        const speed = (2.2 + Math.random() * 4.2) * this.dpr;
        this.particles.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color,
          life: -delay,
          maxLife: 50 + Math.random() * 40,
          size: (1.3 + Math.random() * 2.4) * this.dpr,
          drag: 0.975 + Math.random() * 0.015,
          gravity: 0.02 * this.dpr,
          trail: Math.random() < 0.4,
        });
      }

      // a couple of long straight debris streaks for variety
      for (let s = 0; s < 4; s++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.7;
        const speed = (5 + Math.random() * 3) * this.dpr;
        this.particles.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color,
          life: -delay,
          maxLife: 30 + Math.random() * 20,
          size: 3 * this.dpr,
          drag: 0.96,
          gravity: 0.018 * this.dpr,
          trail: true,
          streak: true,
        });
      }
    });

    const cap = 1400;
    if (this.particles.length > cap) this.particles.splice(0, this.particles.length - cap);
  }

  stop() {
    this._running = false;
    this._resizeObserver.disconnect();
  }

  _spawnEmber() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.particles.push({
      x: Math.random() * w,
      y: h * (0.75 + Math.random() * 0.25),
      vx: (Math.random() - 0.5) * 0.15 * this.dpr,
      vy: -(0.15 + Math.random() * 0.2) * this.dpr,
      color: 'rgba(130, 220, 190, 0.9)',
      life: 0,
      maxLife: 160 + Math.random() * 80,
      size: (0.8 + Math.random() * 1) * this.dpr,
      drag: 0.995,
      gravity: 0,
      trail: false,
      ember: true,
    });
  }

  _loop() {
    if (!this._running) return;
    requestAnimationFrame(() => this._loop());
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    // Erase alpha rather than paint over colour, so the screen's own CSS
    // background stays visible and particles leave soft fading trails.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    this._lastEmber++;
    if (this.particles.length < 40 && this._lastEmber > 28) {
      this._lastEmber = 0;
      this._spawnEmber();
    }

    this.rings = this.rings.filter((r) => r.life < r.maxLife);
    for (const r of this.rings) {
      r.life++;
      if (r.life < 0) continue;
      const t = r.life / r.maxLife;
      r.r = r.maxR * easeOutCubic(t);
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.5);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, (1 - t) * 4 * this.dpr);
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0.1, r.r), 0, Math.PI * 2);
      ctx.stroke();
    }

    this.particles = this.particles.filter((p) => p.life < p.maxLife);
    for (const p of this.particles) {
      p.life++;
      if (p.life < 0) continue;
      p.vy += p.gravity;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.x += p.vx;
      p.y += p.vy;
      const t = p.life / p.maxLife;
      const alpha = p.ember ? (1 - t) * 0.5 : Math.max(0, 1 - t * t);
      const size = Math.max(0.3, p.size * (1 - t * 0.35));

      if (p.trail) {
        ctx.globalAlpha = alpha * 0.5;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = size * (p.streak ? 1.6 : 1);
        ctx.beginPath();
        ctx.moveTo(p.x - p.vx * 1.6, p.y - p.vy * 1.6);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }

      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 3.2);
      grad.addColorStop(0, p.color);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}
