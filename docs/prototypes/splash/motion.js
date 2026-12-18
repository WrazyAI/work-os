// All scenes share the same six-second preview clock. Time is never app readiness.
const tau = Math.PI * 2,
  { sin, cos, pow } = Math;
const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => 1 - pow(1 - clamp(x), 4);
function label(c, str, x, y, size, color, weight = 550, spacing = -0.05) {
  c.font = weight + " " + size + "px Inter, sans-serif";
  c.letterSpacing = size * spacing + "px";
  c.fillStyle = color;
  c.textAlign = "center";
  c.fillText(str, x, y);
}
function dot(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}
function gradient(g, colors) {
  colors.forEach(([stop, color]) => g.addColorStop(stop, color));
  return g;
}
// Seeded grain stays fixed when seeking or pausing.
let seed = 708;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const stars = Array.from({ length: 380 }, () => [random(), random(), random()]);
const grain = document.createElement("canvas");
grain.width = grain.height = 256;
const brush = grain.getContext("2d");
const pixels = brush.createImageData(256, 256);
for (let i = 0; i < pixels.data.length; i += 4) {
  pixels.data.fill(random() * 255, i, i + 3);
  pixels.data[i + 3] = 26;
}
brush.putImageData(pixels, 0, 0);
function sunrise(c, w, h, t) {
  const lift = ease(t / 2.65);
  const y = h * (0.94 - 0.285 * lift - 0.015 * sin(t * 0.9));
  const radius = Math.max(w * 1.55, h * 1.35);
  const sky = gradient(
    c.createRadialGradient(0, y, 0, 0, y, Math.max(h * 0.84, w * 0.45)),
    [
      [0, "#fffec6"],
      [0.065, "#ffcc73"],
      [0.17, "#ff7534"],
      [0.33, "#b33226"],
      [0.56, "#4c1930"],
      [0.8, "#21132b"],
      [1, "#100e1b"],
    ],
  );
  c.fillStyle = sky;
  c.fillRect(-w / 2, 0, w, h);
  for (const [x, b, s] of stars) {
    c.globalAlpha = s * 0.7;
    dot(c, (x - 0.5) * w, b * h * 0.68, s * 0.95, "#ffeed5");
  }
  c.globalAlpha = 1;
  c.shadowColor = "#ffba69";
  c.shadowBlur = 30;
  dot(c, 0, y + radius, radius + 1.6, "#fffcd6");
  c.shadowBlur = 0;
  dot(
    c,
    0,
    y + radius,
    radius,
    gradient(c.createRadialGradient(0, y + radius, 0, 0, y + radius, radius), [
      [0, "#07060c"],
      [0.89, "#0b0912"],
      [0.97, "#1b0e1a"],
      [0.995, "#682019"],
      [1, "#ff883f"],
    ]),
  );
  c.save();
  c.translate(0, y);
  c.scale(1, 0.075);
  c.globalCompositeOperation = "lighter";
  const beam = w * (0.14 + 0.19 * lift);
  dot(
    c,
    0,
    0,
    beam,
    gradient(c.createRadialGradient(0, 0, 0, 0, 0, beam), [
      [0, "#fffcd5"],
      [0.28, "#ff894277"],
      [1, "#fa4b1000"],
    ]),
  );
  c.restore();
  const size = Math.min(h * 0.148, w * 0.165);
  const name = "WrazyOS";
  c.font = "640 " + size + "px Inter, sans-serif";
  c.letterSpacing = -size * 0.073 + "px";
  const width = c.measureText(name).width;
  c.save();
  c.beginPath();
  c.rect(-w / 2, 0, w, h * 0.42 + size * 0.28);
  c.clip();
  for (let i = 0; i < name.length; i++) {
    const a = ease((t - 0.07 * i) / 1.25);
    c.textAlign = "left";
    c.fillStyle = "#fff8e9";
    c.fillText(
      name[i],
      -width / 2 + c.measureText(name.slice(0, i)).width,
      h * 0.42 + size * 1.2 * (1 - a),
    );
  }
  c.restore();
}
function printCard(c, i) {
  c.save();
  c.shadowColor = "#3b241f38";
  c.shadowBlur = 26;
  c.shadowOffsetY = 10;
  c.fillStyle = ["#ff6238", "#3654ed", "#d2fc64"][i];
  c.beginPath();
  c.roundRect(-91, -122, 182, 244, 11);
  c.fill();
  c.restore();
  const ink = i === 1 ? "#fffdef" : "#161915";
  label(c, ["Schedule", "Focus", "Tasks"][i], 0, -86, 20, ink, 650);
  c.fillStyle = c.strokeStyle = ink;
  c.lineWidth = 1;
  c.fillRect(-75, -72, 150, 1);
  c.fillRect(-75, 83, 150, 1);
  c.save();
  if (i === 0) {
    for (let j = 0; j < 36; j++) {
      c.rotate(tau / 36);
      c.fillRect(-2, 18, 4, j % 3 ? 34 : 48);
    }
    dot(c, 0, 0, 10, ink);
  } else if (i === 1) {
    for (let j = 0; j < 22; j++) {
      c.rotate(tau / 44);
      c.beginPath();
      c.ellipse(0, 0, 66, 21, 0, 0, tau);
      c.stroke();
    }
  } else {
    c.lineWidth = 18;
    c.beginPath();
    c.moveTo(-54, 1);
    c.lineTo(-13, 42);
    c.lineTo(55, -39);
    c.stroke();
  }
  c.restore();
  for (let j = 0; j < 28; j++)
    c.fillRect(-74 + j * 3, 95, 1 + ((j * j) % 5) * 0.35, 12);
  label(c, "0" + (i + 1), 60, 108, 17, ink);
}
function paper(c, w, h, t) {
  c.fillStyle = "#ede9de";
  c.fillRect(-w / 2, 0, w, h);
  const scale = Math.min(h / 790, w / 730);
  for (const i of [0, 1, 2]) {
    const side = [-1, 1, 0][i];
    const open = ease((t - 0.43 - i * 0.08) / 1.24);
    const arrive = ease((t - i * 0.1) / 0.95);
    c.save();
    c.translate(0, h * 0.39);
    c.scale(scale, scale);
    c.translate(
      side * 174 * open,
      65 * Math.abs(side) * open + 600 * (1 - arrive),
    );
    c.rotate(side * 0.42 * open - 0.65 * (1 - arrive) + 0.023 * sin(t * 2 + i));
    printCard(c, i);
    c.restore();
  }
  label(
    c,
    "WrazyOS",
    0,
    h * 0.77 + 24 * (1 - ease((t - 0.65) / 0.85)),
    Math.min(h * 0.092, w * 0.128),
    "#151614",
    710,
    -0.075,
  );
}
function flux(c, w, h, t) {
  c.fillStyle = "#061412";
  c.fillRect(-w / 2, 0, w, h);
  const r = Math.min(w * 0.31, h * 0.297);
  const y = h * 0.446;
  dot(
    c,
    0,
    y,
    r * 1.8,
    gradient(c.createRadialGradient(0, y, 0, 0, y, r * 1.8), [
      [0, "#071412"],
      [0.5, "#114336"],
      [1, "#061412"],
    ]),
  );
  const form = ease(t / 2);
  c.save();
  c.translate(0, y);
  c.rotate(-0.4 + t * 0.14);
  c.scale(r, r);
  c.globalCompositeOperation = "lighter";
  // A twisted tube with independently phased filaments and depth shading.
  for (let j = 0; j < 92; j++) {
    const v = (tau * j) / 92;
    c.beginPath();
    for (let k = 0; k <= 240; k++) {
      const u = (tau * k) / 240;
      const phase = v + 3 * u - t * 1.6;
      const z = sin(phase);
      const d =
        0.85 +
        0.135 * sin(3 * u + t) +
        0.24 * cos(phase) +
        0.11 * z * sin(3 * u + t);
      const a = u + 0.18 * z + 0.48 * (1 - form) * sin(v * 5);
      const distance = d + (1 - form) * (1.6 + sin(v * 7));
      c.lineTo(distance * cos(a), distance * sin(a));
    }
    c.lineWidth = (0.65 + 0.45 * cos(v * 4)) / r;
    c.strokeStyle = j % 4 === 0 ? "#bfff823e" : "#51fab121";
    c.stroke();
  }
  c.restore();
  label(c, "WrazyOS", 0, y + r * 0.087, r * 0.263, "#dfffe7", 610, -0.073);
}
function draw(canvas, index, time) {
  const c = canvas.getContext("2d");
  const w = canvas.width,
    h = canvas.height;
  c.save();
  c.translate(w / 2, 0);
  [sunrise, paper, flux][index](c, w, h, time);
  c.fillStyle = c.createPattern(grain, "repeat");
  c.globalAlpha = index === 2 ? 0.34 : 0.68;
  c.fillRect(-w / 2, 0, w, h);
  c.globalAlpha = 1;
  const size = Math.min(
    w / 21,
    h * 0.047,
    Math.max((14 * w) / (canvas.clientWidth || w), h * 0.024),
  );
  const dark = index === 1;
  for (let i = 0; i < 3; i++)
    dot(
      c,
      (i - 1) * size * 0.74,
      h * 0.86,
      size * 0.16 * (1 + 0.32 * sin(time * 5 - i)),
      ["#ffc287", "#262721", "#8bfbbc"][index],
    );
  label(
    c,
    time < 2.6
      ? "Opening this device’s saved session"
      : "Reading your schedule and workday",
    0,
    h * 0.86 + size * 1.9,
    size,
    dark ? "#383631" : "#ffffffdb",
    460,
    -0.014,
  );
  const fade = Math.max(1 - ease(time / 0.4), clamp((time - 5.44) / 0.56) ** 2);
  if (fade) {
    c.globalAlpha = fade;
    c.fillStyle = ["#100e1b", "#ede9de", "#061412"][index];
    c.fillRect(-w / 2, 0, w, h);
  }
  c.restore();
}
