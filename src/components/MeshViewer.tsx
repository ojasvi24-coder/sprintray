"use client";
import { useEffect, useRef, useState } from "react";

/** Orbit viewer for a decimated intraoral scan (GLB). Renders on demand to stay light, and degrades to a message without WebGL. */
export function MeshViewer({ src, label }: { src: string; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      try {
        const THREE = await import("three");
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
        const el = host.current; if (!el || disposed) return;
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        el.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 1, 1000);
        scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 1.1));
        const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(40, 60, 80); scene.add(key);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        const draw = () => renderer.render(scene, camera);
        controls.addEventListener("change", draw);
        const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); };
        const ro = new ResizeObserver(resize); ro.observe(el); resize();
        new GLTFLoader().load(src, (gltf) => {
          if (disposed) return;
          gltf.scene.traverse((o) => { const m = o as import("three").Mesh; if (m.isMesh) m.material = new THREE.MeshStandardMaterial({ color: 0xe8e1d2, roughness: 0.55, metalness: 0.05 }); });
          scene.add(gltf.scene);
          const box = new THREE.Box3().setFromObject(gltf.scene), size = box.getSize(new THREE.Vector3()).length();
          camera.position.set(0, -size * 0.2, size * 1.05); controls.target.set(0, 0, 0); controls.update(); draw();
          setState("ready");
        }, undefined, () => setState("error"));
        let raf = 0; const loop = () => { controls.update(); raf = requestAnimationFrame(loop); }; // damping needs ticks while interacting
        const start = () => { if (!raf) loop(); }, stop = () => { cancelAnimationFrame(raf); raf = 0; };
        renderer.domElement.addEventListener("pointerdown", start); window.addEventListener("pointerup", stop);
        cleanup = () => { stop(); ro.disconnect(); window.removeEventListener("pointerup", stop); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); };
      } catch { setState("error"); }
    })();
    return () => { disposed = true; cleanup(); };
  }, [src]);

  return (
    <div className="relative rounded-md border border-line bg-[#0d0d0d]">
      <div ref={host} className="h-[360px] w-full touch-none" role="img" aria-label={label} />
      {state === "loading" && <div className="absolute inset-0 skeleton opacity-60" aria-hidden />}
      {state === "error" && <p className="absolute inset-0 grid place-items-center text-muted text-sm p-4 text-center">The 3D viewer could not start (WebGL may be unavailable). The case still works without it.</p>}
      {state === "ready" && <p className="absolute bottom-2 left-3 text-xs text-muted">Drag to rotate, scroll to zoom</p>}
    </div>
  );
}
