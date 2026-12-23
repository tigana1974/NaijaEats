import { useMemo } from "react";
import * as THREE from "three";

/**
 * The ingredients in the jollof scene, modelled and painted in code so nothing
 * extra has to download. Sizes are in scene units; the bowl is about 4 wide.
 */

/** Small seeded generator, so everything looks the same on every visit. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/* ── Building blocks ─────────────────────────────────────────────────────── */

function paint(size: number, draw: (g: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Bends a sphere into a vegetable. `shape` gets the angle around the stem and
 * the position from the bottom (-1) to the top (1).
 */
function sculpt(
  segments: [around: number, along: number],
  shape: (angle: number, s: number) => [x: number, y: number, z: number],
) {
  const g = new THREE.SphereGeometry(1, ...segments);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = shape(uv.getX(i) * Math.PI * 2, uv.getY(i) * 2 - 1);
    // Mirrored to match the sphere's winding, so the outside faces out.
    p.setXYZ(i, -x, y, z);
  }
  g.computeVertexNormals();
  // The first and last columns are the same edge; share normals to hide the join.
  const n = g.attributes.normal;
  const row = segments[0] + 1;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i += row) {
    const j = i + segments[0];
    v.set(n.getX(i) + n.getX(j), n.getY(i) + n.getY(j), n.getZ(i) + n.getZ(j)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    n.setXYZ(j, v.x, v.y, v.z);
  }
  return g;
}

/** A round slice with softened edges, painted from above. */
function slice(radius: number, thickness: number, soften: number) {
  const h = thickness / 2;
  const points: THREE.Vector2[] = [new THREE.Vector2(0, -h)];
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    points.push(
      new THREE.Vector2(radius - soften + Math.sin(a) * soften, -h + soften - Math.cos(a) * soften),
    );
  }
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    points.push(
      new THREE.Vector2(radius - soften + Math.cos(a) * soften, h - soften + Math.sin(a) * soften),
    );
  }
  points.push(new THREE.Vector2(0, h));
  const g = new THREE.LatheGeometry(points, 48);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++)
    uv.setXY(i, 0.5 + p.getX(i) / radius / 2.04, 0.5 + p.getZ(i) / radius / 2.04);
  return g;
}

/** A pointed leaf that starts at the centre and curls as it goes out. */
function sepal(length: number, width: number, curl: number) {
  const g = new THREE.PlaneGeometry(1, 1, 4, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const across = p.getX(i) * 2;
    const along = p.getY(i) + 0.5;
    const half = (width / 2) * Math.sin(Math.PI * Math.min(1, along * 0.8 + 0.2)) ** 0.8;
    p.setXYZ(
      i,
      along * length,
      curl * along * along * length + Math.abs(across) * width * 0.12,
      across * half,
    );
  }
  g.computeVertexNormals();
  return g;
}

function stalk(height: number, lean: number, base: number) {
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0, height * 0.6, 0),
    new THREE.Vector3(lean, height, 0),
  );
  return new THREE.TubeGeometry(curve, 10, base, 8, false);
}

const GREEN = "#4c7a26";

function Calyx({
  count,
  length,
  width,
  curl,
}: {
  count: number;
  length: number;
  width: number;
  curl: number;
}) {
  const geometry = useMemo(() => sepal(length, width, curl), [length, width, curl]);
  return Array.from({ length: count }, (_, i) => (
    <mesh
      key={i}
      geometry={geometry}
      rotation={[0, (i / count) * Math.PI * 2 + (i % 2) * 0.16, 0]}
      castShadow
    >
      <meshStandardMaterial color={GREEN} roughness={0.7} side={THREE.DoubleSide} />
    </mesh>
  ));
}

/* ── Long-grain parboiled rice ───────────────────────────────────────────── */

/** Slender, tapered at both ends and very slightly curved. */
export function riceGrainGeometry() {
  return sculpt([7, 10], (a, s) => {
    const r = 0.026 * Math.sqrt(Math.max(0, 1 - Math.abs(s) ** 2.7));
    return [Math.cos(a) * r + 0.014 * s * s, s * 0.132, Math.sin(a) * r * 0.82];
  });
}

