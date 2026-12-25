# Work OS Companion changelog


An employee reads this right after installing an update, so every entry is
one short, plain bullet: what changed for them, in their words. No jargon,
no file names, no implementation detail. One bullet per change, one line per
bullet, each under ~160 characters.

- Lead with the outcome: `Downloads now resume after a failed update.`
- Name the action the employee takes, not the system that changed.
- Longer notes are only for a complex change that cannot be understood in
  one line — a new workflow with steps or a behavior change with conditions.
  Even then, lead with the one-line version first.

Every release adds one `## <canonical-version> — <YYYY-MM-DD>` section below,
where the date is the day the build shipped; the What's New history shows it
next to the version. Versions stay in canonical SemVer here (`0.3.9`, never
the padded display form `0.3.09`); the UI pads the patch segment for display.
**Updating this file is a hard release requirement: the release workflow fails
when the released version has no matching section with at least one bullet**,
and the GitHub release notes are built from that section. While work is in
flight, each update keeps its notes in its own `release-pending/<id>.json` file;
`npm run companion:release:prepare` writes the dated section. Omit refactors,
chores, and internal tooling unless they change what the employee sees or does.

## Unreleased

## 0.5.81 — 2026-12-25

- Every page now shares one look: the same header, the same round buttons, and the same tabs and filters, so things are where you expect them.
- The welcome to the new design now opens straight on the page you knew.
- Page guides are new: short films of today's app that open the first time you visit a page. Reopen one from the ? beside its title.
- Refreshing Work OS now keeps you on the page you were on, instead of sending you back to the first page.
- Closing and reopening Work OS now starts on My Day or Overview, unless you left something unfinished.
- Work OS now opens in the mode you last chose, even after a reminder has taken you to your employee view.
- You can now set a due date when you add a task, and the task shows the date it is saved with.
- There is now one calendar everywhere. Pick a quick range at the top, or click the first and last day and see the days between them shaded.
- Checkboxes and task names on My Day and in subtasks are easier to click.
- In a small window, the top of Otto's chat no longer slides under the title bar.
- When Insights has nothing to show or can’t load, it now says so clearly and gives you one button to continue.
- Loading My Day and EOD now shows the shape of the new pages.
- Notifications now wait until you close a dialog, so they no longer cover its buttons.
- Dates and hours are written the same way on every page, such as Dec 24 and 7h 05m.
- The 12 or 24-hour choice in Settings now changes every time you see in the app.
- Screenshot times on an EOD report now show in your own time instead of UTC.
- The app now uses one name for each thing, such as Today’s focus instead of goal, and Chat for Otto’s first tab.
- Dark mode uses the same shade on every page. Some pages used to be bluer or greener than others.
- A few labels that were hard to read in dark mode are now clear.
- Moving around with the keyboard shows the same outline on every page.
- The old setup screens are gone. If the drawing stops, setup carries on with the same pages and keeps what you typed.
- With Medium text, My Day no longer shifts as setup hands over to it.
- Page guides stay still until you press play if your computer is set to reduce motion.
- Page titles now follow your text size setting.
- If the welcome animation can’t run, you can still connect your workspace from the same page.
- Settings, Insights, Payroll and Evidence now use plain words in place of technical ones.
- Diagnostics in Settings now shows only to administrators and on Nightly builds. Ctrl+Shift+D still opens it.
- Dialogs, menus, and drawers now close promptly, and the side rail opens and closes without a bounce.
- In small windows Otto is now a small round button, and the last row on a page always scrolls clear of it.
- Small text is larger and easier to read across the app, and it all follows your text size setting.
- Messages across the top of a page, such as when Worktivity is starting, have a calmer new look.
- The Workday page has left Settings because it had nothing to change. Check-ins are explained in Profile.
- Admins: in a small window, filters now sit behind one Filters button that shows how many are on.
- Admins: the page header takes one line in a small window and scrolls out of the way, so records start much higher.
- Admins: Ask Otto now puts the cursor in the message box, so you can type straight away.
- Admins: long names fit on the People card, and the payroll summary matches the dark theme.
- Admins: the open recap is now clearly marked, and the EOD day summary is easier to read.
- Admins: each section now keeps your search, filters, open record and scroll position when you leave it and come back.
- Admins: signing out or switching account, organization or role clears all of it.
- Admins: choosing a row in the Overview decision queue now opens it. Point at a row to preview it.
- Admins: people on a break now count as paused, not on shift, in Overview, People and notifications.
- The first time an administrator opens Work OS, Otto walks them through people, teams and what gets recorded. Skip it whenever you like.
- In the administrator welcome, the folder is drawn at its full size again.
- Admins: status labels on People are easier to read in dark and light themes.
- Admins: Payroll now has a guide too.
- Admins: the Insights exclusions setting is now People, and a switch that is on means the person counts in Insights.

## 0.5.80 — 2026-12-24

- Admins: Concerns now matches the new People page, and resolving one opens the next.
- Admins: Refresh on People now reloads concerns too.
- The Admin label now stays right under Otto, even when he's set to small.
- Setup and the redesign welcome now show Otto's new green bar, exactly as it looks in the app.

## 0.5.79 — 2026-12-24

- Move Otto by dragging him, even while he's showing a notification. A click still opens him, and the small drag pill is gone.
- Otto's close button now sits right beside his head.
- Your shift time under Otto is now a tube of lime juice that fills through the day and sloshes when you drag him.
- Screenshots in a recap are now a strip you scroll sideways, with the time under each one.
- Opening a screenshot shows a sharper picture with its time, app and description together.
- Opening a screenshot in the floating window no longer breaks the panel.
- The Recaps tab no longer shows the message box.
- Pages now fade softly into the title bar as you scroll, instead of being cut off at a hard edge.
- Work OS now finds new updates while it is minimised on a Mac, and soon after your computer wakes from sleep.
- Today's holiday is shown by name, and check-ins, recaps and report reminders rest. You can still clock in if you work.
- Admins: Evidence now opens as a casefile, with records by day on the left and the full record on the right.
- Admins: Switch Evidence to Employees to browse a folder for each person. Your filters come with you.
- Admins: GitHub bots are no longer offered as people when you map accounts.
- Admins: People now shows your whole team beside the chosen teammate's day, with their portrait, recaps, tasks and schedule.
- Admins: Open a person's record to find Today, Workdays, Reports, Activity and Profile in separate tabs.
- Admins: In Tasks & Recaps, List / Calendar and Add task now sit beside Tasks / Recaps, so your records start higher on the page.
- Admins: Screenshots in your own recaps now show the pictures in Tasks & Recaps, not only their descriptions.
- Admins: Open record in Otto now takes you to that recap in Tasks & Recaps, instead of opening it in Otto again.
- Admins: add, edit and remove company holidays in Settings, under Workspace.
- Scenario debugger: Play first launch, sign-in and setup problems, and both welcomes without touching a real account.
- Scenario debugger: The window now matches the rest of the app, and you can search the presets.

## 0.5.78 — 2026-12-24

- Suggestion review and the day's screenshots now match the redesigned pages, in light and dark.
- Design your own illustrated portrait in Settings → Profile. It shows beside your name across Work OS.
- Choose what coworkers see in Settings → Profile: your portrait, your photo, or your initials.
- If you uploaded a photo and have no portrait, coworkers now see your photo.
- Setting up Work OS is new: you and Otto put your name, work, week and privacy choices in place, and they become My Day.
- If your role isn’t listed, describe it and get suggestions for what you focus on and produce.
- Setup picks up where you left it, and tells you plainly what happened when signing in doesn’t finish.
- Otto has a new look in the app and on your desktop, with more room for the conversation.
- When Otto needs you, he says so in a clear bubble, and he stays put while it is open.
- Check-in bubbles now have Share update and Snooze. A snoozed check-in stays quiet, then comes back once before it counts as missed.
- If a message does not send from the floating window, press Try again instead of typing it twice.
- A new arrow takes you to the latest message when you have scrolled up.
- Clocking in late no longer asks for a reason. You are clocked in, then told you started late today.
- Plan your day has a new look: a clear space for the day's focus and an easier plan to read.
- The clock-in, clock-out and plan confirmed messages match the redesigned pages, in light and dark.
- The first time you open the new look, Otto shows you what changed, and you can check your setup or skip straight in.
- Settings has a new look that matches the rest of the app, in light and dark.
- Press Ctrl+K (Cmd+K on a Mac) in Settings to find any setting by name.
- Your profile is split into short sections, with one Save for all of them.
- Signing out and restarting setup now ask you to confirm first.
- Winter snow now stays on its card when you scroll, and gathers on the Settings page too.
- Admins: EOD Review now opens as a daybook, with reports by day on the left and the full report on the right.
- Admins: Notes you start on a report are kept until you send them, even if you visit another page.
- Admins: Drafting a report now tells you when that person already has one for the day.
- Admins: Insights has a new look, with one clear chart for tasks, session time, check-ins and reports, and the people behind each bar.
- Admins: Select any person, day or week in Insights to open their record for exactly those dates.
- Admins: Underlined figures open the records they count, and Back to Insights returns you to the same place.
- Otto now wears his winter beanie and scarf in the Administration view too.
- Admins: Payroll opens with total approved hours and the audits still waiting for your review.
- Admins: Each audit is now a timecard. Pick any day on the chart to see its hours, and move to the next audit without going back.
- Admins: New audit tells you when that employee and period already have one.
- Admins: Settings now shows how many Otto memories are waiting for your review, as it does for employees.
- Admins can design a portrait for any teammate in Settings → Members.
- If you open on Administration, you see where each part of the old Overview went.
- Admins: Personal and Workspace settings now sit behind one switch in the same place.

