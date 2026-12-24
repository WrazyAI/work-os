import { adminPreviewConcerns } from "./adminFixtures";
import "./people-preview.css";

/** The read-only Concerns study behind `?preview-admin&section=people&directory&people-view=concerns`. */
export function peoplePreview(state: string, retry: () => void) {
  return {
    state, retry,
    concerns: (filters: { status: "pending" | "resolved"; personId?: string; kind?: string; q?: string; from?: string }) => {
      const result = adminPreviewConcerns(state === "empty" || state === "sparse" ? "empty" : "dense", filters.status);
      result.from = filters.from ?? null;
      const needle = filters.q?.trim().toLowerCase();
      result.concerns = result.concerns.filter(row =>
        (!filters.personId || filters.personId === row.personId) &&
        (!filters.kind || filters.kind === row.kind) &&
        (!needle || [row.personName, row.personEmail].some(text => text?.toLowerCase().includes(needle))) &&
        (!filters.from || row.concernDate >= filters.from));
      result.counts.filtered = result.concerns.length;
      return result;
    },
  };
}
export type PeoplePreview = ReturnType<typeof peoplePreview>;
