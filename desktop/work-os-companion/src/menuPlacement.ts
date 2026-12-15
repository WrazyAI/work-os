export interface MenuPlacementInput {
  trigger: { top: number; bottom: number; left: number; right: number };
  menu: { width: number; height: number };
  viewport: { width: number; height: number };
  /** The edge the menu lines up with. A trigger at the leading edge of a panel
   *  asks for "left" so its menu opens into the panel instead of out of it. */
  prefer?: "right" | "left";
  gap?: number;
  margin?: number;
}

export interface MenuPlacement {
  placement: "down" | "up";
  align: "right" | "left";
  top: number;
  left: number;
}

/**
 * Computes where an anchored menu should render so it never clips the
 * viewport. Prefers opening below the trigger aligned to its `prefer` edge;
 * flips above when there is not enough room and clamps horizontally.
 */
export function computeMenuPlacement({ trigger, menu, viewport, prefer = "right", gap = 6, margin = 8 }: MenuPlacementInput): MenuPlacement {
  const spaceBelow = viewport.height - margin - trigger.bottom;
  const spaceAbove = trigger.top - margin;
  const placement: MenuPlacement["placement"] = menu.height <= spaceBelow
    ? "down"
    : menu.height <= spaceAbove || spaceAbove > spaceBelow
      ? "up"
      : "down";
  const preferredTop = placement === "down" ? trigger.bottom + gap : trigger.top - gap - menu.height;
  const top = Math.min(Math.max(margin, preferredTop), Math.max(margin, viewport.height - margin - menu.height));
  const fitsRight = trigger.right - menu.width >= margin;
  const fitsLeft = viewport.width - trigger.left > menu.width + margin;
  const align: MenuPlacement["align"] = prefer === "left"
    ? fitsLeft || !fitsRight ? "left" : "right"
    : fitsRight || !fitsLeft ? "right" : "left";
  const unclampedLeft = align === "right" ? trigger.right - menu.width : trigger.left;
  const left = Math.min(Math.max(margin, unclampedLeft), Math.max(margin, viewport.width - margin - menu.width));
  return { placement, align, top, left };
}