## 0.5.77 — 2026-12-23

- Otto has a new hand-drawn look, moves smoothly between moods, and breathes and glances around while he floats on your screen.
- Otto reacts to you: he dangles when you move him, waves when your shift starts and ends, and holds up a recap that is ready.
- The bar at the top and its Work OS menu have a new look on Windows and Mac, with your pages on one side and everything else beside them.
- Scrolling is smoother in task panels, search, your profile and other dialogs, because the page behind them is now dimmed instead of blurred.
- Read the day's screenshots panel and Suggestion review in dark mode: both now have dark backgrounds instead of pale text on cream.
- From December 15 to January 7, snow gathers on your pages. Brush it off with your pointer, or turn it off with the snowflake at the top.
- Otto wears a beanie and scarf for the season.

## 0.5.76 — 2026-12-23

- Open EOD evidence, your profile, a screenshot, or an administration drawer, and the title bar no longer covers its close button.
- In administration Tasks & Recaps, the weekly completed count no longer runs under the overdue box in smaller windows.
- Sending an EOD, opening today's focus, and leaving unsaved profile changes now show their pop-ups fully on screen, even in a short window.
- If Work OS stops working, the new screen has a Restart button and keeps the window controls, so you can always get back in.
- If Work OS can't open this device's saved data, a short device check shows which step stopped.
- Update history is easier to follow: each version and its date stay beside their notes, and scrolling is smooth.

## 0.5.75 — 2026-12-23

- Switching to administration has a new opening screen with People, Payroll, and Insights cards. It leaves as soon as administration is ready.
- Opening an EOD now tells you what is happening: frames analyzed so far, how long it has taken, and when it is trying again.
- If Work OS stops answering, your EOD list says so and offers Try again instead of loading for minutes.
- Admins get a redesigned Overview. It shows the next decision with a button that opens the right records, and who is on shift beside it.
- On EOD Review, the draft card and Earlier days stay in view while you scroll your reports.
- Tasks & Recaps in administration has a new look, a week calendar, and an Overdue view that opens exactly the tasks it counts.
- Task panels now float clear of the window edges, so the title bar no longer covers their buttons.
- Opening a task on My Day shows the same panel as the Tasks page, with the details easier to read.
- What's New and Your workday have the Paper Trail look, in light and dark.
- Adding a task is simpler: type the title and notes on one card, and open the list of people only when you need it.

## 0.5.74 — 2026-12-22

- The sidebar has a fresh look: your pages sit right under New chat, counts line up in one column, and your name and shift status are at the bottom.
- Your notifications open in a redesigned panel beside the sidebar, where you can filter to Unread or mark all read. Admins get a separate Admin tab.
- Opening and closing the sidebar is animated again. Click any empty part of it to open or close it.
- The companion now carries the Wrazy HQ name through sign-in, settings, and update messages.
- Your EOD now waits for a moment while a newer saved copy loads, so typing can’t save the older copy over it. Restore my text still brings back what you wrote.
- App updates now show in a bright strip across the top of every page. They download in the background, so you only choose Restart and update.
- Choose Later and the update waits as an Update ready button in the title bar. The strip returns the next day, and Later goes away after three days.
- Pop-up messages share one look on every page and stay clear of Otto. Errors and reminders wait until you close them.
- Finished EOD reports are easier to read: each thing is said once, one-off tasks sit in one list, and your archive updates after you save.

## 0.5.73 — 2026-12-21

- Tasks now has the Paper Trail look: a printed task ledger, an Up next queue ticket, a daily focus card, and matching search and task panels.
- Paper Trail follows your light or dark theme as Wrazy HQ opens and lifts away as soon as your workspace is ready.
- The opening cards now start moving once the window is on screen, instead of playing before you can see them.
- My Day has a fresh printed look in light and dark, with your next task as a ticket and today's focus in its own blue card.
- Insights now follows your light or dark theme as a printed Press report, and its plan seal updates with the day you select.
- Daily records, comparisons, app time and supporting analytics open in clean inset panels with exact values and linked records.
- Write your EOD one clear step at a time on the Paper Trail sheet, review it before sending, and browse past reports in your archive.
- Finished EODs read as a clear day report with your goal, completed work by project, and what is in progress, blocked or next.

## 0.5.72 — 2026-12-18

- The companion now signs in and checks for updates through wrazyhq.com, so updates keep arriving after the old domain is handed over.

## 0.5.71 — 2026-12-18

- Next-step suggestions after a recap are cleaner and easier to scan, with a list icon instead of the sparkle.

## 0.5.70 — 2026-12-18

- Admins can switch between Tasks and Recaps, review recap evidence, and open Otto recaps in the app.
- Admin pages now call finished work Completed tasks, show Check-ins and Recaps clearly, and count every completion on the right local day.
- A teammate's record labels its recap section Recaps, and View all recaps opens their filtered Recaps list.
- In the desktop companion, View in app now opens the dedicated Recaps page for administrators instead of the in-app Otto chat.

## 0.5.69 — 2026-12-16

- Insights shows how many tasks you finished, how many were on time, and how results compare with the previous period. Select a day to see its records.
- Tasks is easier to scan. Jump back to today, clear search filters, find assignees by name or email, and hide finished subtasks.
- You can turn on soft sounds for confirmed tasks, approvals, and new assistant replies.
- My Day puts one task up next. Pin your own choice or dismiss Otto’s suggestion, with your shift and focus still in view.
- Otto reminds you once a day about overdue tasks; the bell row now opens an Overdue-only task view.
- Map unmapped GoHighLevel and GitHub accounts in the desktop administration app; deal evidence now shows pipeline, stage, value, and forecast context.

## 0.5.68 — 2026-12-15

- My Day and task refreshes load faster and use less data.
- Admin concerns show long inactivity and late arrivals in hours and minutes, like 2h37m.
- Approving any recap, including older ones, shows progress and suggests follow-up tasks right in Recaps.
- The in-app Recaps tab no longer shows the empty Optional context line above Today’s focus.
- The Tasks page, task details and unfinished work are simpler, and narrow windows now show each task’s status.
- Ask Admin Otto about work in a time range and find related screenshots for GoHighLevel work, even in complex requests.
- Review recaps from newest to oldest, even when older recaps were approved later.

## 0.5.67 — 2026-12-12

- In EOD Review, long report names trim cleanly inside the person column at narrower window widths instead of crossing the report excerpt.

## 0.5.66 — 2026-12-12

- Submitted EODs open on a readable day summary, with work updates up front and evidence tucked behind labeled source icons.
- Wrap up one question at a time. Otto starts the summary on Review, and Evidence opens from the right with tabs for each source.

## 0.5.65 — 2026-12-11

- Find the tasks, EOD reports, and Otto memories waiting for you in the sidebar.
- Find overdue tasks and EOD reports waiting for review in the administration sidebar.

## 0.5.64 — 2026-12-11

- EOD reports and person records show an employee's unresolved concern count; the count opens their concerns in People.
- Administrators can exclude a person from concern detection; their pending concerns move to Resolved and new concerns stop.
- EOD Completed suggestions read as finished work, and the summary opens with the day's calls, emails, GHL actions, commits, and merged pull requests.

## 0.5.63 — 2026-12-10

- Administration pages have more room, with roomier tables and clearer reading space at narrower window widths.
- The payroll report's tabs are separate views, so findings and linked evidence stay in view instead of one long scroll.

## 0.5.62 — 2026-12-10

- The recap notification in the bell now opens My Day first, so the Recaps stream appears from any page.
- Admin Otto's employee filter now leaves cleanly with Tab and keeps your place when the employee list refreshes.
- View in app no longer forces the unapproved filter when you opened it from the unfiltered recap list.
- The workday details card shows break and inactive time beside elapsed and remaining.
- Administrators get one aggregate employee-concern notification and a Pending/Resolved concern ledger in People, with a Resolve action and a People rail badge.

## 0.5.61 — 2026-12-09

- A recap review notification now opens the recaps tab already filtered to the recaps that still need your approval.
- Admin Otto's Recaps tab can filter reviewed recaps by employee; the filter button turns green while it is active, and pressing it again shows everyone.

## 0.5.60 — 2026-12-08

- Page headers are quieter: administrator subtitles are gone, and the help button now sits beside each page title.
- Memory explains that Otto can use today's proposals temporarily and only keeps facts across days when you choose Keep.
- Insights charts stay visible in screenshots and PDFs, and the daily breakdown scrolls inside its own panel instead of stretching the page.
- You can remove a payroll audit generated by mistake from the list; approved and payroll-used audits stay put.
- The payroll report has a clearer cover and a sticky review rail, with the payable total, daily hours, and every section easier to scan.

## 0.5.59 — 2026-12-07

- Otto shows a yellow clock while you're on break; the blue sleep marks now mean you're off shift.

## 0.5.58 — 2026-12-07

- The admin person record shows prompt delivery, bell reads, Otto presence, and whether the morning plan was self-authored or AI-drafted.

## 0.5.57 — 2026-12-07

- Saving a recap shows a spinner, then a checkmark and confirmation—even when the filter removes the saved recap.

## 0.5.56 — 2026-12-04

- Payroll opens on one clean Audits page, with employee, status and period filters in one row; a new draft hides the previous report while it builds.
- The notifications bell shows unread reminders separately from ones you have already seen, and a seen reminder stays in the list without inflating the badge.
- The companion starts faster, and the floating companion uses less memory and battery while it sits beside your work.

## 0.5.55 — 2026-12-04

