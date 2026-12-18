# Admin Payroll design preview

Run `npm --prefix desktop/work-os-companion run dev -- --port 5298 --host 127.0.0.1 --strictPort` and open `/?preview-admin&section=payroll&ledger`. Omit `&ledger` for the original page. The ledger uses self-contained examples inside the existing admin boundary. The installed Payroll page and its API are unchanged.

## What changed

- The original narrow page needed 1,552px for four audits and the fixed sample badge covered the bottom navigation. The ledger places the sample label beside the count, groups dates on narrow screens, and makes each row a single keyboard-accessible opener with a separate removal control.
- The old sample showed finished work in the future and revision numbers that differed between list and detail. Twelve synthetic audits cover two closed windows. The list and chart share daily totals. An unfinished analysis never exposes old hours.
- The report repeated payable time in the rail and showed an unavailable chat field. The new reader presents one total alongside the daily chart and puts the next review action, receipt and payroll use in a separate column. Narrow layouts move these controls above the content.
- Keyboard navigation and tab changes are immediate. Fine pointers receive a 140ms background transition and an 8px, 200ms dialog entrance using the product easing curve. Reduced motion removes both.

## Walkthrough

1. Search for Ada, filter by status and try a period touching either end of an audit. Dates match overlapping periods. Open New audit and try the same employee and exact dates, a reversed selection, a disabled future date and a window longer than 31 days. The shared calendar highlights the endpoints, offers current and previous pay periods, and supports arrow keys, Home, End, Page Up and Page Down. Hold Shift with Page Up or Page Down to jump years.
2. Open `&audit=a-1`. Inspect the daily strip with arrow keys. Reject the 17-minute gap and approve the break mismatch. Check the projection in Hours, Findings, Excluded and Daily. Return to the ledger and reopen the report. The ledger keeps the published sample amount. Reset decisions to restore the projection.
3. Try `&audit=a-5` for schedule corrections, `a-2` for a receipt, `a-3` for failed analysis, `a-4` for approval preview and `a-6` for progress. Add `&payroll=rebuilding` to `&audit=a-1` to hide a previous revision.
4. Inspect evidence references, brief sources and app distribution. There are no employee images or source URLs. Payroll use is independent of decisions. The three-step delete control only hides a sample row, which Restore all recovers.
5. Try `&state=empty`, `sparse`, `error`, `loading` and `&theme=dark`. Use Retry or the page refresh control to recover. Verify Escape and return focus with the filter and audit dialogs.

Decisions, usage choices and hidden rows last only while the ledger is mounted. No analysis, cancellation, approval, reopening, deletion or attestation reaches the server. This prototype has no release entry.
