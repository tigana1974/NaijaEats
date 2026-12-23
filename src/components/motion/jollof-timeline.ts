import { getProject, types } from "@theatre/core";

/**
 * Theatre.js timeline for the jollof scene. Position runs 0 to 10 and is driven
 * by scroll, never by the clock: 0 is a full bowl, 5 is everything pulled
 * apart, 10 is the bowl put back together and closer to the camera.
 */
export const TIMELINE_LENGTH = 10;

type Keys = [position: number, value: number][];

const TRACKS: Record<string, Record<string, Keys>> = {
  Camera: {
    x: [
      [0, 0],
      [5, 0.6],
      [10, 0],
    ],
    y: [
      [0, 4.4],
      [2.5, 3],
      [5, 2.1],
      [10, 5.4],
    ],
    z: [
      [0, 7.6],
      [5, 10],
      [10, 5.2],
    ],
    lookY: [
      [0, 0.2],
      [5, 1.35],
      [10, 0.25],
    ],
  },
  Bowl: {
    y: [
      [0, 0],
      [5, -0.95],
      [10, 0],
    ],
    turn: [
      [0, 0],
      [10, 2.4],
    ],
  },
  Rice: {
    spread: [
      [0, 0],
      [1, 0],
      [3.4, 1],
      [6.8, 1],
      [9, 0],
      [10, 0],
    ],
  },
  Pepper: {
    spread: [
      [0, 0],
      [2.4, 0],
      [4.6, 1],
      [7, 1],
      [9, 0],
      [10, 0],
    ],
  },
  Plantain: {
    spread: [
      [0, 0],
      [4.8, 0],
      [6.6, 1],
      [8.4, 1],
      [9.7, 0],
      [10, 0],
    ],
  },
};

function buildState() {
  const tracksByObject: Record<string, unknown> = {};
  for (const [object, props] of Object.entries(TRACKS)) {
    const trackData: Record<string, unknown> = {};
    const trackIdByPropPath: Record<string, string> = {};
    for (const [prop, keys] of Object.entries(props)) {
      const id = `${object}-${prop}`;
      trackIdByPropPath[JSON.stringify([prop])] = id;
      trackData[id] = {
        type: "BasicKeyframedTrack",
        __debugName: `${object}:${prop}`,
        keyframes: keys.map(([position, value], i) => ({
          id: `${id}-${i}`,
          position,
          value,
          type: "bezier",
          connectedRight: true,
          // Ease in and out of every key.
          handles: [0.5, 1, 0.5, 0],
        })),
      };
    }
    tracksByObject[object] = { trackData, trackIdByPropPath };
  }
  return {
    sheetsById: {
      Story: {
        staticOverrides: { byObject: {} },
        sequence: {
          type: "PositionalSequence",
          length: TIMELINE_LENGTH,
          subUnitsPerUnit: 30,
          tracksByObject,
        },
      },
    },
    definitionVersion: "0.4.0",
    revisionHistory: ["naijaeats-1"],
  };
}

const n = (value: number) => types.number(value);

export function createJollofTimeline() {
  const project = getProject("NaijaEats jollof", { state: buildState() });
  const sheet = project.sheet("Story");
  return {
    ready: project.ready,
    sequence: sheet.sequence,
    camera: sheet.object("Camera", { x: n(0), y: n(4.4), z: n(7.6), lookY: n(0.2) }),
    bowl: sheet.object("Bowl", { y: n(0), turn: n(0) }),
    rice: sheet.object("Rice", { spread: n(0) }),
    pepper: sheet.object("Pepper", { spread: n(0) }),
    plantain: sheet.object("Plantain", { spread: n(0) }),
  };
}