- EOD Review is calmer, with your summary and attached records beside the sections; Submit writes or refreshes the summary for you.
- Clocking in late now shows a simple warning with a Clock in anyway button; you no longer have to write a reason.

## 0.5.54 — 2026-12-02

- Recaps filter instantly, the filter notice stays visible, and the in-app Recaps header has the same filter.
- Payroll Audits now lists every audit you have run across pay periods, with filters for employee, period and status.
- Plan your day is a calmer daily brief, and long Workday focus records now scroll cleanly with their actions always in view.
- Otto asks before switching workspaces for a notification. You can dismiss EOD, recap, and goal reminders and return to them later.

## 0.5.53 — 2026-12-02

- In Recaps, filter to only unapproved recaps and see the list without the message box taking up space.
- After you start a payroll audit, the list moves to that audit's pay date, so the audit is there when you go back.
- Payroll Audits now lists every audit for a pay date with the dates it covers, so overlapping audits for one person all show up.

## 0.5.52 — 2026-12-01

- In desktop Payroll, confirm whether a report was used for payroll from a control that stays visible while you review.
- Open payroll evidence images full screen, and open the real frame set from an evidence card instead of a placeholder.
- After a payroll report is re-analyzed, Payroll use asks you to confirm it again instead of showing your earlier answer.

## 0.5.51 — 2026-12-01

- Editing your profile now shows a pinned Save changes bar as soon as something changes, and asks before you leave with unsaved edits.
- The Blueprints page now explains what its starter template is for and what is still to come, so the feature no longer looks finished but purposeless.
- In desktop Payroll, decide findings in one click, correct structural problems, open recap evidence, and follow the audit's progress.

## 0.5.50 — 2026-11-30

- Nightly Windows installs now carry the Nightly icon in the executable, Start menu, and taskbar.

## 0.5.49 — 2026-11-30

- Nightly builds now show their release channel on About and start with the Nightly taskbar icon on Windows.

## 0.5.48 — 2026-11-28

- The Windows taskbar icon now switches to the Nightly pill when you choose Nightly updates.

## 0.5.47 — 2026-11-27

- Windows and Mac installers now carry Work OS branding, and Nightly downloads are labeled Nightly so they stand out from Stable.
- When you switch to Nightly updates, the app icon gets a violet NIGHTLY tag and the menu bar shows a purple moon.

## 0.5.46 — 2026-11-27

- Choose between Stable (weekly) and Nightly (developer testing) desktop updates from Settings → General.
- All Admin pages now show content-shaped loading placeholders with the same gentle shimmer as the employee workspace.
- In desktop Payroll, review any window through today, open linked evidence, and cancel or resume an audit without waiting for the pay date.
- In Admin Overview, compare the last two weeks of work, see who is on shift, and open the reports or evidence that need a decision.

## 0.5.45 — 2026-11-26

- Exception, late, and clock-out confirmations now give you room to explain what happened, and the confirm button is clear about when it is ready.
- Clock in from Work OS now waits for Worktivity to finish opening, so the Clock in control is available on the first try.
- Clocking out before your daily target now closes Worktivity's early clock-out confirmation in the same action, so you only click Clock out once.
- In desktop Admin Tasks, use Show more to browse past the first 100 tasks.
- Employee Tasks now follows the new workday after midnight or a relaunch, so the task tabs, Add task, and sorting header stay available.
- Onboarding now requires at least one specialty for a predefined role, so the next step always has suggestions ready.
- The onboarding scrollbar now sits at the right edge of the window when the workspace is narrow.

## 0.5.44 — 2026-11-25

- Write your end-of-day report from suggested work, then let Otto draft the summary; the desktop now matches the web.
- Employees and administrators can create, review, and revoke agent tokens from Settings → Session, with the API guide for their role.
- The scenario debugger's Incomplete onboarding preset opens setup even while you're in the Administration workspace.
- The debugger window uses the Mac window controls on macOS, with the title clear of them.
- Administrators can review payroll records, run audits, and record findings from the desktop app.
- Notifications now float in a stack at the top center and spread out when you hover over them; the Evidence page no longer repeats its description.
- Send an individual password reset email to any active member right from Settings → Members.
- Admin Settings no longer shows a “Failed to fetch” error, and the retired Field mappings page is gone.
- Admin side panels no longer hide under the menu bar, and EOD Review lists the newest report day first.
- Admin Insights is now a control room: session time, outcomes, updates, and evidence by teammate and day, with a full-day tooltip on every cell.
- Admin Insights leaves test and shared accounts out of the page and its totals, managed from Settings → Insights exclusions.

## 0.5.43 — 2026-11-23

- Evidence now opens as a record or a team coverage view, with call rollups, email filters, and a person/day drill-down.
- Plan your day is readable in dark mode, including Loom notes and disabled actions.
- Show or hide Otto directly from the Work OS menu.

## 0.5.42 — 2026-11-20

- GoHighLevel records now name the assigned owner instead of reading as an unknown actor.
- Inbound GoHighLevel calls no longer appear under the employee who owns the shared line.

## 0.5.41 — 2026-11-20

- Admin Otto keeps evidence on the person, source, and dates you ask for and says when that source can't answer.
- Work OS now unlocks its saved local data once and shares it between the main and floating windows, so opening the app does less repeated work.
- Evidence loads older items on demand, so sent GoHighLevel email is not hidden behind a busy first page of calls.

## 0.5.40 — 2026-11-19

- Evidence rows now show the time the provider record happened, including GoHighLevel calls and messages.

## 0.5.39 — 2026-11-19

- GoHighLevel activity is now visible and filterable in Evidence, and people and task panels show recorded GHL activity.

## 0.5.38 — 2026-11-19

- Admin Otto now tells you when someone submits an EOD report or sends a reviewed recap, with a bubble you can dismiss.
- Switching between Employee and Admin changes Otto's state right away, and a reminder you left pending returns when you switch back.
- A new EOD or recap now switches the companion to the workspace that needs you.
- Recaps wait briefly for delayed activity evidence instead of disappearing, and switching accounts never shows the previous account's recap.

## 0.5.37 — 2026-11-18

- Recap, EOD, and goal reminders now have a dismiss button in the bubble and the chat.
- A dismissed reminder returns only when a genuinely new recap, EOD, or goal event arrives.
- Page guides now open as a split view with the film on the left and the steps beside it; narrow windows stack them, and the Settings film shows the new layout.

## 0.5.36 — 2026-11-17

- The in-app and floating companion tabs that show recaps are now named Recaps.
- Tool cards keep their rounded corners in dark mode.
- The focus card and editor follow the theme, so the focus text is readable in dark mode.
- The Recaps panel's hairlines and hover states follow the theme.

## 0.5.35 — 2026-11-17

- Dark mode now covers every page and dialog, including EOD, planning, memory, notifications, insights, task menus, and tool cards.
- The Administration switch looks right from the moment Work OS opens instead of appearing as a plain button.
- The light theme's review cards are readable again, and selected filters show their labels.
- Tool cards keep their rounded surfaces in both themes instead of drawing light-only borders.
- Settings now has its own sidebar with search and one page at a time; your profile opens there, and Back to app returns you where you were.

## 0.5.34 — 2026-11-16

- The dark theme now keeps dashboard, evidence, guide, settings, EOD, and Otto chat surfaces readable; hover and disabled states no longer flash white.
- Administration pages drop the repeated “Work OS · Administration” line, and the organization task list gives titles more room with quieter row dividers.
- Today’s focus shows its plan as one grouped list with a slim scrollbar at the dialog edge.
- The floating companion’s EOD shortcut is readable in dark mode.

## 0.5.33 — 2026-11-16

- Work OS has a new Soft ash theme that covers every page, including Administration, Insights, and the floating mascot.
- Choose Light, Dark, or System in Settings, or pick one the first time you sign in on this device; your choice is remembered here.

## 0.5.32 — 2026-11-13

- Work OS opens again on Windows; the previous update could close as soon as it opened.
- Saved memories no longer disappear behind new proposals; counts stay accurate, and you can load older saved facts and proposals separately.
- If you work fixed days with flexible hours, setup now lets you choose that arrangement instead of inventing a shift or an hours target.
- Activity recaps keep arriving while the app is closed; opening Work OS shows the newest one first, with the rest waiting in your recaps.
- Checking off a task now marks it done right away; the confirmation offers Attach evidence, and an open task panel closes when its task is completed.
- Activity recaps now show your GoHighLevel calls and messages with their own icon, so CRM work is never listed as GitHub activity.
- Windows now has a custom Work OS menu bar with every destination in one menu, window controls, and Quit Work OS; right-click no longer shows the browser menu.
- The Mac app now has the same Work OS bar with its native window buttons, and the same menu in the system menu bar.
- Switching to Administration now labels the window Admin mode instead of a shift state.
- Work OS now has a dark theme, and you can choose Light, Dark, or System the first time you sign in on this device.

## 0.5.31 — 2026-11-13

- Your saved sign-in stays put when both companion windows open together, so you do not have to connect the app again.
- Work OS opens normally on some Macs that previously stopped at the loading screen.

## 0.5.30 — 2026-11-12

- Clocked-out My Day keeps its status and actions on one row, and Tasks focus now shows plan progress with nested subtasks.

- Today’s focus shows planned progress, and each main task opens to reveal its subtasks. The focus and search windows ease open and closed.

- Find any task with search, status pills and dates in one focused window; search, calendar and add now sit together above the list.

- Scrolling over a task table or Otto tool card now moves the page instead of stopping.
- Build and Refine plan show a spinner while they work, and deleting a draft no longer shows a second check mark.
- Notifications are more compact, rounded and easier to read.

