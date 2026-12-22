const $ = (s) => document.querySelector(s);
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const mode = Number(new URLSearchParams(location.search).get("view"));
const choice = [1, 2, 3].includes(mode) ? mode : 1;
document.body.className = ["", "atlas", "signal", "press"][choice];
document
  .querySelectorAll("aside a")
  [choice - 1].setAttribute("aria-current", "page");
function landscape() {
  let seed = 125;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const trees = (x, dx, y, n) =>
    repeat(n, (i) => {
      const s = 0.32 + rand() * 1.1;
      return `<use href="#fir" transform="translate(${x + dx * i} ${y + i * 1.3}) scale(${s})"/>`;
    });
  return `<svg viewBox="0 0 1600 470" preserveAspectRatio="none">
<defs>
<path id="fir" d="M-3 0v-18l-18 3 12-21-8 3 10-20-6 2 9-19-4 1 8-29 8 29-4-1 9 19-6-2 10 20-8-3 12 21-18-3V0Z"/>
<pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V6" stroke="#162f28" stroke-width="1.8"/></pattern>
</defs>
<g fill="#ff5b2e" transform="translate(1320 156)"><circle r="86"/>${repeat(72, (i) => `<path transform="rotate(${i * 5})" d="M-1 93L0 ${110 + 12 * (i % 2)}L1 93Z"/>`)}</g>
<g fill="#162f28"><path d="M270 80q20 -3 29 9 14 -22 42 -20-27 6-40 30-12-12-31-19M362 46q11 -2 21 6 9-12 24-13-16 6-22 20-11-10-23-13M401 100q11 -2 21 6 9-12 24-13-16 6-22 20-11-10-23-13"/>
<path fill="url(#hatch)" d="M0 180L155 104 215 144 260 131 429 246 523 210 664 286 963 270 1123 177 1161 191 1229 153 1413 252 1600 126V470H0Z"/>
<path fill="#afcfa3" d="M0 132Q216 126 460 261T1132 245Q1415 112 1600 197V470H0Z"/>
${repeat(34, (i) => `<path fill="none" stroke="#17372d" stroke-width="1.3" d="M0 ${133 + i * 6}Q216 ${127 + 6 * i} 460 ${262 + i * 4}T1132 ${246 + i * 5}Q1415 ${113 + i * 7} 1600 ${198 + 9 * i}"/>`)}
<path d="M0 175C326 172 404 350 790 304Q1050 285 1210 256T1600 150V470H0Z"/>
${trees(0, 5, 200, 105)}${trees(1600, -5, 176, 98)}
<path fill="#d2fc64" d="M0 280C367 254 555 313 781 308S1241 344 1600 256V470H0Z"/>
${repeat(32, (i) => `<path fill="none" stroke="#143b2b" stroke-width="${1 + i / 15}" d="M0 ${281 + i * 7}C367 ${255 + i * 4} 555 ${314 + i * 7} 781 ${309 + i * 5}S1241 ${345 + i * 7} 1600 ${257 + i * 7}"/>`)}
<path fill="#304adb" stroke="#f8f3e6" stroke-width="4" d="M800 307C1044 330 484 344 820 370S1088 433 932 483H568C620 431 982 405 782 382S620 327 800 307Z"/>
<path d="M0 288Q245 291 584 470H0ZM1600 278Q1280 309 1060 470H1600Z"/>
${trees(0, 4, 323, 97)}${trees(1600, -4, 310, 99)}
</g></svg>`;
}
if (choice === 1) {
  $(".land").innerHTML = landscape();
  const field = $("#atlas input"),
    dialog = $("dialog");
  const topics = {
    "weekend hikes": [
      "How to plan a two-day hike",
      "Pick a route by distance and elevation",
      "Check trail access and overnight permits",
      "Pack for a change in weather",
    ],
    "trail shoes": [
      "How to choose trail shoes",
      "Match tread to terrain",
      "Compare cushioning and support",
      "Check fit on a downhill slope",
    ],
    "camp coffee": [
      "Three ways to brew coffee outdoors",
      "Compare the weight of each kit",
      "Measure water and grounds",
      "Pack out the used grounds",
    ],
    daypacks: [
      "What size daypack do you need?",
      "Estimate volume by trip length",
      "Try the fit with a full load",
      "Compare water and gear pockets",
    ],
  };
  document.querySelectorAll(".samples button").forEach(
    (btn) =>
      (btn.onclick = () => {
        field.value = btn.textContent;
        field.focus();
      }),
  );
  field.oninput = () => field.setCustomValidity("");
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const topic = field.value.trim();
    if (!topic) {
      field.setCustomValidity("Enter a topic");
      field.reportValidity();
      return;
    }
    const key = topic.toLowerCase();
    const [title, ...outline] = Object.hasOwn(topics, key)
      ? topics[key]
      : [
          topic + " explained",
          "Define the reader’s question",
          "Walk through an example",
          "List common mistakes and next steps",
        ];
    $("#brief").textContent = title;
    $("dialog p").textContent = "Suggested outline for “" + topic + "”";
    $("ol").replaceChildren(
      ...outline.map((t) => {
        const li = document.createElement("li");
        li.textContent = t;
        return li;
      }),
    );
    dialog.showModal();
  };
  dialog.querySelectorAll("button").forEach(
    (btn) =>
      (btn.onclick = () => {
        dialog.close();
        field.setCustomValidity("");
        field.select();
      }),
  );
}
if (choice === 2) {
  const range = $(".plot input");
  const clicks = [
    120, 152, 250, 390, 356, 271, 290, 320, 288, 201, 186, 244, 340, 480, 551,
    494, 420, 513, 648, 730, 795, 670, 562, 440, 501, 599, 651, 747,
  ];
  const impressions = clicks.map(
    (v, i) => v * 12 + Math.round(2200 + 2100 * Math.sin(i * 0.55)),
  );
  let series = clicks;
  function update() {
    const day = Number(range.value),
      max = Math.max(...series);
    $("#date").textContent = "June " + day;
    $("#number").textContent = series[day - 1].toLocaleString("en-US");
    range.setAttribute(
      "aria-valuetext",
      "June " +
        day +
        ", " +
        $("#number").textContent +
        " " +
        $(".metrics [aria-pressed=true]").textContent,
    );
    const x = (day - 1) * 24;
    $("#mesh").innerHTML =
      `<svg viewBox="0 0 648 340" preserveAspectRatio="none" aria-hidden="true">
${repeat(10, (i) => `<path d="M${i * 72} 0V340" stroke="#ffffff22"/>`)}
${repeat(39, (i) => {
  const y = (j) =>
    298 +
    i -
    ((series[j] / max) * 241 * (1 - i / 43) +
      Math.sin(j / 2 + i * 0.13) * i * 0.8);
  return `<path d="M0 ${y(0)} ${repeat(27, (j) => `C${24 * j + 12} ${y(j)} ${24 * j + 12} ${y(j + 1)} ${24 * j + 24} ${y(j + 1)} `)}" stroke="#ceff68" opacity="${1 - i / 50}" stroke-width="${i === 0 ? 3 : 1.2}" fill="none"/>`;
})}
<path d="M${x} 0V340" stroke="white" stroke-dasharray="5 5"/><circle cx="${x}" cy="${298 - (series[day - 1] / max) * 241}" r="9" fill="#fff" stroke="#151914" stroke-width="3"/></svg>`;
  }
  range.oninput = update;
  document.querySelectorAll(".metrics button").forEach(
    (b, i) =>
      (b.onclick = () => {
        document
          .querySelectorAll(".metrics button")
          .forEach((t) => t.setAttribute("aria-pressed", t === b));
        series = i ? impressions : clicks;
        update();
      }),
  );
  update();
}
if (choice === 3) {
  const art = [
    repeat(
      24,
      (i) => `<ellipse rx="52" ry="145" transform="rotate(${i * 7.5})"/>`,
    ),
    repeat(
      16,
      (i) =>
        `<rect x="-106" y="-106" width="212" height="212" transform="rotate(${i * 5}) scale(${1 - i * 0.049})"/>`,
    ),
    repeat(
      20,
      (i) => `<circle r="${146 - i * 6}" cx="${Math.sin(i * 0.3) * i * 2.5}"/>`,
    ),
    repeat(
      13,
      (i) =>
        `<path d="M-136 ${92 - i * 12}l85 -82 61 38 120 -110" stroke-width="6"/>`,
    ),
  ];
  const stages = [
    [
      "Discover",
      "2,400 impressions. Only 36 clicks.",
      "People search for “camp coffee”, but the existing guide barely mentions brewing.",
    ],
    [
      "Write",
      "Three ways to make camp coffee",
      "Build a draft around a pour-over, a press and a simple pot. Compare weight and cleanup.",
    ],
    [
      "Publish",
      "The guide goes live.",
      "Review the instructions, add a photo of each method and publish the finished article.",
    ],
    [
      "Measure",
      "72 clicks in the next 28 days.",
      "Compare with the previous 36 clicks. Check impressions too before drawing conclusions.",
    ],
  ];
  $(".posters").innerHTML = stages
    .map(
      ([name, title, body], i) =>
        `<button aria-expanded="${i === 0}"><span class="line"><small>0${i + 1} / ${name}</small><b aria-hidden="true">↗</b></span><svg viewBox="-160 -160 320 320" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3">${art[i]}</svg><span class="copy"><strong>${title}</strong>${body}</span></button>`,
    )
    .join("");
  const all = document.querySelectorAll(".posters button");
  all.forEach((btn, i) => {
    btn.onclick = () => {
      all.forEach((b) => b.setAttribute("aria-expanded", b === btn));
      if (matchMedia("(max-width: 950px)").matches)
        btn.scrollIntoView({ block: "nearest" });
    };
    btn.onkeydown = (e) => {
      if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        const next = all[(i + (e.key === "ArrowLeft" ? 3 : 1)) % 4];
        next.click();
        next.focus();
      }
    };
  });
}
