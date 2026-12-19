// Demo accounts for fictional staff. The password is public on purpose and documented in the README.
export const DEMO_PASSWORD = "Demo-Practice-2026!";
export const DEMO_USERS = [
  { key: "dentist", name: "Dr. Priya Raman", email: "dentist@demo.test", role: "DENTIST", homePath: "/dentist" },
  { key: "hygienist", name: "Alex Rivera, RDH", email: "hygienist@demo.test", role: "HYGIENIST", homePath: "/dentist" },
  { key: "front", name: "Sam Okafor", email: "frontdesk@demo.test", role: "FRONT_DESK", homePath: "/front-desk" },
  { key: "lab", name: "Dana Whitfield", email: "lab@demo.test", role: "LAB_TECH", homePath: "/lab" },
  { key: "admin", name: "Jordan Lee", email: "admin@demo.test", role: "ADMIN", homePath: "/manager" },
] as const;
/** Demo shortcuts (one-click sign-in as a fictional user) exist only when DEMO_MODE is exactly "true". Off by default. */
export const demoMode = () => process.env.DEMO_MODE === "true";