## 0.5.29 — 2026-11-10

- The scenario debugger stays open when launched on Windows and opens again after you close it.
- An admin record shows recorded time and updates again, Worktivity screenshots show in Evidence and EOD reports, and reports read as one tidy list.
- Insights loads again instead of failing with an error.

## 0.5.28 — 2026-11-09

- In Employee view, administrators can select Otto’s icon in chat to return to Admin view.

## 0.5.27 — 2026-11-09

- You can read a submitted end-of-day report as a document, and Admin Otto shows what it is doing while it works.

## 0.5.26 — 2026-11-09

- A plan whose session reopens after a false clock-out can be saved again, and a rejected save now explains the real reason instead of blaming your connection.
- Administrators can switch the floating mascot between Employee and Admin views, keep each chat and its message times, and see Otto in his Admin outfit.
- The scenario debugger now opens normally instead of showing a blank window you could not close.

## 0.5.25 — 2026-11-06

- Open a submitted or approved EOD to read your report and its confirmation, without being asked to prepare it again.
- Standing notices now sit under the page title, so they never cover the page or its actions.
- Secondary text, status labels, and the notification badge are easier to read.
- Open a task from its title, and the completion box is easier to tap.
- On small windows, the update composer and the Tasks focus header no longer cover or clip the page.
- Connect and Start setup appear right away instead of waiting for the whole spoken line.
- Insights with no recorded work now offers one clear next step instead of a dashboard of zeros.
- Admin People, Tasks, and EOD Review read as cards on small windows, with every key field visible.
- The small-window navigation names every destination and keeps New chat and the workspace menu one tap away.

## 0.5.24 — 2026-11-05

- Switch between your own notifications and the workspace's notifications at the top of the panel, without a repeated summary line.
- The elapsed-time pill under Otto now fills as your shift progresses, so you can see how much of the day has passed at a glance.
- Administration no longer loads hidden employee screens, while your reminders and settings stay available.
- The task backlog loads as you need it, and recap alerts no longer reload history you already opened.
- Employee day and the weekly record now load a smaller summary, so large backlogs stay out of the way.
- Admin Overview does less database work, and setup checks refresh separately from the live dashboard.
- Work OS now does less background work while you use Administration or leave the companion open, so switching views stays lighter.

## 0.5.23 — 2026-11-05

- A teammate's admin record now shows real recap, observed-time, task, evidence, and EOD records, with one click to each.
- The notifications bell now switches between your own reminders and the workspace's review queue, pulse, and recent team activity.
- Tasks with completion files now show a small attachment marker beside their status, and the task details list the files.
- Weekends no longer ask you for an EOD report, and the daily charts skip weekend days.
- Admin Otto can handle several task requests in one message, show each result separately, and keep every change unapplied until you approve it.
- Admin Otto's change cards now use real names and only the fields that actually change; New chat starts a clean conversation.

## 0.5.22 — 2026-11-04

- Each end-of-day report section now carries a small, quiet icon.
- Recaps that take longer to analyse your screenshots now wait for the result instead of showing a generic check-in.

## 0.5.21 — 2026-11-04

- Click a measure on the admin Overview to open the record it shows.
- The admin Overview now counts recaps, with reviewed and waiting totals.
- Scrolling the page now keeps working while the pointer is over a table.

## 0.5.20 — 2026-11-04

- Shift times now fit compact windows; use the small question marks for Worktivity observation and next check-in details.

## 0.5.19 — 2026-11-04

- Open the focus band on Tasks to read the full goal for the selected day.
- Today now reads like the web workspace: one workday surface for status, time, counts, and focus, with your weekly record beside the task list.
- The end-of-day report now leads with a short, ranked summary and keeps the full day in a disclosure.
- A failed voice note now explains what happened instead of showing “Failed to fetch.”
- Admin Otto can preview task changes and applies them only after you confirm.

## 0.5.18 — 2026-11-02

- Open your workday summary for a roomier view of your schedule, tasks, and focus.
- Reviewing Otto's proposed memories now shows when a decision is saving and lets you discard a proposal.
- Tasks now have a quick actions menu in your task list and task details.
- You can mark a task In progress, and tasks past their due date stay Overdue until the date changes.
- Administrators can assign tasks and manage them from the organization task record.

## 0.5.16 — 2026-10-30

- Planning from a Loom transcript now waits for the full analysis instead of timing out.

## 0.5.15 — 2026-10-29

- Connecting a new PC now ends on a clear authorized screen instead of a blank browser tab.
- While you approve the device in your browser, Work OS shows a waiting state with a button to reopen the browser.
- If you restart Work OS while connecting, it keeps the current browser request ready to reopen.

## 0.5.14 — 2026-10-29

- Completing a subtask keeps the task details open.
- The workday view now shows the session time once.

## 0.5.13 — 2026-10-29

- Answering a plan question now updates the draft before you confirm it.
- Otto now keeps the thread of your conversation, so follow-up questions get the right context.
- Admin Otto now answers questions about itself and named teammates correctly.

## 0.5.12 — 2026-10-28

- Asking Otto what it knows about a teammate now returns their recent record.
- Admins can now open Otto from the labeled Ask Otto button in the administration header, even in a narrow window.

## 0.5.11 — 2026-10-28

- Tasks created today now appear in My day, with newer tasks first when their due dates match.
- Work OS is now the only task record: the Nifty connection, its backup status, and its provider pill are gone.
- Completion evidence now shows a type thumbnail for every file and previews images, PDFs, and text without leaving the task.
- Word documents and ZIP or 7Z files can now be attached as evidence, with their details and a download action.
- Admins can now read reviewed team recaps, hear them read aloud, and see their original and corrected summaries in one place.
- Choose which employees send you reviewed recap alerts, without changing what you can open.

## 0.5.10 — 2026-10-23

- Listening to recaps over and over no longer makes Listen stop working until the app restarts.

## 0.5.9 — 2026-10-23

- The next steps window keeps Otto and the elapsed-time pill in place when the card grows or closes.

## 0.5.8 — 2026-10-23

- The next steps card no longer gets cut off at the top: it fits the window and scrolls inside when the screen is short.
- When a recap has nothing to action, Otto finishes with the same quick celebration instead of an alert.

## 0.5.7 — 2026-10-22

- The recap bubble is compact again while Otto reads — four lines of text, not a half-empty panel.
- The small orange wedge beside Otto is gone; the elapsed-time pill keeps the time.
- Marking a task done now marks its unfinished subtasks done too, so a finished task never leaves unfinished work underneath it.
- In the tasks card, ticking a task ticks its subtasks with it, and the review shows each one before anything changes.

## 0.5.5 — 2026-10-22

- Editing a plan draft no longer duplicates the text when you finish editing.

## 0.5.4 — 2026-10-22

- If this device's saved data cannot be decrypted, you can choose to start fresh after a warning about unsent updates.

## 0.5.3 — 2026-10-21

- You can draft and submit your EOD from 10 minutes before your scheduled clock-out, without clocking out first.

## 0.5.2 — 2026-10-21

- Otto's working card now leads with the step in progress, keeps the steps already done quietly underneath, and carries the same card while tasks load.

## 0.5.1 — 2026-10-21

- The task list's column headers now read Name, Date Due, and Status instead of shouting them.
- Add task now sits in the list's own header, right of the status column, with views, search, and date range sharing the top row.

## 0.4.100 — 2026-10-21

- Add task now sits in the list's own header, right of the status column, with views, search, and date range sharing the top row.

## 0.4.99 — 2026-10-21

- Task views, search, date range, and Add task now stay on one row, with the Add task button matching the admin record.

## 0.4.98 — 2026-10-21

- When you finish a task, you can attach a file and a short note as completion evidence — or complete it without one when the task doesn't need it.

## 0.4.97 — 2026-10-21

- Back and Continue stay on screen in narrow setup windows, without needing to scroll down to find them.

## 0.4.96 — 2026-10-21

- Workspace setup now fits your screen, so the Back and Continue buttons are no longer hidden on a smaller Mac.

## 0.4.95 — 2026-10-21

- Change task views, search, or date range from one compact Tasks header, with Add task in reach.
- Add team tasks and find them with views, search, and filters.
- **Try again** now fits its bubble — the two buttons are no longer cut off.
- The elapsed-time pill stays under Otto while a recap or **Try again** is open.
- Otto's small progress dot is a clean ring instead of a stray wedge.

## 0.4.94 — 2026-10-21

- The next steps list and the read-along view now soften at their scrolling edges instead of ending on a hard line.
- The bubble eases in when it opens, so the hand-off from an approved recap feels continuous.

## 0.4.93 — 2026-10-21

- Closing the chat now brings undecided next steps back to the mascot bubble instead of dropping them.
- Deciding a suggestion stops the read, and editing a title pauses Listen until you accept it.

## 0.4.92 — 2026-10-21

- The next-steps bubble now grows centred above Otto, so the mascot stays exactly where you left it.

## 0.4.91 — 2026-10-21

- Approving a recap now shows its suggested next steps in the mascot bubble, so you can accept, edit, or skip each one without opening the chat.
- While the suggestions are being worked out, the bubble says so and Otto keeps working instead of leaving you guessing.
- Next steps can be read aloud, and a long list scrolls inside the bubble.
- When the last suggestion is decided, Otto shows the result and celebrates.

## 0.4.90 — 2026-10-21

- Building from a Loom link now reads the link for you — no need to press Read Loom first.
- You can build your plan from a pasted Loom transcript without the link.

## 0.4.89 — 2026-10-21

