"""Ingest intraoral scan meshes from ProsthoObjects3D into compact GLBs for the in-browser viewer.

Source: Lari M., "ProsthoObjects3D: Three dimensional STL dental dataset of prosthetic objects",
Zenodo, 2026, https://doi.org/10.5281/zenodo.18488594 , license CC BY 4.0.

What this does, and why:
  - reads STL scans straight out of the downloaded zip (no extraction of the whole archive)
  - decimates to a browser-friendly triangle budget (raw scans are ~10 MB each)
  - recentres and writes binary GLB (loads with three.js GLTFLoader)
  - replaces dataset scan numbers with opaque ids, and records only class, tooth and quadrant
  - writes src/data/meshes.json (manifest with license and citation) and public/meshes/*.glb

Usage: python -I scripts/ingest_meshes.py <zip> <metadata.csv> <out_public_dir> <out_manifest.json> [max_faces]
"""
import csv, collections, hashlib, io, json, re, sys, zipfile
import numpy as np
import trimesh
import fast_simplification

zpath, meta_csv, out_dir, out_manifest = sys.argv[1:5]
max_faces = int(sys.argv[5]) if len(sys.argv) > 5 else 40000

by = collections.defaultdict(list)
for row in csv.DictReader(open(meta_csv, encoding="utf8")):
    by[row["Scan ID"]].append(row)

z = zipfile.ZipFile(zpath)
stl = {}
for info in z.infolist():
    if info.filename.lower().endswith(".stl") and not info.filename.startswith("__MACOSX") and info.file_size > 1000:
        m = re.search(r"(\d+)", info.filename.rsplit("/", 1)[-1])
        if m:
            stl[m.group(1)] = info
print(f"{len(stl)} STL files in archive")

import os
os.makedirs(out_dir, exist_ok=True)
manifest = []
for scan_id in sorted(stl, key=int):
    mesh = trimesh.load(io.BytesIO(z.read(stl[scan_id])), file_type="stl", force="mesh")
    v0, f0 = len(mesh.vertices), len(mesh.faces)
    mesh.merge_vertices()
    if len(mesh.faces) > max_faces:
        ratio = 1.0 - max_faces / len(mesh.faces)
        v, f = fast_simplification.simplify(np.asarray(mesh.vertices, dtype=np.float32), np.asarray(mesh.faces, dtype=np.int32), target_reduction=ratio)
        mesh = trimesh.Trimesh(vertices=v, faces=f, process=False)
    mesh.vertices -= mesh.bounding_box.centroid  # recentre so the camera framing is uniform
    opaque = "mesh_" + hashlib.sha256(f"prostho:{scan_id}".encode()).hexdigest()[:10]
    glb = trimesh.exchange.gltf.export_glb(trimesh.Scene(mesh))
    with open(os.path.join(out_dir, opaque + ".glb"), "wb") as fh:
        fh.write(glb)
    ext = [round(float(x), 1) for x in mesh.bounding_box.extents]
    anns = [{"class": r["Class label"].lower(), "tooth_type": r["Tooth Type"].lower(), "quadrant": r["Quadrant"], "tooth": int(r["Tooth Number"])} for r in by.get(scan_id, [])]
    manifest.append({
        "id": opaque, "src": f"/meshes/{opaque}.glb", "kind": "mesh", "triangles": int(len(mesh.faces)),
        "sourceTriangles": int(f0), "extentsMm": ext, "bytes": len(glb), "annotations": anns,
    })
    print(f"{opaque}: {f0} -> {len(mesh.faces)} faces, {len(glb)//1024} KB, {len(anns)} annotated objects")

json.dump({
    "dataset": "ProsthoObjects3D",
    "license": "CC BY 4.0",
    "url": "https://doi.org/10.5281/zenodo.18488594",
    "citation": "Lari, M. ProsthoObjects3D: Three dimensional STL dental dataset of prosthetic objects. Zenodo, 2026. doi:10.5281/zenodo.18488594",
    "modifications": "Decimated, recentred, re-exported as GLB. Scan numbers replaced with opaque ids.",
    "tooth_numbering_note": "Dataset annotates Quadrant (UR/UL/LR/LL) plus Tooth Number 1-8 from the midline (Palmer-style). The app shows FDI.",
    "meshes": manifest,
}, open(out_manifest, "w", encoding="utf8"), indent=1)
print("wrote", out_manifest)
