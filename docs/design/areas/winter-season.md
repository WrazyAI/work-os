# Winter season

**Use when:** Changing the seasonal snow, its button, its dates, or Otto's winter outfit.

**Owns:** Season dates, where snow may appear, its limits, and the on/off choice.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing Otto's drawing or poses: [Floating companion](floating-companion.md#mascot-and-custom-assets).
- Changing timing defaults elsewhere: [Motion](../patterns/motion.md).

**Implementation starting points:** [season.ts](../../../desktop/work-os-companion/src/winter/season.ts), [snowEngine.ts](../../../desktop/work-os-companion/src/winter/snowEngine.ts), [WinterSnow.tsx](../../../desktop/work-os-companion/src/winter/WinterSnow.tsx).

The season runs from December 15 through January 7, both included, every year, by
the device's own date. Outside it nothing here renders. It covers the companion's
employee pages only; Administration and the web workspace have no snow. Otto
wears his beanie and scarf in both employee and Administration views.

- **Decoration, never information.** Snow is hidden from assistive technology,
  never takes a click, focus, or space, and never covers text.
- **Where it settles.** Only on the top edge of the calm, wide panels listed in
  `LEDGES`, at most 8px deep over about 20 minutes. Rows, fields, menus, and
  dialogs stay clear. A page without such a panel uses its header line. Add a new
  page's main panel to that list.
- **Scrolling.** Snow stays on its panel. The installed app scrolls
  `.window-chrome-content`, not the document, so the page's `.stage` anchors the
  snow layer. Check scrolling inside that frame (`?preview-chrome&season=winter`),
  not only in a browser tab.
- **Falling.** At most a few dozen flakes, in flurries with real quiet between
  them. They land on panels instead of crossing them. Drawing stops when the
  window is hidden or unfocused, when a dialog is open, and after 90 seconds
  without a pointer or key.
- **Brushing.** The pointer clears the stretch it crosses, with a small puff. The
  gap fills in at the normal rate.
- **Off button.** One snowflake in the page header, only in season. The choice is
  remembered on the device and does not change Otto.
- **Reduced motion.** Settled snow only: no flakes, no puff, no fade.
- **Both themes.** Light drifts need their blue-grey shade and edge to read on ivory.

**Review it any time:** add `&season=winter` or `&season=off` to a development page,
such as `?preview-today&season=winter`.
