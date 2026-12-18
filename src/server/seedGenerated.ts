/**
 * Generated demo patients. Everything here is invented by a seeded random generator: names, birth
 * dates, member ids. Nothing is imported from any dataset, so nothing here can identify a person.
 * The Synthea sample patients are loaded separately in seed.ts.
 */
import type { Db } from "./db";

const FIRST = ["Aiden", "Amara", "Beatriz", "Callum", "Dara", "Elias", "Farah", "Gideon", "Hana", "Ignacio", "Jun", "Kamala", "Leif", "Mireille", "Noor", "Oskar", "Pilar", "Quinn", "Rohan", "Saoirse", "Tomas", "Uma", "Viktor", "Wren", "Xavier", "Yara", "Zane", "Anselm", "Bridget", "Cyrus", "Delphine", "Emeka", "Fiona", "Gabriel", "Hollis", "Imani", "Joaquin", "Keiko", "Lucian", "Marisol"];
const LAST = ["Abernathy", "Brandt", "Castellano", "Delacroix", "Eriksen", "Fontaine", "Gallagher", "Hartwell", "Iyer", "Jankowski", "Kowalczyk", "Lindqvist", "Moreau", "Nakamura", "Okonkwo", "Pemberton", "Quintero", "Rasmussen", "Sandoval", "Thackeray", "Ueda", "Valdez", "Whitlock", "Xu", "Yilmaz", "Zielinski", "Ashworth", "Bellamy", "Calloway", "Duarte", "Ellison", "Farrow", "Grimaldi", "Hawthorne", "Ibarra", "Jorgensen", "Kapoor", "Lockhart", "Mbeki", "Novak"];
const CITIES: [string, string][] = [["Oakland", "CA"], ["Berkeley", "CA"], ["Alameda", "CA"], ["San Leandro", "CA"], ["Emeryville", "CA"], ["Richmond", "CA"]];
export const GENERATED_CARRIERS = ["Aetna", "Anthem", "Blue Cross Blue Shield", "Cigna Health", "Humana", "UnitedHealthcare", "No insurance"] as const;
const TERMS: Record<string, { basic: number; major: number; max: number }> = {
  Aetna: { basic: 0.8, major: 0.5, max: 150000 }, Anthem: { basic: 0.8, major: 0.5, max: 150000 }, "Blue Cross Blue Shield": { basic: 0.8, major: 0.5, max: 200000 },
  "Cigna Health": { basic: 0.8, major: 0.5, max: 150000 }, Humana: { basic: 0.7, major: 0.5, max: 100000 }, UnitedHealthcare: { basic: 0.8, major: 0.5, max: 150000 }, "No insurance": { basic: 0, major: 0, max: 0 },
};

/** Creates `count` invented patients and returns their ids, with the adults listed separately. */
export async function generatePatients(db: Db, practiceId: string, count: number, r: () => number, usedNames: Set<string>) {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const ids: string[] = []; const adults: string[] = [];
  for (let i = 0; i < count; i++) {
    let first = pick(FIRST), last = pick(LAST), tries = 0;
    while (usedNames.has(`${first} ${last}`) && tries++ < 20) { first = pick(FIRST); last = pick(LAST); }
    usedNames.add(`${first} ${last}`);
    const age = 6 + Math.floor(r() * 80);
    const year = 2026 - age;
    const birth = `${year}-${String(1 + Math.floor(r() * 12)).padStart(2, "0")}-${String(1 + Math.floor(r() * 28)).padStart(2, "0")}`;
    const carrier = pick(GENERATED_CARRIERS);
    const t = TERMS[carrier];
    const [city, state] = pick(CITIES);
    const row = await db.patient.create({
      data: {
        practiceId, firstName: first, lastName: last, birthDate: birth, sex: r() < 0.5 ? "F" : "M", city, state,
        policies: { create: { carrier, memberId: `G${String(100000 + Math.floor(r() * 899999))}`, annualMax: t.max, usedYtd: Math.floor(r() * t.max * 0.4), coverageBasic: t.basic, coverageMajor: t.major } },
      },
    });
    ids.push(row.id);
    if (age >= 18) adults.push(row.id);
  }
  return { ids, adults };
}
