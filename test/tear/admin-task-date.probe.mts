/** Property: a PostgreSQL DATE column is timezone-less.
 *
 * `pg` parses a `date` value as local midnight. The admin task model must keep
 * that calendar day in every process timezone; converting the Date to UTC
 * shifts it to the previous day when the process is ahead of UTC.
 *
 */
import assert from "node:assert/strict";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/node";
import { adminTaskDates, adminTaskStatusRank } from "../../packages/work-os-shared/src/admin-task-model";

const pad = (value: number) => String(value).padStart(2, "0");

propTest(
  "a DATE column keeps its calendar day regardless of process timezone",
  property(
    gen.int({ min: 1970, max: 2030 }),
    gen.int({ min: 1, max: 12 }),
    gen.int({ min: 1, max: 28 }),
    (year, month, day) => {
      const originalTimezone = process.env.TZ;
      try {
        for (const timezone of ["Europe/Berlin", "America/New_York", "UTC"]) {
          process.env.TZ = timezone;
          const expected = `${year}-${pad(month)}-${pad(day)}`;
          const task = { due_date: new Date(year, month - 1, day), created_at: "1969-12-31T23:30:00-02:00", completed: false };
          assert.deepEqual(adminTaskDates(task), {
            createdDate: "1970-01-01",
            effectiveDueDate: expected,
          }, `due day and UTC creation day in ${timezone}`);
          assert.equal(adminTaskStatusRank(task, expected), 1, `due today is still open in ${timezone}`);
        }
      } finally {
        if (originalTimezone === undefined) delete process.env.TZ;
        else process.env.TZ = originalTimezone;
      }
    },
  ).example([1970, 1, 1]),
);
