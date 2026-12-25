import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Clock, Plus, Search } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, IconButton } from "./Button";
import { Filters, Tabs, ViewSwitch } from "./Choice";
import { Notice } from "./Notice";
import { PageFrame, PageHeader } from "./PageFrame";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (name: string) => readFileSync(resolve(root, name), "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
const css = read("ui/look.css");
const scale = read("styles/tokens-base.css");
const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} is missing`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
};
const token = (source: string, name: string) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`).exec(source)?.[1] ?? "";
const luminance = (hex: string) => [1, 3, 5]
  .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
  .map((part) => part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)
  .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index]!, 0);
const contrast = (first: string, second: string) => {
  const [a, b] = [luminance(first), luminance(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

describe("type scale", () => {
  it("has nine sizes, none under 12px, each following the text-size setting once", () => {
    const sizes = [...scale.matchAll(/--type-[a-z-]+: calc\((\d+)px \* var\(--text-scale, 1\)\)/g)].map((match) => Number(match[1]));
    expect(sizes).toEqual([12, 13, 14, 16, 18, 22, 28, 36, 46]);
    // The tenth is the one printed number on a poster, sized by its sheet.
    expect(scale.match(/--type-[a-z-]+:/g)).toHaveLength(10);
    expect(scale).toContain("--type-figure: calc(clamp(56px, 8cqw, 100px) * var(--text-scale, 1))");
  });

  it("has four weights", () => {
    expect([...scale.matchAll(/--weight-[a-z]+: (\d+);/g)].map((match) => Number(match[1]))).toEqual([400, 500, 600, 700]);
  });

  it("is the only source of sizes and weights in the shared components", () => {
    const declarations = [...css.matchAll(/[\n;{]\s*font(?:-size|-weight)?: ([^;]+);/g)].map((match) => match[1]!);
    expect(declarations.length).toBeGreaterThan(3);
    for (const value of declarations) expect(value).toMatch(/var\(--(type|weight)-|^inherit$/);
  });

  it("sizes every page: no stylesheet a page loads sets its own pixel size", () => {
    // The guide window, Otto's own windows, the title bar and the design studies
    // keep their own sheets; the reader's body size is the person's own setting.
    const apart = new Set(["guides.css", "rail-preview.css", "eod-studies.css", "evidence-paper.css", "settings-paper.css", "eod-reader.css", "avatar.css", "otto.css", "studio-otto.css", "window-chrome.css", "windowStop.css", "debug.css", "task-design-gallery.css"]);
    const sheets = [".", "styles", "admin", "admin/insights", "admin/payroll", "ui"].flatMap((folder) => readdirSync(resolve(root, folder)).filter((name) => name.endsWith(".css") && !apart.has(name)).map((name) => `${folder}/${name}`));
    expect(sheets.length).toBeGreaterThan(30);
    for (const sheet of sheets) {
      const own = [...read(sheet).matchAll(/font(?:-size)?:\s*([^;}]+)/g)].map((match) => match[1]!).filter((value) => /^[^/]*\dpx/.test(value) && !value.includes("var(--type-"));
      expect(own, sheet).toEqual([]);
    }
  });

  it("lets no older button rule repaint a shared button", () => {
    // These once squared, faded or recoloured buttons on pages that had moved.
    const old = /(?:^|[,}\n])\s*(?:\.setting-action > button|\.card-title button|\.paper-sheet-actions > button|[^{},]*\.eod-composer > footer button|[^{},]*\.annotation-actions button)[^{}]*\{/;
    for (const sheet of ["styles/legacy-surfaces.css", "styles/tokens-base.css", "styles/workspace-shell.css", "styles/workspace-surfaces.css", "styles/paper-sheets.css", "styles/eod-letter.css"]) expect(read(sheet), sheet).not.toMatch(old);
  });

  it("covers the Tasks page: no size or weight of its own outside its dialogs", () => {
    const page = read("styles/paper-tasks.css");
    const own = [...page.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selector]) => /\.paper-tasks |\.paper-ticket|\.paper-tally/.test(selector!));
    expect(own.length).toBeGreaterThan(40);
    for (const [, selector, body] of own) {
      for (const [, value] of body!.matchAll(/(?:^|;|\n)\s*font(?:-size|-weight)?:\s*([^;]+)/g)) {
        // Initials inside a 16px face sit beside the full name, so nobody reads them.
        if (selector!.includes(".task-assignee-tags i")) continue;
        expect(value, selector!.trim()).toMatch(/var\(--(type|weight)-|^inherit$/);
      }
    }
  });
});

describe("Button", () => {
  it("draws the four kinds and defaults to the outlined one", () => {
    expect(renderToStaticMarkup(<Button>Cancel</Button>)).toContain('data-kind="secondary"');
    for (const kind of ["primary", "confirm", "quiet"] as const) expect(renderToStaticMarkup(<Button kind={kind}>Go</Button>)).toContain(`data-kind="${kind}"`);
    expect(renderToStaticMarkup(<Button>Cancel</Button>)).toContain('type="button"');
  });

  it("stays focusable and says so while busy", () => {
    const markup = renderToStaticMarkup(<Button busy icon={Plus}>Adding…</Button>);
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain('aria-disabled="true"');
    expect(markup).not.toMatch(/ disabled=""/);
    expect(markup).not.toContain("lucide-plus");
  });

  it("names an icon-only button in words", () => {
    const markup = renderToStaticMarkup(<IconButton icon={Search} label="Search tasks" />);
    expect(markup).toContain('aria-label="Search tasks"');
    expect(markup).toContain('title="Search tasks"');
  });

  it("is 40px high and fully round, at 14px and 600", () => {
    const button = block(".ui-button");
    expect(button).toContain("min-height: 40px");
    expect(button).toContain("border-radius: 999px");
    expect(button).toContain("var(--weight-semibold) var(--type-body)");
    expect(block(".ui-icon-button")).toMatch(/width: 40px;[\s\S]*height: 40px;[\s\S]*border-radius: 50%/);
  });

  it("undoes the app-wide fade on disabled buttons, which made the label unreadable", () => {
    expect(css).toContain(":is(.ui-button, .ui-icon-button):disabled { opacity: 1; }");
  });

  it("keeps every label readable in both themes and on both sheets", () => {
    const light = block(":root");
    const dark = block(':root[data-theme="dark"]');
    const lime = block('[data-sheet="lime"]');
    const cobalt = block('[data-sheet="cobalt"]');
    for (const [theme, page] of [[light, "#f3f1e9"], [dark, "#232422"]] as const) {
      expect(contrast(token(theme, "ui-fill"), token(theme, "ui-on-fill"))).toBeGreaterThanOrEqual(7);
      expect(contrast(token(theme, "ui-confirm"), token(theme, "ui-on-confirm"))).toBeGreaterThanOrEqual(7);
      expect(contrast(token(theme, "ui-text"), page)).toBeGreaterThanOrEqual(7);
      expect(contrast(token(theme, "ui-off"), token(theme, "ui-on-off"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(theme, "ui-muted"), page)).toBeGreaterThanOrEqual(4.5);
    }
    // On a lime or cobalt sheet the main button is still ink, in either theme.
    for (const sheet of [lime, cobalt]) expect(token(sheet, "ui-fill")).toBe("#171914");
    expect(contrast(token(lime, "ui-text"), "#c3ef58")).toBeGreaterThanOrEqual(7);
    expect(contrast(token(cobalt, "ui-text"), "#344fe4")).toBeGreaterThanOrEqual(4.5);
    for (const sheet of [lime, cobalt]) expect(contrast(token(sheet, "ui-off"), token(sheet, "ui-on-off"))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("PageHeader", () => {
  const markup = renderToStaticMarkup(<PageHeader
    title="Tasks"
    help={{ label: "How Tasks works", onOpen: () => undefined }}
    action={<Button kind="primary">Add task</Button>}
    otto={{ onOpen: () => undefined }}
    refresh={{ busy: false, onRefresh: () => undefined }}
    profile={{ name: "Dana Whitfield", onOpen: () => undefined }}
  ><button>Date</button></PageHeader>);

  it("keeps one order: page controls, page action, Ask Otto, refresh, avatar", () => {
    const order = ["How Tasks works", ">Date<", ">Add task<", 'title="Ask Otto"', 'aria-label="Refresh this page"', 'aria-label="Profile for Dana Whitfield"'].map((needle) => markup.indexOf(needle));
    for (const at of order) expect(at).toBeGreaterThan(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("says when a refresh is running and leaves out what a page does not have", () => {
    expect(renderToStaticMarkup(<PageHeader title="Tasks" refresh={{ busy: true, onRefresh: () => undefined }} />)).toContain('aria-busy="true"');
    expect(renderToStaticMarkup(<PageHeader title="Tasks" />)).not.toContain("Ask Otto");
  });
});

describe("Notice", () => {
  it("announces itself, and swaps its icon for the spinner while busy", () => {
    const still = renderToStaticMarkup(<Notice tone="warning" icon={Clock} action={<Button kind="quiet">Reset</Button>}>Offline playground.</Notice>);
    expect(still).toContain('data-tone="warning" role="status" aria-live="polite"');
    expect(still).toContain("lucide-clock");
    expect(still).toContain('data-kind="quiet"');
    const busy = renderToStaticMarkup(<Notice icon={Clock} busy>Checking.</Notice>);
    expect(busy).toContain('aria-busy="true"');
    expect(busy).not.toContain("lucide-clock");
  });

  it("is the only page banner: the old one is gone", () => {
    for (const file of ["App.tsx", "WorktivityControlNotice.tsx"]) expect(read(file)).not.toContain('className="notice');
    for (const sheet of ["styles/tokens-base.css", "styles/workspace-shell.css"]) expect(read(sheet)).not.toMatch(/\.notice\b/);
  });
});

describe("Tasks in the shell", () => {
  const app = read("App.tsx");
  const header = app.slice(app.indexOf('<PageHeader\n'), app.indexOf("</PageHeader>"));

  it("offers Add task whatever the list holds, and not on a read-only past day", () => {
    expect(header).toContain('(view === "tasks" && (!viewingHistorical || taskView === "overdue")) ? <Button kind="primary" icon={Plus}');
  });

  it("leaves Otto to his own button on employee pages; only Administration has him in the header", () => {
    expect(header).not.toContain("otto=");
  });
});

describe("PageFrame", () => {
  it("has two widths, the standard one unless a page asks", () => {
    expect(renderToStaticMarkup(<PageFrame width="standard" />)).toContain('class="stage page-frame" data-width="standard"');
    expect(renderToStaticMarkup(<PageFrame className="has-dock" />)).toBe('<div class="stage page-frame has-dock" data-width="standard"></div>');
    expect(css).toContain("--frame-width: 1260px");
    expect(css).toContain("--frame-reading: 880px");
  });

  it("owns the Tasks gutters, width and title, so the page's own sheet sets none", () => {
    const page = read("styles/paper-tasks.css");
    expect(page).not.toMatch(/\.masthead|\.mast-actions/);
    expect(page).not.toMatch(/\.paper-tasks \.stage \{[^}]*padding/);
    expect(read("task-studio.css")).not.toContain(".masthead");
    // A ticket rule that also caught shared buttons once took their padding and weight.
    expect(page).not.toMatch(/\.paper-ticket button(?!:where\(:not\(\.ui-button\)\))/);
  });
});

describe("Tabs, Filters and ViewSwitch", () => {
  const options = [{ id: "day", label: "My Day", count: 2 }, { id: "all", label: "All tasks", count: 0 }] as const;

  it("gives tabs one tab stop and ties them to their panel", () => {
    const markup = renderToStaticMarkup(<Tabs label="Task views" panelId="panel" items={options} value="day" onChange={() => undefined} />);
    expect(markup).toContain('role="tablist"');
    expect(markup.match(/aria-controls="panel"/g)).toHaveLength(2);
    expect(markup).toContain('id="panel-tab-day"');
    expect(markup.match(/tabindex="0"/g)).toHaveLength(1);
    expect(markup.match(/aria-selected="true"/g)).toHaveLength(1);
  });

  it("marks a filter as pressed and shows its count, zero included", () => {
    const markup = renderToStaticMarkup(<Filters label="Status" items={options} value="all" onChange={() => undefined} />);
    expect(markup.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(markup).toContain(">0<");
  });

  it("makes the view switch a radio group", () => {
    const markup = renderToStaticMarkup(<ViewSwitch label="Layout" items={options} value="day" onChange={() => undefined} />);
    expect(markup).toContain('role="radiogroup"');
    expect(markup.match(/aria-checked="true"/g)).toHaveLength(1);
  });
});
