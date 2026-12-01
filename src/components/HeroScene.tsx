import { useEffect, useRef } from "react";
import "../styles/motion-extras.css";

/**
 * Classic VIP 3D hero scene (three.js, loaded on idle for desktop viewports).
 * Features warm champagne-gold & royal-crimson starlight particles plus a poised
 * concentric gimbal astrolabe behind the portrait stage.
 * - Desktop only (min-width 1100px); mobile & reduced-motion users never download three.js.
 * - DPR capped at 1.5; pauses automatically when scrolled offscreen or tab is hidden.
 * - Purely decorative (aria-hidden, pointer-events: none).
 */
export default function HeroScene() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const eligible = window.matchMedia("(min-width: 1100px) and (prefers-reduced-motion: no-preference)");
    if (!eligible.matches) return;

    let disposed = false;
    let cleanup: (() => void) | undefined;

    const start = async () => {
      const THREE = await import("three");
      if (disposed) return;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      const width = el.clientWidth || 800;
      const height = el.clientHeight || 680;
      renderer.setSize(width, height, false);
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 100);
      camera.position.z = 7.4;

      const makeParticles = (count: number, color: number, size: number, opacity: number) => {
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          positions[i * 3] = (Math.random() - 0.5) * 18;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 11;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 9;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
          color,
          size,
          transparent: true,
          opacity,
          depthWrite: false,
        });
        return { points: new THREE.Points(geo, mat), geo, mat };
      };

      // Champagne-gold starlight + subtle royal-crimson embers
      const goldField = makeParticles(720, 0xe8c77b, 0.032, 0.52);
      const crimsonField = makeParticles(340, 0xef1d3e, 0.036, 0.44);
      scene.add(goldField.points);
      scene.add(crimsonField.points);

      // Concentric VIP astrolabe group positioned softly behind the right visual column
      const astrolabe = new THREE.Group();
      astrolabe.position.set(2.55, 0.15, -1.2);
      scene.add(astrolabe);

      const coreGeo = new THREE.IcosahedronGeometry(1.42, 1);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xe4c16f,
        wireframe: true,
        transparent: true,
        opacity: 0.13,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      astrolabe.add(core);

      const outerRingGeo = new THREE.TorusGeometry(2.35, 0.011, 12, 108);
      const outerRingMat = new THREE.MeshBasicMaterial({
        color: 0xf3dca2,
        transparent: true,
        opacity: 0.24,
      });
      const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
      outerRing.rotation.x = Math.PI * 0.34;
      outerRing.rotation.y = -Math.PI * 0.14;
      astrolabe.add(outerRing);

      const innerRingGeo = new THREE.TorusGeometry(1.92, 0.009, 12, 96);
      const innerRingMat = new THREE.MeshBasicMaterial({
        color: 0xef1d3e,
        transparent: true,
        opacity: 0.22,
      });
      const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
      innerRing.rotation.x = -Math.PI * 0.28;
      innerRing.rotation.z = Math.PI * 0.18;
      astrolabe.add(innerRing);

      // Smooth pointer parallax
      const target = { x: 0, y: 0 };
      const current = { x: 0, y: 0 };
      const onPointer = (event: PointerEvent) => {
        const rect = el.getBoundingClientRect();
        target.x = ((event.clientX - rect.left) / (rect.width || 1) - 0.5) * 0.55;
        target.y = ((event.clientY - rect.top) / (rect.height || 1) - 0.5) * 0.38;
      };
      window.addEventListener("pointermove", onPointer, { passive: true });

      let visible = true;
      const io = new IntersectionObserver(
        ([entry]) => {
          visible = entry.isIntersecting;
        },
        { threshold: 0 }
      );
      io.observe(el);

      const resize = new ResizeObserver(() => {
        const w = el.clientWidth || width;
        const h = el.clientHeight || height;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      });
      resize.observe(el);

      let raf = 0;
      const clock = new THREE.Clock();
      const frame = () => {
        raf = window.requestAnimationFrame(frame);
        if (!visible || document.hidden) return;
        const t = clock.getElapsedTime();
        current.x += (target.x - current.x) * 0.05;
        current.y += (target.y - current.y) * 0.05;

        goldField.points.rotation.y = t * 0.018 + current.x * 0.32;
        goldField.points.rotation.x = current.y * 0.24;
        crimsonField.points.rotation.y = -t * 0.014 + current.x * 0.22;
        crimsonField.points.rotation.x = -current.y * 0.18;

        core.rotation.x = t * 0.08 + current.y * 0.4;
        core.rotation.y = t * 0.11 + current.x * 0.5;
        outerRing.rotation.z = t * 0.06;
        innerRing.rotation.y = -t * 0.09;
        astrolabe.position.y = 0.15 + Math.sin(t * 0.55) * 0.08;

        renderer.render(scene, camera);
      };
      raf = window.requestAnimationFrame(frame);

      cleanup = () => {
        window.cancelAnimationFrame(raf);
        window.removeEventListener("pointermove", onPointer);
        io.disconnect();
        resize.disconnect();
        goldField.geo.dispose();
        goldField.mat.dispose();
        crimsonField.geo.dispose();
        crimsonField.mat.dispose();
        coreGeo.dispose();
        coreMat.dispose();
        outerRingGeo.dispose();
        outerRingMat.dispose();
        innerRingGeo.dispose();
        innerRingMat.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    };

    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 700));
    const handle = idle(() => {
      void start();
    });

    return () => {
      disposed = true;
      if (window.cancelIdleCallback && typeof handle === "number") window.cancelIdleCallback(handle);
      cleanup?.();
    };
  }, []);

  return <div ref={host} className="hero-scene" aria-hidden="true" />;
}
