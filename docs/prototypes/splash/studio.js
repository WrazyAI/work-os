const find = (selector) => document.querySelector(selector);
const stage = find("section"),
  slider = find("input"),
  play = find("#play");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let selected = 0,
  all = false,
  running = !reduced.matches,
  position = running ? 0 : 3300,
  last = 0,
  speed = 1;
const names = ["Afterglow", "Paper Trail", "Flux"];
const screens = names.map((name, i) => {
  const screen = document.createElement("canvas");
  screen.setAttribute("aria-label", name + " splash preview");
  screen.onclick = () => {
    if (all) choose(i);
  };
  stage.append(screen);
  const button = document.createElement("button");
  button.innerHTML =
    '<canvas width="480" height="264"></canvas><span><small>0' +
    (i + 1) +
    "</small>" +
    name +
    "</span>";
  button.onclick = () => choose(i);
  find("nav").append(button);
  return screen;
});
function render() {
  screens.forEach((screen, i) => {
    if (!screen.hidden) draw(screen, i, position / 1000);
  });
  slider.value = position;
  find("output").textContent = (position / 1000).toFixed(1) + " / 6s";
}
function resize() {
  for (const screen of screens) {
    if (screen.hidden) continue;
    const ratio = Math.min(
      2,
      Math.max(devicePixelRatio, 850 / screen.clientWidth),
    );
    screen.width = Math.round(screen.clientWidth * ratio);
    screen.height = Math.round(screen.clientHeight * ratio);
  }
  render();
}
function playback(value) {
  running = value;
  last = performance.now();
  play.title = running ? "Pause" : "Play";
  play.setAttribute("aria-label", play.title);
  play.innerHTML =
    '<svg viewBox="0 0 24 24"><path d="' +
    (running ? "M5 3h5v18H5z M14 3h5v18h-5z" : "M6 2l16 10L6 22z") +
    '"/></svg>';
}
function choose(i, compare = false) {
  selected = i;
  all = compare;
  stage.classList.toggle("all", all);
  find("#compare").textContent = all ? "Single view" : "Compare all";
  screens.forEach((canvas, k) => {
    canvas.hidden = !all && k !== i;
    find("nav").children[k].setAttribute("aria-pressed", !all && k === i);
  });
  position = reduced.matches ? 3300 : 150;
  resize();
  playback(!reduced.matches);
}
function animate(now) {
  if (running && now - last >= 1000 / 65) {
    position = (position + (now - last) * speed) % 6000;
    last = now;
    render();
  }
  requestAnimationFrame(animate);
}
play.onclick = () => playback(!running);
find("#restart").onclick = () => {
  position = 0;
  playback(true);
  render();
};
find("#compare").onclick = () => choose(selected, !all);
find("#speed").onclick = (event) => {
  speed = speed === 1 ? 0.5 : 1;
  event.currentTarget.textContent = speed + "×";
};
slider.oninput = () => {
  playback(false);
  position = Number(slider.value);
  render();
};
find("#expand").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : stage.requestFullscreen();
document.onkeydown = (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  if (["1", "2", "3"].includes(e.key)) choose(Number(e.key) - 1);
  if (e.code === "Space" && e.target === document.body) {
    e.preventDefault();
    play.click();
  }
};
reduced.onchange = () => choose(selected, all);
document.fonts.ready.then(() => {
  document
    .querySelectorAll("nav canvas")
    .forEach((canvas, i) => draw(canvas, i, 3.3));
  choose(0);
  new ResizeObserver(resize).observe(stage);
  requestAnimationFrame(animate);
});
