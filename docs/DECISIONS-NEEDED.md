# Decisions that need the owner

## 1. Real scans are still in git history
The ProsthoObjects3D scan meshes (8 files under `public/meshes/`, plus `src/data/meshes.json` and `scripts/ingest_meshes.py`) were committed in `7505014` and are in the history of every branch that descends from it. Nothing has been pushed (no remote is configured). The working tree no longer has them. Before the repo is pushed or shared, the history should be cleaned. The plan, which has not been run, is in the follow-up report. No history was rewritten.

## 2. "Synthetic" and the sample radiographs and photos
Patients and 3D meshes are synthetic. The radiographs (DENTEX) and intraoral photos (AlphaDent) are real images from public research datasets that report ethics approval (and written consent for AlphaDent). They are attached to fictional patients at random and listed on `/credits`. Every page says exactly that rather than "all scans are synthetic". If you want them gone too, they would need to be replaced with generated images, which is a separate piece of work.
