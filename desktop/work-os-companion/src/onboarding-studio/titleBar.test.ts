import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(resolve(process.cwd(), "src", path), "utf8");
const values = (css: string) => new Map([...css.matchAll(/(--(?:wc|sidebar)-[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name!, value!.trim()]));

describe("Assembly 2.0 title bar", () => {
  const studio = read("onboarding-studio/assembly2/assembly2.css").split("/* The app's title bar.")[1]!;
  const [light, dark] = studio.split(':root[data-theme="dark"]').map((part) => values(part.split("}")[0] + "}" + (part.split("}")[1] ?? "")));

  it("uses the app's light colours", () => {
    const app = values(read("sidebar.css").split("@media")[0]!);
    expect(light!.size).toBeGreaterThan(0);
    for (const [name, value] of light!) expect([name, app.get(name)]).toEqual([name, value]);
  });

  it("uses the app's dark colours", () => {
    const app = values(read("theme.css"));
    for (const name of [...app.keys()].filter((each) => each.startsWith("--wc-"))) expect([name, dark!.get(name)]).toEqual([name, app.get(name)]);
    expect(dark!.get("--sidebar-on")).toBe(app.get("--sidebar-on"));
  });
});
