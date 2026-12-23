# Admin Insights design review

> Superseded. This study informed the shipped page and its code is gone. See
> [Admin Insights: Signal](admin-insights-signal.md).

Run from the Work OS root.

```sh
npm --prefix desktop/work-os-companion run dev -- --port 5299 --host 127.0.0.1 --strictPort
```

- [Current screen](http://127.0.0.1:5299/?preview-admin&section=insights)
- [Activity](http://127.0.0.1:5299/?preview-admin&section=insights&pulse)
- [Long range in dark mode](http://127.0.0.1:5299/?preview-admin&section=insights&pulse&range=90d&theme=dark)
- [One person](http://127.0.0.1:5299/?preview-admin&section=insights&pulse&range=30d&person=p-1&view=people)

## What to compare

The previous screen repeated the period and stacked the matrix, charts and people in a long scroll. The preview keeps one period and person filter across four sections. In Chromium at 1440px the default document went from 2,657px to 1,265px high. The original fixtures showed the same short history for both long ranges. Here totals and details come from the same synthetic workdays. No employer data or live actions are involved.

1. Change the range between 7, 30 and 90 days. The matrix shows workdays or weeks starting Monday, including partial weeks. Range totals include dates outside the visible page.
2. Change the measure. Focus a cell, move with arrows or Home and End, then press Enter. Compare the selected dates and full range. Escape returns to the cell. Open a person directly for the full record.
3. Expand a follow-up, then check Trends. Highlight a teammate or expand the daily breakdown for exact times. Clocked time excludes pauses and unresolved sessions. App activity is independent of clocked time and does not prove completion.
4. In Apps & sites, expand individual employee rows to see recorded time and evidence by source. Compare them with Team summary. Try `&view=trends`, `&view=people`, or `&view=apps`. Use `&state=sparse` for unavailable tracking and history, `&state=empty` for an empty team or `&person=p-8` for an inactive person.
5. Check `&state=loading`, `&state=stale` and `&state=error`. Refresh or retry restores a local sample. Reloading resets the requested scenario.

The prototype is gated by `preview-admin` and `pulse`. The employee app breakdown uses preview fixtures only. Task completion labels also change on regular desktop and web screens. The admin Insights response adds an optional on-time count. Its percentage excludes undated completions. Existing clients can ignore the extra field. Permissions remain unchanged. Approval and full pre-merge verification are outstanding.
