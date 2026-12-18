# PR 4: clinical assist

**Built:** radiograph viewer (zoom, pan, brightness, contrast, pixel ruler, clinician markup) behind a pluggable detector interface with no detector installed; SOAP drafting from pasted or dictated text that never writes an assessment; signing creates the note; audit with transcript hash.

**Verified:** 6 unit tests, 3 Playwright tests including axe and a database check on the signed note.

**Not built:** the patient-friendly plan explanation drafter, and plan phases beyond the existing phase field. Dataset annotation overlays are not shipped because the annotations for the shipped images are not public.
