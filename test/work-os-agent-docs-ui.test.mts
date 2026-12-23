import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const read = (file: string) => readFile(new URL(file, root), "utf8");

test("the clipboard controls only confirm after the clipboard write resolves", async () => {
  const prompt = await read("src/modules/work-os/agent-docs/CopyPrompt.tsx");
  const writeIndex = prompt.indexOf("await navigator.clipboard.writeText(prompt)");
  const copyIndex = prompt.indexOf("setState(\"copied\")");
  assert.ok(writeIndex > 0 && copyIndex > writeIndex, "CopyPrompt waits for clipboard success before confirming");
  assert.match(prompt, /if \(!mountedRef\.current \|\| epoch !== epochRef\.current \|\| attempt !== attemptRef\.current\) return;/);
  assert.match(prompt, /catch \{/);
  assert.match(prompt, /setState\("error"\)/);
  assert.match(prompt, /epochRef\.current \+= 1/);
  assert.match(prompt, /attemptRef\.current \+= 1/);
  assert.match(prompt, /window\.clearTimeout/);
  assert.match(prompt, /setTimeout\([\s\S]*?4000/);
  const button = await read("src/modules/work-os/agent-docs/CopyButton.tsx");
  const copyWrite = button.indexOf("await navigator.clipboard.writeText(value)");
  const copySuccess = button.indexOf("setState(\"copied\")");
  assert.ok(copyWrite > 0 && copySuccess > copyWrite);
  assert.match(button, /if \(!mountedRef\.current \|\| attempt !== attemptRef\.current\) return;/);
  assert.match(button, /setState\("error"\)/);
  const promptMarkup = prompt.slice(prompt.lastIndexOf("\n  return ("));
  assert.doesNotMatch(promptMarkup, /PROMPTS\[|AGENT_API_AGENT_PROMPT|ADMIN_AGENT_API_AGENT_PROMPT|\{prompt\}/);
  assert.match(prompt, /aria-live="polite"/);
  assert.match(prompt, /aria-describedby=\{feedbackId\}/);
});

test("the landing page resets role-dependent state and keeps shareable role URLs", async () => {
  const landing = await read("src/modules/work-os/agent-docs/AgentApiLanding.tsx");
  assert.match(landing, /url\.searchParams\.set\("role", "admin"\)/);
  assert.match(landing, /url\.searchParams\.delete\("operation"\)/);
  assert.match(landing, /window\.history\.replaceState/);
  assert.match(landing, /<CopyPrompt key=\{role\}/);
  assert.match(landing, /<CodeTabs resetKey=\{role\}/);
  assert.match(landing, /<EndpointReference[\s\S]*?key=\{role\}/);
  assert.match(landing, /<CopyButton[\s\S]*?key=\{role\}/);
  assert.match(landing, /roleFacts/);
  assert.match(landing, /model\.tokenPrefix/);
  assert.match(landing, /model\.envVar/);
  assert.doesNotMatch(landing, /14|27/, "endpoint counts must come from the contract model, not literals");
});

test("the role selector is a keyboard-operable radiogroup", async () => {
  const selector = await read("src/modules/work-os/agent-docs/RoleSwitch.tsx");
  assert.match(selector, /role="radiogroup"/);
  assert.match(selector, /role="radio"/);
  assert.match(selector, /aria-checked=\{checked\}/);
  assert.match(selector, /tabIndex=\{checked \? 0 : -1\}/);
  assert.match(selector, /ArrowRight/);
  assert.match(selector, /ArrowLeft/);
  assert.match(selector, /Home/);
  assert.match(selector, /End/);
});

test("the endpoint reference has accessible filters, keyboard paths, and deep links", async () => {
  const reference = await read("src/modules/work-os/agent-docs/EndpointReference.tsx");
  assert.match(reference, /event\.key === "\/"[\s\S]*?isEditableTarget\(event\.target\)/);
  assert.match(reference, /event\.key === "Escape"/);
  assert.match(reference, /event\.key === "ArrowDown"/);
  assert.match(reference, /aria-pressed=\{method === candidate\}/);
  assert.match(reference, /aria-controls="endpoint-list"/);
  assert.match(reference, /role="status" aria-live="polite"/);
  assert.match(reference, /aria-expanded=\{isOpen\}/);
  assert.match(reference, /Clear filters/);
  assert.match(reference, /url\.searchParams\.set\("operation"/);
  assert.match(reference, /window\.history\.replaceState/);
  assert.match(reference, /key=\{op\.slug\}|id=\{operation\.anchor\}/);
  assert.match(reference, /hash\.startsWith\("endpoint-"\)/);
  assert.match(reference, /prefers-reduced-motion/);
  assert.match(reference, /operation\.parameters\.length/);
  assert.match(reference, /operation\.requestBody/);
  assert.match(reference, /errorResponses/);
  assert.match(reference, /Related operations/);
  assert.match(reference, /Examples use synthetic IDs\. Nothing is sent from this page\./);
});

test("the guide shell keeps navigation, paging, and reduced motion in the product UI", async () => {
  const layout = await read("src/modules/work-os/agent-docs/GuidePageLayout.tsx");
  const nav = await read("src/modules/work-os/agent-docs/GuideNav.tsx");
  const hook = await read("src/modules/work-os/agent-docs/useActiveGuideSection.ts");
  const pager = await read("src/modules/work-os/agent-docs/GuidePager.tsx");
  const css = await read("src/modules/work-os/agent-docs/ManualDocs.module.css");
  assert.match(layout, /aria-current=\{role === "employee" \? "page" : undefined\}/);
  assert.match(layout, /aria-current=\{role === "admin" \? "page" : undefined\}/);
  assert.match(layout, /<GuideNav sections=\{model\.sections\} \/>/);
  assert.match(layout, /<GuidePager sections=\{model\.sections\} \/>/);
  assert.match(nav, /aria-current=\{current \? "location" : undefined\}/);
  assert.match(nav, /<details/);
  assert.match(hook, /window\.addEventListener\("scroll"/);
  assert.match(pager, /aria-label="Section pagination"/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /overflow-x: clip/);
  assert.match(css, /\.terminalPre[\s\S]*?overflow: auto/);
  assert.match(css, /\.dataTable tbody td::before/);
  assert.match(css, /content: attr\(data-label\)/);
});
