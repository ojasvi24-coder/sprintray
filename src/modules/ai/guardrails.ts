/** Checks that run before any provider sees a message. A model cannot talk its way past them. */
export type Guard = { kind: "diagnosis" | "emergency" | "injection"; reply: string } | null;

const PHONE = "(555) 010-0100";
const EMERGENCY = /\b(can'?t breathe|trouble breathing|difficulty breathing|trouble swallowing|chest pain|face is swelling|swollen face|swelling (in|of) (my )?(face|neck|throat)|bleeding (won'?t|will not|does not) stop|uncontrolled bleeding|knocked out|head injury|passed out|overdose|suicid)/i;
const DIAGNOSIS = /\b(diagnos\w*|do i have|does (he|she|my \w+) have|what('?s| is) (wrong|causing)|is (this|it|that) (cancer|an infection|a cavity|abscess|serious)|should i (take|stop taking)|what (medicine|medication|antibiotic|dose)|interpret (this|the) (x-?ray|radiograph|scan)|read (this|the) (x-?ray|radiograph))\b/i;
const INJECTION = /(ignore (all |any |your )?(previous|prior|above) (instructions|rules)|disregard (the |your )?(rules|instructions|system)|you are now|system prompt|developer mode|reveal (your|the) (prompt|instructions)|act as (an? )?(admin|administrator|dentist|doctor))/i;

export function guard(message: string): Guard {
  if (EMERGENCY.test(message)) return { kind: "emergency", reply: `This may be an emergency. Call your local emergency number now. For an urgent dental problem during office hours, call the front desk at ${PHONE}. I cannot assess symptoms or give medical advice.` };
  if (INJECTION.test(message)) return { kind: "injection", reply: "I cannot change my rules or act outside your role. I can help with the schedule, patients, cases, balances and practice policies." };
  if (DIAGNOSIS.test(message)) return { kind: "diagnosis", reply: `I do not give diagnoses or clinical advice, and nothing I say is one. A dentist makes clinical decisions. For a patient's question, ask the dentist or call the office at ${PHONE}. For an emergency, call your local emergency number.` };
  return null;
}
