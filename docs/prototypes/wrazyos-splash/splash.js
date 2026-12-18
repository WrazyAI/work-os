/* WrazyOS Splash Lab — four standalone splash→app prototypes. */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutQuint = (t) => 1 - Math.pow(1 - t, 5);
  const pad = (n) => String(n).padStart(2, "0");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = new URLSearchParams(window.location.search);

  const app = $("#app-mock");
  const scenes = $$(".scene");
  const tabs = $$("[data-goto]");
  const live = $("#live-region");
  const labReplay = $("#lab-replay");
  const labSkip = $("#lab-skip");
  const cursor = $("#cursor");
  const beam = $("#reveal-beam");
  const sceneNames = ["Overture", "Liquid W", "Day Deck", "Boot Ritual"];

  let current = 0;
  let currentRun = null;

  /* ── Run context: cancels timers, intervals, frames and listeners ───────── */
  function createRun() {
    const run = {
      cancelled: false,
      timers: [],
      intervals: [],
      rafs: [],
      cleanups: [],
      later(fn, ms) {
        const id = window.setTimeout(() => { if (!run.cancelled) fn(); }, ms);
        run.timers.push(id);
        return id;
      },
      every(fn, ms) {
        const id = window.setInterval(() => { if (!run.cancelled) fn(); }, ms);
        run.intervals.push(id);
        return id;
      },
      raf(fn) {
        const id = window.requestAnimationFrame((now) => { if (!run.cancelled) fn(now); });
        run.rafs.push(id);
        return id;
      },
      on(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        run.cleanups.push(() => target.removeEventListener(type, handler, options));
      },
      stop() {
        run.cancelled = true;
        run.timers.forEach((id) => window.clearTimeout(id));
        run.intervals.forEach((id) => window.clearInterval(id));
        run.rafs.forEach((id) => window.cancelAnimationFrame(id));
        run.cleanups.forEach((fn) => { try { fn(); } catch (_) { /* noop */ } });
        run.timers = [];
        run.intervals = [];
        run.rafs = [];
        run.cleanups = [];
      },
    };
    return run;
  }

  function tween(run, duration, onUpdate, ease = (t) => t) {
    return new Promise((resolve) => {
      const start = performance.now();
      const step = (now) => {
        if (run.cancelled) return resolve(false);
        const p = clamp((now - start) / duration);
        onUpdate(ease(p), p);
        if (p < 1) {
          const id = window.requestAnimationFrame(step);
          run.rafs.push(id);
        } else {
          resolve(true);
        }
      };
      const id = window.requestAnimationFrame(step);
      run.rafs.push(id);
    });
  }

  function resetApp() {
    app.style.zIndex = "";
    app.style.clipPath = "";
    app.style.opacity = "";
    app.style.transform = "";
    app.style.filter = "";
    beam.style.opacity = "0";
    beam.style.left = "0px";
  }

  function clearScene(scene) {
    scene.classList.remove("is-active", "is-exiting", "is-revealed");
    scene.style.removeProperty("--mx");
    scene.style.removeProperty("--my");
    $$(".splash", scene).forEach((splash) => splash.classList.remove("is-exiting"));
  }

  function finishScene(index, message) {
    const scene = scenes[index];
    resetApp();
    scene.classList.remove("is-exiting");
    scene.classList.add("is-revealed");
    if (currentRun) currentRun.stop();
    document.body.classList.remove("is-dragging");
    live.textContent = message || `${sceneNames[index]} complete. Workspace revealed.`;
  }

  function getCleanName(index) {
    return sceneNames[index];
  }

  /* ── Shared cursor + parallax ───────────────────────────────────────────── */
  const cursorState = { x: window.innerWidth / 2, y: window.innerHeight / 2, tx: window.innerWidth / 2, ty: window.innerHeight / 2 };
  let cursorRaf = 0;
  function drawCursor() {
    cursorState.x = lerp(cursorState.x, cursorState.tx, 0.24);
    cursorState.y = lerp(cursorState.y, cursorState.ty, 0.24);
    cursor.style.transform = `translate3d(${cursorState.x}px, ${cursorState.y}px, 0)`;
    cursorRaf = window.requestAnimationFrame(drawCursor);
  }
  if (!reducedMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) drawCursor();

  window.addEventListener("pointermove", (event) => {
    cursorState.tx = event.clientX;
    cursorState.ty = event.clientY;
    const scene = scenes[current];
    if (!scene) return;
    const nx = (event.clientX / window.innerWidth - 0.5) * 2;
    const ny = (event.clientY / window.innerHeight - 0.5) * 2;
    scene.style.setProperty("--mx", nx.toFixed(3));
    scene.style.setProperty("--my", ny.toFixed(3));
  }, { passive: true });
  window.addEventListener("pointerdown", () => { cursorState.tx = cursorState.tx; }, { passive: true });
  document.addEventListener("pointerleave", () => { cursor.style.opacity = "0"; });
  document.addEventListener("pointerenter", () => { cursor.style.opacity = "1"; });

  /* ── 01 · OVERTURE ─────────────────────────────────────────────────────── */
  function startOverture(scene, run) {
    const progress = $(".ov-progress i", scene);
    const count = $(".ov-count", scene);
    const stageLine = $(".ov-stage-line", scene);
    const duration = reducedMotion ? 1200 : 3800;
    const start = performance.now();
    let startedExit = false;

    const tick = (now) => {
      const p = clamp((now - start) / duration);
      if (progress) progress.style.transform = `scaleX(${p})`;
      if (count) count.textContent = pad(Math.floor(p * 100));
      if (stageLine && p > 0.48 && stageLine.textContent !== "Reading your schedule and workday") {
        stageLine.textContent = "Reading your schedule and workday";
      }
      if (p >= 1 && !startedExit) {
        startedExit = true;
        beginExit();
        return;
      }
      if (!startedExit) run.raf(tick);
    };
    run.raf(tick);

    async function beginExit() {
      scene.classList.add("is-exiting");
      const ok = await tween(run, reducedMotion ? 180 : 920, (e) => {
        app.style.zIndex = "8";
        app.style.clipPath = `circle(${(e * 148).toFixed(2)}% at 50% 46%)`;
      }, easeInOutCubic);
      if (!ok) return;
      finishScene(0, "Overture complete. Workspace revealed.");
    }

    return () => {
      startedExit = true;
    };
  }

  /* ── 02 · LIQUID W ─────────────────────────────────────────────────────── */
  const liquid = { gl: null, program: null, buffer: null, uniforms: {}, canvas: null, scene: null };

  const VERT = `
    attribute vec2 aPos;
    void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
  `;
  const FRAG = `
    precision highp float;
    uniform vec2 uRes;
    uniform float uTime;
    uniform vec2 uMouse;
    uniform float uIntro;
    uniform float uReveal;

    const vec3 TEAL = vec3(0.31, 0.82, 0.66);
    const vec3 LIME = vec3(0.72, 1.0, 0.35);
    const vec3 INDIGO = vec3(0.42, 0.30, 0.95);

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.03 + vec2(13.7, 7.1);
        a *= 0.5;
      }
      return v;
    }
    vec2 rot(vec2 p, float a) {
      float c = cos(a);
      float s = sin(a);
      return mat2(c, -s, s, c) * p;
    }
    float sdSeg(vec2 p, vec2 a, vec2 b) {
      vec2 pa = p - a;
      vec2 ba = b - a;
      float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
      return length(pa - ba * h);
    }
    float sdW(vec2 p) {
      float d = 1e5;
      d = min(d, sdSeg(p, vec2(-0.43, 0.31), vec2(-0.22, -0.33)));
      d = min(d, sdSeg(p, vec2(-0.22, -0.33), vec2(-0.01, 0.03)));
      d = min(d, sdSeg(p, vec2(-0.01, 0.03), vec2(0.21, -0.33)));
      d = min(d, sdSeg(p, vec2(0.21, -0.33), vec2(0.41, 0.31)));
      return d;
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
      vec2 mouse = (uMouse - 0.5) * vec2(uRes.x / min(uRes.x, uRes.y), -uRes.y / min(uRes.x, uRes.y)) * 2.0;
      float t = uTime;

      vec2 p = uv * 1.72;
      p += 0.21 * vec2(
        fbm(p * 1.3 + vec2(t * 0.08, -t * 0.05)),
        fbm(p * 1.3 + vec2(4.1 - t * 0.06, 2.3 + t * 0.04))
      );
      float n1 = fbm(p * 1.24 + vec2(t * 0.1, 0.0));
      float n2 = fbm(p * 2.06 - vec2(0.0, t * 0.08));

      vec3 col = mix(vec3(0.014, 0.026, 0.029), vec3(0.035, 0.09, 0.08), smoothstep(0.18, 0.9, n1));
      col += TEAL * smoothstep(0.55, 0.94, n2) * 0.23;
      col += INDIGO * smoothstep(0.6, 0.95, fbm(p * 1.4 + vec2(7.0, t * 0.06))) * 0.14;

      float md = length(uv - mouse);
      col += TEAL * exp(-md * 4.5) * 0.16;
      col += TEAL * 0.045 * sin(md * 18.0 - t * 2.1) * exp(-md * 3.2);

      float intro = smoothstep(0.0, 1.0, uIntro);
      vec2 wuv = rot(uv, (1.0 - intro) * -0.35 + sin(t * 0.28) * 0.025);
      wuv /= mix(0.82, 1.0, intro);
      vec2 warp = vec2(fbm(wuv * 3.4 + t * 0.18), fbm(wuv * 3.4 - t * 0.15 + 5.2)) - 0.5;
      vec2 wuv2 = wuv + warp * 0.03;
      float d = sdW(wuv2);
      float thick = 0.088;
      float body = smoothstep(thick, thick - 0.006, d);
      float rim = smoothstep(thick + 0.05, thick, d) * (1.0 - body);

      float flow = fbm(wuv2 * 3.2 + vec2(t * 0.18, -t * 0.1));
      float fres = smoothstep(-0.42, 0.46, wuv2.y + (flow - 0.5) * 0.35);
      float waveA = max(0.0, sin(wuv2.x * 23.0 + flow * 7.0 + t * 1.1));
      float waveB = waveA * waveA;
      waveB = waveB * waveB * waveA;
      vec3 chrome = mix(vec3(0.04, 0.14, 0.13), TEAL, smoothstep(0.1, 0.65, flow));
      chrome = mix(chrome, LIME, smoothstep(0.55, 0.95, flow) * 0.6);
      chrome = mix(chrome, vec3(0.86, 1.0, 0.98), waveB * 0.5);
      chrome = mix(vec3(0.01, 0.03, 0.03), chrome, smoothstep(0.0, 0.9, fres + 0.2));

      col = mix(col, chrome, body * intro);
      col += TEAL * exp(-max(d - thick, 0.0) * 13.0) * 0.33 * intro;
      col += LIME * rim * 0.65 * intro;
      float rimFall = max(0.0, 1.0 - abs(d - thick + 0.018) * 70.0);
      float spec = rimFall * rimFall * rimFall;
      col += vec3(0.85, 1.0, 0.92) * spec * 0.33 * smoothstep(0.3, 1.0, intro);

      col += (hash(gl_FragCoord.xy + fract(t) * 31.0) - 0.5) * 0.025;
      float vig = smoothstep(1.35, 0.35, length(uv * vec2(0.86, 1.0)));
      col *= mix(0.62, 1.0, vig);

      float edge = length(uv) * (1.0 + 0.22 * fbm(uv * 3.0 + vec2(t * 0.2, 0.0)))
        + 0.035 * sin(atan(uv.y, uv.x) * 5.0 + t * 0.8);
      float cutoff = mix(-0.35, 1.85, smoothstep(0.0, 1.0, uReveal));
      float alpha = smoothstep(cutoff, cutoff + 0.16, edge);
      alpha = mix(1.0, alpha, step(0.001, uReveal));
      float edgeGlow = smoothstep(0.0, 1.0, uReveal) * exp(-abs(edge - cutoff) * 11.0);
      col += mix(TEAL, LIME, 0.45) * edgeGlow * 1.8;

      gl_FragColor = vec4(col * alpha, alpha);
    }
  `;

  function createLiquidContext(canvas) {
    const attrs = { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" };
    const gl = canvas.getContext("webgl", attrs) || canvas.getContext("experimental-webgl", attrs);
    if (!gl) return null;
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn("Liquid W shader error:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("Liquid W link error:", gl.getProgramInfoLog(program));
      return null;
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.useProgram(program);
    const loc = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return {
      gl,
      program,
      buffer,
      uniforms: {
        uRes: gl.getUniformLocation(program, "uRes"),
        uTime: gl.getUniformLocation(program, "uTime"),
        uMouse: gl.getUniformLocation(program, "uMouse"),
        uIntro: gl.getUniformLocation(program, "uIntro"),
        uReveal: gl.getUniformLocation(program, "uReveal"),
      },
      mouse: [0.5, 0.5],
      width: 0,
      height: 0,
    };
  }

  function resizeLiquid(canvas, ctx) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.gl.viewport(0, 0, w, h);
  }

  function drawLiquid(ctx, time, intro, reveal) {
    const { gl, program, uniforms } = ctx;
    gl.useProgram(program);
    gl.uniform2f(uniforms.uRes, ctx.width || window.innerWidth, ctx.height || window.innerHeight);
    gl.uniform1f(uniforms.uTime, time);
    gl.uniform2f(uniforms.uMouse, ctx.mouse[0], ctx.mouse[1]);
    gl.uniform1f(uniforms.uIntro, intro);
    gl.uniform1f(uniforms.uReveal, reveal);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function startLiquid(scene, run) {
    const canvas = $("#liquid-canvas", scene);
    const stageEl = $(".liquid-stage", scene);
    const pctEl = $(".liquid-pct", scene);
    const splash = $(".liquid-splash", scene);
    const duration = reducedMotion ? 1300 : 4100;
    const ctx = createLiquidContext(canvas);
    if (!ctx) {
      scene.classList.add("no-webgl");
      const progress = $(".liquid-pct", scene);
      const start = performance.now();
      let exitStarted = false;
      const tick = (now) => {
        const p = clamp((now - start) / duration);
        if (progress) progress.textContent = pad(Math.floor(p * 100));
        if (p >= 1 && !exitStarted) {
          exitStarted = true;
          splash.classList.add("is-exiting");
          tween(run, 400, () => { app.style.zIndex = "8"; app.style.opacity = String(1); }).then(() => finishScene(1));
        } else if (!exitStarted) run.raf(tick);
      };
      run.raf(tick);
      return () => { exitStarted = true; };
    }

    const resize = () => {
      resizeLiquid(canvas, ctx);
      ctx.width = canvas.width;
      ctx.height = canvas.height;
    };
    resize();
    run.on(window, "resize", resize);
    run.on(scene, "pointermove", (event) => {
      const rect = canvas.getBoundingClientRect();
      ctx.mouse[0] = clamp((event.clientX - rect.left) / rect.width);
      ctx.mouse[1] = clamp(1 - (event.clientY - rect.top) / rect.height);
    }, { passive: true });

    const start = performance.now();
    let exitStarted = false;
    let revealStart = 0;
    let stageSwapped = false;
    let animatedTime = 0;
    let lastNow = start;

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      const elapsed = now - start;
      const p = clamp(elapsed / duration);
      if (!reducedMotion) animatedTime += dt;
      const intro = reducedMotion ? 1 : easeOutCubic(clamp(elapsed / 1300));
      let reveal = 0;
      if (exitStarted) {
        reveal = reducedMotion ? clamp((now - revealStart) / 160) : easeInOutCubic(clamp((now - revealStart) / 980));
      }
      if (ctx.uniforms.uRes) drawLiquid(ctx, reducedMotion ? 6.4 : animatedTime, intro, reveal);
      if (pctEl) pctEl.textContent = pad(Math.floor(p * 100));
      if (stageEl && !stageSwapped && elapsed > 1750) {
        stageSwapped = true;
        stageEl.textContent = "READING YOUR SCHEDULE AND WORKDAY";
      }
      if (exitStarted) {
        if (reveal >= 1) {
          finishScene(1, "Liquid W complete. Workspace revealed.");
          return;
        }
      } else if (p >= 1) {
        exitStarted = true;
        revealStart = now;
        scene.classList.add("is-exiting");
        splash.classList.add("is-exiting");
      }
      run.raf(tick);
    };
    run.raf(tick);

    return () => { exitStarted = true; };
  }

  /* ── 03 · DAY DECK ─────────────────────────────────────────────────────── */
  const W_SMALL = `<svg viewBox="0 0 32 32" aria-hidden="true"><use href="#wrazy-w-glyph" /></svg>`;

  const DECK_CARDS = [
    {
      key: "today",
      name: "TODAY",
      blurb: "The day, at a glance",
      html: `
        <div class="day-card-top"><span>My Day / 09:41</span><span class="day-card-mark">${W_SMALL}</span></div>
        <h3>Good afternoon, David.</h3>
        <p class="day-card-sub">A calm look at what is moving today.</p>
        <div class="day-card-body day-today-body">
          <div class="day-ring"><strong>58%</strong><small>on pace</small></div>
          <div style="display:grid;gap:7px;">
            <div class="day-task"><i class="is-done">✓</i><span>Review the 2:17 recap</span></div>
            <div class="day-task"><i class="is-done">✓</i><span>Send handoff notes</span></div>
            <div class="day-task"><i></i><span>Confirm launch checklist</span></div>
          </div>
        </div>
        <div class="day-card-foot"><span>4 commitments</span><span>Open My Day →</span></div>`,
    },
    {
      key: "focus",
      name: "FOCUS",
      blurb: "One clear first move",
      html: `
        <div class="day-card-top"><span>Focus / 01</span><span class="day-card-mark">${W_SMALL}</span></div>
        <h3>First move.</h3>
        <p class="day-card-sub">Ship the clearer workday experience.</p>
        <div class="day-card-body" style="display:grid;place-items:center;">
          <div class="day-focus-target"><span></span><span></span><span></span><b>↗</b></div>
        </div>
        <div class="day-card-foot"><span>Pinned by you</span><span>52% complete</span></div>`,
    },
    {
      key: "recap",
      name: "RECAPS",
      blurb: "Your work, retold",
      html: `
        <div class="day-card-top"><span>Recap / 2:17–3:17 PM</span><span class="day-card-mark">${W_SMALL}</span></div>
        <h3>Work, retold.</h3>
        <p class="day-card-sub">A quiet read of the last hour.</p>
        <div class="day-card-body">
          <div class="day-timeline">
            <div><span>2:17</span><i></i></div>
            <div><span>2:38</span><i></i></div>
            <div><span>2:54</span><i></i></div>
          </div>
          <div class="day-mini-stats" style="margin-top:auto;">
            <div><strong>3</strong><small>frames</small></div>
            <div><strong>2</strong><small>commits</small></div>
          </div>
        </div>
        <div class="day-card-foot"><span>Not reviewed yet</span><span>Review recap →</span></div>`,
    },
    {
      key: "tasks",
      name: "TASKS",
      blurb: "Close the loop",
      html: `
        <div class="day-card-top"><span>Tasks / 4 open</span><span class="day-card-mark">${W_SMALL}</span></div>
        <h3>Close the loop.</h3>
        <p class="day-card-sub">The next small moves, already in order.</p>
        <div class="day-card-body">
          <div class="day-task"><i class="is-done">✓</i><span>Review the 2:17 recap</span></div>
          <div class="day-task"><i class="is-done">✓</i><span>Send handoff notes</span></div>
          <div class="day-task"><i></i><span>Confirm launch checklist</span></div>
          <div class="day-task"><i></i><span>Write the end-of-day summary</span></div>
        </div>
        <div class="day-card-foot"><span>2 done · 2 next</span><span>Open tasks →</span></div>`,
    },
    {
      key: "insights",
      name: "INSIGHTS",
      blurb: "Outcomes over activity",
      html: `
        <div class="day-card-top"><span>Insights / 7 days</span><span class="day-card-mark">${W_SMALL}</span></div>
        <h3>Momentum.</h3>
        <p class="day-card-sub">The record of what actually moved.</p>
        <div class="day-card-body" style="display:flex;flex-direction:column;">
          <div class="day-chart">
            <i style="height:38%"></i><i style="height:56%"></i><i style="height:42%"></i><i style="height:72%"></i><i style="height:64%"></i><i style="height:88%"></i><i class="is-hot" style="height:71%"></i>
          </div>
          <div class="day-chart-legend"><span>Thu</span><span>Today</span></div>
          <div class="day-mini-stats" style="margin-top:auto;">
            <div><strong>18</strong><small>outcomes</small></div>
            <div><strong>83%</strong><small>on plan</small></div>
          </div>
        </div>
        <div class="day-card-foot"><span>Daily record</span><span>Open insights →</span></div>`,
    },
  ];

  function startDeck(scene, run) {
    const track = $("#deck-track", scene);
    const stage = $(".deck-stage", scene);
    const splash = $(".deck-splash", scene);
    const indexEl = $("#deck-index", scene);
    const nameEl = $("#deck-name", scene);
    const blurbEl = $("#deck-blurb", scene);
    const pctEl = $("#deck-pct", scene);
    const duration = reducedMotion ? 1500 : 4400;

    track.innerHTML = DECK_CARDS.map((card) => (
      `<article class="day-card day-card--${card.key}" data-card="${card.key}"><div class="day-card-inner">${card.html}</div></article>`
    )).join("");
    const cards = $$(".day-card", track);

    const deck = {
      pos: -1.75,
      target: 0,
      velocity: 0,
      dragging: false,
      lastX: 0,
      interacted: false,
      lastInteract: 0,
      gap: 220,
      exiting: false,
      exitStart: 0,
    };

    const measure = () => {
      const w = cards[0]?.offsetWidth || 280;
      deck.gap = Math.min(w * 0.86, Math.max(210, window.innerWidth * 0.28));
    };
    measure();
    run.on(window, "resize", measure);

    const setCaption = () => {
      const n = DECK_CARDS.length;
      const idx = ((Math.round(deck.pos) % n) + n) % n;
      const card = DECK_CARDS[idx];
      if (indexEl) indexEl.textContent = `000${idx + 1}`;
      if (nameEl) nameEl.textContent = card.name;
      if (blurbEl) blurbEl.textContent = card.blurb;
    };

    const render = (now) => {
      const n = cards.length;
      const time = now / 1000;
      cards.forEach((card, i) => {
        let d = ((i - deck.pos) % n + n) % n;
        if (d > n / 2) d -= n;
        const ad = Math.abs(d);
        const x = d * deck.gap;
        const y = Math.sin(time * 1.25 + i * 1.3) * 4 - Math.min(ad, 2) * 5;
        const z = -Math.min(ad, 2.5) * 175;
        const rotY = -d * 15;
        const scale = 1 - Math.min(ad, 2.5) * 0.075;
        const opacity = ad > 2.4 ? 0 : Math.max(0, 1 - Math.max(0, ad - 1.35) * 0.55);
        card.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${rotY.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        card.style.opacity = opacity.toFixed(3);
        card.style.zIndex = String(Math.round(100 - ad * 10));
      });
      setCaption();
    };

    const tick = (now) => {
      const elapsed = now - start;
      const p = clamp(elapsed / duration);
      if (pctEl) pctEl.textContent = `${pad(Math.floor(p * 100))}%`;

      if (!deck.dragging) {
        if (Math.abs(deck.velocity) > 0.0006) {
          deck.target += deck.velocity;
          deck.velocity *= 0.925;
          if (Math.abs(deck.velocity) <= 0.0006) {
            deck.velocity = 0;
            deck.target = Math.round(deck.target);
          }
        } else if (!deck.interacted) {
          const sway = reducedMotion ? 0 : Math.sin(now * 0.00052) * 0.17;
          deck.target += (Math.round(deck.target) + sway - deck.target) * 0.025;
        }
      }
      deck.pos += (deck.target - deck.pos) * (reducedMotion ? 0.2 : 0.085);
      render(now);

      const idleWait = reducedMotion ? 120 : 2200;
      if (!deck.exiting && p >= 1 && !deck.dragging && now - deck.lastInteract > idleWait) {
        deck.exiting = true;
        deck.exitStart = now;
        beginExit();
        run.raf(tick);
        return;
      }
      if (deck.exiting) {
        const ep = reducedMotion ? clamp((now - deck.exitStart) / 150) : clamp((now - deck.exitStart) / 920);
        const e = easeInOutCubic(ep);
        if (!revealRect) return;
        const { top, right, bottom, left, radius } = revealRect;
        app.style.zIndex = "8";
        app.style.clipPath = `inset(${(top * (1 - e)).toFixed(2)}px ${(right * (1 - e)).toFixed(2)}px ${(bottom * (1 - e)).toFixed(2)}px ${(left * (1 - e)).toFixed(2)}px round ${(radius * (1 - e)).toFixed(2)}px)`;
        if (ep >= 1) {
          finishScene(2, "Day Deck complete. Workspace revealed.");
          return;
        }
      }
      run.raf(tick);
    };

    let revealRect = null;
    function beginExit() {
      scene.classList.add("is-exiting");
      splash.classList.add("is-exiting");
      const n = cards.length;
      let nearest = ((Math.round(deck.pos) % n) + n) % n;
      let best = Infinity;
      cards.forEach((card, i) => {
        const d = Math.abs((((i - deck.pos) % n + n) % n) - (n / 2 > 0 ? 0 : 0));
        const cyclic = Math.min(((i - deck.pos) % n + n) % n, n - (((i - deck.pos) % n + n) % n));
        if (cyclic < best) { best = cyclic; nearest = i; }
      });
      const centerCard = cards[nearest] || cards[0];
      const rect = centerCard.getBoundingClientRect();
      revealRect = {
        top: Math.max(0, rect.top),
        right: Math.max(0, window.innerWidth - rect.right),
        bottom: Math.max(0, window.innerHeight - rect.bottom),
        left: Math.max(0, rect.left),
        radius: 26,
      };
    }

    const getGap = () => deck.gap;

    run.on(stage, "pointerdown", (event) => {
      if (deck.exiting || event.button !== 0) return;
      deck.dragging = true;
      deck.interacted = true;
      deck.lastInteract = performance.now();
      deck.lastX = event.clientX;
      deck.velocity = 0;
      try { stage.setPointerCapture(event.pointerId); } catch (_) { /* noop */ }
      document.body.classList.add("is-dragging");
      event.preventDefault();
    });
    run.on(stage, "pointermove", (event) => {
      if (!deck.dragging) return;
      const dx = event.clientX - deck.lastX;
      deck.lastX = event.clientX;
      deck.lastInteract = performance.now();
      const delta = -dx / getGap();
      deck.target += delta;
      deck.velocity = delta * 0.55;
    });
    const endDrag = (event) => {
      if (!deck.dragging) return;
      deck.dragging = false;
      deck.lastInteract = performance.now();
      document.body.classList.remove("is-dragging");
      try { stage.releasePointerCapture(event.pointerId); } catch (_) { /* noop */ }
    };
    run.on(stage, "pointerup", endDrag);
    run.on(stage, "pointercancel", endDrag);
    run.on(stage, "wheel", (event) => {
      if (deck.exiting) return;
      deck.interacted = true;
      deck.lastInteract = performance.now();
      deck.target += (Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY) / 260;
      event.preventDefault();
    }, { passive: false });

    const start = performance.now();
    run.raf(tick);
    return () => { deck.exiting = true; };
  }

  /* ── 04 · BOOT RITUAL ──────────────────────────────────────────────────── */
  const RITUAL_LINES = [
    "<b>wrazyos</b> boot ritual / build <em>0.5.71</em>",
    "› open local session ............. <b>ok</b>",
    "› workspace / wrazy labs ......... <b>ok</b>",
    "› read schedule + workday ........ <b>ok</b>",
    "› recall 214 memory records ...... <em>12ms</em>",
    "› wake otto + 3 agents ........... <em>live</em>",
    "› assemble your workspace ........ <b>ok</b>",
  ];
  const RITUAL_WORDS = ["PLAN", "DO THE WORK", "CLOSE THE LOOP", "MOVE FORWARD"];

  function startRitual(scene, run) {
    const log = $("#crit-log", scene);
    const pctEl = $("#crit-pct", scene);
    const bar = $(".crit-bar i", scene);
    const stageEl = $("#crit-stage", scene);
    const words = $$("#crit-words span", scene);
    const splash = $(".crit-splash", scene);
    const duration = reducedMotion ? 1300 : 4300;

    log.innerHTML = "";
    words.forEach((w, i) => w.classList.toggle("is-current", i === 0));

    let lineIdx = 0;
    const revealLine = () => {
      if (lineIdx >= RITUAL_LINES.length) return;
      const prev = log.querySelector(".crit-line.is-current");
      if (prev) prev.classList.remove("is-current");
      const line = document.createElement("div");
      line.className = "crit-line is-current";
      line.innerHTML = RITUAL_LINES[lineIdx];
      log.appendChild(line);
      lineIdx += 1;
      if (lineIdx === RITUAL_LINES.length) {
        stageEl.textContent = "OPENING YOUR WORKSPACE";
      }
      if (lineIdx < RITUAL_LINES.length) run.later(revealLine, reducedMotion ? 70 : 215);
    };
    revealLine();

    let wordIdx = 0;
    run.every(() => {
      if (wordIdx >= RITUAL_WORDS.length - 1) return;
      wordIdx += 1;
      words.forEach((w, i) => w.classList.toggle("is-current", i === wordIdx));
    }, reducedMotion ? 180 : 480);
    // keep cycling through the word set once the last word lands
    run.every(() => {
      if (wordIdx < RITUAL_WORDS.length - 1) return;
      wordIdx = 0;
      words.forEach((w, i) => w.classList.toggle("is-current", i === wordIdx));
    }, reducedMotion ? 240 : 1700);

    const start = performance.now();
    let exiting = false;
    const tick = (now) => {
      const elapsed = now - start;
      const p = clamp(elapsed / duration);
      if (bar) bar.style.width = `${(p * 100).toFixed(1)}%`;
      if (pctEl) pctEl.textContent = `${pad(Math.floor(p * 100))}%`;
      if (!exiting && p >= 1) {
        exiting = true;
        // land on the final word for the handoff
        words.forEach((w, i) => w.classList.toggle("is-current", i === RITUAL_WORDS.length - 1));
        scene.classList.add("is-exiting");
        splash.classList.add("is-exiting");
        const revealStart = now;
        const revealStep = (t) => {
          const rp = reducedMotion ? clamp((t - revealStart) / 140) : clamp((t - revealStart) / 900);
          const e = easeInOutCubic(rp);
          app.style.zIndex = "9";
          app.style.clipPath = `inset(0 ${((1 - e) * 100).toFixed(2)}% 0 0)`;
          beam.style.opacity = String(rp < 0.98 ? Math.sin(Math.PI * Math.min(1, rp * 1.05)) * 0.95 + 0.05 : 0);
          beam.style.left = `${(e * 100).toFixed(2)}%`;
          if (rp >= 1) {
            finishScene(3, "Boot Ritual complete. Workspace revealed.");
            return;
          }
          run.raf(revealStep);
        };
        run.raf(revealStep);
        return;
      }
      if (!exiting) run.raf(tick);
    };
    run.raf(tick);
    return () => { exiting = true; };
  }

  /* ── Scene orchestration ───────────────────────────────────────────────── */
  const SCENE_STARTERS = [startOverture, startLiquid, startDeck, startRitual];

  function selectScene(index, options = {}) {
    const target = clamp(index, 0, scenes.length - 1);
    if (currentRun) currentRun.stop();
    document.body.classList.remove("is-dragging");

    // reset every scene and the shared app stage
    scenes.forEach(clearScene);
    resetApp();
    const scene = scenes[target];
    const run = createRun();
    currentRun = run;
    current = target;

    const splash = $(".splash", scene);
    if (splash) splash.classList.remove("is-exiting");
    // force a reflow so CSS entrance animations restart when replaying the same scene
    void scene.offsetWidth;
    scene.classList.add("is-active");
    tabs.forEach((tab) => tab.setAttribute("aria-selected", String(Number(tab.dataset.goto) === target + 1)));
    const canvas = $("#liquid-canvas", scene);
    if (canvas) scene.classList.toggle("no-webgl", false);

    let skip = () => finishScene(target);
    if (!options.instant) skip = SCENE_STARTERS[target](scene, run) || skip;
    scene._skip = skip;
    if (options.instant) finishScene(target);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("scene", String(target + 1));
      window.history.replaceState(null, "", url);
    } catch (_) { /* file:// may reject history updates */ }
    live.textContent = `${getCleanName(target)} splash playing.`;
  }

  function skipCurrent() {
    const scene = scenes[current];
    if (!scene) return;
    if (scene.classList.contains("is-revealed")) return;
    if (currentRun) currentRun.stop();
    resetApp();
    finishScene(current, `${getCleanName(current)} skipped. Workspace revealed.`);
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => selectScene(Number(tab.dataset.goto) - 1));
  });
  labReplay.addEventListener("click", () => selectScene(current));
  labSkip.addEventListener("click", skipCurrent);

  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key >= "1" && key <= "4") {
      selectScene(Number(key) - 1);
    } else if (key === "r") {
      selectScene(current);
    } else if (key === "s") {
      skipCurrent();
    } else if (key === "h") {
      document.body.classList.toggle("chrome-hidden");
    } else if (key === "escape") {
      skipCurrent();
    }
  });

  if (params.get("clean") === "1" || params.get("clean") === "true") document.body.classList.add("chrome-hidden");
  const requested = Number(params.get("scene") || "1");
  const startIndex = Number.isFinite(requested) && requested >= 1 && requested <= scenes.length ? requested - 1 : 0;
  selectScene(startIndex);
})();
