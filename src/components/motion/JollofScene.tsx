import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { createJollofTimeline, TIMELINE_LENGTH } from "./jollof-timeline";

type Vec = [number, number, number];
type Timeline = ReturnType<typeof createJollofTimeline>;

/** Small seeded generator, so the bowl is plated the same way every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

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
        spin: [rand() * 6, rand() * 6, rand() * 6] as Vec,
        shade: rand(),
      };
    });
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    const mesh = ref.current!;
    const deep = new THREE.Color("#d2470f");
    const bright = new THREE.Color("#f59331");
    const c = new THREE.Color();
    grains.forEach((g, i) => mesh.setColorAt(i, c.lerpColors(deep, bright, g.shade)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [grains]);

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
      dummy.rotation.set(g.spin[0] + t * 2, g.spin[1], g.spin[2] + t);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      {/* The body of the mound, so gaps between grains read as more rice. */}
      <RiceBed timeline={timeline} />
      <instancedMesh
        ref={ref}
        args={[undefined, undefined, GRAINS]}
        castShadow
        frustumCulled={false}
      >
        <capsuleGeometry args={[0.025, 0.125, 3, 6]} />
        <meshStandardMaterial roughness={0.55} />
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

/** Moves its children from a resting spot on the rice to a spot in the air. */
function Piece({
  at,
  to,
  tilt = [0, 0, 0],
  spread,
  children,
}: {
  at: Vec;
  to: Vec;
  tilt?: Vec;
  spread: () => number;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = spread();
    const bob = Math.sin(clock.elapsedTime * 0.9 + at[0] * 3) * 0.06 * t;
    const g = ref.current!;
    g.position.set(
      at[0] + (to[0] - at[0]) * t,
      at[1] + (to[1] - at[1]) * t + bob,
      at[2] + (to[2] - at[2]) * t,
    );
    g.rotation.set(tilt[0] + t * 0.9, tilt[1] + t * 1.6, tilt[2]);
  });
  return <group ref={ref}>{children}</group>;
}

/** Ata rodo: a squat, lobed scotch bonnet. */
function ScotchBonnet({ color }: { color: string }) {
  const geometry = useMemo(() => {
    const g = new THREE.SphereGeometry(0.34, 40, 28);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const a = Math.atan2(v.z, v.x);
      const side = Math.sqrt(Math.max(0, 1 - (v.y / 0.34) ** 2));
      const lobe = 1 + 0.075 * Math.cos(a * 5) * side;
      p.setXYZ(i, v.x * lobe, v.y * 0.78 - (1 - side) * 0.06 * Math.sign(v.y), v.z * lobe);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={geometry} castShadow>
        <meshPhysicalMaterial color={color} roughness={0.22} clearcoat={0.9} />
      </mesh>
      <mesh position={[0, 0.3, 0]} rotation={[0, 0, 0.25]} castShadow>
        <cylinderGeometry args={[0.025, 0.045, 0.2, 10]} />
        <meshStandardMaterial color="#5c8a2c" roughness={0.6} />
      </mesh>
    </group>
  );
}

function Tomato() {
  return (
    <group>
      <mesh castShadow scale={[1, 0.86, 1]}>
        <sphereGeometry args={[0.4, 40, 28]} />
        <meshPhysicalMaterial color="#dc2f1e" roughness={0.2} clearcoat={0.8} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => (
        <mesh
          key={i}
          rotation={[0, (i / 5) * Math.PI * 2, 0.32]}
          position={[
            Math.cos((-i / 5) * Math.PI * 2) * 0.1,
            0.345,
            Math.sin((-i / 5) * Math.PI * 2) * 0.1,
          ]}
          scale={[1, 0.16, 0.36]}
        >
          <sphereGeometry args={[0.13, 14, 10]} />
          <meshStandardMaterial color="#4f7f28" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/** Dodo: fried plantain, cut on the slant with a caramelised edge. */
function Plantain() {
  return (
    <group scale={[1.3, 1, 0.85]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.27, 0.27, 0.11, 36]} />
        <meshStandardMaterial color="#8f4a14" roughness={0.55} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.235, 0.235, 0.122, 36]} />
        <meshStandardMaterial color="#eda526" roughness={0.45} />
      </mesh>
    </group>
  );
}

function OnionRing({ size }: { size: number }) {
  return (
    <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[size, 0.035, 12, 44]} />
      <meshPhysicalMaterial color="#b0527f" roughness={0.3} clearcoat={0.5} />
    </mesh>
  );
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
  return (
    <group ref={group}>
      <group ref={bowl}>
        <Bowl />
        <Rice timeline={timeline} />
      </group>
      <Piece at={[0.55, 1.12, 0.62]} to={[1.9, 2.9, 0.9]} tilt={[0.5, 0, -0.5]} spread={pepper}>
        <ScotchBonnet color="#e0341c" />
      </Piece>
      <Piece at={[-0.15, 1.2, 0.95]} to={[-0.6, 3, 1.3]} tilt={[0.7, 1, 0.3]} spread={pepper}>
        <ScotchBonnet color="#ef8a12" />
      </Piece>
      <Piece at={[-0.75, 1.02, -0.5]} to={[-1.9, 2.7, -0.4]} tilt={[-0.2, 0, 0.3]} spread={pepper}>
        <Tomato />
      </Piece>
      <Piece at={[0.35, 1.2, -0.65]} to={[1.2, 3.2, -1]} tilt={[0.2, 0, 0.1]} spread={pepper}>
        <OnionRing size={0.3} />
      </Piece>
      <Piece at={[0.4, 1.23, -0.6]} to={[0.35, 3.45, -0.5]} tilt={[0.1, 0, 0.2]} spread={pepper}>
        <OnionRing size={0.2} />
      </Piece>
      {(
        [
          [
            [-1.1, 0.93, 0.55],
            [-2.05, 1.4, 1.4],
          ],
          [
            [-0.85, 0.99, 0.9],
            [-1.6, 2.2, 2],
          ],
          [
            [1.2, 0.88, -0.25],
            [2.8, 1.8, -0.3],
          ],
          [
            [1.12, 0.93, 0.15],
            [2.5, 1.1, 1.3],
          ],
        ] as [Vec, Vec][]
      ).map(([at, to], i) => (
        <Piece key={i} at={at} to={to} tilt={[0.35, i, -0.3 + i * 0.15]} spread={plantain}>
          <Plantain />
        </Piece>
      ))}
    </group>
  );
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
      <hemisphereLight args={["#fff6e4", "#dcc9a4", 1.7]} />
      <directionalLight
        position={[4, 8, 4]}
        intensity={2.8}
        color="#fff1d6"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-bias={-0.0006}
      />
      <directionalLight position={[-5, 3, -4]} intensity={1.1} color="#ffc48a" />
      <Director timeline={timeline} progress={progress} />
      <Food timeline={timeline} />
      <FloorShadow />
    </Canvas>
  );
}