/* ── Tomato ──────────────────────────────────────────────────────────────── */

export function Tomato() {
  const geometry = useMemo(() => {
    const g = sculpt([56, 40], (a, s) => {
      const lat = (s * Math.PI) / 2;
      const side = Math.cos(lat);
      const ribs = 1 + 0.035 * Math.cos(a * 5 + 0.4) * side + 0.012 * Math.cos(a * 3);
      const r = 0.42 * side ** 0.92 * ribs;
      const dip = 0.085 * Math.exp(-((r / 0.13) ** 2)) * (s > 0 ? 1 : 0.35);
      return [Math.cos(a) * r, Math.sin(lat) * 0.345 - dip * Math.sign(s), Math.sin(a) * r];
    });
    return g;
  }, []);
  const skin = useMemo(
    () =>
      paint(512, (g, n) => {
        const fill = g.createLinearGradient(0, 0, 0, n);
        fill.addColorStop(0, "#b9892b");
        fill.addColorStop(0.1, "#d8571d");
        fill.addColorStop(0.24, "#d42a17");
        fill.addColorStop(1, "#bd1a10");
        g.fillStyle = fill;
        g.fillRect(0, 0, n, n);
        const rand = seeded(7);
        for (let i = 0; i < 900; i++) {
          g.fillStyle = `rgba(255,${170 + rand() * 60},110,${rand() * 0.16})`;
          g.fillRect(rand() * n, rand() * n, 1.4, 1.4);
        }
      }),
    [],
  );
  const stem = useMemo(() => stalk(0.15, 0.05, 0.02), []);
  return (
    <group>
      <mesh geometry={geometry} castShadow>
        <meshPhysicalMaterial
          map={skin}
          roughness={0.24}
          clearcoat={0.7}
          clearcoatRoughness={0.18}
        />
      </mesh>
      <group position={[0, 0.275, 0]}>
        <Calyx count={6} length={0.25} width={0.075} curl={0.35} />
        <mesh geometry={stem} castShadow>
          <meshStandardMaterial color={GREEN} roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

export function TomatoSlice() {
  const geometry = useMemo(() => slice(0.36, 0.08, 0.03), []);
  const face = useMemo(
    () =>
      paint(512, (g, n) => {
        const c = n / 2;
        const rand = seeded(19);
        g.fillStyle = "#b81c10";
        g.fillRect(0, 0, n, n);
        const flesh = g.createRadialGradient(c, c, 0, c, c, c * 0.95);
        flesh.addColorStop(0, "#f39a7c");
        flesh.addColorStop(0.3, "#e85a3f");
        flesh.addColorStop(1, "#d93420");
        g.fillStyle = flesh;
        g.beginPath();
        g.arc(c, c, c * 0.92, 0, 7);
        g.fill();
        // Five seed chambers around a pale core.
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + 0.3;
          g.save();
          g.translate(c + Math.cos(a) * c * 0.52, c + Math.sin(a) * c * 0.52);
          g.rotate(a);
          const jelly = g.createRadialGradient(0, 0, 4, 0, 0, c * 0.3);
          jelly.addColorStop(0, "#d8611f");
          jelly.addColorStop(1, "#b32712");
          g.fillStyle = jelly;
          g.beginPath();
          g.ellipse(0, 0, c * 0.25, c * 0.235, 0, 0, 7);
          g.fill();
          for (let i = 0; i < 9; i++) {
            const sa = rand() * 6.28;
            const sr = Math.sqrt(rand()) * c * 0.17;
            g.fillStyle = "#f1d79a";
            g.strokeStyle = "rgba(140,50,10,.5)";
            g.lineWidth = 2;
            g.beginPath();
            g.ellipse(Math.cos(sa) * sr, Math.sin(sa) * sr, 11, 6.5, sa, 0, 7);
            g.fill();
            g.stroke();
          }
          g.restore();
        }
      }),
    [],
  );
  return (
    <mesh geometry={geometry} castShadow>
      <meshPhysicalMaterial map={face} roughness={0.28} clearcoat={0.6} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── Red onion ───────────────────────────────────────────────────────────── */

export function Onion() {
  const bulb = useMemo(
    () =>
      sculpt([56, 48], (a, s) => {
        // A squat globe drawn up into a dry, twisted neck.
        const body = Math.cos((Math.min(s, 0.72) / 0.72) * (s > 0 ? 1.5 : 0.72 * (Math.PI / 2)));
        const neck = 0.03 + 0.1 * Math.max(0, s - 0.82);
        const r =
          s >= 0.999 || s <= -0.999
            ? 0
            : Math.max(0.41 * Math.max(0, body) ** 0.75, s > 0.5 ? neck : 0);
        const veins = 1 + 0.008 * Math.cos(a * 16) + (s > 0.6 ? 0.16 * Math.cos(a * 5 + s * 6) : 0);
        const y = s < 0.72 ? s * 0.47 : 0.338 + (s - 0.72) * 0.8;
        return [Math.cos(a) * r * veins, y, Math.sin(a) * r * veins];
      }),
    [],
  );
  const skin = useMemo(
    () =>
      paint(512, (g, n) => {
        const fill = g.createLinearGradient(0, 0, 0, n);
        fill.addColorStop(0, "#c08a55");
        fill.addColorStop(0.16, "#a4506a");
        fill.addColorStop(0.4, "#8a1f51");
        fill.addColorStop(0.85, "#74183f");
        fill.addColorStop(1, "#b98a62");
        g.fillStyle = fill;
        g.fillRect(0, 0, n, n);
        const rand = seeded(23);
        for (let i = 0; i < 150; i++) {
          const x = rand() * n;
          g.strokeStyle =
            rand() > 0.45
              ? `rgba(236,170,190,${0.08 + rand() * 0.2})`
              : `rgba(60,6,32,${0.08 + rand() * 0.2})`;
          g.lineWidth = 0.6 + rand() * 1.8;
          g.beginPath();
          g.moveTo(x, 0);
          g.bezierCurveTo(x + rand() * 8 - 4, n * 0.3, x + rand() * 8 - 4, n * 0.7, x, n);
          g.stroke();
        }
      }),
    [],
  );
  const root = useMemo(() => stalk(0.09, 0.03, 0.006), []);
  return (
    <group>
      <mesh geometry={bulb} castShadow>
        <meshPhysicalMaterial
          map={skin}
          roughness={0.36}
          clearcoat={0.35}
          clearcoatRoughness={0.4}
        />
      </mesh>
      {Array.from({ length: 14 }, (_, i) => (
        <mesh
          key={i}
          geometry={root}
          position={[0, -0.45, 0]}
          rotation={[Math.PI + Math.sin(i * 2.4) * 0.6, i * 1.7, Math.cos(i * 1.9) * 0.6]}
        >
          <meshStandardMaterial color="#c9a878" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

export function OnionSlice({ size }: { size: number }) {
  const geometry = useMemo(() => slice(size, 0.065, 0.02), [size]);
  const face = useMemo(
    () =>
      paint(512, (g, n) => {
        const c = n / 2;
        g.fillStyle = "#7a1c49";
        g.fillRect(0, 0, n, n);
        // Pale layers, each edged with the purple skin between them.
        const layers = [0.95, 0.83, 0.71, 0.59, 0.47, 0.35, 0.24, 0.14];
        layers.forEach((r, i) => {
          const wobble = (a: number) => c * r * (1 + 0.012 * Math.sin(a * 3 + i * 1.7));
          g.beginPath();
          for (let a = 0; a <= 6.3; a += 0.05)
            g.lineTo(c + Math.cos(a) * wobble(a), c + Math.sin(a) * wobble(a));
          const layer = g.createRadialGradient(c, c, c * Math.max(0, r - 0.12), c, c, c * r);
          layer.addColorStop(0, "#fbf1f3");
          layer.addColorStop(0.65, "#f3dbe3");
          layer.addColorStop(1, "#c9759b");
          g.fillStyle = layer;
          g.fill();
          g.strokeStyle = "rgba(125,30,78,.75)";
          g.lineWidth = i === 0 ? 7 : 4;
          g.stroke();
        });
      }),
    [],
  );
  return (
    <mesh geometry={geometry} castShadow>
      <meshPhysicalMaterial map={face} roughness={0.3} clearcoat={0.5} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── Ata rodo (scotch bonnet) ────────────────────────────────────────────── */

export function AtaRodo({ color, shoulder }: { color: string; shoulder: string }) {
  const geometry = useMemo(
    () =>
      sculpt([72, 48], (a, s) => {
        const lat = (s * Math.PI) / 2;
        const side = Math.cos(lat);
        // Four puffed lobes with deep creases, widest just above the middle.
        const crease = Math.abs(Math.sin(a * 2 + 0.35 + 0.22 * Math.sin(a * 3 + s * 2))) ** 0.6;
        const crumple =
          0.05 * Math.sin(a * 5 + s * 6) +
          0.04 * Math.sin(a * 9 - s * 9) +
          0.045 * Math.sin(s * 11 + a * 2);
        const r =
          0.325 *
          side ** 0.6 *
          (0.74 + 0.26 * crease + crumple * side) *
          (1 + 0.16 * Math.sin(s * 2.4));
        const dent = 0.07 * Math.exp(-((r / 0.11) ** 2));
        const point = 0.075 * Math.exp(-((r / 0.05) ** 2));
        const y =
          Math.sin(lat) * (s > 0 ? 0.165 : 0.2) +
          (s > 0 ? -dent : -point) +
          0.022 * Math.cos(a * 4 + 0.7) * side;
        return [Math.cos(a) * r, y, Math.sin(a) * r];
      }),
    [],
  );
  const skin = useMemo(
    () =>
      paint(256, (g, n) => {
        const fill = g.createLinearGradient(0, 0, 0, n);
        fill.addColorStop(0, shoulder);
        fill.addColorStop(0.38, color);
        fill.addColorStop(1, color);
        g.fillStyle = fill;
        g.fillRect(0, 0, n, n);
      }),
    [color, shoulder],
  );
  const stem = useMemo(() => stalk(0.2, 0.09, 0.019), []);
  return (
    <group>
      <mesh geometry={geometry} castShadow>
        <meshPhysicalMaterial
          map={skin}
          roughness={0.24}
          clearcoat={0.75}
          clearcoatRoughness={0.16}
        />
      </mesh>
      <group position={[0, 0.105, 0]}>
        <Calyx count={5} length={0.115} width={0.1} curl={0.2} />
        <mesh geometry={stem} castShadow>
          <meshStandardMaterial color="#5f8a2e" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

/* ── Plantain ────────────────────────────────────────────────────────────── */

/** A whole ripe plantain: angular, curved, yellow with black flecks. */
export function Plantain() {
  const geometry = useMemo(
    () =>
      sculpt([40, 64], (a, s) => {
        const body = 0.215 * Math.max(0, 1 - Math.abs(s) ** 3) ** 0.62;
        const tip = s > 0 ? 0.052 : 0.036;
        const r = Math.abs(s) > 0.995 ? 0 : Math.max(body, tip);
        const ridges = 1 + 0.095 * Math.cos(a * 5) + 0.03 * Math.cos(a * 10);
        return [Math.cos(a) * r * ridges + 0.2 * s * s, s * 1.08, Math.sin(a) * r * ridges];
      }),
    [],
  );
  const skin = useMemo(
    () =>
      paint(1024, (g, n) => {
        const rand = seeded(31);
        const fill = g.createLinearGradient(0, 0, 0, n);
        fill.addColorStop(0, "#3b2a14");
        fill.addColorStop(0.07, "#8a8a2c");
        fill.addColorStop(0.2, "#d9a514");
        fill.addColorStop(0.82, "#dea212");
        fill.addColorStop(0.95, "#8a6a1c");
        fill.addColorStop(1, "#2a1c10");
        g.fillStyle = fill;
        g.fillRect(0, 0, n, n);
        // Bruising along the five ridges, then the ripe flecks.
        for (let k = 0; k < 5; k++)
          for (let i = 0; i < 60; i++) {
            g.fillStyle = `rgba(62,36,12,${0.12 + rand() * 0.4})`;
            g.beginPath();
            g.ellipse(
              (k / 5) * n + rand() * 14 - 7,
              rand() * n,
              2 + rand() * 6,
              6 + rand() * 34,
              rand() * 0.2 - 0.1,
              0,
              7,
            );
            g.fill();
          }
        for (let i = 0; i < 420; i++) {
          g.fillStyle = `rgba(48,28,10,${0.25 + rand() * 0.6})`;
          g.beginPath();
          g.ellipse(
            rand() * n,
            rand() * n,
            1 + rand() * 5,
            1.5 + rand() * 9 * rand(),
            rand(),
            0,
            7,
          );
          g.fill();
        }
      }),
    [],
  );
  return (
    <mesh geometry={geometry} castShadow>
      <meshPhysicalMaterial map={skin} roughness={0.62} clearcoat={0.08} clearcoatRoughness={0.6} />
    </mesh>
  );
}

/** Dodo: fried plantain, cut on the slant, caught at the edges. */
export function Dodo({ seed }: { seed: number }) {
  const geometry = useMemo(() => slice(0.27, 0.1, 0.035), []);
  const face = useMemo(
    () =>
      paint(512, (g, n) => {
        const rand = seeded(100 + seed * 17);
        const c = n / 2;
        g.fillStyle = "#6f3310";
        g.fillRect(0, 0, n, n);
        const fried = g.createRadialGradient(c, c, 0, c, c, c);
        fried.addColorStop(0, "#eda321");
        fried.addColorStop(0.55, "#dd8612");
        fried.addColorStop(0.8, "#b9590c");
        fried.addColorStop(0.93, "#8b4210");
        fried.addColorStop(1, "#5e2a0c");
        g.fillStyle = fried;
        g.beginPath();
        g.arc(c, c, c, 0, 7);
        g.fill();
        // Caramelised patches where the slice met the pan.
        for (let i = 0; i < 46; i++) {
          const a = rand() * 6.28;
          const r = c * (0.3 + 0.62 * Math.sqrt(rand()));
          const size = 8 + rand() * 40;
          const x = c + Math.cos(a) * r;
          const y = c + Math.sin(a) * r;
          const patch = g.createRadialGradient(x, y, 0, x, y, size);
          patch.addColorStop(0, `rgba(120,52,10,${0.2 + rand() * 0.45})`);
          patch.addColorStop(1, "rgba(120,52,10,0)");
          g.fillStyle = patch;
          g.fillRect(x - size, y - size, size * 2, size * 2);
        }
        // The faint three-part core, with its line of tiny seeds.
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * 6.28 + 0.4;
          g.strokeStyle = "rgba(150,82,16,.5)";
          g.lineWidth = 5;
          g.beginPath();
          g.moveTo(c, c);
          g.lineTo(c + Math.cos(a) * c * 0.32, c + Math.sin(a) * c * 0.32);
          g.stroke();
          for (let i = 1; i < 4; i++) {
            g.fillStyle = "rgba(70,34,10,.75)";
            g.beginPath();
            g.arc(
              c + Math.cos(a + 0.12) * c * 0.09 * i,
              c + Math.sin(a + 0.12) * c * 0.09 * i,
              5,
              0,
              7,
            );
            g.fill();
          }
        }
      }),
    [seed],
  );
  return (
    <mesh geometry={geometry} scale={[1.38, 1, 0.9]} castShadow>
      <meshPhysicalMaterial
        map={face}
        roughness={0.5}
        clearcoat={0.18}
        clearcoatRoughness={0.4}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
