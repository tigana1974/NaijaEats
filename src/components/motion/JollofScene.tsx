import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  AtaRodo,
  Dodo,
  Onion,
  OnionSlice,
  Plantain,
  riceGrainGeometry,
  seeded,
  Tomato,
  TomatoSlice,
} from "./jollof-ingredients";
import { createJollofTimeline, TIMELINE_LENGTH } from "./jollof-timeline";

type Vec = [number, number, number];
type Timeline = ReturnType<typeof createJollofTimeline>;

/** Height of the mound at a distance from the middle of the bowl. */
const mound = (r: number) => 0.62 + 0.5 * Math.cos((Math.min(r, 1.75) / 1.75) * (Math.PI / 2));

function Bowl() {
  const geometry = useMemo(() => {
    const profile: [number, number][] = [
      [0, -0.62],
      [0.72, -0.62],
      [0.78, -0.5],
      [1.2, -0.38],
      [1.72, 0.08],
      [2.02, 0.72],
      [2.08, 0.78],
      [2.0, 0.8],
      [1.9, 0.72],
      [1.6, 0.14],
      [1.1, -0.22],
      [0, -0.3],
    ];
    const g = new THREE.LatheGeometry(
      profile.map(([x, y]) => new THREE.Vector2(x, y)),
      72,
    );
    return g;
  }, []);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshPhysicalMaterial
        color="#1c5a49"
        roughness={0.32}
        clearcoat={0.7}
        clearcoatRoughness={0.25}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

const GRAINS = 2600;

function Rice({ timeline }: { timeline: Timeline }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const drawn = useRef(-1);
  const grains = useMemo(() => {
    const rand = seeded(41);
    return Array.from({ length: GRAINS }, () => {
      const r = Math.sqrt(rand()) * 1.78;
      const a = rand() * Math.PI * 2;
      const home: Vec = [Math.cos(a) * r, mound(r) - rand() * 0.16, Math.sin(a) * r];
      const lift = 1.1 + rand() * 1.9;
      const wide = 1 + rand() * 0.4;
      return {
        home,
        away: [home[0] * wide, home[1] + lift, home[2] * wide] as Vec,
        // Cooked rice settles on its side, pointing every which way.
        yaw: rand() * Math.PI * 2,
        tilt: (rand() - 0.5) * 0.9,
        roll: (rand() - 0.5) * 0.7,
        drift: (rand() - 0.5) * 5,
        shade: rand(),
      };
    });
  }, []);
  const geometry = useMemo(() => riceGrainGeometry(), []);
  const dummy = useMemo(() => {
    const o = new THREE.Object3D();
    o.rotation.order = "YXZ";
    return o;
  }, []);
  // Each grain is stewed red in the bowl and turns back to golden parboiled
  // rice as it lifts out.
  const colors = useMemo(() => {
    const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
    return grains.map((g) => ({
      cooked: mix("#a82a06", "#e0661a", g.shade),
      raw: mix("#c98a2a", "#f0cd80", g.shade),
    }));
  }, [grains]);
  const tint = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const mesh = ref.current!;
    const t = timeline.rice.value.spread;
    if (Math.abs(t - drawn.current) < 0.0005) return;
    drawn.current = t;
    grains.forEach((g, i) => {
      dummy.position.set(
        g.home[0] + (g.away[0] - g.home[0]) * t,
        g.home[1] + (g.away[1] - g.home[1]) * t,
        g.home[2] + (g.away[2] - g.home[2]) * t,
      );
      dummy.rotation.set(
        g.roll + t * g.drift,
        g.yaw + t * 1.5,
        Math.PI / 2 + g.tilt + t * g.drift * 0.6,
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.lerpColors(colors[i].cooked, colors[i].raw, t));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <>
      {/* The body of the mound, so gaps between grains read as more rice. */}
      <RiceBed timeline={timeline} />
      <instancedMesh
        ref={ref}
        args={[geometry, undefined, GRAINS]}
        castShadow
        frustumCulled={false}
      >
        <meshPhysicalMaterial roughness={0.38} clearcoat={0.25} clearcoatRoughness={0.4} />
      </instancedMesh>
    </>
  );
}

function RiceBed({ timeline }: { timeline: Timeline }) {
  const ref = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const points = Array.from({ length: 14 }, (_, i) => {
      const r = (i / 13) * 1.77;
      return new THREE.Vector2(r, mound(r) - 0.12);
    });
    return new THREE.LatheGeometry(points.reverse(), 48);
  }, []);
  useFrame(() => {
    // Sinks to a shallow pool of stew, narrowing with the wall of the bowl.
    const t = timeline.rice.value.spread;
    ref.current!.scale.set(1 - t * 0.24, 1 - t * 0.6, 1 - t * 0.24);
  });
  return (
    <mesh ref={ref} geometry={geometry} receiveShadow>
      <meshStandardMaterial color="#b63d0d" roughness={0.8} side={THREE.DoubleSide} />
    </mesh>
  );
}

