"""Build data/seed/synthea-extract.json from the public Synthea 100-patient CSV sample.
Source: https://synthetichealth.github.io/synthea-sample-data/ (MITRE, Apache-2.0 code; data free of restrictions).
Drops SSN, driver's license, passport, exact address and phone. Strips Synthea's numeric name suffixes.
Usage: python scripts/extract_synthea.py data/raw/synthea data/seed/synthea-extract.json
"""
import csv, json, random, re, sys, datetime
src, out = sys.argv[1], sys.argv[2]
rd = lambda f: list(csv.DictReader(open(f"{src}/{f}.csv", encoding="utf-8")))
clean = lambda s: re.sub(r"\d+", "", s).strip()
payers = {p["Id"]: p["NAME"] for p in rd("payers")}
pats = [p for p in rd("patients") if not p["DEATHDATE"]]
enc = rd("encounters"); cond = rd("conditions"); meds = rd("medications"); alg = rd("allergies")
last_payer = {}
for e in sorted(enc, key=lambda e: e["START"]):
    if e["PAYER"] in payers: last_payer[e["PATIENT"]] = payers[e["PAYER"]]
def uniq(rows, pid, n, pred=lambda d: True):
    seen, res = set(), []
    for r in rows:
        d = r["DESCRIPTION"]
        if r["PATIENT"] == pid and d not in seen and pred(d): seen.add(d); res.append({"label": re.sub(r"\s*\((disorder|finding|situation|procedure)\)", "", d), "since": r["START"][:10]})
        if len(res) >= n: break
    return res
today = datetime.date(2026, 12, 15)
age = lambda b: (today - datetime.date.fromisoformat(b)).days // 365
random.Random(3).shuffle(pats)
kids = [p for p in pats if age(p["BIRTHDATE"]) < 14][:4]
adults = [p for p in pats if 14 <= age(p["BIRTHDATE"]) < 85][: 30 - len(kids)]
res = []
for p in kids + adults:
    pid = p["Id"]
    res.append({
        "syntheaId": pid, "first": clean(p["FIRST"]), "last": clean(p["LAST"]), "birth": p["BIRTHDATE"], "sex": p["GENDER"],
        "city": p["CITY"], "state": p["STATE"], "payer": last_payer.get(pid, "No insurance"),
        "conditions": uniq(cond, pid, 3, lambda d: "disorder" in d),
        "medications": uniq(meds, pid, 3), "allergies": uniq(alg, pid, 2),
    })
json.dump({"source": "Synthea sample (MITRE) 100-patient CSV, latest", "patients": res}, open(out, "w"), indent=1)
print(len(res), "patients;", len({r["payer"] for r in res}), "payers:", sorted({r["payer"] for r in res}))
