const $ = (s) => document.querySelector(s);
const all = (s) => document.querySelectorAll(s);
const view = Number(new URLSearchParams(location.search).get("view"));
const choice = [1, 2, 3].includes(view) ? view : 1;
document.body.className = ["", "day", "desk", "reel"][choice];
all("aside a")[choice - 1].setAttribute("aria-current", "page");
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const times = [
  [
    "09:00",
    "Pick your first task.",
    "Set a focus for the day and choose what to tackle first.",
  ],
  [
    "14:00",
    "Check your recap.",
    "Confirm what happened or add the context Otto missed.",
  ],
  [
    "17:30",
    "Make the report yours.",
    "Review the draft, adjust the details and decide when to send it.",
  ],
];
function changeTime(i) {
  $(".clock").dataset.hour = i;
  $("#time").textContent = times[i][0];
  $(".caption strong").textContent = times[i][1];
  $(".caption span").textContent = times[i][2];
  all(".hours button").forEach((btn, k) =>
    btn.setAttribute("aria-pressed", k === i),
  );
}
if (choice === 1) {
  $("#art").innerHTML = `<svg viewBox="0 0 600 600" aria-hidden="true">
<defs><pattern id="shade" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(37)"><path d="M0 0V5" stroke="currentColor" stroke-width="2"/></pattern>
<path id="fir" d="M0 0h-12l8-14-6 2 7-15-4 2 7-25 7 25-4-2 7 15-6-2 8 14Z"/></defs>
<g class="sun"><circle r="143"/>${repeat(72, (i) => `<path transform="rotate(${i * 5})" d="M-4 150L-1 ${i % 2 ? 185 : 215}H1L4 150Z"/>`)}</g>
<g fill="currentColor">
<path d="M50 160q18 -4 30 7 11 -20 37 -18-23 6-35 26-11-10-32-15M96 119q14 -1 19 5 9 -14 27 -14-17 6-25 21Z"/>
<path fill="url(#shade)" d="M0 324L78 242 128 283 164 257 290 355 415 268 465 310 548 222 600 271V600H0Z"/>
<path d="M0 288Q80 296 155 358T475 340L600 291V600H0Z"/>
${repeat(26, (i) => `<use href="#fir" transform="translate(${i * 6} ${301 + i * 2.7}) scale(${0.4 + Math.sin(43 * i) ** 2})"/><use href="#fir" transform="translate(${600 - i * 6} ${295 + i * 2.8}) scale(${0.4 + Math.cos(24 * i) ** 2})"/>`)}
<path fill="var(--sky)" d="M0 396Q155 336 328 367T600 357V600H0Z"/>
${repeat(42, (i) => `<path fill="none" stroke="currentColor" stroke-width="${1 + i / 18}" d="M0 ${397 + i * 6}Q155 ${337 + i * 7} 328 ${368 + i * 4}T600 ${358 + i * 7}"/>`)}
<path d="M0 474Q60 431 126 437T310 475Q453 425 600 443V600H0Z"/>
</g></svg>`;
  all(".hours button").forEach((btn, i) => (btn.onclick = () => changeTime(i)));
  changeTime(0);
}
const dialog = $("dialog");
$("#close").onclick = $("#back").onclick = () => dialog.close();
function show(kind) {
  dialog.className = kind;
  dialog.showModal();
}
if (choice === 2) {
  const tasks = [
    "Outline the launch guide",
    "Review the cover",
    "Send the final copy",
  ];
  let note = "";
  $("#tasks").innerHTML = tasks
    .map(
      (t, i) =>
        `<button aria-pressed="${i === 0}"><b></b><span>${t}</span></button>`,
    )
    .join("");
  function sync() {
    const done = tasks.filter(
      (_, i) => all("#tasks button")[i].getAttribute("aria-pressed") === "true",
    );
    $("#count").textContent = done.length + " / 3 done";
    const lines = [
      done.length
        ? "Completed today: " + done.join(" · ")
        : "No completed tasks yet.",
      note,
    ].filter(Boolean);
    $("#draft").textContent = lines.join("\n");
    $("dialog p").textContent = lines.join("\n\n");
  }
  all("#tasks button").forEach(
    (b) =>
      (b.onclick = () => {
        b.setAttribute(
          "aria-pressed",
          b.getAttribute("aria-pressed") !== "true",
        );
        sync();
      }),
  );
  $("#add").onclick = () => {
    note = $("#update").value.trim();
    sync();
    $("#add").textContent = note ? "Added ✓" : "Note cleared ✓";
  };
  $("#update").oninput = () => ($("#add").textContent = "Update report　↗");
  $("#reset").onclick = () => {
    note = "";
    $("#update").value = $("#update").defaultValue;
    $("#add").textContent = "Add to report　↗";
    all("#tasks button").forEach((b, i) =>
      b.setAttribute("aria-pressed", i === 0),
    );
    sync();
  };
  $("#review").onclick = () => show("report");
  sync();
}
const slides = [
  [
    "../../../docs/verification/paper-tasks-2026-12-21/shots/final-tasks-desktop-light.jpg",
    "Pick the next task from your list. Your daily focus stays in sight beside it.",
    "Desktop task ledger with a lime Up next ticket and blue focus card",
  ],
  [
    "../../../docs/verification/paper-tasks-2026-12-21/shots/final-task-drawer-light.jpg",
    "Open the details, check the subtasks and see what’s left before marking the task complete.",
    "Task details with a checklist of subtasks",
  ],
  [
    "../../../docs/verification/paper-eod/production-eod-draft-1440.webp",
    "Check what you finished and what’s still in progress. Edit the draft before submitting your report.",
    "End-of-day report editor showing completed work",
  ],
];
let current = 0;
function select(index) {
  current = (index + slides.length) % slides.length;
  all(".chapters > button").forEach((btn, i) =>
    btn.setAttribute("aria-pressed", i === current),
  );
  $("#description").textContent = slides[current][1];
  $("output").textContent = "0" + (current + 1) + " / 03";
  for (const img of all("#zoom img,dialog img")) {
    img.src = slides[current][0];
    img.alt = slides[current][2];
  }
  $("#zoom img").animate?.(
    [
      { opacity: 0.6, transform: "translateY(6px)" },
      { opacity: 1, transform: "translateY(0)" },
    ],
    {
      duration: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : 340,
    },
  );
}
all(".chapters > button").forEach((btn, i) => (btn.onclick = () => select(i)));
all(".controls button").forEach(
  (btn, i) => (btn.onclick = () => select(current + (i ? 1 : -1))),
);
$("#zoom").onclick = () => show("photo");
$("#tour").onkeydown = (e) => {
  if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    select(current + (e.key === "ArrowLeft" ? -1 : 1));
  }
};
select(0);
