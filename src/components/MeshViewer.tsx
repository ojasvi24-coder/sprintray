"use client";
import { useEffect, useRef, useState } from "react";
import { analyze, type MeshReport } from "@/lib/mesh-fixtures/analyze";

type State =
  | { kind: "loading" }
  | { kind: "ready"; problems: string[] }
  | { kind: "error"; why: "webgl" | "load" | "parse"; message: string };

const DEV = process.env.NODE_ENV !== "production";
/** Cap for the in-browser scan check, so a huge file cannot freeze the page. */
const CHECK_LIMIT = 400_000;

/** Plain-language list of what a scan check found. Empty when the mesh is sound. */
export function describeProblems(r: MeshReport): string[] {
  const out: string[] = [];
  if (r.boundaryEdges) out.push(`${r.boundaryEdges} edges around holes`);
  if (r.inconsistentEdges) out.push(`${r.inconsistentEdges} edges where faces are flipped`);
  if (r.nonManifoldEdges) out.push(`${r.nonManifoldEdges} edges shared by three or more faces`);
  if (r.degenerate) out.push(`${r.degenerate} degenerate triangles`);
  return out;
}

class ViewerError extends Error {
  constructor(readonly why: "webgl" | "load" | "parse", message: string, options?: { cause?: unknown }) { super(message, options); }
}

/**
 * Orbit viewer for a generated demo mesh (GLB). Renders on demand to stay light.
 * Mount it with key={src}: a new file starts again from the loading state. Every failure is shown with its real cause and logged with console.error: a failed download is reported as a failed
 * download, not as missing WebGL. After loading, the mesh is checked for holes, flipped faces and degenerate triangles.
 */
