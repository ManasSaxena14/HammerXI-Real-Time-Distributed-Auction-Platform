import { useEffect, useRef } from 'react';
import {
  AmbientLight,
  CatmullRomCurve3,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { prefersReducedMotion } from './motion';

// The seam wanders around the ball like a real cricket ball's, rather than a flat ring
function seamCurve(radius: number, offset: number) {
  const points: Vector3[] = [];
  for (let i = 0; i <= 160; i++) {
    const t = (i / 160) * Math.PI * 2;
    const tilt = Math.sin(t * 2) * 0.22;
    points.push(
      new Vector3(
        Math.cos(t) * radius * Math.cos(tilt) + offset * Math.cos(t),
        Math.sin(tilt) * radius,
        Math.sin(t) * radius * Math.cos(tilt) + offset * Math.sin(t),
      ),
    );
  }
  return new CatmullRomCurve3(points, true);
}

// A glossy leather ball under stadium lights: lime from one side, pink from the other.
// Rendering stops when the ball is off-screen or the tab is hidden, and holds still for
// people who ask for reduced motion.
export default function StadiumBall({ className }: { className?: string }) {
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

    const ball = new Group();
    scene.add(ball);
    const leather = new MeshStandardMaterial({ color: 0xb0102c, roughness: 0.32, metalness: 0.12 });
    const stitch = new MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.55 });
    const sphere = new SphereGeometry(1.6, 96, 96);
    const seams = [-0.035, 0.035].map(
      (offset) => new TubeGeometry(seamCurve(1.6, offset), 320, 0.028, 8, true),
    );
    ball.add(new Mesh(sphere, leather));
    seams.forEach((geometry) => ball.add(new Mesh(geometry, stitch)));
    ball.rotation.set(0.5, 0.3, 0.25);

    scene.add(new AmbientLight(0xffffff, 0.35));
    const lime = new PointLight(0xd4ff3a, 40, 30);
    lime.position.set(4, 3, 4);
    const pink = new PointLight(0xff3ea5, 34, 30);
    pink.position.set(-4.5, -2.5, 3);
    const rim = new PointLight(0xffffff, 12, 30);
    rim.position.set(0, 4, -3);
    scene.add(lime, pink, rim);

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

    const still = prefersReducedMotion();
    let visible = true;
    let frame = 0;
    const visibility = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible && !still) frame = requestAnimationFrame(tick);
    });
    visibility.observe(canvas);

    function tick(time: number) {
      ball.rotation.y = time / 2200;
      ball.rotation.x = 0.5 + pointer.y * 0.5;
      ball.rotation.z = 0.25 + pointer.x * 0.4;
      ball.position.y = Math.sin(time / 1100) * 0.08;
      renderer.render(scene, camera);
      if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    }
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden && visible && !still) frame = requestAnimationFrame(tick);
    };
    document.addEventListener('visibilitychange', onVisibility);

    if (still) renderer.render(scene, camera);
    else frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      sphere.dispose();
      seams.forEach((geometry) => geometry.dispose());
      leather.dispose();
      stitch.dispose();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={className ?? 'block size-full'} />;
}