- A recap that takes a while now says "Taking longer than usual" and lets you cancel, instead of leaving you guessing.
- If you cancel or the read fails, the recap stays with **View more** and **Try again** — and the voice keeps being prepared, so trying again is quick.

## 0.4.88 — 2026-10-21

- New tasks now land in the TASKS project automatically, and your task record is kept in Work OS — Nifty is only a read-only backup.

## 0.4.87 — 2026-10-20

- You can clock out from the companion again.
- A clock-out you made in Worktivity now shows up as soon as you open the companion.

## 0.4.86 — 2026-10-20

- Adding a task from administration no longer asks which project — it goes straight into TASKS.

## 0.4.85 — 2026-10-20

- The admin task list now shows each task's description, and the people actually assigned to it.

## 0.4.84 — 2026-10-20

- Setup keeps Back and Continue visible when the available window height is smaller than expected.

## 0.4.83 — 2026-10-20

- Only task names scroll on hover now: a long description stays put and fades at the edge, so a row reveals one thing at a time.

## 0.4.82 — 2026-10-20

- Otto now asks what you're working on before the first recap, and keeps asking until the day has a goal.
- If you don't set a goal, Otto suggests one from your unfinished work and marks it as a suggestion.

## 0.4.81 — 2026-10-20

- Listening to a recap now waits longer for the voice to be prepared, so a slow generation finishes instead of giving up.

## 0.4.80 — 2026-10-20

- Listen now actually plays the recap: the app was blocking the audio it had just made.
- Recaps start reading sooner, because the voice is generated by a faster model.

## 0.4.79 — 2026-10-20

- Pressing Listen now actually plays the recap: the voice took so long to prepare that the app blocked the sound before it began.
- Recaps can be read aloud in the main window too, not only in the floating companion.

## 0.4.78 — 2026-10-20

- Your activity recap now appears when your check-in comes due, even if the companion was already open before that moment.

## 0.4.77 — 2026-10-19

- Long task names and focus lines now scroll at one steady speed, so short ones no longer crawl and long ones no longer race.
- Your end-of-day draft, daily summaries and activity recaps are now written by a newer AI, so the wording has changed.
- The descriptions attached to your screenshots are now written by a newer AI too.
- Your hourly activity recap now reaches the companion, instead of timing out before it was ready.
- Otto's voice in Settings now lists the four voices side by side, so each one is easy to read and try.

## 0.4.75 — 2026-10-19

- Drafting an earlier day's end-of-day report keeps working, even when that day's shift was never closed.

## 0.4.74 — 2026-10-19

- You cannot draft today's end-of-day report while your shift is still running. Clock out first, then write it.
- An end-of-day draft can now be deleted, next to the other draft controls.

## 0.4.73 — 2026-10-19

- Long task names and descriptions in your task lists now scroll into view when you hover a row, so you can read them in full.

## 0.4.72 — 2026-10-19

- Long task and subtask names in Otto's task lists now scroll into view when you hover them, so you can read the whole name.

## 0.4.71 — 2026-10-19

- Recaps can be read aloud: press Listen, follow the words as they are spoken, and confirm right there when it ends.
- Choose how Otto reads to you — Warm, Calm, Bright, or Deep — under Otto's voice in Settings.
- The voice setting is now called "Voice input & output", since it covers listening and speaking.

## 0.4.70 — 2026-10-19

- The unfinished count now waits for you to hover its own pill, and today's focus glides at a readable pace instead of racing.

## 0.4.69 — 2026-10-19

- Today is a little tighter: the extra clock and footer lines are gone, the queue's actions line up, and the Focus panel collapses to its heading.

## 0.4.68 — 2026-10-19

- The administration page's Settings now carries your own settings — profile, this device, appearance, and page guides — so you don't have to switch views.

## 0.4.67 — 2026-10-19

- My Day now looks the same before and after you clock in: one compact workday band, your focus on one line, and your first tasks on screen.

## 0.4.66 — 2026-10-19

- My Day now leads with one compact workday band and a one-line focus, so your task queue is on screen when the page opens.

## 0.4.65 — 2026-10-19

- Holding Ctrl + M now records into the floating companion when the app window is minimized, so you can see that it worked.
- A voice update no longer gets stuck on "Transcribing…" while the app sits in the background.

## 0.4.64 — 2026-10-19

- Today's focus keeps to a fixed width and fades where it's cut off; hover the line and it scrolls to the end, then snaps back the moment you move away.

## 0.4.63 — 2026-10-19

- The Review unfinished work button now shows a small amber count of open tasks from earlier days, and expands to the full phrase when you hover or focus it.
## 0.4.62 — 2026-10-17

- My day is one clean list now: the OVERDUE, DUE TODAY, LATER and NO DATE bands above each block are gone, and every task still shows its own status.

## 0.4.61 — 2026-10-17

- The focus strip stops repeating the overdue and due-today counts that the view tabs and group headers already show, so your focus text is no longer cut off.

## 0.4.60 — 2026-10-17

- The app opens into a quieter First Light screen — Otto works at a bench of light while your day loads, and your workspace rises in when it's ready.
- The administration workspace's page guides now play short film of the real pages instead of drawn scenes, just like the employee guides.

## 0.4.59 — 2026-10-16

- The EOD Review date range is now a filter button next to the tabs; it shows a dot while a custom range is applied.
- The administration task list now opens newest-created first, and its filters and Add task button share one compact row.

## 0.4.58 — 2026-10-16

- EOD Review shows the newest reports first, with a compact date-range button and the people filter on the same line as the tabs.

## 0.4.57 — 2026-10-16

- If a voice update can't reach the workspace, the companion quietly tries once more before it gives up.

## 0.4.56 — 2026-10-16

- The administration task list now shows each task's created date, and a task with no due date reads due one day after it was created.

## 0.4.55 — 2026-10-16

- Otto's launcher stays a small button in the lower-right corner when the window is narrow, instead of stretching across the bottom of the screen.

## 0.4.54 — 2026-10-16

- The Tasks list is easier to read: larger text, plain rows separated by thin dividers, and red only where something actually needs your attention.
- My day stops repeating the same sorting note above every group, and an overdue task no longer turns its own date red as well as its status.

## 0.4.53 — 2026-10-16

- The administration task list now opens newest first; click any column header to sort by it, and click again to reverse the order.
- Dates across the companion and administration now read like dates — "Oct 16, 2026" instead of raw timestamp values.
- Administration sections keep their data while you move between them, so switching pages no longer reloads everything each time.
- The administration workspace now has the same refresh button as the employee view: it refreshes the page you're on and spins while that page's data syncs.
## 0.4.52 — 2026-10-15

- The administration workspace now has first-visit page guides: each section explains itself once, and the ? in its header replays it any time.
- Fixed scrolling freezing in the administration workspace when a companion dialog opened while you were there.
- Admins now get the notifications bell in the administration workspace, with their own reminders, and opening it no longer moves the page.
- In the administration workspace, reminder cards now appear in the window's top-right corner, the same place as everywhere else in the app.
- Administration pages now give their title and summary the top row, with the filters grouped neatly on the rows below them.
- The administration workspace now opens your profile settings from the avatar and the changelog from the workspace menu.

## 0.4.51 — 2026-10-15

- Today's focus and the daily plan window are tidier: the question leads, the fields fit what you write, and each button sits with the thing it acts on.
- The daily plan window no longer carries a helper line the window itself already says — its placeholder and its Loom row both explain it.

## 0.4.50 — 2026-10-15

- The Action receipt card is now one compact row — the recorded actions expand only when you ask.

## 0.4.49 — 2026-10-15

- A device whose connection ran out is now asked to connect again instead of opening a workspace where every request failed.
- Work OS signs the device out if the workspace no longer accepts it, so the screen matches reality.

## 0.4.48 — 2026-10-15

- The guide and tour no longer crowd the illustration against the steps below it, and the tour now fits without scrolling.

## 0.4.47 — 2026-10-15

- Administrators now finish workspace setup first instead of skipping it, so an admin account is set up like everyone else's.

## 0.4.46 — 2026-10-15

- The chat composer no longer glows bright green while you type — it keeps a calm outline.
- The active chat tab is a quiet grey pill instead of a solid black one, so the real buttons stand out.
- Chat text sizes are consistent across the in-app sheet and the floating companion.
- The in-app composer is one clean line; the goal button now lives in the Focus tab.

## 0.4.45 — 2026-10-15

- Your work profile is now picked, not typed: responsibilities, outputs, and evidence sources are chips you choose from your scope.
- Profile settings now shows the Worktivity, GitHub, and Nifty accounts mapped to you as evidence, in place of the single GitHub username box.

## 0.4.44 — 2026-10-15

- Fixed the app getting stuck on its loading screen on a newly set-up Mac: the local data folder is now created before it is needed.
- If the local data can no longer be opened, the recovery screen now offers starting fresh instead of only retrying.

## 0.4.43 — 2026-10-15

- The administration workspace scrolls again after you open and close its drawers, and its page headers and task rows no longer crowd their controls.
- Administration charts now answer back: point at a bar or use the arrow keys to read the exact day, teammate, and time, and filter the chart from its legend.
- Administration activity and update rows now open the full record: who did what, when, and which person or section to open next.
- An EOD report no longer restarts the administration workspace when one of its sourced lists is missing.
- The administration workspace now tolerates partial records anywhere: a missing list or a sparse row reads as an empty state instead of stopping the page.
- Administration actions now confirm themselves with a short flyout — approvals, task completions, toggles, syncs, and member changes each name what happened.
- Connecting or removing a GitHub repository, and changing a person's role or active flag, now confirm with a flyout.
- The administration workspace also keeps a pinned note when its overview has gone stale or the workspace needs a missing migration or a Nifty connection.

