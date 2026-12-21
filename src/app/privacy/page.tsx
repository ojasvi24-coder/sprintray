export default function Privacy() {
  const rows: [string, string][] = [
    ["Patients", "Synthetic. Names, birth dates, payers, conditions, medications and allergies come from the public Synthea sample. No real person's name or record is used."],
    ["Schedule, plans, cases, claims, resin use", "Generated from a seeded random generator. No public dental PMS dataset exists."],
    ["Radiographs and intraoral photos", "Public research datasets (DENTEX, CC BY 4.0; AlphaDent, Apache-2.0). Their publishers report ethics approval and, for AlphaDent, written consent. Images are attached to fictional patients at random and are not that patient's images."],
    ["3D scan meshes", "Eight public intraoral scans from the ProsthoObjects3D dataset (CC BY 4.0). They come from real patients; the dataset record does not state consent or ethics approval. They are attached to fictional patients at random. A few generated meshes (src/lib/mesh-fixtures) are used for tests."],
    ["AI output", "Demo output, labeled \"AI draft\", never a diagnosis, a drug or a dose. Nothing that changes a record is applied without a person clicking. Every AI use, and whether it was accepted or rejected, is written to the audit log."],
    ["When a language model is used", "Only if the server has an Anthropic API key set. Then the Copilot and short text drafts (for example a recall message) send fictional demo text to the Anthropic API through the server, with a timeout, a rate limit and a token cap. The key is never sent to the browser. With no key, or if the call fails, built-in templates and keyword rules produce the draft. The public demo may run either way."],
    ["Features that are rules, not models", "The risk meter, the schedule gap ranking, the morning briefing, the plan explainer (English, Spanish and Hindi text), the lab ready-time estimate, the command bar and the \"areas to review\" circles on radiographs are fixed templates and rules. The circles are placed by a fixed pattern, not found by analysis, and are not findings. The plan explainer translations have not been reviewed by a native speaker."],
    ["Printer and scan events", "Simulated. No SprintRay API was used. See ARCHITECTURE.md for what a real integration needs."],
  ];
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="text-sm text-muted">SprintRay Concept</p>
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
