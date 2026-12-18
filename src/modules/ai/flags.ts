/** Feature flags for AI features. Default on in demo mode. Set a flag to "false" to hide the feature and refuse its routes. */
const on = (name: string) => process.env[name] !== "false";
export const flags = {
  copilot: () => on("FEATURE_COPILOT"),
  patientBot: () => on("FEATURE_PATIENT_BOT"),
  clinicalAssist: () => on("FEATURE_CLINICAL_ASSIST"),
  opsAi: () => on("FEATURE_OPS_AI"),
};
/** Keys come from the environment only. Nothing in the repository holds one. */
export const liveKey = () => process.env.ANTHROPIC_API_KEY?.trim() || null;
