import { notFound } from "next/navigation";

/** Any address the app does not know lands here, so the 404 renders inside the app shell with the sidebar and top bar. */
export default function Unknown() { notFound(); }
