const MARGIN = 8;

/** Подгоняет позицию меню, чтобы не выходило за границы экрана */
export function clampMenuPosition(
  x: number,
  y: number,
  menuWidth: number,
  menuHeight: number,
): { x: number; y: number } {
  const maxX = window.innerWidth - menuWidth - MARGIN;
  const maxY = window.innerHeight - menuHeight - MARGIN;

  let left = x;
  let top = y;

  // Если не помещается справа — открываем влево от курсора
  if (left + menuWidth > window.innerWidth - MARGIN) {
    left = x - menuWidth;
  }

  // Если не помещается снизу — открываем вверх от курсора
  if (top + menuHeight > window.innerHeight - MARGIN) {
    top = y - menuHeight;
  }

  left = Math.max(MARGIN, Math.min(left, maxX));
  top = Math.max(MARGIN, Math.min(top, maxY));

  return { x: left, y: top };
}
