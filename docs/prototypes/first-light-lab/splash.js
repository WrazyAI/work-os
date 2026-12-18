/* Work OS — First Light Lab
   Four interactive desktop splash concepts for the Work OS Companion.
   Standalone prototype: no network requests, no production wiring. */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const pad = (n) => String(n).padStart(2, "0");
  const mod = (n, m) => ((n % m) + m) % m;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const params = new URLSearchParams(window.location.search);

  const app = $("#app-mock");
  const scenes = $$(".scene");
  const tabs = $$("[data-goto]");
  const live = $("#live-region");
  const labReplay = $("#lab-replay");
  const labSkip = $("#lab-skip");
  const cursor = $("#cursor");
  const cursorLabel = $("#cursor-label");
  const beam = $("#reveal-beam");
  const sceneNames = ["First Light", "Liquid Orbit", "Day Deck", "Boot Ritual"];

  let current = 0;
  let currentRun = null;

  /* ══════════════════════════════════════════════════════════════════════
     RUN CONTEXT
     ══════════════════════════════════════════════════════════════════════ */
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

  /* ══════════════════════════════════════════════════════════════════════
     APP STAGE HELPERS
     ══════════════════════════════════════════════════════════════════════ */
  function resetApp() {
    app.style.zIndex = "";
    app.style.clipPath = "";
    app.style.opacity = "";
    app.style.transform = "";
    app.style.filter = "";
    app.setAttribute("aria-hidden", "true");
    app.setAttribute("inert", "");
    beam.style.opacity = "0";
    beam.style.left = "0px";
    document.body.classList.remove("is-dragging");
    cursor.classList.remove("is-dragging", "is-down");
  }

  function clearScene(scene) {
    scene.classList.remove("is-active", "is-exiting", "is-revealed", "no-webgl");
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
    app.removeAttribute("inert");
    app.removeAttribute("aria-hidden");
    live.textContent = message || `${sceneNames[index]} complete. Desktop workspace revealed.`;
  }

  function revealAppWithClip(index, rect, run, duration, message, onFrame) {
    const radius = Math.max(1, rect.radius || 0);
    app.style.zIndex = "40";
    const apply = (e) => {
      const top = (rect.top * (1 - e)).toFixed(2);
      const right = (rect.right * (1 - e)).toFixed(2);
      const bottom = (rect.bottom * (1 - e)).toFixed(2);
      const left = (rect.left * (1 - e)).toFixed(2);
      const r = (radius * (1 - e)).toFixed(2);
      app.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px round ${r}px)`;
      if (onFrame) onFrame(e);
    };
    apply(0);
    return tween(run, duration, (e) => apply(e), easeInOutCubic).then((ok) => {
      if (ok) finishScene(index, message);
    });
  }

  /* ══════════════════════════════════════════════════════════════════════
     CURSOR + POINTER PARALLAX
     ══════════════════════════════════════════════════════════════════════ */
  const cursorState = {
    x: window.innerWidth / 2, y: window.innerHeight / 2,
    tx: window.innerWidth / 2, ty: window.innerHeight / 2,
    shown: true,
  };
  let cursorRaf = 0;
  function drawCursor() {
    cursorState.x = lerp(cursorState.x, cursorState.tx, reducedMotion ? 1 : 0.22);
    cursorState.y = lerp(cursorState.y, cursorState.ty, reducedMotion ? 1 : 0.22);
    cursor.style.transform = `translate3d(${cursorState.x.toFixed(2)}px, ${cursorState.y.toFixed(2)}px, 0)`;
    cursorRaf = window.requestAnimationFrame(drawCursor);
  }
  if (!reducedMotion && finePointer) drawCursor();

  function setCursorLabel(text) {
    if (!cursorLabel) return;
    if (text) {
      cursorLabel.textContent = text;
      cursor.classList.add("is-label");
    } else {
      cursor.classList.remove("is-label");
    }
  }

  window.addEventListener("pointermove", (event) => {
    cursorState.tx = event.clientX;
    cursorState.ty = event.clientY;
    cursorState.shown = true;
    cursor.style.opacity = "1";
    const scene = scenes[current];
    if (!scene) return;
    const nx = (event.clientX / window.innerWidth - 0.5) * 2;
    const ny = (event.clientY / window.innerHeight - 0.5) * 2;
    scene.style.setProperty("--mx", nx.toFixed(3));
    scene.style.setProperty("--my", ny.toFixed(3));

    if (document.body.classList.contains("chrome-hidden")) return;
    if (deckRuntime) {
      deckRuntime.updatePointer(event);
    }
    const target = event.target instanceof Element ? event.target : null;
    if (scene.classList.contains("is-revealed")) {
      if (target && (target.closest("button") || target.closest("a"))) setCursorLabel("");
      else setCursorLabel("");
    } else if (scene.classList.contains("scene-deck") && target?.closest(".deck-stage")) {
      setCursorLabel("DRAG");
    } else if (scene.classList.contains("scene-liquid")) {
      setCursorLabel("BEND");
    } else if (scene.classList.contains("scene-light")) {
      setCursorLabel("FIRST LIGHT");
    } else if (scene.classList.contains("scene-ritual")) {
      setCursorLabel("BOOT");
    } else {
      setCursorLabel("");
    }
  }, { passive: true });
  window.addEventListener("pointerdown", () => {
    cursor.classList.add("is-down");
  }, { passive: true });
  window.addEventListener("pointerup", () => cursor.classList.remove("is-down"), { passive: true });
  document.addEventListener("pointerleave", () => { cursor.style.opacity = "0"; });
  document.addEventListener("pointerenter", () => { cursor.style.opacity = "1"; });

  /* ══════════════════════════════════════════════════════════════════════
     01 · FIRST LIGHT
     ══════════════════════════════════════════════════════════════════════ */
  function startLight(scene, run) {
    const track = $(".light-track i", scene);
    const count = $(".light-count", scene);
    const stageText = $(".light-stage-text", scene);
    const orb = $(".light-orb", scene);
    const duration = reducedMotion ? 1100 : 4000;
    const start = performance.now();
    let exiting = false;

    const tick = (now) => {
      const p = clamp((now - start) / duration);
      if (track) track.style.transform = `scaleX(${p.toFixed(4)})`;
      if (count) count.textContent = pad(Math.floor(p * 100));
      if (stageText && p >= 0.48 && stageText.textContent !== "Reading your schedule and workday") {
        stageText.textContent = "Reading your schedule and workday";
      }
      if (p >= 1 && !exiting) {
        exiting = true;
        beginExit();
        return;
      }
      if (!exiting) run.raf(tick);
    };
    run.raf(tick);

    async function beginExit() {
      scene.classList.add("is-exiting");
      const rect = orb.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const radius = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy)) + 80;
      const startRadius = Math.max(26, rect.width * 0.18);
      app.style.zIndex = "40";
      app.style.clipPath = `circle(${startRadius.toFixed(1)}px at ${cx.toFixed(1)}px ${cy.toFixed(1)}px)`;
      const ok = await tween(run, reducedMotion ? 200 : 980, (e) => {
        const r = lerp(startRadius, radius, e);
        app.style.clipPath = `circle(${r.toFixed(1)}px at ${cx.toFixed(1)}px ${cy.toFixed(1)}px)`;
      }, easeInOutCubic);
      if (!ok) return;
      finishScene(0, "First Light complete. Desktop workspace revealed.");
    }

    return () => { exiting = true; };
  }

  /* ══════════════════════════════════════════════════════════════════════
     02 · LIQUID ORBIT — live WebGL chrome orb
     ══════════════════════════════════════════════════════════════════════ */
  const liquid = { ctx: null, scene: null };

  const LIQUID_VERT = `
    attribute vec2 aPos;
    void main() {
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const LIQUID_FRAG = `
    precision highp float;
    uniform vec2 uRes;
    uniform float uTime;
    uniform vec2 uMouse;
    uniform float uIntro;
    uniform float uReveal;
    uniform vec3 uRipple;

    const vec3 CREAM = vec3(0.95, 0.94, 0.91);
    const vec3 LIME = vec3(0.72, 1.0, 0.35);
    const vec3 LIME_HOT = vec3(0.90, 1.0, 0.62);
    const vec3 FACE = vec3(0.91, 0.90, 0.84);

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
    mat2 rot(float a) {
      float c = cos(a);
      float s = sin(a);
      return mat2(c, -s, s, c);
    }

    void main() {
      vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
      float t = uTime;
      float intro = smoothstep(0.0, 1.0, uIntro);

      /* Ripple + pointer refraction */
      vec2 q = p;
      float rippleGlow = 0.0;
      if (uRipple.z >= 0.0) {
        vec2 rv = p - uRipple.xy;
        float rd = length(rv) + 1e-5;
        float ringR = uRipple.z * 0.82;
        float band = exp(-pow((rd - ringR) * 13.0, 2.0)) * exp(-uRipple.z * 1.35);
        q += (rv / rd) * band * 0.05 * sin((rd - ringR) * 42.0);
        rippleGlow = band;
      }
      vec2 mv = p - uMouse;
      float md = length(mv) + 1e-5;
      q += (mv / md) * exp(-md * 4.2) * 0.022 * intro;

      /* Deep liquid backdrop */
      vec2 bp = q * 1.72;
      vec2 warp = vec2(
        fbm(bp * 1.25 + vec2(0.0, t * 0.055)),
        fbm(bp * 1.25 + vec2(4.3, -t * 0.045))
      ) - 0.5;
      float flow = fbm(bp + warp * 0.85 + vec2(t * 0.035, 0.0));
      float flow2 = fbm(bp * 2.1 - warp * 0.5 + vec2(0.0, t * 0.03));
      vec3 col = mix(vec3(0.018, 0.036, 0.024), vec3(0.055, 0.115, 0.07), smoothstep(0.26, 0.82, flow));
      col += vec3(0.03, 0.075, 0.045) * smoothstep(0.48, 0.94, flow2);
      col += vec3(0.02, 0.05, 0.032) * (warp.x * warp.y * 2.4);

      /* Chrome caustic veins in the liquid */
      float vein = sin((bp.x * 2.4 + bp.y * 1.7 + flow * 3.4 + t * 0.32) * 3.14159);
      float veinLine = smoothstep(0.92, 0.995, 1.0 - abs(vein));
      col += CREAM * veinLine * 0.11;
      col += LIME * smoothstep(0.74, 0.98, flow2) * 0.18;
      col += LIME * exp(-md * 4.6) * 0.11 * intro;
      col += LIME_HOT * rippleGlow * 0.28;

      /* Orbit ring behind the orb */
      vec2 cp = p - vec2(0.0, 0.01);
      vec2 ringP = rot(-0.34) * cp;
      float orbitD = abs(length(ringP / vec2(0.405, 0.165)) - 1.0);
      float orbit = smoothstep(0.028, 0.004, orbitD);
      col += mix(CREAM, LIME, 0.35) * orbit * 0.16 * intro;

      /* Drop shadow under the orb */
      vec2 shP = (p - vec2(0.015, -0.305)) / vec2(0.30, 0.055);
      float shadow = exp(-dot(shP, shP) * 2.2);
      col *= 1.0 - 0.48 * shadow * intro;

      /* The orb */
      float orbR = 0.247 * mix(0.78, 1.0, intro);
      vec2 op = q - vec2(0.0, 0.01);
      op = rot(-0.035 * sin(t * 0.22)) * op;
      float wobble = (fbm(op * 5.6 + vec2(t * 0.16, -t * 0.12)) - 0.5);
      float d = length(op) + wobble * 0.008 - orbR;
      float mask = smoothstep(0.0025, -0.0025, d);

      if (mask > 0.001) {
        vec2 sn = op / max(orbR, 1e-4);
        float nz = sqrt(max(0.0, 1.0 - dot(sn, sn)));
        vec3 n = normalize(vec3(sn, nz + 0.08));

        /* Brushed dark ceramic shell */
        float env = fbm(n.xy * 2.6 + n.z * 1.2 + vec2(t * 0.05, 3.0));
        float sweep = fbm(vec2(n.x * 1.4 - t * 0.04, n.y * 2.8 + t * 0.03));
        vec3 shell = mix(vec3(0.035, 0.048, 0.042), vec3(0.15, 0.18, 0.16), smoothstep(0.2, 0.85, sweep));
        shell = mix(shell, vec3(0.28, 0.33, 0.29), smoothstep(0.62, 0.96, env) * 0.5);

        /* Soft top-left key light and rim light */
        vec3 keyL = normalize(vec3(-0.48, 0.62, 0.62));
        float key = max(dot(n, keyL), 0.0);
        float spec = pow(key, 30.0);
        float rim = pow(1.0 - max(nz, 0.0), 2.6);
        shell += CREAM * spec * 0.34;
        shell += LIME * rim * 0.22;
        shell += vec3(0.35, 0.48, 0.34) * pow(max(dot(n, normalize(vec3(0.6, -0.4, 0.5))), 0.0), 12.0) * 0.22;

        /* Cream face plate, rotated like the production render */
        vec2 fp = rot(-0.52) * (op - vec2(0.052, 0.036));
        float faceE = length(fp / (orbR * vec2(0.78, 0.46)));
        float faceMask = smoothstep(0.96, 1.02, faceE);
        faceMask = 1.0 - faceMask;
        vec3 faceCol = mix(vec3(0.64, 0.63, 0.56), FACE, smoothstep(-0.55, 0.65, n.y + (env - 0.5) * 0.5));
        faceCol += CREAM * pow(key, 8.0) * 0.34 * (1.0 - faceE * 0.45);
        faceCol *= 1.0 - 0.24 * smoothstep(0.35, 1.02, faceE);
        vec3 body = mix(shell, faceCol, faceMask);

        /* Lime eye embedded in the face plate */
        vec2 eyeC = op - vec2(0.048, 0.022);
        vec2 eyeL = rot(-0.52) * eyeC;
        float eyeE = length(eyeL / (orbR * vec2(0.34, 0.215)));
        float eyeRim = smoothstep(1.02, 0.92, eyeE) * smoothstep(0.84, 0.94, eyeE);
        float eye = smoothstep(0.94, 0.8, eyeE);
        vec3 eyeCol = mix(LIME, LIME_HOT, smoothstep(-0.35, 0.55, n.y - eyeL.y * 3.0));
        eyeCol += vec3(1.0) * pow(max(0.0, 0.55 - length(eyeL - vec2(-0.02, 0.03))), 1.5) * 0.32;
        body = mix(body, eyeCol * 0.95, eye * faceMask);
        body = mix(body, vec3(0.96, 1.0, 0.86), eyeRim * 0.25 * faceMask);
        float eyeHalo = exp(-max(eyeE - 0.72, 0.0) * 3.4) * faceMask * (1.0 - eye);
        body += LIME * eyeHalo * 0.28;

        /* Chrome hoop crossing the shell */
        vec2 hp = rot(0.64) * op;
        float hoopD = abs(length(hp / vec2(orbR * 1.12, orbR * 0.44)) - 1.0) * orbR * 0.46;
        float hoop = smoothstep(0.032, 0.011, hoopD);
        float hoopShade = 0.32 + 0.68 * smoothstep(-0.55, 0.75, n.x + n.y * 0.55);
        vec3 chrome = mix(vec3(0.06, 0.08, 0.07), vec3(0.9, 0.92, 0.86), hoopShade);
        body = mix(body, chrome, hoop * 0.9);
        float hoopAccent = smoothstep(0.35, 0.85, n.x * 0.7 - n.y * 0.45) * smoothstep(0.2, 0.9, noise(vec2(hp.x, hp.y) * 14.0 + 2.0));
        body = mix(body, LIME, hoop * hoopAccent * 0.8);

        /* Grounding occlusion and final highlight */
        body *= mix(0.72, 1.0, smoothstep(-0.95, -0.25, sn.y));
        body += CREAM * pow(max(dot(n, normalize(vec3(-0.3, 0.9, 0.32))), 0.0), 46.0) * 0.5;

        col = mix(col, body, mask);
        col += LIME * exp(-max(d, 0.0) * 26.0) * step(0.0, d) * 0.34 * intro;
      }

      col += (hash(gl_FragCoord.xy + fract(t) * 37.0) - 0.5) * 0.022;
      float vig = smoothstep(1.08, 0.34, length(p * vec2(0.82, 1.0)));
      col *= mix(0.5, 1.0, vig);
      col = mix(vec3(0.016, 0.032, 0.022), col, smoothstep(0.0, 0.28, uIntro));

      /* Organic liquid hole to reveal the desktop app underneath */
      vec2 rp = p * vec2(1.0, 1.08);
      float wave = fbm(rp * 3.4 + vec2(t * 0.18, -t * 0.1));
      float edge = length(rp) * (1.0 + 0.16 * wave) + 0.03 * sin(atan(rp.y, rp.x) * 5.0 + t * 0.8);
      float cutoff = mix(-0.25, 1.45, smoothstep(0.0, 1.0, uReveal));
      float alpha = smoothstep(cutoff, cutoff + 0.13, edge);
      alpha = mix(1.0, alpha, step(0.001, uReveal));
      float edgeGlow = smoothstep(0.0, 1.0, uReveal) * exp(-abs(edge - cutoff) * 12.0);
      col += mix(LIME, LIME_HOT, 0.4) * edgeGlow * 1.7;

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
        console.warn("Liquid Orbit shader error:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };
    const vs = compile(gl.VERTEX_SHADER, LIQUID_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, LIQUID_FRAG);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("Liquid Orbit link error:", gl.getProgramInfoLog(program));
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
      gl, program, buffer,
      uniforms: {
        uRes: gl.getUniformLocation(program, "uRes"),
        uTime: gl.getUniformLocation(program, "uTime"),
        uMouse: gl.getUniformLocation(program, "uMouse"),
        uIntro: gl.getUniformLocation(program, "uIntro"),
        uReveal: gl.getUniformLocation(program, "uReveal"),
        uRipple: gl.getUniformLocation(program, "uRipple"),
      },
      mouse: [0, 0],
      ripple: { x: 0, y: 0, start: -1 },
      width: 0, height: 0,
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

  function pointerToLiquidSpace(clientX, clientY) {
    const min = Math.min(window.innerWidth, window.innerHeight);
    const x = (clientX / window.innerWidth - 0.5) * (window.innerWidth / min);
    const y = (0.5 - clientY / window.innerHeight) * (window.innerHeight / min);
    return [x, y];
  }

  function drawLiquid(ctx, time, intro, reveal, rippleAge) {
    const { gl, program, uniforms } = ctx;
    gl.useProgram(program);
    gl.uniform2f(uniforms.uRes, ctx.width || window.innerWidth, ctx.height || window.innerHeight);
    gl.uniform1f(uniforms.uTime, time);
    gl.uniform2f(uniforms.uMouse, ctx.mouse[0], ctx.mouse[1]);
    gl.uniform1f(uniforms.uIntro, intro);
    gl.uniform1f(uniforms.uReveal, reveal);
    gl.uniform3f(uniforms.uRipple, ctx.ripple.x, ctx.ripple.y, rippleAge);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function startLiquid(scene, run) {
    const canvas = $("#liquid-canvas", scene);
    const splash = $(".liquid-splash", scene);
    const pctEl = $(".liquid-pct", scene);
    const stageEl = $("#liquid-stage", scene);
    const miniEl = $("#liquid-mini", scene);
    const duration = reducedMotion ? 1200 : 4200;
    liquid.scene = scene;
    const ctx = createLiquidContext(canvas);

    if (!ctx) {
      scene.classList.add("no-webgl");
      const start = performance.now();
      let exiting = false;
      const tick = (now) => {
        const p = clamp((now - start) / duration);
        if (pctEl) pctEl.textContent = pad(Math.floor(p * 100));
        if (stageEl && p >= 0.5 && stageEl.textContent !== "Reading your schedule and workday") {
          stageEl.textContent = "Reading your schedule and workday";
          if (miniEl) miniEl.textContent = "READING WORKDAY";
        }
        if (p >= 1 && !exiting) {
          exiting = true;
          scene.classList.add("is-exiting");
          splash.classList.add("is-exiting");
          const orb = $(".liquid-fallback img", scene);
          const rect = orb.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const radius = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy)) + 80;
          app.style.zIndex = "40";
          app.style.clipPath = `circle(20px at ${cx.toFixed(1)}px ${cy.toFixed(1)}px)`;
          tween(run, reducedMotion ? 180 : 900, (e) => {
            app.style.clipPath = `circle(${lerp(20, radius, e).toFixed(1)}px at ${cx.toFixed(1)}px ${cy.toFixed(1)}px)`;
          }, easeInOutCubic).then((ok) => {
            if (ok) finishScene(1, "Liquid Orbit complete. Desktop workspace revealed.");
          });
        } else if (!exiting) {
          run.raf(tick);
        }
      };
      run.raf(tick);
      return () => { liquid.scene = null; };
    }

    liquid.ctx = ctx;
    const resize = () => {
      resizeLiquid(canvas, ctx);
      ctx.width = canvas.width;
      ctx.height = canvas.height;
    };
    resize();
    run.on(window, "resize", resize);

    run.on(scene, "pointermove", (event) => {
      const [x, y] = pointerToLiquidSpace(event.clientX, event.clientY);
      ctx.mouse[0] = x;
      ctx.mouse[1] = y;
    }, { passive: true });
    run.on(scene, "pointerdown", (event) => {
      if (scene.classList.contains("is-exiting")) return;
      const [x, y] = pointerToLiquidSpace(event.clientX, event.clientY);
      ctx.ripple.x = x;
      ctx.ripple.y = y;
      ctx.ripple.start = performance.now();
      ctx.mouse[0] = x;
      ctx.mouse[1] = y;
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
      if (!reducedMotion) animatedTime += dt;
      const elapsed = now - start;
      const p = clamp(elapsed / duration);
      const intro = reducedMotion ? 1 : easeOutCubic(clamp(elapsed / 1250));
      let reveal = 0;
      if (exitStarted) {
        reveal = reducedMotion ? clamp((now - revealStart) / 170) : easeInOutCubic(clamp((now - revealStart) / 1050));
      }
      const rippleAge = ctx.ripple.start >= 0 ? (now - ctx.ripple.start) / 1000 : -1;
      const activeRipple = rippleAge >= 0 && rippleAge < 2.4 ? rippleAge : -1;
      drawLiquid(ctx, reducedMotion ? 4.2 : animatedTime, intro, reveal, activeRipple);

      if (pctEl) pctEl.textContent = pad(Math.floor(p * 100));
      if (!stageSwapped && elapsed > duration * 0.5) {
        stageSwapped = true;
        if (stageEl) stageEl.textContent = "Reading your schedule and workday";
        if (miniEl) miniEl.textContent = "READING WORKDAY";
      }
      if (exitStarted) {
        if (reveal >= 1) {
          finishScene(1, "Liquid Orbit complete. Desktop workspace revealed.");
          return;
        }
      } else if (p >= 1) {
        exitStarted = true;
        revealStart = now;
        scene.classList.add("is-exiting");
        splash.classList.add("is-exiting");
        setCursorLabel("");
      }
      if (exitStarted && reveal >= 1) return;
      run.raf(tick);
    };
    run.raf(tick);

    return () => {
      exitStarted = true;
      if (liquid.scene === scene) { liquid.scene = null; liquid.ctx = null; }
    };
  }

  /* ══════════════════════════════════════════════════════════════════════
     03 · DAY DECK
     ══════════════════════════════════════════════════════════════════════ */
  let deckRuntime = null;

  const DECK_CARDS = [
    {
      key: "day",
      name: "MY DAY",
      blurb: "The day, at a glance",
      html: `
        <div class="dc-top"><span>MY DAY / 09:41</span><span class="dc-mark"><img src="./assets/work-os-companion.png" alt=""></span></div>
        <h3>Good afternoon, David.</h3>
        <p class="dc-sub">Working · Day shift. Your day is moving on plan.</p>
        <div class="dc-body">
          <div class="dc-ring-row">
            <div class="dc-ring" style="--p:58"><strong>58%</strong><small>pulse</small></div>
            <div class="dc-mini-copy"><span>Elapsed 2h 41m</span><strong>3h 19m left</strong><small>4 outcomes today</small></div>
          </div>
          <div class="dc-task is-done"><i class="is-done">✓</i><span>Review recap from 2:17 PM</span></div>
          <div class="dc-task"><i></i><span>Confirm launch checklist with team</span></div>
          <div class="dc-focusline"><span>Focus</span>Ship a clearer recap next-steps moment</div>
        </div>
        <div class="dc-foot"><span>2 of 4 complete</span><b>My Day →</b></div>`,
    },
    {
      key: "upnext",
      name: "UP NEXT",
      blurb: "One clear first move",
      html: `
        <div class="dc-top"><span>UP NEXT / PINNED</span><span>01</span></div>
        <div class="dc-bignum">01</div>
        <h3>Confirm launch checklist with team</h3>
        <p class="dc-sub">The next small move, already in order.</p>
        <div class="dc-body">
          <span class="dc-pill">Today · High priority</span>
          <span class="dc-pill">2 subtasks · Up next</span>
          <div class="dc-action"><span>Start this move</span><b>→</b></div>
        </div>
        <div class="dc-foot"><span>Up next</span><b>Tasks →</b></div>`,
    },
    {
      key: "recap",
      name: "RECAP",
      blurb: "Your work, retold",
      html: `
        <div class="dc-top"><span>RECAP / 2:17–3:17 PM</span><span>APPROVED</span></div>
        <h3>Work, retold.</h3>
        <p class="dc-sub">A quiet read of the last hour, already approved.</p>
        <div class="dc-body">
          <div class="dc-timeline">
            <div><time>2:17</time><i></i><span>Shipped the next-steps popup clarity fix</span></div>
            <div><time>2:38</time><i></i><span>Verified preview and mobile handoff</span></div>
            <div><time>2:54</time><i></i><span>Recorded evidence for the handoff</span></div>
          </div>
          <div class="dc-nextsteps">
            <small>Next steps suggested</small>
            <span><b>Continue</b> Confirm launch checklist</span>
            <span><b>Create task</b> Draft EOD summary</span>
          </div>
        </div>
        <div class="dc-foot"><span>2 steps ready</span><b>Review →</b></div>`,
    },
    {
      key: "eod",
      name: "EOD",
      blurb: "Close the day clear",
      html: `
        <div class="dc-top"><span>EOD REVIEW / TODAY</span><span>DRAFT</span></div>
        <div class="dc-eod-word">EOD<em>.</em></div>
        <h3>Close the loop.</h3>
        <p class="dc-sub">Otto gathers today’s outcomes so the close takes a minute.</p>
        <div class="dc-body">
          <div class="dc-draft-lines" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <div class="dc-evidence-row"><span>4 outcomes</span><span>2 open threads</span><span>recap evidence</span></div>
        </div>
        <div class="dc-foot"><span>Draft ready</span><b>Finish EOD →</b></div>`,
    },
    {
      key: "otto",
      name: "ASK OTTO",
      blurb: "Your day, with an answer",
      html: `
        <div class="dc-top"><span>ASK OTTO / COMPANION</span><span class="dc-mark"><img src="./assets/work-os-companion.png" alt=""></span></div>
        <h3>Ask your day.</h3>
        <p class="dc-sub">Otto knows your tasks, recaps, and the shape of your workday.</p>
        <div class="dc-body">
          <div class="dc-otto-stage"><img src="./assets/work-os-companion.png" alt=""></div>
          <div class="dc-bubble">“Your 2:17 recap is approved. Two next steps are ready.”<small>Next steps · 2</small></div>
          <div class="dc-composer"><span>Ask Otto about your day…</span><b>↑</b></div>
        </div>
        <div class="dc-foot"><span>Otto · Work OS companion</span><b>Open →</b></div>`,
    },
  ];

  function startDeck(scene, run) {
    const stage = $("#deck-stage", scene);
    const track = $("#deck-track", scene);
    const splash = $(".deck-splash", scene);
    const indexEl = $("#deck-index", scene);
    const nameEl = $("#deck-name", scene);
    const blurbEl = $("#deck-blurb", scene);
    const pctEl = $("#deck-pct", scene);
    const duration = reducedMotion ? 1500 : 4700;

    track.innerHTML = DECK_CARDS.map((card) => (
      `<article class="day-card day-card--${card.key}" data-card="${card.key}"><div class="day-card-inner">${card.html}</div></article>`
    )).join("");
    const cards = $$(".day-card", track);

    const deck = {
      pos: 0,
      target: 0,
      velocity: 0,
      dragging: false,
      lastX: 0,
      interacted: false,
      lastInteract: performance.now(),
      gap: 220,
      exiting: false,
      pointer: { x: 0, y: 0 },
      revealed: false,
    };

    const measure = () => {
      const w = cards[0]?.offsetWidth || 280;
      deck.gap = Math.min(w * 0.86, Math.max(196, window.innerWidth * 0.27));
    };
    measure();
    run.on(window, "resize", measure);

    let lastCaption = -1;
    const updateCaption = (force = false) => {
      const n = DECK_CARDS.length;
      const idx = mod(Math.round(deck.pos), n);
      if (!force && idx === lastCaption) return;
      lastCaption = idx;
      const card = DECK_CARDS[idx];
      if (indexEl) indexEl.textContent = `000${idx + 1}`;
      if (nameEl) nameEl.textContent = card.name;
      if (blurbEl) blurbEl.textContent = card.blurb;
    };
    updateCaption(true);

    const render = (now) => {
      const n = cards.length;
      const time = now / 1000;
      cards.forEach((card, i) => {
        let d = mod(i - deck.pos, n);
        if (d > n / 2) d -= n;
        const ad = Math.abs(d);
        const x = d * deck.gap;
        const float = reducedMotion ? 0 : Math.sin(time * 1.25 + i * 1.3) * 4;
        const y = float - Math.min(ad, 2) * 5;
        const z = -Math.min(ad, 2.5) * 175;
        const rotY = -d * 14;
        const rotZ = d * 1.4 + (reducedMotion ? 0 : Math.sin(time * 0.7 + i) * 0.8);
        const scale = 1 - Math.min(ad, 2.5) * 0.075;
        const opacity = ad > 2.6 ? 0 : Math.max(0, 1 - Math.max(0, ad - 1.45) * 0.62);
        const tiltX = (-deck.pointer.y * 4).toFixed(2);
        card.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateX(${tiltX}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        card.style.opacity = opacity.toFixed(3);
        card.style.zIndex = String(Math.round(100 - ad * 10));
      });
      updateCaption();
    };

    const start = performance.now();
    let autoAdvanced = false;

    const tick = (now) => {
      const elapsed = now - start;
      const p = clamp(elapsed / duration);
      if (pctEl) pctEl.textContent = `${pad(Math.floor(p * 100))}%`;

      if (!autoAdvanced && !deck.interacted && !deck.dragging && elapsed > (reducedMotion ? 250 : 1500)) {
        autoAdvanced = true;
        deck.target = 1;
      }

      if (!deck.dragging) {
        if (Math.abs(deck.velocity) > 0.0006) {
          deck.target += deck.velocity;
          deck.velocity *= 0.925;
          if (Math.abs(deck.velocity) <= 0.0006) {
            deck.velocity = 0;
            deck.target = Math.round(deck.target);
          }
        } else if (!reducedMotion) {
          const nearest = Math.round(deck.target);
          const sway = deck.interacted ? Math.sin(now * 0.0005) * 0.06 : Math.sin(now * 0.0006) * 0.12;
          deck.target += (nearest + sway - deck.target) * 0.028;
        }
      }
      deck.pos += (deck.target - deck.pos) * (reducedMotion ? 0.24 : 0.088);
      render(now);

      const idleWait = reducedMotion ? 100 : deck.interacted ? 1400 : 300;
      if (!deck.exiting && p >= 1 && !deck.dragging && now - deck.lastInteract > idleWait) {
        deck.exiting = true;
        beginExit();
        return;
      }
      if (!deck.exiting) run.raf(tick);
    };

    let revealRect = null;
    function beginExit() {
      scene.classList.add("is-exiting");
      splash.classList.add("is-exiting");
      setCursorLabel("");
      const n = cards.length;
      let nearest = 0;
      let best = Infinity;
      cards.forEach((card, i) => {
        const raw = mod(i - deck.pos, n);
        const cyclic = Math.min(raw, n - raw);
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
      revealAppWithClip(
        2,
        revealRect,
        run,
        reducedMotion ? 180 : 980,
        "Day Deck complete. Desktop workspace revealed.",
        (e) => {
          if (!splash) return;
          splash.style.opacity = String(1 - e * 0.18);
        }
      );
    }

    deckRuntime = {
      updatePointer(event) {
        deck.pointer.x = (event.clientX / window.innerWidth - 0.5) * 2;
        deck.pointer.y = (event.clientY / window.innerHeight - 0.5) * 2;
      },
    };

    run.on(stage, "pointerdown", (event) => {
      if (deck.exiting || event.button !== 0) return;
      deck.dragging = true;
      deck.interacted = true;
      deck.lastInteract = performance.now();
      deck.lastX = event.clientX;
      deck.velocity = 0;
      try { stage.setPointerCapture(event.pointerId); } catch (_) { /* noop */ }
      document.body.classList.add("is-dragging");
      cursor.classList.add("is-dragging");
      event.preventDefault();
    });
    run.on(stage, "pointermove", (event) => {
      if (!deck.dragging) return;
      const dx = event.clientX - deck.lastX;
      deck.lastX = event.clientX;
      deck.lastInteract = performance.now();
      const delta = -dx / deck.gap;
      deck.target += delta;
      deck.velocity = delta * 0.55;
    });
    const endDrag = (event) => {
      if (!deck.dragging) return;
      deck.dragging = false;
      deck.lastInteract = performance.now();
      document.body.classList.remove("is-dragging");
      cursor.classList.remove("is-dragging");
      try { stage.releasePointerCapture(event.pointerId); } catch (_) { /* noop */ }
    };
    run.on(stage, "pointerup", endDrag);
    run.on(stage, "pointercancel", endDrag);
    run.on(stage, "wheel", (event) => {
      if (deck.exiting) return;
      deck.interacted = true;
      deck.lastInteract = performance.now();
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      deck.target += delta / 280;
      deck.velocity = delta / 280 * 0.22;
      event.preventDefault();
    }, { passive: false });
    run.on(stage, "keydown", (event) => {
      if (deck.exiting) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        deck.interacted = true;
        deck.lastInteract = performance.now();
        deck.velocity = 0;
        deck.target = Math.round(deck.target) + (event.key === "ArrowRight" ? 1 : -1);
      }
    });

    run.raf(tick);
    return () => {
      deck.exiting = true;
      if (deckRuntime) deckRuntime = null;
    };
  }

  /* ══════════════════════════════════════════════════════════════════════
     04 · BOOT RITUAL
     ══════════════════════════════════════════════════════════════════════ */
  const RITUAL_LINES = [
    "<b>work-os</b> companion / first light / build <em>0.5.71</em>",
    "› open encrypted local vault ............... <b>ok</b>",
    "› restore this device’s saved session ...... <b>ok</b>",
    "› read schedule + workday .................. <b>ok</b>",
    "› gather recap + next steps ................ <b>ok</b>",
    "› wake otto at the bench ................... <em>live</em>",
    "› hand off to your desktop workspace ....... <em>ready</em>",
  ];
  const RITUAL_WORDS = ["WAKE", "READ", "PLAN", "BEGIN"];

  function startRitual(scene, run) {
    const log = $("#crit-log", scene);
    const pctEl = $("#crit-pct", scene);
    const bar = $(".crit-bar i", scene);
    const stageEl = $("#crit-stage", scene);
    const words = $$("#crit-words span", scene);
    const splash = $(".crit-splash", scene);
    const duration = reducedMotion ? 1300 : 4300;

    log.innerHTML = "";
    let lineIdx = 0;
    let wordIdx = 0;
    words.forEach((w, i) => w.classList.toggle("is-current", i === 0));

    const revealLine = () => {
      if (lineIdx >= RITUAL_LINES.length) return;
      const prev = log.querySelector(".crit-line.is-current");
      if (prev) prev.classList.remove("is-current");
      const line = document.createElement("div");
      line.className = "crit-line is-current";
      line.innerHTML = RITUAL_LINES[lineIdx];
      log.appendChild(line);
      lineIdx += 1;
      if (lineIdx < RITUAL_LINES.length) run.later(revealLine, reducedMotion ? 55 : 225);
    };
    revealLine();

    if (reducedMotion) {
      words.forEach((w, i) => w.classList.toggle("is-current", i === RITUAL_WORDS.length - 1));
    } else {
      run.every(() => {
        wordIdx = (wordIdx + 1) % RITUAL_WORDS.length;
        words.forEach((w, i) => w.classList.toggle("is-current", i === wordIdx));
      }, 520);
    }

    const start = performance.now();
    let exiting = false;

    const tick = (now) => {
      const elapsed = now - start;
      const p = clamp(elapsed / duration);
      if (bar) bar.style.width = `${(p * 100).toFixed(1)}%`;
      if (pctEl) pctEl.textContent = `${pad(Math.floor(p * 100))}%`;
      if (stageEl && p >= 0.5 && stageEl.textContent !== "Reading your schedule and workday") {
        stageEl.textContent = "Reading your schedule and workday";
      }
      if (!exiting && p >= 1) {
        exiting = true;
        words.forEach((w, i) => w.classList.toggle("is-current", i === RITUAL_WORDS.length - 1));
        beginExit(now);
        return;
      }
      if (!exiting) run.raf(tick);
    };
    run.raf(tick);

    function beginExit(now) {
      scene.classList.add("is-exiting");
      splash.classList.add("is-exiting");
      setCursorLabel("");
      const revealDur = reducedMotion ? 180 : 950;
      const revealStart = now;
      app.style.zIndex = "40";
      let lastFrame = 0;
      const step = (t) => {
        if (run.cancelled) return;
        const rp = clamp((t - revealStart) / revealDur);
        const e = easeInOutCubic(rp);
        app.style.clipPath = `inset(0 ${((1 - e) * 100).toFixed(2)}% 0 0)`;
        beam.style.opacity = String(rp < 0.98 ? Math.sin(Math.PI * Math.min(1, rp * 1.03)) * 0.95 + 0.05 : 0);
        beam.style.left = `${(e * 100).toFixed(2)}%`;
        lastFrame = t;
        if (rp >= 1) {
          finishScene(3, "Boot Ritual complete. Desktop workspace revealed.");
          return;
        }
        run.raf(step);
      };
      run.raf(step);
      void lastFrame;
      return () => { exiting = true; };
    }

    return () => { exiting = true; };
  }

  /* ══════════════════════════════════════════════════════════════════════
     SCENE ORCHESTRATION
     ══════════════════════════════════════════════════════════════════════ */
  const SCENE_STARTERS = [startLight, startLiquid, startDeck, startRitual];

  function selectScene(index) {
    const target = clamp(Number(index) || 0, 0, scenes.length - 1);
    if (currentRun) currentRun.stop();
    if (deckRuntime) deckRuntime = null;
    document.body.classList.remove("is-dragging");
    cursor.classList.remove("is-dragging", "is-down", "is-label");

    scenes.forEach(clearScene);
    resetApp();

    const scene = scenes[target];
    const run = createRun();
    currentRun = run;
    current = target;

    void scene.offsetWidth;
    scene.classList.add("is-active");
    tabs.forEach((tab) => tab.setAttribute("aria-selected", String(Number(tab.dataset.goto) === target + 1)));
    live.textContent = `${sceneNames[target]} splash playing.`;

    SCENE_STARTERS[target](scene, run);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("scene", String(target + 1));
      window.history.replaceState(null, "", url);
    } catch (_) { /* file:// may reject history updates */ }
  }

  function skipCurrent() {
    const scene = scenes[current];
    if (!scene) return;
    if (scene.classList.contains("is-revealed")) return;
    if (currentRun) currentRun.stop();
    if (deckRuntime) deckRuntime = null;
    resetApp();
    finishScene(current, `${sceneNames[current]} skipped. Desktop workspace revealed.`);
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => selectScene(Number(tab.dataset.goto) - 1));
  });
  const tablist = $(".lab-tabs");
  if (tablist) {
    tablist.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const currentIndex = Number(tabs.find((tab) => tab.getAttribute("aria-selected") === "true")?.dataset.goto || "1") - 1;
      let nextIndex = currentIndex;
      if (event.key === "ArrowLeft") nextIndex = mod(currentIndex - 1, tabs.length);
      if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = tabs.length - 1;
      selectScene(nextIndex);
      tabs[nextIndex]?.focus();
    });
  }
  labReplay.addEventListener("click", () => selectScene(current));
  labSkip.addEventListener("click", skipCurrent);

  window.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    const key = event.key.toLowerCase();
    if (key === "1" || key === "2" || key === "3" || key === "4") {
      selectScene(Number(key) - 1);
    } else if (key === "r") {
      selectScene(current);
    } else if (key === "s") {
      skipCurrent();
    } else if (key === "h") {
      document.body.classList.toggle("chrome-hidden");
    } else if (key === "escape") {
      const bubble = $("#orb-bubble");
      if (bubble && !bubble.hidden && !app.hasAttribute("inert")) {
        closeBubble(true);
        return;
      }
      skipCurrent();
    }
  });

  /* ══════════════════════════════════════════════════════════════════════
     DESKTOP APP DESTINATION INTERACTIONS
     ══════════════════════════════════════════════════════════════════════ */
  const viewLabels = { day: "My Day", tasks: "Tasks", review: "EOD Review", insights: "Insights", settings: "Settings" };
  const wcPage = $("#wc-page");

  function setView(view) {
    if (!viewLabels[view]) return;
    $$(".sb-row[data-view]").forEach((row) => {
      const active = row.dataset.view === view;
      row.classList.toggle("is-active", active);
      if (active) row.setAttribute("aria-current", "page");
      else row.removeAttribute("aria-current");
    });
    $$(".view").forEach((panel) => {
      const active = panel.dataset.panel === view;
      panel.classList.toggle("is-active", active);
      panel.hidden = !active;
    });
    if (wcPage) wcPage.textContent = viewLabels[view];
    live.textContent = `${viewLabels[view]} view.`;
  }

  $$(".sb-row[data-view]").forEach((row) => {
    row.addEventListener("click", () => setView(row.dataset.view));
  });
  setView("day");

  /* Tasks --------------------------------------------------------------- */
  const TASKS = {
    t1: { title: "Review recap from 2:17 PM", meta: "Approved · 2 next steps suggested" },
    t2: { title: "Send handoff notes", meta: "Evidence attached · 2:41 PM" },
    t3: { title: "Confirm launch checklist with team", meta: "Today · High priority · 2 subtasks" },
    t4: { title: "Write end-of-day summary", meta: "Otto will draft from today’s evidence" },
  };
  const TASK_ORDER = ["t3", "t4", "t1", "t2"];
  const taskState = { t1: true, t2: true, t3: false, t4: false };

  function syncTaskState() {
    const done = Object.values(taskState).filter(Boolean).length;
    const open = 4 - done;

    $$(".task-check[data-task]").forEach((box) => {
      const id = box.dataset.task;
      const isDone = !!taskState[id];
      box.classList.toggle("is-done", isDone);
      box.setAttribute("aria-pressed", String(isDone));
      const task = TASKS[id];
      if (task) box.setAttribute("aria-label", `${isDone ? "Reopen" : "Complete"} ${task.title}`);
    });

    $("#fact-done").textContent = String(done);
    $("#fact-open").textContent = String(open);
    $("#queue-count").textContent = String(open);
    $("#queue-total").textContent = `${done} of 4 complete`;
    $("#queue-bar").style.width = `${(done / 4) * 100}%`;
    $("#sb-task-count").textContent = String(open);
    $("#tasks-done-chip").textContent = String(done);
    syncUpNext();
  }

  function syncUpNext() {
    const body = $("#upnext-body");
    const title = $("#upnext-title");
    const meta = $("#upnext-meta");
    const box = body?.querySelector("[data-task-box]");
    const nextId = TASK_ORDER.find((id) => !taskState[id]);
    if (!nextId) {
      body?.classList.add("is-clear");
      if (title) title.textContent = "Today is clear";
      if (meta) meta.textContent = "Every task is closed. Otto will hold the rest for tomorrow.";
      if (box) box.style.visibility = "hidden";
      return;
    }
    const task = TASKS[nextId];
    body?.classList.remove("is-clear");
    if (title) title.textContent = task.title;
    if (meta) meta.textContent = task.meta;
    if (box) {
      box.style.visibility = "";
      box.dataset.taskBox = nextId;
      box.classList.remove("is-done");
    }
  }

  $$(".task-check[data-task]").forEach((box) => {
    box.addEventListener("click", () => {
      const id = box.dataset.task;
      if (!(id in taskState)) return;
      taskState[id] = !taskState[id];
      syncTaskState();
      live.textContent = `${TASKS[id].title} marked ${taskState[id] ? "complete" : "open"}.`;
    });
  });
  $$(".task-check:not([data-task])").forEach((box) => {
    if (box.classList.contains("is-done") || box.hasAttribute("aria-pressed")) return;
    box.addEventListener("click", () => {
      box.classList.toggle("is-done");
    });
  });
  syncTaskState();

  /* Floating orb + recap next steps ------------------------------------- */
  const orbDock = $("#orb-dock");
  const orbButton = $("#orb-button");
  const orbPeek = $("#orb-peek");
  const orbBubble = $("#orb-bubble");
  const orbResult = $("#orb-result");
  const stepDecisions = { s1: null, s2: null };

  function openBubble(open, returnFocus = false) {
    if (!orbBubble || !orbButton) return;
    orbBubble.hidden = !open;
    orbDock?.classList.toggle("is-open", open);
    orbButton.setAttribute("aria-expanded", String(open));
    orbButton.setAttribute("aria-label", open ? "Close Otto’s suggested next steps" : "Open Otto’s suggested next steps");
    if (open) {
      setCursorLabel("");
      const first = orbBubble.querySelector("[data-decide]");
      if (first) window.setTimeout(() => first.focus(), 40);
    } else if (returnFocus) {
      orbButton.focus();
    }
  }
  function closeBubble(returnFocus = false) {
    openBubble(false, returnFocus);
  }

  function updateOrbResult() {
    if (!orbResult) return;
    const applied = Object.values(stepDecisions).filter((v) => v === "accept").length;
    const skipped = Object.values(stepDecisions).filter((v) => v === "skip").length;
    const decided = applied + skipped;
    if (decided === 0) {
      orbResult.textContent = "Nothing changes until you choose.";
    } else if (decided < 2) {
      orbResult.textContent = `${decided} of 2 decided · ${applied} applied, ${skipped} skipped`;
    } else if (applied === 0) {
      orbResult.textContent = "Nothing to change · 2 steps skipped";
    } else {
      orbResult.textContent = `${applied} ${applied === 1 ? "change" : "changes"} applied${skipped ? ` · ${skipped} skipped` : ""}`;
    }
  }

  orbButton?.addEventListener("click", () => openBubble(orbBubble.hidden));
  orbPeek?.addEventListener("click", () => openBubble(true));
  $("#bubble-close")?.addEventListener("click", () => closeBubble(true));
  $$(".js-open-next-steps").forEach((button) => button.addEventListener("click", () => openBubble(true)));

  $$("[data-decide]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = button.closest("li[data-step]");
      if (!item) return;
      const step = item.dataset.step;
      if (!(step in stepDecisions) || stepDecisions[step]) return;
      const decision = button.dataset.decide === "skip" ? "skip" : "accept";
      stepDecisions[step] = decision;
      item.classList.add(decision === "skip" ? "is-skipped" : "is-applied");
      const actions = item.querySelector(".step-actions");
      if (actions) {
        const result = document.createElement("span");
        result.className = "step-result";
        result.textContent = decision === "skip" ? "Skipped" : "Applied ✓";
        actions.replaceWith(result);
      }
      updateOrbResult();
      const title = item.querySelector("strong")?.textContent || "Next step";
      live.textContent = `${title} ${decision === "skip" ? "skipped" : "applied"}.`;
    });
  });
  updateOrbResult();

  /* ══════════════════════════════════════════════════════════════════════
     INIT
     ══════════════════════════════════════════════════════════════════════ */
  if (params.get("clean") === "1" || params.get("clean") === "true") {
    document.body.classList.add("chrome-hidden");
  }
  const requested = Number(params.get("scene") || "1");
  const startIndex = Number.isFinite(requested) && requested >= 1 && requested <= scenes.length ? requested - 1 : 0;
  selectScene(startIndex);
})();
