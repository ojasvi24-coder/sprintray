# DATASETS.md (Phase 0)

Rule: the primary source (Zenodo, Figshare, repo license file) overrides the Uribe et al. catalogue, which is a secondary summary and is stale in places. Example: the catalogue lists DENTEX as "No License Specified"; Zenodo's own record says CC BY 4.0.

Catalogue used: Uribe SE et al., J Dent Res 2024;103(13):1365-74, doi:10.1177/00220345241272052. Live list: github.com/sergiouribe/dental_datasets_itu (CC BY 4.0).

| Dataset | Source (verified) | Modality | License (primary source) | Anonymization / ethics | Redistribute | Commercial | Size | Decision |
|---|---|---|---|---|---|---|---|---|
| DENTEX 2023 | https://zenodo.org/records/7812323 (Zenodo API: cc-by-4.0) | Panoramic X-ray PNG | CC BY 4.0 | Paper (arXiv 2305.19112): scans randomly selected from 3 hospitals, full ethics committee approval | Yes, with attribution | Yes, with attribution | 11 GB total; `validation_data.zip` 149.5 MB | **Use.** Download only the validation zip, ship 20-30 sample images. |
| Dental condition detection on panoramics | https://zenodo.org/records/15487430 (cc-by-4.0) | Panoramic X-ray | CC BY 4.0 | Not yet read | Yes | Yes | 1.4 GB | **Reserve** (backup source; read ethics statement first). |
| Intraoral image dataset for caries | https://zenodo.org/records/14827784 (cc-by-4.0) | Intraoral photos | CC BY 4.0 | Sci Data 2025 paper; consent statement not yet read | Yes | Yes | 3.1 GB | **Candidate** for intraoral photos; verify ethics before use. |
| AlphaDent | https://github.com/ZFTurbo/AlphaDent ; HF card apache-2.0 | Intraoral DSLR photos, 295 patients | Apache-2.0 (GitHub and HF card). Paper says "open license" | Paper (arXiv 2507.22512): local ethics committee approval, written informed consent | Yes | Yes | ~9.7 GB on HF | **Use** a small sample (10-15 photos). Check for faces/identifying content and strip EXIF. Confirm image-level license on the card when downloading. |
| Orthopantomogram teeth segmentation (Aga Khan) | https://zenodo.org/records/10538750 (cc-by-4.0) | Panoramic | CC BY 4.0 | Not yet read | Yes | Yes | 531 MB | Reserve. |
| 3Shape FDI 16 meshes | https://data.dtu.dk/articles/dataset/23626650 (Figshare API: CC BY-NC-SA 4.0) | Intraoral scan meshes (one molar each) | **CC BY-NC-SA 4.0** | "Fully anonymized, donated by 3Shape" | Share-alike only | **No** | 7.2 GB single zip | **FLAG FOR YOU.** Non-commercial and share-alike. Also single-tooth meshes, not full arches, so low fit. Recommend reject. |
| 3DTeethSeg22 / Teeth3DS | Uribe list: CC BY-NC-ND 4.0 (not independently opened) | Full-arch scans | CC BY-NC-ND 4.0 | Anonymized per challenge | No (ND) | No | n/a | **Reject.** No-derivatives and NC. |
| Dental Radiography (Kaggle) | Uribe list: CC BY-SA 4.0 (not opened) | Cropped panoramics 256x512 | CC BY-SA 4.0 | Not stated | Share-alike | Yes | small | Reject (low resolution, share-alike, unverified). |
| Panoramic X-rays with segmented mandibles | Uribe list: CC BY-NC 3.0 | Panoramic | NC | n/a | | No | | **Reject** (NC). |
| Tufts, Panoramic-Paraguay, Panoramic-Caries-Segmentation | Uribe list: no license specified | Panoramic | none | n/a | | | | **Reject** (no stated license). |
| STS-Tooth | Not opened this phase | | unknown | unknown | | | | **Unverified. Not used** until checked. |
| CTooth | Uribe list: CC BY-NC 4.0 | CBCT | NC | | | No | | Reject (NC, and CBCT is out of scope). |

