import type { Region } from './loose';

const FURN = 'stage2-corridor-furniture';
const BOARDS = 'stage2-teacher-and-boards';
const ARCH = 'ArchDetailsInstanced';

const plate = (x: number, z: 1 | -1): Region => ({ x: [x - 0.55, x + 0.55], y: [2.15, 2.75], z: z > 0 ? [1.4, 1.56] : [-1.56, -1.4], mats: ['plates'] });
const cctv = (x: number): Region => ({ x: [x - 0.3, x + 0.3], y: [3, 3.4], z: [0.9, 1.4], inst: FURN });
const exit = (x: number): Region => ({ x: [x - 0.32, x + 0.32], y: [2.6, 3.3], z: [-1.6, -1.1], mats: ['exitSign', 'rail', 'white'] });

/** The corridor's furniture, by place. */
export const REGIONS = {
  benchW: { x: [-18.1, -15.5], y: [0, 0.95], z: [0.9, 1.5], mats: ['benchWood', 'metal'] },
  benchE: { x: [15.9, 18.5], y: [0, 0.95], z: [0.9, 1.5], mats: ['benchWood', 'metal'] },
  boardW: { x: [-18.35, -15.25], y: [1, 2.4], z: [1.38, 1.5], mats: ['noticeBoard', 'rail'] },
  boardE: { x: [15.65, 18.75], y: [1, 2.4], z: [1.38, 1.5], mats: ['noticeBoard', 'rail'] },
  certsW: { x: [-29.27, -26.45], y: [1, 2.35], z: [1.38, 1.5], mats: ['certs', 'rail'] },
  certsE: { x: [24.75, 26.95], y: [1, 2.35], z: [1.38, 1.5], mats: ['certs', 'rail'] },
  evacM: { x: [8.45, 9.95], y: [1.1, 2.2], z: [1.38, 1.5], mats: ['evacPlan', 'rail'] },
  evacE: { x: [29.25, 30.75], y: [1.1, 2.2], z: [1.38, 1.5], mats: ['evacPlan', 'rail'] },
  exitW: exit(-28.2),
  exitM: exit(3.8),
  exitE: exit(28.2),
  coolerW: { x: [-9.95, -9.25], y: [0, 1.7], z: [0.9, 1.6], inst: 'coolers' },
  coolerE: { x: [10.25, 10.95], y: [0, 1.7], z: [0.9, 1.6], inst: 'coolers' },
  binW: { x: [-11.05, -10.05], y: [0, 1], z: [0.9, 1.6], inst: FURN },
  binE: { x: [11.05, 12.05], y: [0, 1], z: [0.9, 1.6], inst: FURN },
  fireW: { x: [-26.35, -25.7], y: [0.5, 2], z: [1, 1.6], inst: FURN },
  fireM: { x: [7.8, 8.5], y: [0.5, 2], z: [1, 1.6], inst: FURN },
  lockersW: { x: [-25.65, -23.1], y: [0, 2], z: [0.9, 1.6], inst: FURN },
  lockersE: { x: [19.5, 22.1], y: [0, 2], z: [0.9, 1.6], inst: FURN },
  cctvA: cctv(11),
  cctvB: cctv(-11),
  cctvC: cctv(24),
  clockW: { x: [-15.75, -15.45], y: [2.4, 2.9], z: [-1.6, -1.35], inst: BOARDS },
  clockE: { x: [15.45, 15.75], y: [2.4, 2.9], z: [-1.6, -1.35], inst: BOARDS },
  artW: { x: [-17.1, -15.3], y: [1, 2.2], z: [-1.55, -1.4], inst: ARCH },
  artE: { x: [15.3, 17.1], y: [1, 2.2], z: [-1.55, -1.4], inst: ARCH },
  lampPanel: { x: [5.5, 6.5], y: [3.1, 3.4], z: [-0.4, 0.4], inst: ARCH },
  radiator: { x: [32.4, 32.8], y: [0, 0.8], z: [-1, 1], inst: ARCH },
  plate202: plate(-21.78, 1),
  plate203: plate(-11.65, 1),
  plate209: plate(17.95, -1),
  plate204: plate(7.1, 1),
  plate205: plate(13.85, 1),
  frame205: { x: [13.1, 14.6], y: [0, 2.25], z: [1.42, 1.72], mats: ['white', 'plates'] },
  // ---- sports hall, a floor below
  hoopBoard: { x: [57.5, 59.5], y: [-0.8, 0.45], z: [-2.7, -2.4], mats: ['white', 'hoopBoard', 'rail'] },
  // ---- library
  chair1: { x: [-54.20, -53.60], y: [0, 1.2], z: [-19.1, -18.2], inst: 'furn-leftwing-f2' },
  chair2: { x: [-53.50, -52.90], y: [0, 1.2], z: [-19.1, -18.2], inst: 'furn-leftwing-f2' },
  chair3: { x: [-52.80, -52.20], y: [0, 1.2], z: [-19.1, -18.2], inst: 'furn-leftwing-f2' },
  chair4: { x: [-51.32, -50.72], y: [0, 1.2], z: [-19.1, -18.2], inst: 'furn-leftwing-f2' },
  chair5: { x: [-50.58, -49.98], y: [0, 1.2], z: [-19.1, -18.2], inst: 'furn-leftwing-f2' },
  // ---- hall
  hallSeat: { x: [-56.38, -55.76], y: [0, 1.4], z: [-1.1, -0.3], inst: 'stage3_assembly_hall' },
  hallSeatBack: { x: [-56.38, -55.76], y: [0.4, 1.9], z: [-10.3, -9.45], inst: 'stage3_assembly_hall' },
  bookRow: { x: [-56.8, -56.4], y: [1.15, 1.56], z: [-20, -13.7], inst: 'stage3_library' },
  bookGap: { x: [-56.8, -56.4], y: [0.8, 1.15], z: [-16.9, -16.35], inst: 'stage3_library' },
} satisfies Record<string, Region>;

export type Piece = keyof typeof REGIONS;
