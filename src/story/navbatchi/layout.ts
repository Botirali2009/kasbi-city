/** Corridor loop geometry constants (metres). See NavbatchiGame for the teleport maths. */
export const W = 3.2; // corridor and passage width
export const H = 3.1; // ceiling height
export const LC = 32; // corridor length (x from 0 to LC)
export const HP = 10; // z offset between consecutive modules
export const MODULE_DX = LC + W;
export const MODULE_DZ = HP;
export const DOOR_X = [5.6, 11.0, 16.4, 21.8, 27.2];
export const LIGHT_X = [3.2, 9.6, 16.0, 22.4, 28.8];
export const WINDOW_X = [7.0, 12.4, 17.8, 23.2];
