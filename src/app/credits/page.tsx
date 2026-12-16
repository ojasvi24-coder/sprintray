import imaging from "@/data/imaging.json";
import meshes from "@/data/meshes.json";

const SETS = [...new Map(imaging.map((i) => [i.dataset, i])).values()];

export default function Credits() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="text-sm text-muted">SprintRay Practice</p>
      <h1 className="text-[32px] font-bold mt-1">Image credits</h1>
      <p className="text-muted mt-2">Clinical images in this demo come from public research datasets. They are sample images, not images of any fictional patient shown in the app. Metadata was removed and file names replaced before use.</p>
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
          <p className="font-medium">{meshes.dataset} <span className="text-muted font-normal">· {meshes.license}</span></p>
          <p className="text-sm text-muted mt-1">{meshes.citation}</p>
          <a className="text-sm text-link underline" href={meshes.url}>{meshes.url}</a>
          <p className="text-sm text-muted mt-1">{meshes.meshes.length} intraoral scan meshes used. Changes made: {meshes.modifications} Licensed CC BY 4.0, see creativecommons.org/licenses/by/4.0.</p>
        </li>
      </ul>
      <p className="text-sm text-muted mt-6">Patient identity, payer, conditions, medications and allergies are drawn from the public Synthea sample data (MITRE, synthetic). SprintRay names are used descriptively. This is not an official SprintRay product.</p>
    </main>
  );
}
