# Demo click path

Start clean: stop the dev server, `npm run db:setup`, `npm run dev`. Patient names come from the public Synthea sample and are not real people.

1. Sign in as **Sam Okafor, front desk**. Today shows unverified insurance, a denied claim and unscheduled treatment.
2. Press **Verify now**. The list shrinks to the problems, including one with the annual maximum used up.
3. Open **Schedule**. The same warnings appear on the appointment cards.
4. Switch role to **Dr. Priya Raman**. From Today open the chart of the patient with the used-up maximum, select tooth 16, plan a ceramic crown. Insurance shows $0.00 and the patient share is the full fee.
5. Switch to front desk. Open **Claims**, then the draft with three problems. Attach the sample X-ray, write a narrative, save. The frequency conflict drops to a warning. Submit to the demo clearinghouse.
6. Open a denied claim, **Draft appeal letter**, then accept or reject it.
7. Switch to **Jordan Lee, manager**. Open **Audit log**.

Keys: Ctrl or Cmd + K, `?`, `g` then `s`.

Ambient Notes and the Owner Dashboard (steps 5 and 6 of the target flow) are not built.
