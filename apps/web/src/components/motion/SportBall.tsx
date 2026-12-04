import { useEffect, useRef } from 'react';
import {
  AmbientLight,
  CanvasTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { prefersReducedMotion } from './motion';

type Rgb = [number, number, number];
type Painter = (x: number, y: number, z: number, lon: number) => Rgb;

const PHI = (1 + Math.sqrt(5)) / 2;
const normal = (v: number[]) => {
  const length = Math.hypot(v[0]!, v[1]!, v[2]!);
  return v.map((n) => n / length) as Rgb;
};

// A truncated icosahedron's faces are the regions nearest to the 12 icosahedron vertices
// (pentagons) and the 20 dodecahedron vertices (hexagons), so the panels fall out of a
// nearest-point test and the stitching is where two panels are almost equally near
const pentagons = [
  [0, 1, PHI],
  [0, -1, PHI],
  [0, 1, -PHI],
  [0, -1, -PHI],
  [1, PHI, 0],
  [-1, PHI, 0],
  [1, -PHI, 0],
  [-1, -PHI, 0],
  [PHI, 0, 1],
  [-PHI, 0, 1],
  [PHI, 0, -1],
  [-PHI, 0, -1],
].map(normal);
const hexagons = [
  ...[-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [a, b, c]))),
  ...[-1, 1].flatMap((a) =>
    [-1, 1].flatMap((b) => [
      [0, a / PHI, b * PHI],
      [a / PHI, b * PHI, 0],
      [b * PHI, 0, a / PHI],
    ]),
  ),
].map(normal);
const panels = [...pentagons, ...hexagons];

const football: Painter = (x, y, z) => {
  let best = -2;
  let second = -2;
  let index = 0;
  panels.forEach(([px, py, pz], i) => {
    const dot = x * px + y * py + z * pz;
    if (dot > best) {
      second = best;
      best = dot;
      index = i;
    } else if (dot > second) second = dot;
  });
  if (best - second < 0.006) return [70, 74, 84];
  return index < pentagons.length ? [22, 24, 30] : [246, 246, 240];
};

// The seam wanders around the ball like a real cricket ball's, with stitches either side
const cricket: Painter = (_x, y, _z, lon) => {
  const off = Math.abs(y - Math.sin(lon * 2) * 0.22);
  if (off < 0.018) return [120, 8, 28];
  if (off < 0.075) {
    const stitch = Math.sin(lon * 140) > 0.1;
    return stitch ? [255, 243, 220] : [150, 12, 34];
  }
  return [176, 16, 44];
};

// Orange pebbled leather with the eight-panel lines: two great circles and two side curves
const basketball: Painter = (x, y, z, lon) => {
  const line =
    Math.abs(y) < 0.018 || Math.abs(x) < 0.018 || Math.abs(Math.abs(z) - 0.62 - 0.3 * y * y) < 0.02;
  if (line) return [26, 18, 14];
  const grain = (Math.sin(lon * 260) * Math.sin(y * 260) + 1) * 6;
  return [226 - grain, 106 - grain, 34];
};

