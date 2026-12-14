// Constantes da câmera: com FOV 18° a 24 unidades, 1 px do palco = U unidades do mundo.
export const W = 1920,
  H = 1080,
  FOV = 18,
  DIST = 24
export const WORLD_H = 2 * DIST * Math.tan(((FOV / 2) * Math.PI) / 180)
export const U = WORLD_H / H
