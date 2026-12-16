// Keep the same memory budget through rotation and Safari toolbar changes.
export const touchDevice = matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) <= 1024);
