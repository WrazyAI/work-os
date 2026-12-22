const view = Number(new URLSearchParams(location.search).get("view"));
const mode = [1, 2, 3].includes(view) ? view : 1;
document.body.className = "v" + mode;
document
  .querySelectorAll("aside a")
  [mode - 1].setAttribute("aria-current", "page");
const main = document.querySelector("main");
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
// A layered linocut. Each chapter changes the sun's position.
function dial() {
  return `<svg viewBox="0 0 400 240" aria-hidden="true" class="dial">
<g transform="translate(200 120)" fill="currentColor">
${repeat(60, (i) => `<rect transform="rotate(${i * 6})" y="-113" x="-3.2" width="6.4" height="32" rx="2" opacity="${i < count() * 20 ? 1 : 0.17}"/>`)}
<text text-anchor="middle" y="12" font-size="62" font-weight="720" letter-spacing="-5">${Math.round((count() / 3) * 100)}%</text>
<text text-anchor="middle" y="38" font-size="11" letter-spacing="2">COMPLETE</text>
</g></svg>`;
}
function hills(step) {
  if (mode === 2 && step === 0) return dial();
  return `<svg class="hills" aria-hidden="true" viewBox="0 0 600 284">
<defs><pattern id="cut" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path stroke="currentColor" stroke-width="2" d="M0 0V6"/></pattern>
<path id="pine" d="M0 0 l-9 2 4-8 -3 1 5-10 -2 1 5-16 5 16 -2-1 5 10 -3-1 4 8Z"/></defs>
<g fill="currentColor">
<g transform="translate(${[436, 314, 158][step]} ${[106, 82, 124][step]})">
${repeat(48, (i) => `<path transform="rotate(${7.5 * i})" d="M-2 -48L-1 -${i % 2 ? 60 : 73}H1L2 -48Z"/>`)}<circle r="42"/></g>
<path fill="url(#cut)" d="M0 137L62 101 86 108 139 65 166 94 183 87 268 144 331 108 400 146 536 76 600 109V284H0Z"/>
<path d="M0 166Q74 98 208 160T600 110V284H0Z"/>
<g fill="var(--stock)">
${repeat(17, (i) => `<path d="M0 ${170 + i * 5}Q82 ${111 + i * 7} 218 ${170 + i * 5}T600 ${123 + i * 6}v2Q354 ${265 + i * 4} 218 ${171 + i * 5}Q82 ${112 + i * 7} 0 ${172 + i * 5}Z"/>`)}
</g>
<path d="M0 246C183 240 201 121 326 130S464 238 600 188V284H0Z"/>
${repeat(32, (i) => `<use href="#pine" transform="translate(${i * 4} ${245 - i * 1.07}) scale(${0.4 + Math.sin(i * 43) ** 2 * 1.6})"/>`)}
${repeat(24, (i) => `<use href="#pine" transform="translate(${598 - i * 4} ${194 + Math.sin(i / 9) * 11}) scale(${0.6 + Math.sin(i * 32) ** 2 * 2})"/>`)}
<path fill="var(--stock)" d="M314 130C205 151 453 158 300 186S187 226 350 284H198C36 209 231 196 298 182S252 147 314 130"/>
<path d="M310 133V67H314V70Q333 63 359 80L314 94V133Z"/>
<path d="M88 42q12 -2 19 6q6 -12 23 -14q-17 7 -22 21Q99 45 88 42M155 28q10 1 15 5q6 -7 17 -7q-11 4 -17 13Z"/>
</g></svg>`;
}
const names = ["My tasks", "My focus", "Day report"];
const work = [
  "Outline the launch brief",
  "Review homepage copy",
  "Send designs to engineering",
];
const done = [true, false, false];
let step = 0,
  focusText = "Get the launch page ready for handoff",
  draft = null;
const count = () => done.filter(Boolean).length;
const login =
  '<a class="cta" href="https://app.wrazyhq.com/login">Open workspace　↗</a>';
const pager =
  '<div class="pager"><button aria-label="Previous" data-go="-1">←</button><output></output><button aria-label="Next" data-go="1">→</button></div>';
const tabs = () =>
  names
    .map(
      (name, i) =>
        `<button data-step="${i}">${mode === 3 ? "<small>" + ["09:00", "11:30", "17:00"][i] + "</small>" : ""}${name}</button>`,
    )
    .join("");
