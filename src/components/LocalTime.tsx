import { formatDateTime } from "@/domain/time";

/** An instant shown on the practice's clock, the same for every viewer. */
export function LocalTime({ iso, tz }: { iso: string; tz: string }) {
  return <time dateTime={iso}>{formatDateTime(iso, tz)}</time>;
}
