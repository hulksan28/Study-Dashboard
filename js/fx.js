/* Motion: hero visuals, background lattice, particle bursts, count-ups, transitions.
 * Everything here is decoration. With "reduce motion" on, final states appear at once. */
(function (root) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => motion.matches;
  const TAU = Math.PI * 2;
  // A frame's timestamp can be earlier than performance.now() was, hence the lower clamp.
  const delta = (now, last, max = 0.05) => Math.min(max, Math.max(0, now - last) / 1000);

  /* ---------- palette ---------- */
  let colors = null;
  function palette() {
    if (!colors) {
      const css = getComputedStyle(document.documentElement);
      const get = (n) => css.getPropertyValue(n).trim();
      colors = { accent: get('--accent'), cold: get('--cold'), ink: get('--ink'), surface: get('--surface'), track: get('--track'), font: get('--display'),
        ramp: [get('--track'), get('--r1'), get('--r2'), get('--r3'), get('--r4')] };
    }
    return colors;
  }
  // 0..4, same steps as the CSS .s0-.s4 classes. Step 4, the finished colour, is only for 100%.
  const step = (score) => (score >= 1 ? 4 : Math.min(3, Math.ceil(score * 4 - 1e-9)));

  /* ---------- hero: shared 3D stage ---------- */
  const hero = { canvas: null, kind: 'sphere', data: null, yaw: 0.5, last: 0, looping: false, drag: null, mouse: null };

  function project(x, y, z) {
    const c = Math.cos(hero.yaw), s = Math.sin(hero.yaw);
    const px = x * c - y * s, py = x * s + y * c;
    const tilt = KINDS[hero.kind].tilt;
    return {
      x: px,
      y: -(z * Math.cos(tilt) + py * Math.sin(tilt)),
      depth: z * Math.sin(tilt) - py * Math.cos(tilt), // > 0 faces the viewer
    };
  }

  function drawHero() {
    const cv = hero.canvas;
    const size = cv.clientWidth;
    if (!size) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(size * dpr)) cv.width = cv.height = Math.round(size * dpr);
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    KINDS[hero.kind].draw(g, size, palette());
  }

  /* ---------- hero: Bloch sphere ----------
   * P(|1>) = sin²(θ/2), so progress p maps to θ = 2·asin(√p). */
  const ball = { theta: 0, phi: 0.8, trail: [], measured: null };
  // Evenly spread points; each one glows by its overlap with the state (its Husimi Q value).
  const cloud = Array.from({ length: 420 }, (_, i) => {
    const z = 1 - (2 * i + 1) / 420, a = i * 2.399963, r = Math.sqrt(1 - z * z);
    return [r * Math.cos(a), r * Math.sin(a), z];
  });
  const stateAngle = () => 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, hero.data.score))));

  const sphereKind = {
    tilt: 0.38,
    advance(dt, now) {
      if (ball.measured && now > ball.measured.until) ball.measured = null;
      const target = ball.measured ? ball.measured.theta : stateAngle();
      ball.theta += (target - ball.theta) * (1 - Math.exp(-dt * (ball.measured ? 14 : 2.6)));
      ball.phi = (ball.phi + dt * 0.9) % TAU;
      ball.trail.push([ball.theta, ball.phi]);
      if (ball.trail.length > 90) ball.trail.shift();
    },
    settle() { ball.theta = stateAngle(); ball.trail = []; },
    click() {
      const p = hero.data.score;
      const one = Math.random() < p;
      ball.measured = { theta: one ? Math.PI : 0, until: performance.now() + 1500 };
      toast(`Measured |${one ? 1 : 0}⟩ (${Math.round((one ? p : 1 - p) * 100)}% likely)`);
      const r = hero.canvas.getBoundingClientRect();
      ripple(r.left + r.width / 2, r.top + r.height / 2, 1.6);
    },
    draw(g, size, c) {
      const R = size * 0.37;
      const hot = c.accent;
      const at = (theta, phi) => [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
      const state = at(ball.theta, ball.phi);

      const shade = g.createRadialGradient(-R * 0.35, -R * 0.45, 0, 0, 0, R);
      shade.addColorStop(0, c.cold);
      shade.addColorStop(1, 'transparent');
      g.globalAlpha = 0.18;
      g.fillStyle = shade;
      g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();

      for (const n of cloud) {
        const q = ((1 + n[0] * state[0] + n[1] * state[1] + n[2] * state[2]) / 2) ** 7;
        if (q < 0.02) continue;
        const p = project(...n);
        g.globalAlpha = q * (p.depth > 0 ? 0.9 : 0.3);
        g.fillStyle = q > 0.55 ? hot : c.ramp[2];
        g.beginPath(); g.arc(p.x * R, p.y * R, 0.8 + q * 2.4, 0, TAU); g.fill();
      }

      g.strokeStyle = c.cold;
      g.lineWidth = 1.2;
      g.globalAlpha = 0.7;
      g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
      const circle = (f) => {
        let prev = project(...f(0));
        for (let i = 1; i <= 64; i++) {
          const next = project(...f((i / 64) * TAU));
          g.globalAlpha = prev.depth > 0 ? 0.45 : 0.12;
          g.beginPath(); g.moveTo(prev.x * R, prev.y * R); g.lineTo(next.x * R, next.y * R); g.stroke();
          prev = next;
        }
      };
      circle((a) => [Math.cos(a), Math.sin(a), 0]);
      for (const m of [0, TAU / 6, TAU / 3]) circle((a) => at(a, m));

      g.fillStyle = c.ink;
      g.globalAlpha = 0.95;
      g.font = `${Math.round(size * 0.055)}px Cambria, Georgia, serif`;
      g.fillText('|0⟩', 0, -R * 1.18);
      g.fillText('|1⟩', 0, R * 1.18);

      g.lineCap = 'round';
      const N = ball.trail.length;
      for (let i = 1; i < N; i++) {
        const a = project(...at(...ball.trail[i - 1])), b = project(...at(...ball.trail[i]));
        g.strokeStyle = c.ramp[1 + Math.floor((i / N) * 3.99)];
        g.lineWidth = 0.5 + (i / N) * 3;
        g.globalAlpha = (i / N) * (b.depth > 0 ? 0.85 : 0.3);
        g.beginPath(); g.moveTo(a.x * R, a.y * R); g.lineTo(b.x * R, b.y * R); g.stroke();
      }

      const tip = project(...state);
      g.globalAlpha = 1;
      g.strokeStyle = g.fillStyle = hot;
      g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(tip.x * R, tip.y * R); g.stroke();
      g.shadowColor = hot;
      g.shadowBlur = 24;
      g.beginPath(); g.arc(tip.x * R, tip.y * R, 7.5, 0, TAU); g.fill();
      g.shadowBlur = 0;
    },
  };

  /* ---------- hero: agent network ----------
   * You are the orchestrator; each chapter is an agent whose ring is its progress. */
  const net = { messages: [], wait: 0, spin: 0, shown: [] };

  function layout(size) {
    const R = size * 0.4, count = hero.data.chapters.length;
    return hero.data.chapters.map((ch, i) => {
      const a = (i / count) * TAU;
      const p = project(Math.cos(a), Math.sin(a), 0.22 * Math.sin(a * 2));
      return { ch, i, x: p.x * R, y: p.y * R, depth: p.depth, r: size * 0.05 * (1 + p.depth * 0.3) };
    });
  }
  function hovered(nodes, size) {
    if (!hero.mouse) return null;
    const mx = hero.mouse.x - size / 2, my = hero.mouse.y - size / 2;
    return nodes.filter((n) => Math.hypot(n.x - mx, n.y - my) < n.r + 8).sort((a, b) => b.depth - a.depth)[0] || null;
  }

  const networkKind = {
    tilt: 0.85,
    advance(dt) {
      const chapters = hero.data.chapters;
      net.spin += dt;
      chapters.forEach((ch, i) => { net.shown[i] = (net.shown[i] ?? 0) + (ch.score - (net.shown[i] ?? 0)) * (1 - Math.exp(-dt * 3)); });
      net.wait -= dt;
      if (net.wait <= 0 && chapters.length) {
        net.messages.push({ i: Math.floor(Math.random() * chapters.length), t: 0, back: false });
        net.wait = 0.28;
      }
      for (const m of net.messages) m.t += dt * 1.15;
      net.messages = net.messages.flatMap((m) => (m.t < 1 ? [m] : m.back ? [] : [{ i: m.i, t: 0, back: true }]))
        .filter((m) => m.i < chapters.length);
    },
    settle() { net.shown = hero.data.chapters.map((c) => c.score); net.messages = []; },
    click() {
      const size = hero.canvas.clientWidth;
      const hit = hovered(layout(size), size);
      if (hit) hero.data.onPick(hit.ch.id);
    },
    draw(g, size, c) {
      const nodes = layout(size);
      const over = hovered(nodes, size);
      hero.canvas.style.cursor = over ? 'pointer' : '';

      g.strokeStyle = c.cold;
      for (const n of nodes) {
        const peer = nodes[(n.i + 1) % nodes.length];
        g.lineWidth = 1;
        g.globalAlpha = 0.22;
        g.beginPath(); g.moveTo(n.x, n.y); g.lineTo(peer.x, peer.y); g.stroke();
        g.lineWidth = over === n ? 2.5 : 1.3;
        g.globalAlpha = over === n ? 0.95 : 0.35 + n.depth * 0.2;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(n.x, n.y); g.stroke();
      }
      for (const m of net.messages) {
        const n = nodes[m.i];
        const k = m.back ? 1 - m.t : m.t;
        g.fillStyle = m.back ? c.accent : c.cold;
        for (let j = 0; j < 5; j++) {
          const q = Math.min(1, Math.max(0, k + (m.back ? j : -j) * 0.035));
          g.globalAlpha = 0.95 - j * 0.19;
          g.beginPath(); g.arc(n.x * q, n.y * q, 3.6 - j * 0.5, 0, TAU); g.fill();
        }
      }

      const orchestrator = () => {
        const r = size * 0.085;
        g.globalAlpha = 1;
        g.fillStyle = c.surface;
        g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
        g.lineWidth = 4;
        for (let k = 0; k < 3; k++) { // gather, act, verify
          const a = net.spin * 1.1 + (k * TAU) / 3;
          g.strokeStyle = c.ramp[k + 2];
          g.beginPath(); g.arc(0, 0, r, a, a + TAU / 3 - 0.3); g.stroke();
        }
        g.fillStyle = c.ink;
        g.font = `600 ${Math.round(size * 0.042)}px ${c.font}`;
        g.fillText('you', 0, 1);
      };
      const node = (n) => {
        const score = net.shown[n.i] ?? 0;
        const color = c.ramp[Math.max(1, step(score))];
        const r = over === n ? n.r * 1.2 : n.r;
        g.globalAlpha = 1;
        g.fillStyle = c.surface;
        g.shadowColor = color;
        g.shadowBlur = score * 26;
        g.beginPath(); g.arc(n.x, n.y, r, 0, TAU); g.fill();
        g.shadowBlur = 0;
        g.lineWidth = 3.5;
        g.strokeStyle = c.track;
        g.beginPath(); g.arc(n.x, n.y, r, 0, TAU); g.stroke();
        if (score > 0.001) {
          g.strokeStyle = color;
          g.beginPath(); g.arc(n.x, n.y, r, -TAU / 4, -TAU / 4 + score * TAU); g.stroke();
        }
        g.fillStyle = c.ink;
        g.globalAlpha = 0.65 + 0.35 * Math.max(0, n.depth);
        g.font = `600 ${Math.round(r * 0.95)}px ${c.font}`;
        g.fillText(n.ch.label, n.x, n.y + 1);
      };
      nodes.sort((a, b) => a.depth - b.depth);
      nodes.filter((n) => n.depth <= 0).forEach(node);
      orchestrator();
      nodes.filter((n) => n.depth > 0).forEach(node);

      if (over) {
        g.globalAlpha = 1;
        g.fillStyle = c.ink;
        g.font = `600 14px ${c.font}`;
        g.fillText(over.ch.title, 0, size * 0.47, size - 8);
      }
    },
  };

  /* ---------- hero: pruned network ----------
   * Columns are lectures, neurons are subtopics. Progress prunes connections,
   * and the leaner network runs its forward pass faster. */
  const chip = { edges: [], shape: '', shown: 0, wave: 0 };
  const KEEP_AT_END = 0.14; // share of connections left at 100%

  function wire(columns) {
    const shape = columns.map((c) => c.stages.length).join();
    if (shape === chip.shape) return;
    chip.shape = shape;
    chip.edges = columns.slice(1).map((col, k) => {
      const list = [];
      for (let a = 0; a < columns[k].stages.length; a++) {
        for (let b = 0; b < col.stages.length; b++) {
          const noise = Math.sin((k + 1) * 127.1 + a * 311.7 + b * 74.7) * 43758.5453;
          list.push({ a, b, importance: noise - Math.floor(noise) }); // fixed, so pruning never flickers
        }
      }
      return list;
    });
  }
  const columnX = (i, count, size) => (count > 1 ? (i / (count - 1) - 0.5) * size * 0.76 : 0);
  function neuronY(j, count, size) {
    return (j - (count - 1) / 2) * Math.min(size * 0.05, (size * 0.62) / Math.max(1, count - 1));
  }
  function columnAt(size) {
    if (!hero.mouse) return -1;
    const count = hero.data.chapters.length;
    const x = hero.mouse.x - size / 2;
    let best = -1, near = size * 0.08;
    for (let i = 0; i < count; i++) {
      const d = Math.abs(columnX(i, count, size) - x);
      if (d < near) { near = d; best = i; }
    }
    return best;
  }

  const prunedKind = {
    tilt: 0,
    advance(dt) {
      chip.shown += (hero.data.score - chip.shown) * (1 - Math.exp(-dt * 2.4));
      chip.wave += dt * (1.7 + chip.shown * 5);
      if (chip.wave > hero.data.chapters.length + 1) chip.wave = -1;
    },
    settle() { chip.shown = hero.data.score; chip.wave = -9; },
    click() {
      const hit = hero.data.chapters[columnAt(hero.canvas.clientWidth)];
      if (hit) hero.data.onPick(hit.id);
    },
    draw(g, size, c) {
      const columns = hero.data.chapters;
      wire(columns);
      const over = columnAt(size);
      hero.canvas.style.cursor = over >= 0 ? 'pointer' : 'default';

      // The chip it runs on.
      const half = size * 0.46;
      g.fillStyle = c.surface;
      g.globalAlpha = 0.75;
      g.beginPath(); g.roundRect(-half, -half, half * 2, half * 2, 14); g.fill();
      g.strokeStyle = g.fillStyle = c.cold;
      g.globalAlpha = 0.7;
      g.lineWidth = 1.5;
      g.stroke();
      for (let i = 0; i < 14; i++) {
        const t = -half + 24 + (i * (half * 2 - 48)) / 13;
        for (const side of [-half - 7, half + 1]) {
          g.fillRect(t - 2, side, 4, 6);
          g.fillRect(side, t - 2, 6, 4);
        }
      }

      if (over >= 0) {
        g.globalAlpha = 0.16;
        g.beginPath(); g.roundRect(columnX(over, columns.length, size) - size * 0.045, -half + 8, size * 0.09, half * 2 - 16, 8); g.fill();
      }

      const cut = chip.shown * (1 - KEEP_AT_END);
      const at = (i, j) => [columnX(i, columns.length, size), neuronY(j, columns[i].stages.length, size)];
      chip.edges.forEach((list, k) => {
        const t = chip.wave - k; // 0..1 while the signal crosses this gap
        const live = t > 0 && t < 1;
        const path = new Path2D(), fading = new Path2D();
        let dots = 0;
        for (const e of list) {
          if (e.importance < cut) continue;
          const [x1, y1] = at(k, e.a), [x2, y2] = at(k + 1, e.b);
          const target = e.importance < cut + 0.05 ? fading : path;
          target.moveTo(x1, y1);
          target.lineTo(x2, y2);
          if (live && e.importance > 0.8 && dots++ < 26) {
            g.fillStyle = c.accent;
            g.globalAlpha = Math.sin(t * Math.PI);
            g.beginPath(); g.arc(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 2.2, 0, TAU); g.fill();
          }
        }
        g.strokeStyle = c.cold;
        g.lineWidth = 0.7 + chip.shown * 0.7; // survivors carry more
        g.globalAlpha = 0.16 + chip.shown * 0.3 + (live ? 0.12 : 0);
        g.stroke(path);
        if (cut > 0) {
          g.strokeStyle = c.ramp[2];
          g.globalAlpha = 0.3;
          g.stroke(fading); // next in line to be pruned
        }
      });

      const radius = size * 0.0145;
      columns.forEach((col, i) => {
        const glow = Math.exp(-(((chip.wave - i) / 0.4) ** 2));
        col.stages.forEach((done, j) => {
          const [x, y] = at(i, j);
          g.globalAlpha = 1;
          g.shadowColor = c.accent;
          g.shadowBlur = glow > 0.1 ? glow * 16 : 0;
          g.fillStyle = c.ramp[done];
          g.beginPath(); g.arc(x, y, radius * (1 + glow * 0.45), 0, TAU); g.fill();
          g.shadowBlur = 0;
          g.strokeStyle = done ? c.surface : c.cold;
          g.lineWidth = 1;
          g.stroke();
        });
        g.globalAlpha = over === i ? 1 : 0.75;
        g.fillStyle = c.ink;
        g.font = `600 ${Math.round(size * 0.036)}px ${c.font}`;
        g.fillText(col.label, columnX(i, columns.length, size), -size * 0.395);
      });

      g.globalAlpha = 0.95;
      g.font = `600 ${Math.round(size * 0.034)}px ${c.font}`;
      const kept = Math.round((1 - cut) * 100);
      g.fillText(over >= 0 ? columns[over].title : `${kept}% of connections left`, 0, size * 0.405, size * 0.84);
    },
  };

  const KINDS = { sphere: sphereKind, network: networkKind, pruned: prunedKind };

  function heroFrame(now) {
    if (!hero.canvas.isConnected || calm()) { hero.looping = false; return; }
    const dt = delta(now, hero.last);
    hero.last = now;
    if (!hero.drag && !(hero.kind === 'network' && hero.mouse)) hero.yaw += dt * 0.14; // hold still for the pointer
    KINDS[hero.kind].advance(dt, now);
    drawHero();
    requestAnimationFrame(heroFrame);
  }

  function showHero(canvas, kind, data) {
    Object.assign(hero, { canvas, kind, data, drag: null, mouse: null }); // a running loop follows this across re-renders
    canvas.addEventListener('pointerdown', (e) => {
      hero.drag = { x: e.clientX, yaw: hero.yaw, moved: false };
      hero.mouse = { x: e.offsetX, y: e.offsetY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      hero.mouse = { x: e.offsetX, y: e.offsetY };
      if (hero.drag) {
        const dx = e.clientX - hero.drag.x;
        if (Math.abs(dx) > 5) hero.drag.moved = true;
        if (hero.drag.moved) hero.yaw = hero.drag.yaw + dx * 0.01;
      }
      if (calm()) drawHero();
    });
    canvas.addEventListener('pointerup', () => {
      const tap = hero.drag && !hero.drag.moved;
      hero.drag = null;
      if (tap) KINDS[kind].click();
    });
    canvas.addEventListener('pointercancel', () => { hero.drag = null; hero.mouse = null; });
    canvas.addEventListener('pointerleave', () => { hero.mouse = null; if (calm()) drawHero(); });

    if (calm()) {
      KINDS[kind].settle();
      drawHero();
    } else if (!hero.looping) {
      hero.looping = true;
      hero.last = performance.now();
      requestAnimationFrame(heroFrame);
    }
  }

  /* ---------- background lattice ----------
   * Dots carry waves from clicks and finished stages; overlapping waves interfere.
   * It redraws only while something is moving. */
  const GAP = 30, SPEED = 430, WIDTH = 95, WAVENUMBER = TAU / 58;
  const field = { cv: null, waves: [], mouse: null, glow: 0, moved: 0, looping: false, last: 0 };

  // Text that sits directly on the page. Dots fade out around it so it stays readable.
  // `floor` is the brightness left in the middle (the hero drawing only needs a dimmer backdrop).
  function quietZones() {
    const zones = [];
    for (const el of document.querySelectorAll('header > *, nav, .hero p, main > p, main > .toolbar, #hero')) {
      const b = el.getBoundingClientRect();
      if (b.bottom > -60 && b.top < innerHeight + 60) zones.push({ l: b.left, r: b.right, t: b.top, b: b.bottom, floor: el.id === 'hero' ? 0.3 : 0 });
    }
    return zones;
  }
  function openness(zones, x, y) {
    let open = 1;
    for (const z of zones) {
      const d = Math.hypot(Math.max(z.l - x, 0, x - z.r), Math.max(z.t - y, 0, y - z.b));
      if (d < 56) open = Math.min(open, Math.max(z.floor, (d - 10) / 46));
    }
    return Math.max(0, open);
  }

  function drawField(now) {
    const { cv } = field;
    const w = innerWidth, h = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const c = palette();
    // The wavefront's shape follows the subject: agents pass messages along grid lines
    // (diamond), convolution windows are square, quantum waves are round.
    const reach = { ase: (x, y) => Math.abs(x) + Math.abs(y), reai: (x, y) => Math.max(Math.abs(x), Math.abs(y)) }[
      document.documentElement.dataset.theme] || Math.hypot;
    const quiet = new Path2D();
    const zones = quietZones();
    for (let y = GAP / 2; y < h; y += GAP) {
      for (let x = GAP / 2; x < w; x += GAP) {
        const open = openness(zones, x, y);
        if (open < 0.05) continue;
        let amp = 0;
        for (const wave of field.waves) {
          const age = (now - wave.start) / 1000;
          const dx = x - wave.x, dy = y - wave.y;
          const off = reach(dx, dy) - SPEED * age;
          if (age < 0 || Math.abs(off) > WIDTH * 2.2) continue;
          amp += wave.power * Math.exp(-age * 1.5 - (off / WIDTH) ** 2) * Math.cos(off * WAVENUMBER);
        }
        if (field.glow > 0.01) {
          const d2 = (x - field.mouse.x) ** 2 + (y - field.mouse.y) ** 2;
          if (d2 < 90000) amp += 0.4 * field.glow * Math.exp(-d2 / 16000);
        }
        const a = Math.min(1, Math.abs(amp)) * open;
        if (a < 0.04) { quiet.rect(x - 0.9, y - 0.9, 1.8, 1.8); continue; }
        g.globalAlpha = 0.22 + a * 0.78;
        g.fillStyle = amp > 0 ? c.ramp[1 + Math.min(3, Math.floor(a * 4))] : c.cold;
        g.beginPath(); g.arc(x, y, 0.9 + a * 3.2, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 0.26;
    g.fillStyle = c.cold;
    g.fill(quiet);
  }

  function fieldFrame(now) {
    const dt = delta(now, field.last);
    field.last = now;
    field.waves = field.waves.filter((w) => now - w.start < 3200);
    const wanted = now - field.moved < 500 ? 1 : 0;
    field.glow += (wanted - field.glow) * (1 - Math.exp(-dt * 6));
    drawField(now);
    if (field.waves.length || wanted || field.glow > 0.01) requestAnimationFrame(fieldFrame);
    else field.looping = false;
  }
  function wakeField() {
    if (field.looping || calm()) return;
    field.looping = true;
    field.last = performance.now();
    requestAnimationFrame(fieldFrame);
  }
  function ripple(x, y, power = 1) {
    if (calm()) return;
    field.waves.push({ x, y, power, start: performance.now() });
    if (field.waves.length > 8) field.waves.shift();
    wakeField();
  }

  function startField() {
    field.cv = document.createElement('canvas');
    field.cv.className = 'fx-field';
    field.cv.setAttribute('aria-hidden', 'true');
    document.body.prepend(field.cv);
    addEventListener('resize', () => { drawField(performance.now()); if (calm() && hero.canvas?.isConnected) drawHero(); });
    let queued = false; // the quiet zones move with the page
    addEventListener('scroll', () => {
      if (queued || field.looping) return;
      queued = true;
      requestAnimationFrame((now) => { queued = false; drawField(now); });
    }, { passive: true });
    document.fonts?.addEventListener('loadingdone', refresh); // new font, new text sizes
    addEventListener('pointerdown', (e) => ripple(e.clientX, e.clientY, 0.7));
    addEventListener('pointermove', (e) => {
      field.mouse = { x: e.clientX, y: e.clientY };
      field.moved = performance.now();
      wakeField();
      const card = e.target.closest?.('.card'); // light that follows the pointer across a card
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  }

  // Call after the theme or colour scheme changes.
  function refresh() {
    colors = null;
    if (!field.looping) drawField(performance.now());
    if (calm() && hero.canvas?.isConnected) drawHero();
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refresh);

  /* ---------- particle burst ---------- */
  let layer = null, bits = [];

  function burst(x, y, power = 1) {
    if (calm()) return;
    const c = palette();
    const tints = [...c.ramp.slice(1), c.accent];
    const idle = !bits.length;
    if (!layer) {
      layer = document.createElement('canvas');
      layer.className = 'fx-layer';
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
    const count = Math.round(42 * power);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, v = (90 + Math.random() * 300) * Math.sqrt(power);
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.5 + Math.random() * 2.8, life: 1, color: tints[i % tints.length] });
    }
    [160, 95].forEach((ring, i) => bits.push({ x, y, ring: ring * Math.sqrt(power), life: 1, color: tints[3 - i] }));
    if (!idle) return;

    layer.width = innerWidth;
    layer.height = innerHeight;
    const g = layer.getContext('2d');
    let last = performance.now();
    const frame = (now) => {
      const dt = delta(now, last, 0.04);
      last = now;
      g.clearRect(0, 0, layer.width, layer.height);
      for (const b of bits) {
        b.life -= dt * 1.1;
        const life = Math.max(0, b.life);
        g.globalAlpha = life;
        g.beginPath();
        if (b.ring) {
          g.strokeStyle = b.color;
          g.lineWidth = 2.5;
          g.arc(b.x, b.y, b.ring * (1 - life ** 3), 0, TAU);
          g.stroke();
        } else {
          g.moveTo(b.x, b.y);
          b.vx *= 1 - dt * 2.4;
          b.vy = b.vy * (1 - dt * 2.4) + 120 * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          g.lineTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03);
          g.lineCap = 'round';
          g.strokeStyle = b.color;
          g.lineWidth = b.r * 2 * life;
          g.stroke();
        }
      }
      bits = bits.filter((b) => b.life > 0);
      if (bits.length) requestAnimationFrame(frame);
      else g.clearRect(0, 0, layer.width, layer.height);
    };
    requestAnimationFrame(frame);
  }

  function burstFrom(el, power) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, power);
    ripple(r.left + r.width / 2, r.top + r.height / 2, 0.8 + power * 0.4);
  }

  /* ---------- small helpers ---------- */
  // Views are rebuilt as HTML, so CSS transitions never see the old value.
  // Remember it here and animate from it.
  const seen = new Map();

  function settle(scope) {
    for (const el of scope.querySelectorAll('[data-fill]')) {
      const [key, value] = [el.dataset.fill, Number(el.dataset.value)];
      const from = seen.get(key) ?? 0;
      seen.set(key, value);
      if (from !== value && !calm()) {
        el.animate([{ transform: `scaleX(${from})` }, { transform: `scaleX(${value})` }],
          { duration: 800, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }
    for (const el of scope.querySelectorAll('[data-count]')) {
      const to = Number(el.dataset.count);
      const from = seen.get('count') ?? 0;
      seen.set('count', to);
      if (from === to || calm()) continue;
      const start = performance.now();
      const frame = (now) => {
        const t = Math.min(1, Math.max(0, now - start) / 900);
        el.textContent = Math.round(from + (to - from) * (1 - (1 - t) ** 3));
        if (t < 1 && el.isConnected) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }

  // The highlight glides from the previously active tab to the new one.
  let tab = null;
  function slideTab(mark) {
    const to = { x: mark.parentElement.offsetLeft, w: mark.parentElement.offsetWidth };
    if (tab && tab.x !== to.x && !calm()) {
      mark.animate([{ transform: `translateX(${tab.x - to.x}px)`, width: `${tab.w}px` }, { transform: 'none', width: `${to.w}px` }],
        { duration: 420, easing: 'cubic-bezier(.3,1.25,.4,1)' });
    }
    tab = to;
  }

  function pop(el) {
    if (el && !calm()) el.animate([{ transform: 'scale(.86)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 340, easing: 'ease-out' });
  }

  function transition(update) {
    if (!document.startViewTransition || calm()) return update();
    document.startViewTransition(update).ready.catch(() => {}); // skipped transitions still update
  }

  // The new subject's world opens as a circle from the button that was pressed.
  function reveal(el, update) {
    const html = document.documentElement;
    if (!el || !document.startViewTransition || calm()) return update();
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    html.classList.add('swap');
    const vt = document.startViewTransition(update);
    vt.ready.then(() => {
      const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      html.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
        { duration: 750, easing: 'cubic-bezier(.5,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
    vt.finished.finally(() => html.classList.remove('swap'));
  }

  let toastTimer;
  function toast(text) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.append(el);
    }
    el.textContent = text;
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  startField();
  root.Fx = { showHero, burstFrom, settle, slideTab, pop, transition, reveal, refresh, toast, step };
})(window);