const pane = '<div id="demo"></div>';
if (mode === 1)
  main.innerHTML = `<article><small><i></i> Wrazy HQ　/　Work OS</small><h1>Give work<br>a <em>trail.<svg viewBox="0 0 300 33"><path d="M4 27Q122 -1 294 10Q120 12 49 29" fill="none" stroke="currentColor" stroke-width="6"/></svg></em></h1><p>Plan your day, check off tasks and turn the work you finish into a report your team can use.</p>${login}<a class="secondary" href="#demo" data-step="0">Try the demo ↓</a></article><div class="stack">${pane}${pager}</div>`;
if (mode === 2)
  main.innerHTML = `<article><small>✳　Wrazy HQ　/　Interactive workspace</small><h1>Meet your <em>workday.</em></h1><p>From your first task to your last update, try a day in Work OS.</p></article><div class="window"><div class="bar"><b>✳　My Day</b><div>${tabs()}</div><small>Sample day</small></div>${pane}</div>${login}`;
if (mode === 3)
  main.innerHTML = `<div class="folio"><small>Wrazy HQ　/　Field notes</small><small>Vol. 01　—　Interactive edition</small></div><h1>The Daily Shift<span>.</span></h1><div class="spread"><article><h2>One workday,<br>three chapters.</h2><p>Follow a launch from to-do list to team update. Try each step yourself.</p><div class="chapters">${tabs()}</div>${login}</article>${pane}</div>`;
const demo = document.querySelector("#demo");
function render() {
  document
    .querySelectorAll("button[data-step]")
    .forEach((el) =>
      el.setAttribute("aria-pressed", Number(el.dataset.step) === step),
    );
  const out = document.querySelector("output");
  if (out) out.textContent = "0" + (step + 1) + "　/　03";
  const report =
    draft ??
    (count()
      ? "Completed today\n" + work.filter((_, i) => done[i]).join("\n")
      : "No tasks completed yet.");
  const content =
    step === 0
      ? work
          .map(
            (t, i) =>
              `<button class="task" aria-pressed="${done[i]}" data-task="${i}"><b>${done[i] ? "✓" : ""}</b><span>${t}</span></button>`,
          )
          .join("")
      : `<label>${step === 1 ? "What matters most today?" : draft === null ? "Draft from completed tasks" : "Your edited draft"}<textarea maxlength="200"></textarea></label><button class="save">Save in demo ↗</button>`;
  demo.dataset.page = step;
  demo.innerHTML = `<div class="sheet"><div class="picture"><div class="meta"><small>✳　${mode === 2 ? "Launch progress" : "Sample day"}</small><small>№ 0${step + 1} / 03</small></div>${hills(step)}</div><div class="entry"><div class="title"><h2>${names[step]}</h2><small aria-live="polite">${step === 0 ? count() + " / 3 done" : "Editable"}</small></div>${content}</div><div class="stub"><small>Wrazy HQ　/　Work OS</small><div></div></div></div>`;
  if (step)
    demo.querySelector("textarea").value = step === 1 ? focusText : report;
}
function save() {
  const field = demo.querySelector("textarea");
  if (field && step === 1) focusText = field.value;
  if (field && step === 2 && field.dataset.dirty) draft = field.value;
}
demo.oninput = (e) => {
  e.target.dataset.dirty = "true";
  demo.querySelector(".title small").textContent = "Editing";
};
main.onclick = (e) => {
  const el = e.target.closest("button,[data-step]");
  if (!el) return;
  const { task, go, step: target } = el.dataset;
  if (task !== undefined) {
    done[task] = !done[task];
    if (mode === 2) demo.querySelector(".dial").outerHTML = dial();
    el.setAttribute("aria-pressed", done[task]);
    el.querySelector("b").textContent = done[task] ? "✓" : "";
    demo.querySelector(".title small").textContent = count() + " / 3 done";
    return;
  }
  save();
  if (el.classList.contains("save")) {
    demo.querySelector(".title small").textContent = "Saved";
    return;
  }
  step = go ? (step + Number(go) + 3) % 3 : Number(target);
  render();
};
let start;
demo.onpointerdown = (e) => {
  if (start || e.target.closest("button,textarea") || !e.isPrimary) return;
  start = { id: e.pointerId, x: e.clientX };
  demo.setPointerCapture(e.pointerId);
};
demo.onpointercancel = demo.onlostpointercapture = (e) => {
  if (start?.id === e.pointerId) start = null;
};
demo.onpointerup = (e) => {
  if (start?.id !== e.pointerId) return;
  const delta = start.x - e.clientX;
  start = null;
  if (Math.abs(delta) > 50) {
    save();
    step = (step + (delta > 0 ? 1 : 2)) % 3;
    render();
  }
};
render();