/**
 * Moves its children from a resting spot on the rice to a spot in the air. The
 * whole scene turns as you scroll, so `pose` is measured from the camera: a
 * floating piece always shows its good side.
 */
function Piece({
  at,
  to,
  tilt = [0, 0, 0],
  pose,
  spread,
  turn,
  emerges = false,
  children,
}: {
  at: Vec;
  to: Vec;
  tilt?: Vec;
  pose: Vec;
  spread: () => number;
  turn: () => number;
  /** Starts hidden inside the rice and grows as it rises. */
  emerges?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = spread();
    const time = clock.elapsedTime + at[0] * 3;
    const g = ref.current!;
    const mix = (a: number, b: number) => a + (b - a) * t;
    g.position.set(
      mix(at[0], to[0]),
      mix(at[1], to[1]) + Math.sin(time * 0.9) * 0.06 * t,
      mix(at[2], to[2]),
    );
    if (emerges) {
      g.visible = t > 0.02;
      g.scale.setScalar(Math.min(1, 0.15 + t * 1.1));
    }
    g.rotation.set(
      mix(tilt[0], pose[0]) + Math.sin(time * 0.7) * 0.08 * t,
      mix(tilt[1], pose[1] - turn()) + Math.sin(time * 0.5) * 0.14 * t,
      mix(tilt[2], pose[2]),
      "YXZ",
    );
  });
  return <group ref={ref}>{children}</group>;
}

function Food({ timeline }: { timeline: Timeline }) {
  const group = useRef<THREE.Group>(null);
  const bowl = useRef<THREE.Group>(null);
  useFrame(() => {
    const { y, turn } = timeline.bowl.value;
    group.current!.rotation.y = turn;
    bowl.current!.position.y = y;
  });
  const pepper = () => timeline.pepper.value.spread;
  const plantain = () => timeline.plantain.value.spread;
  const turn = () => timeline.bowl.value.turn;
  // The bowl has turned about a quarter by the time these float, so the side
  // nearest the camera is -x here and the right of the screen is +z.
  return (
    <group ref={group}>
      <group ref={bowl}>
        <Bowl />
        <Rice timeline={timeline} />
      </group>
      <Piece
        at={[0.55, 1.12, 0.62]}
        to={[-1.7, 2.6, 1.55]}
        tilt={[0.5, 0, -0.5]}
        pose={[0.55, 0.2, -0.3]}
        spread={pepper}
        turn={turn}
      >
        <AtaRodo color="#c81a0c" shoulder="#d24a18" />
      </Piece>
      <Piece
        at={[-0.15, 1.2, 0.95]}
        to={[-2.1, 1.65, 0.75]}
        tilt={[0.7, 1, 0.3]}
        pose={[0.35, -0.4, 0.35]}
        spread={pepper}
        turn={turn}
      >
        <AtaRodo color="#e87f06" shoulder="#c39a1e" />
      </Piece>
      <Piece
        at={[-0.75, 1.03, -0.5]}
        to={[-2.2, 1.5, -0.85]}
        tilt={[0.15, 0, 0.2]}
        pose={[1.15, 0.3, 0.1]}
        spread={pepper}
        turn={turn}
      >
        <TomatoSlice />
      </Piece>
      <Piece
        at={[0.35, 1.2, -0.65]}
        to={[-1.6, 1.45, 1.85]}
        tilt={[0.2, 0, 0.1]}
        pose={[1.05, -0.35, 0]}
        spread={pepper}
        turn={turn}
      >
        <OnionSlice size={0.33} />
      </Piece>
      <Piece
        at={[-0.2, 1.21, -0.15]}
        to={[-1.4, 1.6, -1.95]}
        tilt={[0.1, 0, 0.2]}
        pose={[0.9, 0.5, 0]}
        spread={pepper}
        turn={turn}
      >
        <OnionSlice size={0.22} />
      </Piece>
      <Piece
        emerges
        at={[-0.5, 0.6, -0.3]}
        to={[-1.7, 2.6, -1.4]}
        pose={[0.5, 0.3, 0.2]}
        spread={pepper}
        turn={turn}
      >
        <Tomato />
      </Piece>
      <Piece
        emerges
        at={[-0.2, 0.6, 0]}
        to={[-1.6, 2.95, 0.1]}
        pose={[0.15, 0, -0.22]}
        spread={pepper}
        turn={turn}
      >
        <Onion />
      </Piece>
      <Piece
        emerges
        at={[-0.3, 0.5, -0.2]}
        to={[-1.9, 2.15, -0.75]}
        pose={[0.2, 0.15, 1.25]}
        spread={plantain}
        turn={turn}
      >
        <Plantain />
      </Piece>
      {(
        [
          [
            [-1.1, 0.93, 0.55],
            [-2.4, 0.95, 0.35],
          ],
          [
            [-0.85, 0.99, 0.9],
            [-1.85, 1.05, 1.2],
          ],
          [
            [1.2, 0.88, -0.25],
            [-0.6, 1.1, -2.2],
          ],
          [
            [1.12, 0.93, 0.15],
            [-1.8, 0.8, -1.65],
          ],
        ] as [Vec, Vec][]
      ).map(([at, to], i) => (
        <Piece
          key={i}
          at={at}
          to={to}
          tilt={[0.35, i, -0.3 + i * 0.15]}
          pose={[0.95 + (i % 2) * 0.2, 0.4 - i * 0.3, 0.2 - i * 0.12]}
          spread={plantain}
          turn={turn}
        >
          <Dodo seed={i} />
        </Piece>
      ))}
    </group>
  );
}

