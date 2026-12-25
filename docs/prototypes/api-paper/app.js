/* global models */
const $ = (s) => document.querySelector(s);
const view = Number(new URLSearchParams(location.search).get("view"));
const mode = [1, 2, 3].includes(view) ? view : 1;
document.body.className = "v" + mode;
document
  .querySelectorAll("aside a")
  [mode - 1].setAttribute("aria-current", "page");
let model,
  language = 0,
  method = "All",
  selected,
  timer;
function group(selector, fn) {
  const buttons = [...document.querySelectorAll(selector)];
  function choose(i) {
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", k === i));
    fn(i, buttons[i].textContent);
  }
  buttons.forEach((b, i) => (b.onclick = () => choose(i)));
  return choose;
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    $("#toast").textContent = "Copied to clipboard";
    clearTimeout(timer);
    timer = setTimeout(() => ($("#toast").textContent = ""), 1800);
  } catch {
    $("textarea").value = text;
    $("dialog").showModal();
    $("textarea").select();
  }
}
function snippet() {
  const url = model.base + "/me";
  const example = {
    organization_id: "00000000-0000-4000-8000-000000000001",
    ...(model === models[1] ? { user_id: "00000000-0000-4000-8000-000000000002", role: "admin" } : {}),
    person_id: "00000000-0000-4000-8000-000000000003",
    token: {
      id: "00000000-0000-4000-8000-000000000004",
      name: "Reporting",
      prefix: model.token + "ab",
      scopes: ["tasks:read"],
      expires_at: "2030-01-01T00:00:00Z",
    },
  };
  const samples = [
    'curl --fail-with-body \\\n  -H "Authorization: Bearer $' +
      model.env +
      '" \\\n  "' +
      url +
      '"',
    "const token = process.env." +
      model.env +
      ';\nif (!token) throw new Error("Missing token");\nconst response = await fetch(\n  "' +
      url +
      '",\n  { headers: { Authorization: `Bearer ${token}` } }\n);\nif (!response.ok) throw new Error(String(response.status));\nconsole.log(await response.json());',
    JSON.stringify(example, null, 2),
  ];
  const code = $("#snippet");
  code.textContent = "";
  for (const part of samples[language].split(
    /("[^"\n]*"|\b(?:curl|await|const|fetch|if|throw|new)\b)/g,
  )) {
    const span = document.createElement("span");
    span.textContent = part;
    span.className = part.startsWith('"')
      ? "string"
      : /^(curl|await|const|fetch|if|throw|new)$/.test(part)
        ? "key"
        : "";
    code.append(span);
  }
  $("#hint").textContent =
    language === 2 ? "Example response" : "Read only · No request sent";
}
const search = $("input");
function detail(op) {
  selected = op;
  $("#detail").hidden = !op;
  if (!op) return;
  $("#path").textContent = op.method + " " + op.path;
  $("#scope").textContent = "Access  /  " + op.scope;
  $("#purpose").textContent = [op.purpose, op.note].filter(Boolean).join(" ");
  $("#url").textContent = model.base + op.path;
}
function list() {
  const q = search.value.trim().toLowerCase();
  const found = model.ops.filter(
    (o) =>
      (method === "All" || o.method === method) &&
      [o.method, o.path, o.scope, o.purpose]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  $("#count").textContent = found.length;
  const box = $("#list");
  box.replaceChildren();
  if (!found.length) {
    box.textContent = "No matching endpoints. ";
    const reset = document.createElement("button");
    reset.textContent = "Clear filters";
    reset.onclick = () => {
      search.value = "";
      filter(0);
      search.focus();
    };
    box.append(reset);
    detail(null);
    return;
  }
  detail(found.includes(selected) ? selected : found[0]);
  for (const op of found) {
    const item = document.createElement("div");
    item.className = "item";
    const b = document.createElement("button");
    const description = document.createElement("div");
    description.className = "description";
    const copyUrl = document.createElement("button");
    copyUrl.textContent = "Copy URL";
    copyUrl.onclick = () => copy(model.base + op.path);
    description.append(
      [op.purpose, op.note].filter(Boolean).join(" "),
      copyUrl,
    );
    for (const text of [op.method, op.path, op.scope, op.purpose]) {
      const span = document.createElement("span");
      span.textContent = text;
      b.append(span);
    }
    if (mode === 2) b.setAttribute("aria-pressed", selected === op);
    else b.setAttribute("aria-expanded", "false");
    b.onclick = () => {
      if (mode !== 2) {
        b.setAttribute(
          "aria-expanded",
          b.getAttribute("aria-expanded") !== "true",
        );
        return;
      }
      box
        .querySelectorAll("[aria-pressed]")
        .forEach((x) => x.setAttribute("aria-pressed", x === b));
      detail(op);
      if (matchMedia("(max-width:850px)").matches)
        $("#detail").scrollIntoView({ block: "center" });
    };
    item.append(b, description);
    box.append(item);
  }
}
const filter = group(".filters button", (_, m) => {
  method = m;
  list();
});
const tabs = group(".tabs button:not(.copy)", (i) => {
  language = i;
  snippet();
});
const promptButton = $("#prompt");
const feedback = $("#feedback");
let resetFeedback;
function resetPrompt() {
  clearTimeout(resetFeedback);
  promptButton.textContent = "Copy prompt";
  feedback.textContent = "Paste the prompt into your agent’s chat.";
}
promptButton.onclick = async () => {
  const chosen = model;
  resetPrompt();
  promptButton.disabled = true;
  try {
    await navigator.clipboard.writeText(chosen.prompt);
    if (model !== chosen) return;
    promptButton.textContent = "✓ Copied";
    feedback.textContent = chosen.role + " prompt copied. Paste it into chat.";
    resetFeedback = setTimeout(resetPrompt, 4000);
  } catch {
    if (model === chosen) {
      feedback.textContent = "Copy failed. Allow clipboard access and try again.";
    }
  } finally {
    promptButton.disabled = false;
  }
};
if (mode === 1) $("#instructions").remove();

const role = group(".role button", (i) => {
  model = models[i];
  $("#boundary").textContent = i
    ? "Organization access depends on scopes. Task changes and report decisions require confirmation. Progress notes and evidence post immediately."
    : "Work as one employee. Read assigned tasks, log progress and attach evidence within the token’s scopes.";
  $("#setup").textContent =
    (i
      ? "Create a wos_admin_ token in Administration → Settings → Agent access."
      : "Create a wos_agent_ token in Settings → Agent access.") +
    " Set " +
    model.env +
    " in your environment. Use GET /me to verify identity and scopes.";
  $("#guide").textContent = model.role + " guide ↗";
  $("#guide").href = model.guide;
  if (mode === 1) resetPrompt();
  else $("#instructions").href = model.llms;
  $("#spec").href = model.spec;
  selected = null;
  search.value = "";
  filter(0);
  snippet();
});
role(0);
tabs(0);
search.oninput = list;
document.addEventListener("keydown", (e) => {
  if (
    e.key === "/" &&
    !e.ctrlKey &&
    !e.altKey &&
    !e.metaKey &&
    !e.target.matches("input,textarea") &&
    !$("dialog").open
  ) {
    e.preventDefault();
    search.focus();
  }
});
$("#copy").onclick = () => copy($("#snippet").textContent);
$("#copyPath").onclick = () => copy($("#url").textContent);
$("#mcp").onclick = () => copy(model.mcp);
