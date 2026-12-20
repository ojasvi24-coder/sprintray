import imaging from "@/data/imaging.json";

const SETS = [...new Map(imaging.map((i) => [i.dataset, i])).values()];

export default function Credits() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="text-sm text-muted">SprintRay Concept</p>
      <h1 className="text-[32px] font-bold mt-1">Data and Credits</h1>
      <p className="text-muted mt-2">The radiographs and intraoral photos in this demo come from public research datasets. They are sample images, not images of any fictional patient shown in the app. Metadata was removed and file names replaced before use.</p>
      <ul className="mt-6 space-y-3">
        {SETS.map((d) => (
          <li key={d.dataset} className="rounded-md border border-line bg-raised p-4">
            <p className="font-medium">{d.dataset} <span className="text-muted font-normal">· {d.license}</span></p>
            <p className="text-sm text-muted mt-1">{d.citation}</p>
            <a className="text-sm text-link underline" href={d.url}>{d.url}</a>
            <p className="text-sm text-muted mt-1">{imaging.filter((i) => i.dataset === d.dataset).length} images used, resized and recompressed. Panoramics are cropped at the edges to remove any burned-in markers.</p>
          </li>
        ))}
        <li className="rounded-md border border-line bg-raised p-4">
          <p className="font-medium">3D scan meshes <span className="text-muted font-normal">· ProsthoObjects3D, CC BY 4.0</span></p>
          <p className="text-sm text-muted mt-1">Lari, M. &ldquo;ProsthoObjects3D: Three dimensional STL dental dataset of prosthetic objects.&rdquo; Zenodo, 2026. doi:10.5281/zenodo.18488594, https://doi.org/10.5281/zenodo.18488594, licensed CC BY 4.0. Eight scans, decimated, recentred and re-exported as GLB; scan numbers replaced with opaque ids. The creator has not endorsed this project. The scans come from real patients and are attached to fictional patients at random. A few generated meshes (src/lib/mesh-fixtures) are used for tests.</p>
        </li>
      </ul>
      <p className="text-sm text-muted mt-6">Patient identity, payer, conditions, medications and allergies are drawn from the public Synthea sample data (MITRE, synthetic). Procedure names and codes are our own, not the ADA CDT. Source records with verdicts are in docs/DATASETS.md.</p>
    </main>
  );
}