/** Soft studio reflections, generated on the device, so skins look wet and round. */
function Reflections() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl);
    const target = generator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.4;
    return () => {
      scene.environment = null;
      target.dispose();
      generator.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** Matches the lg: breakpoint the copy beside the canvas switches at. */
const isWide = () => window.matchMedia("(min-width: 1024px)").matches;

/** Soft contact shadow, cheaper than a real one across the whole floor. */
function FloorShadow() {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const fill = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    fill.addColorStop(0, "rgba(60,30,10,.42)");
    fill.addColorStop(0.5, "rgba(60,30,10,.16)");
    fill.addColorStop(1, "rgba(60,30,10,0)");
    g.fillStyle = fill;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.7, 0]}>
      <planeGeometry args={[7.5, 7.5]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

function Director({ timeline, progress }: { timeline: Timeline; progress: RefObject<number> }) {
  const { size } = useThree();
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const eased = useRef(progress.current);
  // The canvas fills the whole section; slide the view so the bowl clears the
  // copy: to the right on wide screens, upwards on phones.
  useLayoutEffect(() => {
    const { width, height } = size;
    if (isWide()) camera.setViewOffset(width, height, -width * 0.19, 0, width, height);
    else camera.setViewOffset(width, height, 0, height * 0.13, width, height);
    return () => camera.clearViewOffset();
  }, [camera, size]);
  useFrame((_, delta) => {
    eased.current += (progress.current - eased.current) * Math.min(1, delta * 7);
    timeline.sequence.position = eased.current * TIMELINE_LENGTH;
    const { x, y, z, lookY } = timeline.camera.value;
    // Step back on narrow screens so nothing leaves the frame.
    const aspect = size.width / size.height;
    const back = isWide() ? Math.max(1, 1.62 / aspect) : Math.max(1.15, 0.98 / aspect);
    camera.position.set(x * back, y * back, z * back);
    camera.lookAt(0, lookY, 0);
  }, -1);
  return null;
}

export default function JollofScene({
  progress,
  active,
}: {
  progress: RefObject<number>;
  active: boolean;
}) {
  const timeline = useMemo(() => createJollofTimeline(), []);
  useEffect(() => {
    void timeline.ready;
  }, [timeline]);
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, 1.75]}
      shadows
      camera={{ fov: 36, position: [0, 4.4, 7.6] }}
      gl={{ antialias: true, alpha: true }}
    >
      <Reflections />
      <hemisphereLight args={["#fff6e4", "#dcc9a4", 0.75]} />
      <directionalLight
        position={[4, 8, 4]}
        intensity={2.3}
        color="#fff1d6"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-bias={-0.0006}
      />
      <directionalLight position={[-5, 3, -4]} intensity={0.8} color="#ffc48a" />
      <Director timeline={timeline} progress={progress} />
      <Food timeline={timeline} />
      <FloorShadow />
    </Canvas>
  );
}
