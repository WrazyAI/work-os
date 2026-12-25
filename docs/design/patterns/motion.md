# Motion and reduced motion

**Use when:** Changing animation, transition, hover movement, or automatic playback.

**Owns:** Default timing, restrained transforms, and the universal reduced-motion contract.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing focus, finder, or workflow transitions: [Workflow dialogs and submission confirmations](workflow-dialogs.md).
- Changing first-run motion: [First run and setup](../areas/onboarding.md).
- Changing the loading exception: [Startup and the local vault gate](../areas/startup.md).
- Changing bounded attention motion: [Floating companion, Otto, and assets](../areas/floating-companion.md).
- Changing video playback: [Page guides and workspace tour](../areas/page-guides.md).

Motion explains a state change:

- Hover/focus: 120–180ms.
- Button/row state: 150–220ms.
- Drawer/popover: 160–240ms.
- Progress interpolation: 300–420ms.
- Row completion exit: short and layout-true.

## Tokens

`styles/tokens-base.css` holds the companion's shared curves and durations. Use
them instead of typing a curve or a time again:

| Token | Value | For |
|---|---|---|
| `--motion-ease-out` | `cubic-bezier(.2,.8,.2,1)` | Anything arriving, leaving, or settling |
| `--motion-ease-in-out` | `cubic-bezier(.4,0,.2,1)` | Something moving between two places on screen |
| `--motion-fast` | 120ms | Hover, focus, small popovers closing |
| `--motion-base` | 180ms | Buttons, rows, popovers opening |
| `--motion-slow` | 240ms | Drawers and sheets opening |
| `--motion-exit` | 160ms | Drawers, dialogs, and sheets closing |

Everything that closes uses `--motion-ease-out` and takes 120–160ms, so it
starts to leave the moment it is dismissed. Never play an entrance backwards as
an exit: its curve reverses too and the start feels stuck. The rail uses the
same curve and does not overshoot.

Use small transforms only: a 1px hover lift, 4–9px entry translation, or
approximately .985 press scale. No ambient loops, bouncing, overshoot, or
theatrical dashboard animation.

Respect prefers-reduced-motion. Remove transforms, shimmer, and nonessential
animation while preserving state, labels, and final geometry.

## Scoped exceptions and timing owners

The default above allows the specifically approved loading-wait loops in
[Paper Trail](../areas/startup.md#paper-trail), the bounded
[Otto attention sequence](../areas/floating-companion.md#attention-sequence),
the floating companion's [quiet life](../areas/floating-companion.md#quiet-life-and-moments),
the dated [winter snow](../areas/winter-season.md),
and the one-shot entrances described in the affected area guide. These do not
authorize ambient animation elsewhere. Use the owning surface's exact timing
when it specifies one; all reduced-motion requirements still apply.