## 0.4.42 — 2026-10-15

- Work OS opens straight into your workday again — the first launch no longer needs a refresh.

## 0.4.41 — 2026-10-15

- Your first launch now opens on the same stage as setup: Otto welcomes you, and one button takes you into the secure browser sign-in.

## 0.4.40 — 2026-10-15

- Page guides now play short film of the real app, so you can see where something is instead of a drawing of it.
- A new workspace tour walks through all five pages in order — open it from any page's guide, or from Settings whenever you like.
- Each step in a guide is a chapter: the film plays through on its own, and you can jump to any step you want.

## 0.4.39 — 2026-10-15

- Your Tasks list now leads with what's urgent — overdue, due today, later, and no date — and its counts always agree with the views above it.
- Task rows read cleaner: the project line only appears in mixed lists, and the due date stays visible at any window size.
- The view tabs, search, date range, and Add task now share one toolbar row, so your task list starts higher.
- Task status labels like Overdue and Open now sit centered inside their pill.

## 0.4.38 — 2026-10-14

- The working-days row in setup now reads as one control instead of seven loose chips.

## 0.4.37 — 2026-10-14

- Setup is easier to fill in: if you miss something, it is pointed out right beside the field instead of in a notification.
- Your work profile now lists responsibilities, deliverables, and evidence sources one after another, so each kind of signal has room.

## 0.4.36 — 2026-10-14

- Otto now welcomes you before setup begins, then walks you through it one step at a time.
- Setup steps got a quieter screen: what Otto says explains the step, and the page keeps only what you need to do.
- The loading screen now shows Otto working instead of a logo, and says what is actually happening.
- Page guides now show Otto in the header, so a first visit to a page reads as the same companion.

## 0.4.35 — 2026-10-14

- Admins can now open their team's workspace from the companion: people, tasks, EOD review, insights, evidence, and settings, with one button back.

## 0.4.34 — 2026-10-14

- Recaps in chat now load a few at a time: `Load more` brings in older ones, so opening the view is quick.
- Open tasks now sit at the top of the floating Tasks view, and the task list and the Focus goal both collapse to a single line when you want the space.
## 0.4.33 — 2026-10-14

- The floating mascot's approval card now matches the in-app one: the step arrows and Skip/Approve sit on one compact row instead of stacking.

## 0.4.32 — 2026-10-14

- The floating mascot's approval card is now as compact as the in-app one — same header, footer, and button sizes.
- The collapsed chat button now says "Add a task" with "Chat with Otto about it" beneath it.

## 0.4.31 — 2026-10-14

- The mascot can be dragged on the first try on macOS — clicking the companion from another app no longer needs a second attempt.

## 0.4.30 — 2026-10-14

- On macOS the companion no longer freezes on its loading screen after an update — and the mascot can be dragged again.
- If macOS asks for permission to unlock your local data, Work OS now says so and offers a retry instead of stalling.
- The Insights page now leads with your key numbers and how they changed, with cleaner charts for plan reliability, work mix, and what needs attention.
- Approval cards keep their step controls and Skip/Approve decisions on one clean row, with the batch progress along the card's top edge.
- The workday page no longer shows a Nifty sync label in the header.

## 0.4.28 — 2026-10-13

- The notifications bell now shows how many tasks are overdue, with a Review action that opens the unfinished list.
- Newly overdue tasks announce themselves with a reminder and a desktop notification, and your check-in now leads with the overdue count.

## 0.4.27 — 2026-10-13

- EOD reminders now arrive on time when the wrap-up window opens, even if nothing else changes on the server.
- The message box stays available while you're still on shift, so you can keep sending updates during the EOD window.

## 0.4.26 — 2026-10-13

- Changelog history now shows the date each version shipped and pages older updates twenty at a time.

## 0.4.25 — 2026-10-12

- The app icon and the in-app logo now use the new Work OS mark.

## 0.4.24 — 2026-10-12

- The EOD reminder now stays with you after clock-out instead of disappearing when your shift ends.
- Fixed a schedule problem that stopped shift times from applying on some accounts.

## 0.4.23 — 2026-10-12

- Recap panels open and close reliably even when the same recap appears in the chat and the Tasks stream at once.

## 0.4.22 — 2026-10-12

- The Tasks and Focus recap cards now use the same round check and pencil actions as the chat card.
- Recap panels slide open and closed smoothly, with no stray divider under the buttons.

## 0.4.21 — 2026-10-12

- The recap card now ends in two buttons — Extra notes and an evidence button with icon counts — that slide their panel open.
- Recap review actions are now a round check and pencil, and the "inferred from your screenshots" note lives inside Extra notes.

## 0.4.20 — 2026-10-12

- The EOD reminder now appears 10 minutes before your shift ends, instead of waiting for the clock-out.
- It stays with you for up to an hour after your shift ends, even after clock-out, until you submit your report.
- While the EOD is due, the reminder takes the bubble's spot; your final recap stays in the chat and notifications.

## 0.4.19 — 2026-10-12

- The recap card is cleaner: clock times sit in small pills, the Flow phases are chips, and Extra notes and Evidence open as tidy rows.

## 0.4.18 — 2026-10-12

- Agent replies now show their local time when you hover them, and longer pauses between messages get a centered time marker.
- Recap evidence now shows the real screenshot count and thumbnails instead of always reading zero.
- Recap gaps moved behind a collapsed Extra notes row, with frame coverage kept inside Evidence.

## 0.4.17 — 2026-10-12

- Approving a new recap no longer hides its suggestions behind an older card — every moment stays visible and actionable.

## 0.4.16 — 2026-10-12

- Tasks load 50 at a time now, and Load more brings in the next set.

## 0.4.15 — 2026-10-09

- The debugger's live trace shows the newest events first and loads older ones as you scroll.
- Requests in the live trace show their method, path, and duration on the same row.
- Closing the debugger now frees its memory.

## 0.4.14 — 2026-10-09

- A recap or prompt bubble no longer pushes the mascot down or covers the elapsed-time label — the figure now keeps its place.

## 0.4.13 — 2026-10-08

- Work OS now keeps a settings file on your computer, so you can change your check-in timing for that machine only.
- It is created the first time you run this version from your workspace settings; edit it and the change applies next time you open the app.

## 0.4.11 — 2026-10-07

- Debugger can replay the current page guide without changing first-visit guide state.

## 0.4.10 — 2026-10-07

- EOD reports are simpler: no bottleneck reason is required to submit, and the review header is cleaner.

## 0.4.9 — 2026-10-07

- A suggested next step now always finishes: if the change applied, the card shows Added instead of staying on Saving.

## 0.4.8 — 2026-10-07

- The bell now opens a notifications panel with everything that needs you: memories to review, a ready recap, and outstanding EODs.
- When Otto remembers something new or a recap is ready, a reminder with Otto's mark pops up — and a system notification appears if Work OS is minimized.
- Settings has a new Suggestions waiting for review section: approve, retry, or dismiss task changes that were never decided.

## 0.4.7 — 2026-10-07

- The EOD review button now reads “Draft today’s EOD”.

## 0.4.6 — 2026-10-07

- The EOD review button now reads “Drafts today’s EOD”.

## 0.4.5 — 2026-10-07

- Review cards are simpler: each one shows the action to decide, with technical details tucked away and no repeated explanation.

## 0.4.4 — 2026-10-07

- The EOD Review page now shows only your end-of-day report; the old suggestions queue and its counters are gone.

## 0.4.3 — 2026-10-07

- Selecting multiple tasks keeps the list reachable, and new chat replies remain visible as they arrive.

## 0.4.2 — 2026-10-06

- Closing a page guide now keeps it dismissed when you return, including after account sync.
- Page guide illustrations now play once and respond to each numbered step, while reduced-motion stays still.

## 0.4.1 — 2026-10-06

- The companion is now available for Intel and Apple Silicon Macs; use Worktivity on your Mac for clock actions.

## 0.4.0 — 2026-10-06

- Each page now explains itself the first time you open it, with one short illustrated guide.
- Open any page's guide again from the question mark in the header.
- Turn automatic page guides off in Settings, or from the guide itself.

## 0.3.99 — 2026-10-06

- Press Ctrl + , anywhere in Work OS to open Settings.
## 0.3.98 — 2026-10-05

- When your EOD is due, the companion bubble now has an Open EOD review button, and the morning bubble has Set today's goal.

## 0.3.97 — 2026-10-05

- Suggested next steps now close back to the mascot after about three seconds, and the success animation plays once the window is closed.
- Selecting tasks in the floating chat keeps the card steady and its actions clear above the message bar.
- Moving from your written goal to its draft and recorded confirmation now feels smoother.

## 0.3.96 — 2026-10-05

- Suggested next steps that were lost to the earlier sync now come back when the companion opens, scrolled into view.

## 0.3.95 — 2026-10-05

- Recap evidence now keeps GitHub activity with its screenshot count inside one disclosure.

## 0.3.94 — 2026-10-05

- Your suggested next steps now stay in the chat instead of vanishing after the conversation syncs, and they are also visible in the app chat.

## 0.3.93 — 2026-10-05

- After you approve a recap, the chat stays open and shows suggested next steps — mark a task done, add a task, or add a subtask.
- The next-steps suggestions are no longer mixed into the Review page.

## 0.3.92 — 2026-10-02

- Confirming a recap that opened the companion on its own returns the chat to the mascot moments later.
- The celebration after you confirm a recap lasts twice as long.

## 0.3.91 — 2026-10-02

