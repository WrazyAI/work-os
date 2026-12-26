// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { AdminRecapRow } from "@wrazy/work-os-shared/admin-recap-ledger";
import { useRecapReading } from "./RecapLedger";

afterEach(() => vi.unstubAllGlobals());

it("keeps the reader's place when the open recap leaves the list and a newer one arrives", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const chosen: (string | null)[] = [];
  let reading!: ReturnType<typeof useRecapReading>;
  function Reader({ ids }: { ids: string[] }) {
    reading = useRecapReading(ids.map((id) => ({ id }) as AdminRecapRow), "b", (id) => chosen.push(id));
    return null;
  }
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Reader ids={["a", "b", "c"]} />));
  await act(async () => root.render(<Reader ids={["new", "a", "c"]} />));
  reading.next?.();
  reading.previous?.();
  expect(chosen).toEqual(["c", "a"]);
  await act(async () => root.render(<Reader ids={["new", "a"]} />));
  expect(reading.next).toBeUndefined();
  await act(async () => root.unmount());
});
