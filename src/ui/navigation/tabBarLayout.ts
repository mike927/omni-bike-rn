const BAR_HEIGHT = 59;
const BOTTOM_GAP = 7;

export function getMainTabBarHeight(fontScale: number): number {
  return BAR_HEIGHT + Math.ceil(12 * Math.max(0, fontScale - 1));
}

export function getMainTabBarBottom(safeAreaBottom: number): number {
  return safeAreaBottom + BOTTOM_GAP;
}
