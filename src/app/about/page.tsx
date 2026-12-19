import Link from "next/link";

export const metadata = { title: "About" };

const H2 = "text-xl font-bold mt-8";

export default function About() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="text-sm text-muted">SprintRay Concept</p>
      <h1 className="text-[32px] font-bold mt-1">About this project</h1>
      <p className="mt-3">
        An independent project, not affiliated with or endorsed by SprintRay. The name only says what the brief was about. The design, copy and code are original.
      </p>

      <h2 className={H2}>The idea</h2>
      <p className="text-muted mt-2">
        Most practice software treats the lab as somewhere else: a case leaves the building and comes back later. When the scanner and the printer sit in the practice, the lab is part of the day. This system puts the digital lab inside the schedule and the ledger, so the chair, the scan, the print and the bill are one story that nobody has to retype.
      </p>
      <ul className="list-disc pl-5 mt-2 text-muted space-y-1">
        <li><strong className="text-fg">Scan to print readiness.</strong> Upload an STL or PLY scan on a case and the system measures it itself: size, volume, holes, flipped faces, stray pieces, plate fit, resin and print time. Problems are caught before resin is wasted.</li>
        <li><strong className="text-fg">Time given back.</strong> Repetitive work is automated: measuring scans, estimating insurance, scrubbing claims before they go out, drafting visit notes for the dentist to sign, answering routine patient questions. A person approves anything that changes a record.</li>
        <li><strong className="text-fg">One practice or many.</strong> Each practice signs up on its own and sees only its own data.</li>
      </ul>

      <h2 className={H2}>How the work was done</h2>
      <p className="text-muted mt-2">Written down, tested and reviewable, not only demonstrated.</p>
      <ul className="list-disc pl-5 mt-2 text-muted space-y-1">
        <li><strong className="text-fg">3D data structures.</strong> Indexed triangle meshes, spatial-hash vertex welding, edge maps for hole and orientation checks, union-find for separate pieces, signed volume by the divergence theorem. See <code>src/lib/mesh</code> and <code>src/lib/mesh-fixtures</code>.</li>
        <li><strong className="text-fg">Specifications and design notes.</strong> A feature spec for print preparation, architecture notes, and decision records in <code>docs/</code>.</li>
        <li><strong className="text-fg">Debugging.</strong> A log of real faults with their root causes, including why a scan once failed to load and how it was fixed.</li>
        <li><strong className="text-fg">Quality.</strong> Unit tests for the geometry and the data layer, browser tests for the main journeys (including checking that every patient chart and every case page opens), accessibility checks, and a pipeline that runs them.</li>
        <li><strong className="text-fg">Automation and agents.</strong> A staff copilot and a patient bot that only propose, with a human approving and every step in the audit log.</li>
      </ul>

      <h2 className={H2}>What is real and what is not yet</h2>
      <ul className="list-disc pl-5 mt-2 text-muted space-y-1">
        <li>Real: the app, the database, sign-in, practice separation, permission checks, the audit log, scan upload and measurement.</li>
        <li>Planning assumptions, labeled where shown: print time, resin use, plate size, fees and insurance rules. They are not the specifications of any printer or payer.</li>
        <li>Simulated, and labeled: printer and scanner events, insurance eligibility, claim submission, text and email sending, and AI output.</li>
        <li>Not for clinical use. Nothing here is a diagnosis, a validated model, or a compliance claim.</li>
      </ul>

      <p className="mt-6"><Link className="underline" href="/credits">Data and Credits</Link> lists every data source and third-party package. <Link className="underline" href="/privacy">Data and privacy</Link> explains what the demo contains. <Link className="underline" href="/login">Sign in</Link> or <Link className="underline" href="/signup">create a practice</Link>.</p>
    </main>
  );
}