- Approved recaps now link their suggested next steps into Review, where you can approve or skip each proposal before anything changes.

## 0.3.90 — 2026-10-02

- The companion window now drags from the whole header, not just the tab strip.
- The elapsed-time label sits just under the mascot and follows the mascot size setting.

## 0.3.89 — 2026-10-02

- Late-start reasons, missed clock-out corrections, and task changes saved offline now say they are waiting to sync.
- Confirming your plan from the floating companion no longer overwrites a plan you changed in the app.
- Signing out clears the companion's reminder and snooze state so the next person on this device starts fresh.

## 0.3.88 — 2026-10-02

- An EOD submitted while offline now says it will sync instead of claiming it is already with your manager.
- A day whose report is already submitted no longer invites another draft from the EOD list.

## 0.3.87 — 2026-10-02

- Submitting your plan or EOD now closes with a checked confirmation animation instead of a receipt line.
## 0.3.86 — 2026-10-02

- Activity recaps now show what GitHub recorded for the interval — commits, pull requests, CI runs, and deployments — tagged by what you did vs. your work.

## 0.3.85 — 2026-10-01

- Update prompts keep coming even after a download you haven't installed yet.

## 0.3.84 — 2026-10-01

- The plan's done-when list now shows a bullet on every line, and the Loom section's remove action is a trash icon.

## 0.3.83 — 2026-10-01

- The companion stops asking what you are working on once you have recorded work for the day, and its planning bubble no longer repeats the question.

## 0.3.82 — 2026-09-30

- Ctrl + M now starts recording even if you press it while the previous note is still being transcribed, instead of appearing to do nothing.

## 0.3.81 — 2026-09-30

- Insights charts now connect weekly plan progress, show an interactive app/site distribution, and reflow the daily breakdown cleanly on smaller windows.
- Otto in the floating companion stays awake whenever Worktivity confirms you are working, even before Work OS mirrors the session.

## 0.3.80 — 2026-09-30

- Ctrl + M records in the active window — the app when focused, the floating companion otherwise — without pulling the app over your work.

## 0.3.79 — 2026-09-30

- The Today's Focus card now gives its progress bar and legend proper room, even when your focus statement wraps to several lines.

## 0.3.78 — 2026-09-30

- Drafting your plan no longer fails when you carry a long task list forward.
- A plan save that didn't go through now clears once a newer save succeeds, instead of lingering in Needs attention.

## 0.3.77 — 2026-09-30

- The planner now opens your drafted plan in its own view, with a back button to return to the brief and a Review draft action to move forward again.
- The planner no longer shows the extra helper lines under the brief and the Loom section.

## 0.3.76 — 2026-09-30

- Insights now lead with outcomes, commitment reliability, closing backlog, and source health, with exact daily data tucked into a breakdown.

## 0.3.75 — 2026-09-30

- Editing a planned task or its "done when" lines no longer jumps your cursor back to the start of the sentence.

## 0.3.74 — 2026-09-29

- Profile settings now use the same calmer hierarchy as the main Settings page, with cleaner sections, flatter schedule controls, and a more focused save area.

## 0.3.73 — 2026-09-29

- The microphone only appears when the workspace can actually transcribe, and a slow transcription now says so instead of failing silently.
- Recap messages now show an All recaps button beside Copy that opens the Tasks tab with your full recap history.

## 0.3.72 — 2026-09-29

- The recap bubble now sits directly above Otto’s head at any mascot size, with its tail pointing at him.
- Only the latest undecided recap stays in the chat — older recaps remain in the Tasks tab.

## 0.3.71 — 2026-09-29

- Activity recaps now read as a short lead with scannable bullets, a flow line, and an explicit list of what the screenshots did not establish.

## 0.3.70 — 2026-09-29

- The plan window no longer pops up when you open the app if your agenda is already set.

## 0.3.69 — 2026-09-29

- The floating companion no longer opens the chat on its own — a bubble above Otto shows your recap when it’s ready, and View more opens it in the chat.
- While your recap is being analyzed, Otto shows his working state instead of asking for input.
- A recap now stays in the chat until you confirm or correct it, and View more opens the chat at the latest recap.

## 0.3.68 — 2026-09-29

- Loom recordings now bring their own transcript into your plan and EOD draft — no copy-paste needed.
- Hold Ctrl + M anywhere to record a voice update — release it and what you said is typed into the update box.
- The update box shows a microphone while it is empty. Tap it to record instead of typing, and tap stop to finish.
- A voice update is only ever typed into the box, never sent: check it, edit it, then send it yourself.
- Settings has a Hold-to-talk switch, and says so honestly when another app already owns Ctrl + M.

## 0.3.67 — 2026-09-29

- The floating companion no longer leaves its "What are you working on today?" reminder in the chat after your plan is set.
- Progress check-ins keep their own rhythm: a due check-in is no longer held back while your plan is being confirmed.

## 0.3.66 — 2026-09-29

- Your activity recap in chat now asks “Sounds good?” — tap Looks good to confirm it, or Edit to correct it yourself in the chat box.

## 0.3.65 — 2026-09-29

- Work OS now notices when Worktivity starts or ends your workday and updates the dashboard within a minute — no manual refresh needed.
- While it waits for your activity, the dashboard says "Checking your activity…" and you can still clock in, pause, or clock out yourself.

## 0.3.64 — 2026-09-29

- Settings is calmer and easier to scan, with simpler copy, aligned controls, and cleaner section spacing.

## 0.3.63 — 2026-09-29

- When Otto is set to Small, the floating drag handle and hover close button stay tucked near his head.

## 0.3.62 — 2026-09-29

- Resting Otto’s deep-blue sleep Zs are larger and easier to notice.
- The compact drag handle and hover close button now sit closer to Otto without getting any larger.

## 0.3.61 — 2026-09-29

- Settings has a new Reading & display section: choose Small or Medium text to make the whole app easier to read.
- You can also set Otto to Small so he takes up less room everywhere he appears, including the floating companion.
- Both display choices apply straight away and are remembered on this device.

## 0.3.60 — 2026-09-29

- Otto can use memories inferred during the day as temporary context for that day without treating them as saved long-term facts.
- The Focus tab now scrolls with the same soft edge fade as chat, so the goal and long activity lists stay reachable.
- The dock's Agenda tab is now called Chat, matching the floating companion.
- New chat uses the same pen icon in the dock and the floating companion.
- Settings shows memory as a compact summary with a View button; facts open in a two-tab window to keep or forget.
- Clicking a subtask title opens its editor, and the subtask action menu now stays open until you choose an item.
- Floating check-in prompts are larger and easier to read.
- Otto’s drag handle is smaller, and the white status bar under him is gone.
- Resting Otto now shows slow deep-blue Zs.

## 0.3.59 — 2026-09-28

- The Focus tab now lists your interval check-ins beneath the daily goal, with the screenshots behind each one.
- The floating Tasks tab's Recent activity header has a View in app button that opens the Focus tab in the main window.

## 0.3.58 — 2026-09-28

- The Focus panel now shows your goal as a card with an edit button once it is set, and saves only when you press Apply.
- Setting your first goal of the day now opens the same plan builder as shift start, so it can create your tasks and subtasks.
- Editing a goal you already set only updates the wording; it never creates tasks or subtasks.

## 0.3.57 — 2026-09-28

- Check-ins now start with a recap of your last work interval: review it, confirm it, or add anything missing.
- The Tasks tab shows your recent activity recaps, and expanding one reveals the screenshots behind it.
- Recaps stay marked Not reviewed until you decide, and the screenshots behind them are kept for 30 days.
- Tasks now has sortable Name, Date due, and Status columns so you can reorder the full task list without losing your place.

## 0.3.56 — 2026-09-24

- Otto now repeats its quick alert motion for three five-second bursts, with a one-second pause between bursts.

## 0.3.55 — 2026-09-23

- The Windows Companion now controls Worktivity clock in/out and pause/resume, restarting an app it cannot control and waiting for provider confirmation.
- Snoozed check-ins replay all three attention nudges when they return; Otto then stays still until you respond.
- The floating companion’s drag handle is 50% larger and centered, clear of the hide control and mascot.

## 0.3.54 — 2026-09-23

- Otto now repeats input-needed nudges three times, with a one-second pause; the orange alert dot remains without the halo.

## 0.3.53 — 2026-09-23

- Your floating companion now shows elapsed shift time and an orange circle that fills with scheduled progress.

## 0.3.52 — 2026-09-22

- Tasks now keeps date navigation in the masthead, puts Add task beside search, and lets you edit or remove subtasks from their action menu.

## 0.3.51 — 2026-09-21

- Modal windows now keep the page and navigation still while you scroll inside the open window.
- Notification flyouts no longer flash scrollbars or leave heavy block shadows when stacked.

## 0.3.50 — 2026-09-21

- The floating companion now uses one clearly labelled collapse control, while the compact mascot keeps the separate hide action.

## 0.3.49 — 2026-09-21

- You can now build today's plan directly from a Loom recording without writing a separate planning note.
- The daily planning window now makes Loom link, transcript, and review steps clearer.
- Floating Otto now shows the full figure, real shift time and progress, and stepped body gestures when work or attention changes.

## 0.3.48 — 2026-09-21

- Chat threads now fade smoothly into the header and composer while staying in one bounded surface.
- Floating companion Chat and Tasks now share one compact header row.

## 0.3.47 — 2026-09-21

- Collapsed sidebar labels now stay readable above dashboard cards when you hover a navigation icon.

## 0.3.46 — 2026-09-21

