import Link from "next/link";
import { SignupForm } from "./SignupForm";

export const metadata = { title: "Create your practice" };
export const dynamic = "force-dynamic";

const ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "America/Toronto", "America/Vancouver", "Europe/London", "Europe/Paris", "Europe/Berlin", "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland"];

export default function Signup() {
  return (
    <main className="page-glow min-h-[70vh] mx-auto max-w-3xl p-6 sm:pt-16">
      <p className="flex items-center gap-2 font-semibold"><span aria-hidden className="grid size-8 place-items-center rounded-sm bg-primary text-sm font-bold text-white">S</span>SprintRay <span className="rounded-sm border border-line px-1.5 py-0.5 text-xs font-normal text-muted">Concept</span></p>
      <h1 className="text-3xl sm:text-4xl font-semibold mt-6">Create your practice</h1>
      <p className="text-muted mt-2 max-w-xl">You become the administrator. Your practice starts empty: you add your chairs, providers and team next, then your patients.</p>
      <SignupForm zones={ZONES} defaultZone="America/Los_Angeles" />
      <p className="text-sm text-muted mt-6">Already have an account? <Link className="underline" href="/login">Sign in</Link></p>
    </main>
  );
}
