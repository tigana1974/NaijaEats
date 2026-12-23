/* A hand-written Lottie file: a green plate springs in, its tick draws itself,
   and twelve sparks fire outwards. 60 fps, 90 frames, 240 x 240. */
const out = { x: [0.2], y: [1] };
const into = { x: [0.3], y: [0] };
const out3 = { x: [0.2, 0.2, 0.2], y: [1, 1, 1] };
const into3 = { x: [0.3, 0.3, 0.3], y: [0, 0, 0] };
const still = (k: number | number[]) => ({ a: 0, k });
const move = (from: number, to: number, start: number, end: number) => ({
  a: 1,
  k: [
    { t: start, s: [from], i: out, o: into },
    { t: end, s: [to] },
  ],
});
const identity = {
  ty: "tr",
  p: still([0, 0]),
  a: still([0, 0]),
  s: still([100, 100]),
  r: still(0),
  o: still(100),
};
const layer = (ind: number, nm: string, shapes: unknown[], ks: object = {}) => ({
  ddd: 0,
  ty: 4,
  ind,
  nm,
  sr: 1,
  ip: 0,
  op: 90,
  st: 0,
  bm: 0,
  ao: 0,
  ks: {
    o: still(100),
    r: still(0),
    p: still([120, 120, 0]),
    a: still([0, 0, 0]),
    s: still([100, 100, 100]),
    ...ks,
  },
  shapes,
});

const COLORS = [
  [1, 0.302, 0.302, 1],
  [0.98, 0.8, 0.082, 1],
  [0.518, 0.8, 0.086, 1],
];

const spark = (i: number) => {
  const reach = i % 2 ? 104 : 90;
  return layer(
    i + 3,
    `spark ${i}`,
    [
      {
        ty: "gr",
        it: [
          {
            ty: "sh",
            ks: {
              a: 0,
              k: {
                c: false,
                i: [
                  [0, 0],
                  [0, 0],
                ],
                o: [
                  [0, 0],
                  [0, 0],
                ],
                v: [
                  [0, -66],
                  [0, -reach],
                ],
              },
            },
          },
          { ty: "tm", s: move(0, 100, 20, 48), e: move(0, 100, 14, 38), o: still(0), m: 1 },
          { ty: "st", c: still(COLORS[i % 3]), o: still(100), w: still(7), lc: 2, lj: 2 },
          identity,
        ],
      },
    ],
    { r: still(i * 30) },
  );
};

export const celebrationAnimation = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 90,
  w: 240,
  h: 240,
  nm: "order-paid",
  ddd: 0,
  assets: [],
  layers: [
    layer(1, "tick", [
      {
        ty: "gr",
        it: [
          {
            ty: "sh",
            ks: {
              a: 0,
              k: {
                c: false,
                i: [
                  [0, 0],
                  [0, 0],
                  [0, 0],
                ],
                o: [
                  [0, 0],
                  [0, 0],
                  [0, 0],
                ],
                v: [
                  [-22, 2],
                  [-6, 18],
                  [24, -16],
                ],
              },
            },
          },
          { ty: "tm", s: still(0), e: move(0, 100, 16, 36), o: still(0), m: 1 },
          { ty: "st", c: still([1, 1, 1, 1]), o: still(100), w: still(11), lc: 2, lj: 2 },
          identity,
        ],
      },
    ]),
    layer(
      2,
      "plate",
      [
        {
          ty: "gr",
          it: [
            { ty: "el", p: still([0, 0]), s: still([108, 108]) },
            { ty: "fl", c: still([0.09, 0.247, 0.208, 1]), o: still(100), r: 1 },
            identity,
          ],
        },
      ],
      {
        s: {
          a: 1,
          k: [
            { t: 0, s: [60, 60, 100], i: out3, o: into3 },
            { t: 14, s: [108, 108, 100], i: out3, o: into3 },
            { t: 26, s: [100, 100, 100] },
          ],
        },
        o: move(0, 100, 0, 8),
      },
    ),
    ...Array.from({ length: 12 }, (_, i) => spark(i)),
  ],
};
