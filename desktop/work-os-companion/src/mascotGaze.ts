export interface MascotGaze { x: number; y: number; lean: number }

const REST: MascotGaze = { x: 0, y: 0, lean: 0 };
/** Distance at which his eyes reach as far as they go. */
const REACH_PX = 160;
const round = (value: number) => Math.round(value * 100) / 100 || 0;

/** Where Otto looks, in his own drawing units. Callers pass pointer positions
 * from their own window only; he never reads the pointer elsewhere. */
export function mascotGaze(point: { x: number; y: number }, box: { left: number; top: number; width: number; height: number }): MascotGaze {
  if (box.width <= 0 || box.height <= 0) return REST;
  const dx = point.x - (box.left + box.width / 2);
  const dy = point.y - (box.top + box.height * 0.38);
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return REST;
  const pull = Math.min(1, distance / REACH_PX);
  return { x: round((dx / distance) * 6 * pull), y: round((dy / distance) * 5 * pull), lean: round((dx / distance) * 3.5 * pull) };
}
