/** Android's minimum touch target is 48dp. */
export const MIN_TARGET = 48;
/** The most the UI promises to cope with: system font scale up to 200%. */
export const MAX_FONT_SCALE = 2;

/** Extra hit area to reach 48dp around a smaller visual of the given size. */
export function hitSlopFor(width: number, height: number) {
  const x = Math.max(0, Math.ceil((MIN_TARGET - width) / 2));
  const y = Math.max(0, Math.ceil((MIN_TARGET - height) / 2));
  return { top: y, bottom: y, left: x, right: x };
}

/** "Delete, button" style labels: a control with only an icon must pass one of these. */
export const iconLabel = (action: string, subject?: string) => (subject ? `${action} ${subject}` : action);
