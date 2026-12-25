# Wording: one name per thing

**Use when:** Naming a page, tab, count, field, or action the employee reads.

**Owns:** The word list for employee-facing names in the companion.

**Requires:** [Shared foundations](../foundations.md) (read once per task).

One thing has one name on every page, in every message, and in the label a
screen reader speaks. Check this list before writing a new label, and add a row
when a new thing needs a name.

| Say | For | Not |
|---|---|---|
| My Day | The page, and the Tasks view of the same day's work | My day, Today page |
| Open My Day | A link or button that goes there | Go to Today, Open today |
| Today's focus | What the person is working toward today | Goal, daily goal, daily focus |
| Workday focus | The same thing on a past day | Goal, daily focus |
| Set today's focus | The action that writes it | Set today's goal, Set goal |
| Open | The count of tasks not finished yet | Open today |
| Tasks completed | The count of finished tasks | Tasks done, Completed tasks |
| Due date | The day a task is due | Date Due |
| Chat | Otto's first tab | Focus, Set Goal, Update |
| Recaps | Otto's second tab | Reviews |
| Share an update or add a task | What to type to Otto | Instruct the assistant |

## Where the list stops

- `goal` stays in code, stored records, and routes. Only words on screen follow
  this list.
- An EOD report's Goal line is part of the submitted record, so it keeps its
  name.
- Administration pages still say Tasks done and Completed tasks in places. Move
  them to Tasks completed when those pages next change.
