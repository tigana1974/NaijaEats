/**
 * The plate photo, cut into layers. `box` is [left, top, width, height] on a
 * 1472 x 1800 stage, so every layer sits exactly where it was photographed.
 *
 * `moves` are the scroll poses: position 0 to 1 through the section, then how
 * far the layer has travelled (x and y in hundredths of the stage width),
 * its turn in degrees and its scale. No moves means it stays on the plate.
 */
export const STAGE = { width: 1472, height: 1800 };

export type Pose = [at: number, x: number, y: number, turn: number, scale: number];

export type Layer = {
  name: string;
  box: [number, number, number, number];
  moves?: Pose[];
  /** How strongly it follows the pointer and drifts on its own; 0 is still. */
  float: number;
};

const HOME = (at: number): Pose => [at, 0, 0, 0, 1];

/** Loose garnish: spreads wider while the plate is apart, then draws back in. */
const drift = (x: number, y: number, turn: number, scale = 1.1): Pose[] => [
  HOME(0),
  [0.3, x * 0.7, y * 0.7, turn * 0.5, scale],
  [0.6, x, y, turn, scale],
  [0.84, x * 0.5, y * 0.5, turn * 1.3, scale],
  [0.97, 0, 0, turn > 0 ? 360 : -360, 1],
];

// Back to front.
export const LAYERS: Layer[] = [
  { name: "plate", box: [41, 483, 1371, 1098], float: 0 },
  {
    name: "rice",
    box: [140, 538, 939, 723],
    float: 0.15,
    moves: [HOME(0.08), [0.28, 6, -7, 3, 1.14], [0.44, 6, -7, 3, 1.14], [0.56, 0, 0, 0, 1]],
  },
  {
    name: "lettuce",
    box: [736, 447, 309, 226],
    float: 0.35,
    moves: [HOME(0.06), [0.28, 14, -20, 24, 1.1], [0.66, 12, -17, 18, 1.1], [0.92, 0, 0, 0, 1]],
  },
  {
    name: "beef",
    box: [958, 639, 347, 481],
    float: 0.3,
    moves: [
      HOME(0.08),
      [0.28, 9, 4, 8, 0.96],
      [0.42, 9, 4, 8, 0.96],
      [0.56, 2, -12, -8, 1.2],
      [0.68, 2, -12, -8, 1.2],
      [0.82, 0, 0, 0, 1],
    ],
  },
  {
    name: "slaw",
    box: [744, 968, 571, 539],
    float: 0.3,
    moves: [
      HOME(0.08),
      [0.28, 9, 11, 10, 0.96],
      [0.64, 9, 9, 10, 0.96],
      [0.78, -11, -21, -8, 1.3],
      [0.87, -11, -21, -8, 1.3],
      [0.98, 0, 0, 0, 1],
    ],
  },
  {
    name: "chicken",
    box: [127, 880, 761, 546],
    float: 0.3,
    moves: [
      HOME(0.08),
      [0.28, -8, 13, -10, 0.96],
      [0.42, -8, 13, -10, 0.96],
      [0.54, 11, -15, 9, 1.22],
      [0.68, 11, -15, 9, 1.22],
      [0.8, 0, 0, 0, 1],
    ],
  },
  { name: "leaf", box: [57, 12, 296, 364], float: 0.8, moves: drift(-3, -4, -22) },
  { name: "tomato", box: [392, 114, 286, 299], float: 0.7, moves: drift(-5, -9, 40) },
  { name: "onion", box: [835, 142, 116, 164], float: 1, moves: drift(5, -7, 70) },
  { name: "ring", box: [695, 30, 107, 106], float: 1, moves: drift(2, -5, -80, 1.25) },
  { name: "carrot", box: [767, 247, 82, 77], float: 0.9, moves: drift(1, -13, 110, 1.2) },
  { name: "bite1", box: [991, 287, 216, 261], float: 0.6, moves: drift(8, -11, 30) },
  { name: "bite2", box: [1151, 518, 183, 178], float: 0.6, moves: drift(6, -14, -35) },
  { name: "pea1", box: [411, 35, 66, 60], float: 1, moves: drift(-3, -3, 90, 1.2) },
  { name: "pea2", box: [706, 357, 70, 71], float: 1.1, moves: drift(1, -11, -60, 1.3) },
  { name: "pea3", box: [234, 446, 62, 60], float: 1, moves: drift(-9, -7, 80, 1.2) },
  { name: "pea4", box: [405, 421, 42, 44], float: 1.2, moves: drift(-9, -9, 60, 1.4) },
  { name: "pea5", box: [1343, 698, 65, 62], float: 1, moves: drift(3, -9, -90, 1.2) },
  { name: "wedge", box: [1151, 1481, 226, 196], float: 0.7, moves: drift(5, 3, 25) },
  { name: "carrot2", box: [1038, 1689, 82, 79], float: 0.9, moves: drift(-6, 2, 80, 1.2) },
  { name: "ring2", box: [200, 1595, 145, 112], float: 0.8, moves: drift(-6, 4, -30) },
  { name: "pea6", box: [441, 1695, 69, 71], float: 1, moves: drift(5, 2, 60, 1.2) },
  { name: "pea7", box: [767, 1436, 63, 57], float: 0.5, moves: drift(-2, 9, 70, 1.2) },
];

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Pose at a scroll position, eased between the two nearest marks. */
export function poseAt(moves: Pose[], p: number): [number, number, number, number] {
  const last = moves[moves.length - 1];
  if (p <= moves[0][0]) return [moves[0][1], moves[0][2], moves[0][3], moves[0][4]];
  if (p >= last[0]) return [last[1], last[2], last[3], last[4]];
  const i = moves.findIndex((m) => m[0] > p);
  const from = moves[i - 1];
  const to = moves[i];
  const t = ease((p - from[0]) / (to[0] - from[0]));
  const mix = (k: 1 | 2 | 3 | 4) => from[k] + (to[k] - from[k]) * t;
  return [mix(1), mix(2), mix(3), mix(4)];
}
