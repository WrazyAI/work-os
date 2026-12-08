# GHL evidence visibility, filters, and side panels

## Confirmed diagnosis (2026-11-18)

- The Evidence API returns the newest 200 `work_evidence` rows. In the live 7-day
  window those 200 are entirely GitHub + Worktivity, while 456 GHL items exist.
  GHL rows are older than the pagination window, so the default list shows none.
- The GHL source filter returns GHL rows correctly when selected, but the Work OS
  source disables it (`GHL — coming soon`) and the companion source list omits it.
- The web Evidence page ignores URL filters, so links from people/task panels do
  not preselect a person or source.
- The People drawers count GHL inside generic “output”; they do not name it.
- The companion task drawer can only show uploaded completion evidence. GHL has
  no task link, so the approved presentation is each assignee's recorded GHL
  activity for the last seven days, labeled as context.

## Implementation

1. Web Evidence: enable the GoHighLevel source option, make source counts
   clickable filters, initialize filters from URL params, wrap the page in
   Suspense, and label GHL consistently.
2. Web People: add an exact GHL count to the seven-day evidence summary and link
   it to the filtered Evidence page.
3. Companion Evidence: add the GoHighLevel source option, source label, and deep
   link support; show relation/actor detail for a selected GHL row.
4. Companion People: add the GHL count to the evidence summary and open Evidence
   filtered by that person and source.
5. Companion Tasks: add `assignee_ghl` to the task-detail response from verified
   performed GHL occurrences in the last seven days, and render it in the drawer
   with a link to the person's filtered Evidence.
6. Tests: companion normalizers and focused web/route checks; typecheck; full
   Work OS suite; focused companion suite; rendered desktop and narrow checks.

## Release

- Web changes deploy through Agent OS `npm run redeploy`.
- Companion changes require a desktop build. Per the operator's explicit urgency
  instruction, prepare an emergency release naming the candidate version and a
  pending outcome, after reading `docs/companion-release-policy.md` and running
  the free Linux gate. Do not weaken signing or publication guards.
