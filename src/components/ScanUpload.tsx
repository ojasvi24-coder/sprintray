"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Upload an STL or PLY scan for this case. The server checks the file's contents again. */
export function ScanUpload({ caseId, hasScan }: { caseId: string; hasScan: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(file: File) {
    setBusy(true); setError(null);
    try {
      const body = new FormData(); body.set("file", file);
      const res = await fetch(`/api/v1/cases/${caseId}/scan`, { method: "POST", body });
      const out = await res.json().catch(() => ({ error: "The server sent an unreadable reply." }));
      if (!res.ok) setError(out.error ?? "The upload failed.");
      else router.refresh();
    } catch { setError("The upload did not reach the server. Check your connection and try again."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  return (
    <div className="mt-3">
      <input ref={input} type="file" accept=".stl,.ply" className="sr-only" aria-label="Scan file (STL or PLY)" data-testid="scan-file" disabled={busy}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }} />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="min-h-11 rounded-md border border-line bg-surface px-4 text-sm font-medium hover:bg-overlay disabled:opacity-60">
        {busy ? "Uploading..." : hasScan ? "Replace scan (STL or PLY)" : "Upload scan (STL or PLY)"}
      </button>
      <p className="text-xs text-muted mt-1">Up to 150 MB. The file is checked before it is saved.</p>
      {error && <p role="alert" className="text-sm text-danger mt-2">{error}</p>}
    </div>
  );
}
