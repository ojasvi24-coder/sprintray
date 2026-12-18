/**
 * Message templates for the communications center. Plain merge fields, no model involved.
 * Nothing leaves the app: sends are simulated and recorded in the audit log.
 */
export type TemplateId = "reminder" | "recall" | "balance" | "followup";
export interface Template { id: TemplateId; name: string; channel: "sms" | "email"; body: string }

export const TEMPLATES: Template[] = [
  { id: "reminder", name: "Appointment reminder", channel: "sms", body: "Hi {first}, this is {practice}. A reminder about your {kind} visit on {when}. Reply C to confirm or call us if you need to change it." },
  { id: "recall", name: "Recall invitation", channel: "email", body: "Hi {first},\n\nIt is time for your {kind} at {practice}. Reply to this message or call the office and we will find a time that suits you.\n\nThank you,\n{practice}" },
  { id: "balance", name: "Balance notice", channel: "email", body: "Hi {first},\n\nOur records show a balance of {amount} on your account at {practice}. You can pay at your next visit or call the office to arrange a plan.\n\nThank you,\n{practice}" },
  { id: "followup", name: "Care follow-up", channel: "sms", body: "Hi {first}, {practice} here. We hope your visit went well. If anything feels wrong, please call the office. If it is an emergency, call your local emergency number." },
];

export function render(t: Template, fields: Record<string, string>): string {
  return t.body.replace(/\{(\w+)\}/g, (_, k: string) => fields[k] ?? `{${k}}`);
}
export const getTemplate = (id: string) => TEMPLATES.find((t) => t.id === id);
