/** Property: a PostgreSQL DATE column is timezone-less.
 *
 * `pg` parses a `date` value as local midnight. The admin task model must keep
 * that calendar day in every process timezone; converting the Date to UTC
 * shifts it to the previous day when the process is ahead of UTC.
 *
 * Run explicitly in an ahead-of-UTC zone:
 *   TZ=Europe/Berlin node --test --import tsx test/tear/admin-task-date.probe.mts
 */
import assert from "node:assert/strict";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/node";
import { adminTaskCalendarDate, adminTaskDates, addAdminTaskDays } from "../../packages/work-os-shared/src/admin-task-model";

const pad = (value: number) => String(value).padStart(2, "0");

propTest(
  "a DATE column keeps its calendar day regardless of process timezone",
  property(
    gen.int({ min: 1970, max: 2030 }),
    gen.int({ min: 1, max: 12 }),
    gen.int({ min: 1, max: 28 }),
    (year, month, day) => {
      // Exactly how node-postgres hands a DATE column to the application.
      const pgDate = new Date(year, month - 1, day);
      const expected = `${year}-${pad(month)}-${pad(day)}`;

      assert.equal(adminTaskCalendarDate(pgDate), expected, "a DATE column shifted calendar day");
      assert.deepEqual(adminTaskDates({ due_date: pgDate, created_at: pgDate }), {
        createdDate: expected,
        effectiveDueDate: expected,
      });
      assert.equal(addAdminTaskDays(expected, 1), adminTaskCalendarDate(new Date(year, month - 1, day + 1)));
    },
  ),
);
