export default function Privacy() {
  const rows: [string, string][] = [
    ["Patients", "Synthetic. Names, birth dates, payers, conditions, medications and allergies come from the public Synthea sample. No real person is represented."],
    ["Schedule, plans, cases, claims, resin use", "Generated from a seeded random generator. No public dental PMS dataset exists."],
    ["Radiographs and intraoral photos", "Public research datasets (DENTEX, CC BY 4.0; AlphaDent, Apache-2.0). Their publishers report ethics approval and, for AlphaDent, written consent. Images are attached to fictional patients at random and are not that patient's images."],
    ["Scan meshes", "Eight sample scans from the public ProsthoObjects3D dataset (CC BY 4.0). They come from real patients, so they are not synthetic. They carry no names and are unrelated to the fictional patients here. The dataset does not state how patients consented, so treat them as sample images and do not add more without checking. See ATTRIBUTION.md."],
    ["AI output", "Demo output, labeled, never a diagnosis. Clinical writes need dentist approval. Every AI action is logged."],
    ["Printer and scan events", "Simulated. No SprintRay API was used. See ARCHITECTURE.md for what a real integration needs."],
  ];
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="text-sm text-muted">SprintRay Practice</p>
      <h1 className="text-[32px] font-bold mt-1">Data and privacy</h1>
      <p className="text-muted mt-2">Demo data, not for clinical use.</p>
      <dl className="mt-6 space-y-3">
        {rows.map(([k, v]) => (<div key={k} className="rounded-md border border-line bg-raised p-4"><dt className="font-medium">{k}</dt><dd className="text-sm text-muted mt-1">{v}</dd></div>))}
      </dl>
      <h2 className="text-xl font-bold mt-8">What a real deployment needs</h2>
      <ul className="list-disc pl-5 mt-2 text-muted space-y-1">
        <li>HIPAA-eligible hosting and a signed BAA with every vendor that touches PHI, including the AI provider.</li>
        <li>Encryption at rest and in transit, SSO with MFA, per-practice tenant isolation, retention and breach procedures.</li>
        <li>Access reviews of the audit log (already written for every patient read and write in this demo).</li>
      </ul>
      <p className="text-sm text-muted mt-6">This page describes the prototype. It is not a compliance claim.</p>
    </main>
  );
}
