export const metadata = { title: "About" };

export default function About() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="text-sm text-muted">SprintRay Concept</p>
      <h1 className="text-[32px] font-bold mt-1">About this project</h1>
      <p className="mt-3">
        This is an independent concept project built for a challenge brief. It is not affiliated with or endorsed by SprintRay. The name is used only to say what the brief was about. The product shown here has its own design, copy and code.
      </p>
      <h2 className="text-xl font-bold mt-8">What it is</h2>
      <p className="text-muted mt-2">A practice management and digital dentistry workflow prototype: schedule, charting, treatment plans, claims, and a case pipeline from scan to printed appliance. Everything runs on demo data.</p>
      <h2 className="text-xl font-bold mt-8">What is real and what is simulated</h2>
      <ul className="list-disc pl-5 mt-2 text-muted space-y-1">
        <li>Real: the app code, the database, sign-in, the permission checks and the audit log.</li>
        <li>Simulated, and labeled Demo mode where shown: printer and scanner events, insurance eligibility, claim submission, text and email sending, and AI output.</li>
        <li>Not for clinical use. Nothing here is a diagnosis, a validated model, or a compliance claim.</li>
      </ul>
      <p className="mt-6"><a className="underline" href="/credits">Data and Credits</a> lists every data source and third-party package. <a className="underline" href="/privacy">Data and privacy</a> explains what the demo contains.</p>
    </main>
  );
}