export function MeshViewer({ src, label, format = "glb", checkMesh = true }: { src: string; label: string; format?: "glb" | "stl" | "ply"; checkMesh?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      try {
        const THREE = await import("three");
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        const { mergeVertices } = await import("three/examples/jsm/utils/BufferGeometryUtils.js");
        const mergeVerticesOf = (g: import("three").BufferGeometry) => mergeVertices(g, 1e-4);
        const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
        const el = host.current; if (!el || disposed) return;

        let renderer: import("three").WebGLRenderer;
        try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); }
        catch (e) { throw new ViewerError("webgl", `Could not create a WebGL context: ${e instanceof Error ? e.message : String(e)}`, { cause: e }); }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        el.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 2000);
        camera.up.set(0, 0, 1); // the generated meshes stand on the z axis
        scene.add(new THREE.HemisphereLight(0xffffff, 0x443333, 1.1));
        const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(40, 60, 80); scene.add(key);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        const draw = () => renderer.render(scene, camera);
        controls.addEventListener("change", draw);
        const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); };
        const ro = new ResizeObserver(resize); ro.observe(el); resize();
        let raf = 0; const loop = () => { controls.update(); raf = requestAnimationFrame(loop); }; // damping needs ticks while interacting
        const start = () => { if (!raf) loop(); }, stop = () => { cancelAnimationFrame(raf); raf = 0; };
        renderer.domElement.addEventListener("pointerdown", start); window.addEventListener("pointerup", stop);
        cleanup = () => { stop(); ro.disconnect(); window.removeEventListener("pointerup", stop); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); };
        if (disposed) return cleanup();

        let bytes: ArrayBuffer;
        try {
          const res = await fetch(src);
          if (!res.ok) throw new Error(`GET ${src} returned HTTP ${res.status}`);
          bytes = await res.arrayBuffer();
        } catch (e) { throw new ViewerError("load", `The scan file could not be loaded. ${e instanceof Error ? e.message : String(e)}`, { cause: e }); }
        if (disposed) return;

        let model: import("three").Object3D;
        try {
          if (format === "glb") model = (await new GLTFLoader().parseAsync(bytes, "")).scene;
          else {
            let geo: import("three").BufferGeometry;
            if (format === "stl") geo = new (await import("three/examples/jsm/loaders/STLLoader.js")).STLLoader().parse(bytes);
            else geo = new (await import("three/examples/jsm/loaders/PLYLoader.js")).PLYLoader().parse(bytes);
            if (!geo.getAttribute("position") || geo.getAttribute("position").count < 3) throw new Error("The file has no triangles.");
            if (!geo.getAttribute("normal")) geo.computeVertexNormals();
            model = new THREE.Mesh(geo);
          }
        } catch (e) { throw new ViewerError("parse", `The scan file is not a valid ${format.toUpperCase()} model. ${e instanceof Error ? e.message : String(e)}`, { cause: e }); }
        if (disposed) return;

        let problems: string[] = [];
        model.traverse((o) => {
          const m = o as import("three").Mesh;
          if (!m.isMesh) return;
          m.material = new THREE.MeshStandardMaterial({ color: 0xe8e1d2, roughness: 0.55, metalness: 0.05 });
          let geo = m.geometry;
          if (!geo.getIndex() && geo.getAttribute("position")) { // STL and some PLY files list every corner; weld shared corners so the check can see edges
            if (geo.getAttribute("position").count / 3 > CHECK_LIMIT) return;
            const keep = new THREE.BufferGeometry(); keep.setAttribute("position", geo.getAttribute("position"));
            geo = mergeVerticesOf(keep);
          }
          const pos = geo.getAttribute("position"), index = geo.getIndex();
          if (checkMesh && pos && index && index.count / 3 <= CHECK_LIMIT) {
            const report = analyze({ positions: Float32Array.from(pos.array as ArrayLike<number>), indices: Uint32Array.from(index.array as ArrayLike<number>), smooth: true });
            problems = problems.concat(describeProblems(report));
          }
        });
        scene.add(model);
        const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()).length();
        const centre = box.getCenter(new THREE.Vector3()), dist = size * 1.5; // the whole shape fits with a margin
        camera.position.copy(centre).add(new THREE.Vector3(0.5, -0.8, 0.6).normalize().multiplyScalar(dist));
        controls.target.copy(centre); controls.update(); draw();
        setState({ kind: "ready", problems });
      } catch (e) {
        if (disposed) return;
        const why = e instanceof ViewerError ? e.why : "webgl";
        const message = e instanceof Error ? e.message : String(e);
        console.error(`MeshViewer failed (${why}): ${message}`, DEV && e instanceof Error ? e.stack : "");
        setState({ kind: "error", why, message });
      }
    })();
    return () => { disposed = true; cleanup(); };
  }, [src, format, checkMesh]);

  return (
    <div className="relative rounded-md border border-line bg-[#0d0d0d]" data-testid="mesh-viewer" data-state={state.kind} data-mesh={src}>
      <div ref={host} className="h-[360px] w-full touch-none" role="img" aria-label={label} />
      {state.kind === "loading" && <div className="absolute inset-0 skeleton opacity-60" aria-hidden />}
      {state.kind === "error" && (
        <div role="alert" className="absolute inset-0 grid place-items-center bg-[#0d0d0d] text-sm p-4 text-center">
          <div className="max-w-md">
            <p className="font-medium">{state.why === "webgl" ? "The 3D viewer could not start because WebGL is not available." : state.why === "load" ? "The scan file could not be loaded." : "The scan file is not a valid 3D model."}</p>
            <p className="text-muted mt-1">The rest of the case still works.</p>
            {DEV && <p className="text-muted mt-2 break-words font-mono text-xs" data-testid="viewer-dev-error">{state.message}</p>}
          </div>
        </div>
      )}
      {state.kind === "ready" && state.problems.length > 0 && (
        <div role="alert" className="absolute top-2 left-2 right-2 rounded-sm border border-line bg-surface/95 p-2 text-xs" data-testid="viewer-scan-problems">
          <p className="font-medium">Scan check found problems. A rescan may be needed.</p>
          <p className="text-muted mt-0.5">{state.problems.join(", ")}.</p>
        </div>
      )}
      {state.kind === "ready" && <p className="absolute bottom-2 left-3 text-xs text-muted">Drag to rotate, scroll to zoom</p>}
    </div>
  );
}
