const $ = (s) => document.querySelector(s);
const all = (s) => document.querySelectorAll(s);
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const view = Number(new URLSearchParams(location.search).get("view"));
const choice = [1, 2, 3].includes(view) ? view : 1;
document.body.dataset.view = choice;
all("aside a")[choice - 1].setAttribute("aria-current", "page");

function printArt(n) {
  const [sky, sun, ink] = [
    ["#afcfef", "#ff5029", "#132839"],
    ["#ffe69b", "#fe6736", "#29231b"],
    ["#c2b8ff", "#fbf2cc", "#222047"],
  ][n];
  return `<svg viewBox="0 0 520 382" aria-hidden="true">
<rect width="520" height="382" fill="${sky}"/>
<circle cx="${[337, 226, 137][n]}" cy="${[145, 113, 177][n]}" r="102" fill="${sun}"/>
<g fill="${ink}">
<path d="M0 252L64 221 83 226 124 201 242 257 354 239 427 211 520 184V382H0Z"/>
<path d="M0 256Q142 240 260 261T520 237V382H0Z" fill="${sky}"/>
${repeat(33, (i) => `<path fill="none" stroke="${ink}" stroke-width="${1 + i * 0.064}" d="M0 ${258 + i * 4}Q142 ${242 + 5 * i} 260 ${264 + i * 3}T520 ${239 + i * 5}"/>`)}
<path d="M0 262L90 278 154 330 229 352 270 382H0ZM520 300L454 331 398 350 352 382H520Z"/>
${repeat(17, (i) => `<path transform="translate(${i * 7},${270 + i * 2.5}) scale(${0.45 + Math.sin(i * 39) ** 2})" d="M0 4h-11l7-14-5 2 6-13-4 1 7-23 7 23-4-1 6 13-5-2 7 14Z"/>`)}
<g class="bird" transform="translate(${n * 16},${n * 5})">
<path d="M25 204Q101 181 174 165Q158 106 64 33Q155 35 239 124Q266 109 290 118Q358 66 478 47Q390 90 349 142L393 149Q331 159 301 187Q273 211 190 193L39 267 133 194Z"/>
<path fill="#fffbea" d="M155 191Q283 153 311 174Q288 213 193 190L115 221Z"/>
<path fill="#ff6036" d="M282 166Q304 150 347 152L307 179Z"/>
<circle cx="321" cy="142" r="4" fill="white"/>
${repeat(10, (i) => `<path d="M${79 + i * 8} ${39 + i * 3}Q${163 + i * 6} ${79 + i * 5} ${185 + i * 5} ${154 - i * 2} M${461 - i * 10} ${54 + i * 3}Q${390 - i * 8} 79 ${337 - i * 4} ${131 - i}" stroke="${sky}" fill="none" stroke-width="1.6"/>`)}
</g></g></svg>`;
}
const notes = [
  ["Discover", "Readers are asking “Where do swallows go in winter?”"],
  ["Write", "Build a guide to migration routes, timing and habitats."],
  ["Measure", "The guide drew 284 search clicks in its first month."],
];
let page = 0;
function turn(i) {
  page = (i + 3) % 3;
  $("#serial").textContent = "0" + (page + 1) + " / 03";
  $("#print").innerHTML = printArt(page);
  $(".species h2").textContent = notes[page][0];
  $(".species span").textContent = notes[page][1];
}
all(".pager button").forEach(
  (b, i) => (b.onclick = () => turn(page + (i ? 1 : -1))),
);
turn(0);

const series = [
  [30, 47, 39, 52, 67, 63, 81, 96],
  [116, 101, 94, 88, 62, 82, 73, 60],
  [6, 9, 8, 15, 17, 32, 41, 54],
];
const suggestions = [
  "Expand the guide with a map of popular swimming spots.",
  "Check the walking guide for outdated trail closures and links.",
  "Add a tide calendar to answer questions about visiting times.",
];
function pick(i) {
  const scores = series[i],
    last = scores.at(-1),
    diff = last - scores.at(-2);
  all(".queries button").forEach((b, k) =>
    b.setAttribute("aria-pressed", k === i),
  );
  $("#graph").innerHTML = scores
    .map((v, j) => `<div style="--value:${v / 1.22}%"><b>${v}</b></div>`)
    .join("");
  $("#readout output").textContent = last;
  $("#readout span").textContent =
    (diff > 0 ? "+" : "") + diff + " clicks vs. prior week";
  $("#readout p").textContent = suggestions[i];
}
$("#weeks").innerHTML = repeat(8, (i) => `<small>W${i + 1}</small>`);
all(".queries button").forEach((b, i) => (b.onclick = () => pick(i)));
pick(0);

const articles = [
  [
    "A balcony garden in three pots",
    "Start with the light. Watch how the sun moves across your balcony before you choose what to plant.",
  ],
  [
    "Three herbs for a shady kitchen garden",
    "Mint, parsley and chives can grow in partial shade. Try a small pot near your brightest window.",
  ],
];
let topic = 0;
const input = $("#headline");
function tab(n) {
  all(".bar button").forEach((b, i) => b.setAttribute("aria-pressed", n === i));
  all("article").forEach((a, i) => (a.hidden = n !== i));
  $("#story").textContent = input.value.trim() || articles[topic][0];
  $("#compose p").textContent = articles[topic][1];
  if (n === 1) input.focus({ preventScroll: true });
  if (n === 2) $("#story").focus();
}
function research(i) {
  topic = i;
  input.value = articles[i][0];
  $("#cover").innerHTML =
    `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="${i ? "#ffd688" : "#ffe3cb"}"/><circle cx="286" cy="95" r="66" fill="#ff673b"/>
<g transform="translate(200 266)" fill="#143c33">
${repeat(9, (j) => `<g transform="rotate(${j * 18 - 72}) scale(${0.75 + 0.25 * Math.sin(5 * j) ** 2})"><path d="M0 0Q-60 -124 0 -245Q60 -124 0 0" fill="${["#24644a", "#113d34", "#74a553"][j % 3]}"/><path d="M0 0V-217" stroke="#ffe3cb" fill="none" stroke-width="1.6"/></g>`)}
<path d="M-76 -34H76L59 42H-59Z" fill="#3146df"/><path d="M-81 -34H81" stroke="#182966" stroke-width="11"/></g></svg>`;
}
all(".bar button").forEach((b, i) => (b.onclick = () => tab(i)));
all("article:first-child button").forEach(
  (b, i) =>
    (b.onclick = () => {
      research(i);
      tab(1);
    }),
);
$("article:nth-child(2) button").onclick = () => tab(2);
$("article:last-child button").onclick = () => tab(1);
research(0);
tab(0);
