import { itemsFor, type Form } from "./setup";

/** Finished answers for the tests. */
export const SAMPLE_FORM: Form = {
  name: "Jamie Mensah",
  email: "jamie@example.com",
  archetypeId: "engineering",
  customRole: "",
  specialtyIds: ["engineering:frontend"],
  offered: [],
  offeredFor: "",
  draftedFor: "",
  items: itemsFor("engineering"),
  removed: [],
  arrangement: "scheduled",
  days: [1, 2, 3, 4, 5],
  start: "09:00",
  end: "17:00",
  breaks: [],
  timezone: "Africa/Accra",
  notifications: true,
  voice: false,
  exclusions: "",
  consent: false,
};