## Scan mesh decision (supersedes the gap note below)
**Chosen: ProsthoObjects3D** (Lari, Zenodo 18488594, DOI 10.5281/zenodo.18488594, **CC BY 4.0**, published 2026-02-04). It was not in my first search. Full dental-arch STL scans from patients under fixed prosthodontic treatment (608 scans, 1,188 annotated restorations: crowns, endocrowns, scan bodies, healing abutments), with per-object tooth, quadrant and class annotations. That is the closest public match to a crown and implant workflow, and the license permits redistribution with attribution, so the repo stays permissive. The earlier candidates (FDI 16 NC-SA, Teeth3DS NC-ND) are no longer needed.

| Check | Result |
|---|---|
| License | CC BY 4.0 per Zenodo API (`license.id: cc-by-4.0`, `access_right: open`) |
| Integrity | `601-650.zip` md5 `7cc8ebb961ba8cffb9a3bea63984ea00` equals the md5 on the Zenodo record |
| Pulled | One archive, 142 MB, 8 scans (Zenodo ignores HTTP range requests, so no partial fetch). 7 are implant scan-body scans, 1 is an arch with 8 crowns. The archive has no single prepped-tooth crown scans; those live in the 1 GB+ archives |
| Processing | Decimated 350k-950k to 40k triangles, recentred, GLB export, opaque ids, 5.6 MB total. Rendered and checked by eye: real arches, no faces or text |
| Patient info | Scan numbers replaced by hashed ids; only class, tooth type, quadrant and tooth number kept. No ethics or anonymization statement is on the Zenodo record, but the files are cleaned arch surfaces with no photos or identifiers. Treat as unverified and say so |
| Hero fit | Hero tooth FDI 36 is quadrant LL, tooth 6 in the dataset notation. Scan 602 has a scan body at LL6, so the hero case uses it |
| Limit | The dataset numbers teeth 1 to 8 per quadrant from the midline (Palmer-style), not FDI. The loader converts for display |

Reproduce: `python scripts/ingest_meshes.py data/raw/prostho/601-650.zip data/raw/prostho/MetaData.csv public/meshes src/data/meshes.json 40000` (needs `pip install trimesh fast-simplification`).

## Scan mesh gap and recommendation (historical, before ProsthoObjects3D was found)
No dataset found with full-arch intraoral scan meshes under a license that permits commercial use plus redistribution. The only mesh sets found are NC (FDI 16: NC-SA; Teeth3DS: NC-ND). Options:
1. **Recommended:** generate original parametric dental arch and crown meshes in code (no license exposure, deterministic, unlimited cases in every workflow stage). Label them "synthetic demo mesh" in the UI.
2. Use FDI 16 under NC-SA. Needs your decision. It makes the whole repo share-alike and non-commercial, which is awkward for a pitch to a company.

I am proceeding with option 1 unless you say otherwise.

## Handling rules (for Phase 2)
- Download script into gitignored `data/raw/`. Ship only 20-40 images and no raw archives.
- Strip EXIF/PNG text chunks on ingest, re-encode, verify with a test.
- In-app Image credits page: dataset, DOI/URL, license, attribution text. Images attach to synthetic patients at random; UI says "sample image, not this patient".
- AI findings on images: labeled demo output, not diagnosis.

## Phase 2 update (verified by running)
| Source | What was pulled | Verification |
|---|---|---|
| Synthea 100-patient CSV sample (MITRE; Apache-2.0 code, data "free from cost, privacy, and security restrictions" per synthea.mitre.org/downloads) | 30 patients extracted: name, birth date, sex, city, state, payer, up to 3 conditions, 3 medications, 2 allergies. SSN, driver's license, passport, street address and phone are dropped. | `data/seed/synthea-extract.json`; grep for ssn/passport/driver returns 0 |
| DENTEX validation zip (CC BY 4.0, Zenodo 7812323) | 149.5 MB downloaded, 28 of 51 panoramics shipped | md5 matches Zenodo (b2a13267...). Edges cropped 4 percent left and bottom, metadata stripped (checked with sharp), ids opaque |
| AlphaDent (Apache-2.0; ethics approval and written consent per arXiv 2507.22512) | 12 intraoral photos pulled from the 4.9 GB remote zip via HTTP range requests | Contact sheet reviewed: lips and cheeks only, no faces. Original filenames encode sex and age, so they are discarded |
| Scan meshes | ProsthoObjects3D (CC BY 4.0), 8 full-arch scans from `601-650.zip` | See "Scan mesh decision" below. Replaces the earlier "no permissive mesh set exists" finding |

Unverified: AlphaDent image-level license beyond the repository and Hugging Face card; STS-Tooth not opened.