- Studio Otto now appears in the My Day readiness hero and active workday header.
- Dashboard and floating Otto now follow the same activity and workday states.
- The scenario debugger can now exercise every mascot state, reduced motion, and recovery sequences.
- Mascot previews reset with scenario mode and never write real receipts.
- The active workday summary now keeps Review unfinished work in a clear, padded footer.

- Settings now uses larger category headings and removes the extra descriptions between the page title and controls.

## 0.3.45 — 2026-09-20

- The floating companion now waits long enough for a full AI update instead of stopping at 20 seconds while the assistant is working.

## 0.3.44 — 2026-09-20

- Otto now uses a retro-terminal companion design with clear idle, working, input, ready, and blocked states.
- The floating companion and chat marks now share the same Studio Otto identity across light, dark, and reduced-motion views.

## 0.3.43 — 2026-09-20

- The main and floating chats now open with a clean, first-name welcome that helps you start an update without a mascot in the hero.

## 0.3.42 — 2026-09-20

- Profile settings now let you change scheduled days, clock-in and clock-out times, and break windows used by Work OS.

## 0.3.41 — 2026-09-20

- The sidebar now stays focused on workspace navigation, with the retired empty chat-history rail removed.
- Collapsed navigation now expands from the workspace mark or empty rail space, while Settings stays anchored at the bottom.

## 0.3.40 — 2026-09-20

- Profile settings now open in a dedicated personal view, keeping the main Settings page focused on companion controls.

## 0.3.39 — 2026-09-20

- Clicking a task now opens a full-height detail panel, and unfinished work uses the same clear overlay without trapping you inside the task list.

## 0.3.38 — 2026-09-20

- The companion now opens with a cleaner collapsed sidebar that expands when you need workspace names, chat history, and navigation labels.
- The same sidebar now appears in the design previews, with clearer active states, session status, chat search, and workspace actions.
- Connecting a new workspace now starts with a calmer, clearer screen and a labeled server setting.
- Profile settings now let you update your name, photo, workday preferences, notifications, privacy exclusions, and work profile from the companion.

## 0.3.37 — 2026-09-20

- The Today view now separates readiness, active time, observed activity, and task flow into a clearer workday command center.
- Tasks now use a calmer, denser workspace with truthful counts, overdue grouping, row-level progress, and a focused detail drawer.
- Dashboard and task selection surfaces now use a stable neutral treatment instead of a distracting colored rail.

## 0.3.36 — 2026-09-20

- The in-app chat now rests as a compact Otto launcher and opens into a bounded sheet without covering your task list.
- The floating companion now fits its window, keeps the composer growing with your draft, and opens context menus reliably.
- Chat review cards keep one clear copy action and remain usable near the window edge.

## 0.3.35 — 2026-09-19

- Batch task cards now show live filed, skipped, and needs-attention results, keep edits safe, and collapse into a clear receipt after approval.
- Batch cards now use the full compact width in the floating companion instead of squeezing titles and steps into a narrow strip.

## 0.3.34 — 2026-09-19

- New tasks now use Work OS directly, so assignee choices and task saves no longer depend on Nifty.

## 0.3.33 — 2026-09-19

- Checking off a task no longer makes the list jump while it saves: the checkbox spins in place and the finished row leaves in one smooth motion.
- Adding a task draws it straight into the list without the rows sliding up and down while the server confirms it.

## 0.3.32 — 2026-09-19

- Opening the companion no longer gets stuck behind a copy left over from an earlier session — it clears the dead one and starts.
- If the app ever fails to open again, it now records the exact stage it stopped at so the cause can be found.

## 0.3.30 — 2026-09-19

- Chat now uses one calmer, roomier layout in the app and floating companion, with clearer copy controls and Otto markers.
- The plus menu now opens reliably in the app and lets you add Work OS context just like the floating companion.

## 0.3.29 — 2026-09-19

- Checking off a task now shows a spinner in that checkbox, keeps the rest of the list usable, and removes the task right away — no refresh needed.
- The task list and the dashboard both drop a finished task the moment it is done; the Completed view keeps its record.
- Subtask progress is now a small animated ring with its fraction, the same on task rows, dashboard cards, and the day header.
- Adding a task draws it into the list immediately, and the add-task window closes with a smooth animation.
- Cleaned up the task rows: the redundant "Open" label is gone and columns line up the same way on every row.

## 0.3.28 — 2026-09-18

- The task list no longer scrolls or jumps while you write in the update bar.

## 0.3.27 — 2026-09-18

- Approved and skipped task batches now collapse into a short summary with no buttons, so a card can never be approved twice.
- Every task on a batch card now says what it does — New, Edit, or the old and new status for a status move.

## 0.3.26 — 2026-09-18

- Pending task lists now show the newest tasks first, so recent work no longer sits underneath older items.
- Finished history can no longer crowd the pending list out of view.
- Checking off a task no longer leaves an empty "No pending tasks" card or repeats the action summary.
- The Overdue list shows the oldest due dates first again.

## 0.3.25 — 2026-09-18

- Otto can now archive, delete, log progress on, or hand over several tasks at once, and can import a whole task template in one go.
- Every batch still shows on one card, asks before removing anything, and reports what happened to each task.

## 0.3.24 — 2026-09-18

- You can now ask Otto to add several tasks and their steps in one go, or to update a batch of tasks, and review the whole change on one card.
- Batch cards can be edited before you approve them, approve in two steps, and report what happened to every task and step.

## 0.3.23 — 2026-09-18

- Task lists now open sorted by due date, latest first, with open work above completed work.
- The Activity sort option is gone; Task, Status, Due, and Priority remain.
- The dashboard's older-work count no longer includes tasks that are already on today's plan.
- Unfinished now shows your complete open backlog, including longer-running projects, with exact counts.

## 0.3.22 — 2026-09-17

- Your end-of-day activity summary now reads one line per hour — “3–4 PM: …” — instead of listing every screenshot.
- Times and dates read plainly (3:04 PM, September 17, 2026), with no timezone shorthand anywhere.
- Loom links work when pasted without https://, and a recording from another day can’t stand in for today.
- The screenshot section no longer stretches the report, and the waiting screen matches the composer while your day is prepared.

## 0.3.21 — 2026-09-17

- First launch after an update announces itself, with a View changelog action.
- Updates wait out antivirus scans instead of closing, and a failed install offers Retry.
- Task lists name their order, sort from real column headers, and every count now matches the rows it describes.

## 0.3.20 — 2026-09-17

- The scenario debugger now marks the preset you loaded and says when you have changed it, and asks before live writes reach the real server.
- You can copy the current scenario as JSON, follow the live trace and copy what is shown, and see the diagnostics export result in the panel.

## 0.3.19 — 2026-09-17

- The Update and Focus switches in the chat header sit side by side again, with the one you are on clearly highlighted.
- The assistant's chat badge now shows Otto's face properly, filling its circle instead of spilling over your messages.
- A reply keeps its task card when the app restarts, and the same reply no longer shows up twice.
- Chat has more room to breathe: roomier message spacing, taller task rows, and slightly larger text.

## 0.3.18 — 2026-09-17

- The What changed window can now show every earlier release, newest first, through a Check older updates action.
- The scenario debugger is tidier and says at a glance when a scenario is on, running offline, or writing to the real server.

## 0.3.17 — 2026-09-17

- Settings are back to two columns with thin dividers, so the page reads as one calm surface instead of a stack of white boxes.
- On the Desktop updates row, Check and What's new now sit together.
- The What changed window shows the release notes again for recent updates.

## 0.3.16 — 2026-09-17

- Settings are calmer to read: rows sit on the page with thin dividers instead of each one being its own white box.
- What Otto remembers is a flat section too, so the whole page reads as one surface with only the facts awaiting your decision in cards.


## 0.3.15 — 2026-09-17

- Paste a Loom link in an update and Otto can read the recording to suggest tasks — the recording never stands in for the update itself.
- Recordings are checked against the day they were recorded, so an older Loom can't be used as today's work.
- In the EOD composer, a Loom recording can shape the draft on its own without a second report.
- The transcript box on Loom cards stays tucked away until you want it.

## 0.3.14 — 2026-09-17

- What Otto remembers is now three clear lists: what is waiting for your review, the facts you kept, and the recent activity behind them.
- Every memory shows a plain date, and you can forget a fact or a memory right from its row.
- Settings are grouped by what they affect, with a separate Reset section, and the on/off toggles show their state in words.

## 0.3.13 — 2026-09-17

- Every chat message now has a Copy button that appears when you hover over it, including the short receipt lines.
- The assistant now shows Otto's mark in chat instead of a generic sparkle, and its art comes from one setting so a mascot change lands everywhere at once.
- Chat spacing is even throughout: the message list, task cards, and action results share one rhythm instead of three.
- The selected count and the collapse control sit together on one line again, and action results show their full label without being cut off.

## 0.3.12 — 2026-09-17

- Checking off tasks no longer hides the rest of the list — keep selecting as many tasks and subtasks as you need before you confirm.
- Checking a task that has subtasks now opens them right away, so you can tick those off in the same pass.
- Action results collapse to a short "N actions recorded" line you can open, and they open on their own when something failed so the error and Retry stay visible.
- The same task list no longer appears twice when the assistant returns it twice.

## 0.3.11 — 2026-09-17

- The Tasks page shows its title once, and the day's focus, view chips, and unfinished-work link sit together on one tidy row.
- Task rows keep their "On today" tag beside the title, and the checkbox lines up with the title where you expect it.
- The task list reads as one clean panel, and narrow windows keep every row a single line tall.

## 0.3.8 — 2026-09-17

- A new task that may already exist no longer gets stuck: confirm nothing was created, then file it once.