function paint(painter: Painter) {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(width, height);
  for (let row = 0; row < height; row++) {
    const theta = ((row + 0.5) / height) * Math.PI;
    for (let col = 0; col < width; col++) {
      const lon = ((col + 0.5) / width) * Math.PI * 2;
      // Matches how three's SphereGeometry lays its UVs over the sphere
      const x = -Math.cos(lon) * Math.sin(theta);
      const y = Math.cos(theta);
      const z = Math.sin(lon) * Math.sin(theta);
      const [r, g, b] = painter(x, y, z, lon);
      const at = (row * width + col) * 4;
      image.data[at] = r;
      image.data[at + 1] = g;
      image.data[at + 2] = b;
      image.data[at + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const SPORTS = [
  { painter: cricket, roughness: 0.32 },
  { painter: football, roughness: 0.45 },
  { painter: basketball, roughness: 0.7 },
];
const HOLD = 3400;
const SWAP = 520;

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

// One ball under stadium lights that turns from cricket to football to basketball: every
// sport the rooms run. It shrinks and spins through each change so the swap reads as one
// motion. Rendering stops when off-screen or the tab is hidden, and it holds still on the
// cricket ball for people who ask for reduced motion.
export default function SportBall({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const host = canvas.parentElement!;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      });
    } catch {
      return; // No WebGL: the layout stands on its own without the ball
    }
    const scene = new Scene();
    const camera = new PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.z = 6.2;

    const still = prefersReducedMotion();
    const textures = (still ? SPORTS.slice(0, 1) : SPORTS).map((sport) => paint(sport.painter));
    const material = new MeshStandardMaterial({
      map: textures[0]!,
      roughness: SPORTS[0]!.roughness,
      metalness: 0.08,
    });
    const sphere = new SphereGeometry(1.6, 96, 96);
    const ball = new Group();
    ball.add(new Mesh(sphere, material));
    ball.rotation.set(0.5, 0.3, 0.25);
    scene.add(ball);

    scene.add(new AmbientLight(0xffffff, 0.45));
    const gold = new PointLight(0xf2b33d, 40, 30);
    gold.position.set(4, 3, 4);
    const coral = new PointLight(0xff5c7a, 34, 30);
    coral.position.set(-4.5, -2.5, 3);
    const rim = new PointLight(0xffffff, 14, 30);
    rim.position.set(0, 4, -3);
    scene.add(gold, coral, rim);

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = host;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const pointer = { x: 0, y: 0 };
    const onPointer = (event: PointerEvent) => {
      pointer.x = event.clientX / window.innerWidth - 0.5;
      pointer.y = event.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    let visible = true;
    let frame = 0;
    let shown = 0;
    let clock = 0;
    let last = 0;
    const visibility = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      cancelAnimationFrame(frame);
      if (visible && !still) frame = requestAnimationFrame(tick);
    });
    visibility.observe(canvas);

    function tick(time: number) {
      // Time spent hidden does not count, so the ball never jumps a sport on return
      clock += Math.min(1000, last ? time - last : 16);
      last = time;
      const cycle = HOLD + SWAP;
      const round = Math.floor(clock / cycle);
      const phase = clock % cycle;
      const t = Math.max(0, phase - HOLD) / SWAP;
      // Out to a small ball and back, with the cover changing at the smallest point. Each
      // change adds half a turn, so the spin carries on rather than snapping back.
      const scale =
        t === 0 ? 1 : t < 0.5 ? 1 - ease(t * 2) * 0.45 : 0.55 + ease((t - 0.5) * 2) * 0.45;
      const spin = (round + ease(t)) * Math.PI;
      // Worked out from the clock each frame, so a slow frame that skips the swap still lands
      const next = (round + (t < 0.5 ? 0 : 1)) % textures.length;
      if (next !== shown) {
        shown = next;
        material.map = textures[next]!;
        material.roughness = SPORTS[next]!.roughness;
        material.needsUpdate = true;
      }
      ball.scale.setScalar(scale);
      ball.rotation.y = clock / 2200 + spin;
      ball.rotation.x = 0.5 + pointer.y * 0.5;
      ball.rotation.z = 0.25 + pointer.x * 0.4;
      ball.position.y = Math.sin(clock / 1100) * 0.08;
      renderer.render(scene, camera);
      if (visible && !document.hidden) frame = requestAnimationFrame(tick);
      else last = 0;
    }
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!document.hidden && visible && !still) frame = requestAnimationFrame(tick);
    };
    document.addEventListener('visibilitychange', onVisibility);

    if (still) renderer.render(scene, camera);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      sphere.dispose();
      textures.forEach((texture) => texture.dispose());
      material.dispose();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={className ?? 'block size-full'} />;
}
