# DATASETS.md (Phase 0)

Rule: the primary source (Zenodo, Figshare, repo license file) overrides the Uribe et al. catalogue, which is a secondary summary and is stale in places. Example: the catalogue lists DENTEX as "No License Specified"; Zenodo's own record says CC BY 4.0.

Catalogue used: Uribe SE et al., J Dent Res 2024;103(13):1365-74, doi:10.1177/00220345241272052. Live list: github.com/sergiouribe/dental_datasets_itu (CC BY 4.0).

| Dataset | Source (verified) | Modality | License (primary source) | Anonymization / ethics | Redistribute | Commercial | Size | Decision |
|---|---|---|---|---|---|---|---|---|
| DENTEX 2023 | https://zenodo.org/records/7812323 (Zenodo API: cc-by-4.0) | Panoramic X-ray PNG | CC BY 4.0 | Paper (arXiv 2305.19112): scans randomly selected from 3 hospitals, full ethics committee approval | Yes, with attribution | Yes, with attribution | 11 GB total; `validation_data.zip` 149.5 MB | **Use (re-verified 2026-12-17).** The Zenodo record (open, no login) and the dataset paper (arXiv 2305.19112) say: scans randomly selected from three hospitals in Turkiye, full ethics committee approval, CC BY. The consent basis is not stated on the record itself, only in the paper. Ship 28 images, metadata stripped. |
| Dental condition detection on panoramics | https://zenodo.org/records/15487430 (cc-by-4.0) | Panoramic X-ray | CC BY 4.0 | Not yet read | Yes | Yes | 1.4 GB | **Reserve** (backup source; read ethics statement first). |
| Intraoral image dataset for caries | https://zenodo.org/records/14827784 (cc-by-4.0) | Intraoral photos | CC BY 4.0 | Sci Data 2025 paper; consent statement not yet read | Yes | Yes | 3.1 GB | **Candidate** for intraoral photos; verify ethics before use. |
| AlphaDent | https://github.com/ZFTurbo/AlphaDent ; https://huggingface.co/datasets/ZFTurbo/AlphaDent | Intraoral DSLR photos | HF tag apache-2.0; the GitHub page shows no license file | **Not documented on the official dataset pages.** The Hugging Face card is empty and the GitHub README has no consent or ethics statement. The paper reportedly describes consent, but that is not on the dataset pages | Unverified | Unverified | ~4.9 GB | **FAIL (rule 2b). Removed in Phase 3.** Intraoral photos are not shown; add generated placeholders if needed. |
| Orthopantomogram teeth segmentation (Aga Khan) | https://zenodo.org/records/10538750 (cc-by-4.0) | Panoramic | CC BY 4.0 | Not yet read | Yes | Yes | 531 MB | Reserve. |
| 3Shape FDI 16 meshes | https://data.dtu.dk/articles/dataset/23626650 (Figshare API: CC BY-NC-SA 4.0) | Intraoral scan meshes (one molar each) | **CC BY-NC-SA 4.0** | "Fully anonymized, donated by 3Shape" | Share-alike only | **No** | 7.2 GB single zip | **FLAG FOR YOU.** Non-commercial and share-alike. Also single-tooth meshes, not full arches, so low fit. Recommend reject. |
| 3DTeethSeg22 / Teeth3DS | Uribe list: CC BY-NC-ND 4.0 (not independently opened) | Full-arch scans | CC BY-NC-ND 4.0 | Anonymized per challenge | No (ND) | No | n/a | **Reject.** No-derivatives and NC. |
| Dental Radiography (Kaggle) | Uribe list: CC BY-SA 4.0 (not opened) | Cropped panoramics 256x512 | CC BY-SA 4.0 | Not stated | Share-alike | Yes | small | Reject (low resolution, share-alike, unverified). |
| Panoramic X-rays with segmented mandibles | Uribe list: CC BY-NC 3.0 | Panoramic | NC | n/a | | No | | **Reject** (NC). |
| Tufts, Panoramic-Paraguay, Panoramic-Caries-Segmentation | Uribe list: no license specified | Panoramic | none | n/a | | | | **Reject** (no stated license). |
| STS-Tooth | Not opened this phase | | unknown | unknown | | | | **Unverified. Not used** until checked. |
| CTooth | Uribe list: CC BY-NC 4.0 | CBCT | NC | | | No | | Reject (NC, and CBCT is out of scope). |

## Scan meshes: generated in code, dataset not used
All 3D meshes are synthetic and generated in code (`src/lib/mesh-fixtures`, deterministic from fixed seeds): a crown-like shape, a bridge-like shape, a cube, a deliberately broken mesh and a large (about 200,000 triangle) ring. No scan dataset ships in this repo.

**Evaluated and not used: ProsthoObjects3D** (Lari, Zenodo 18488594, CC BY 4.0). The license permits redistribution with attribution, but the scans come from real patients, the record states no consent, ethics or de-identification, and CC BY 4.0 does not license privacy rights. A demo that says "synthetic patients only" should not ship them. The earlier candidates (3Shape FDI 16: NC-SA, Teeth3DS: NC-ND) were rejected on license. See DECISIONS 18.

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
| Scan meshes | None downloaded. Generated in code (`src/lib/mesh-fixtures`) | See "Scan meshes" above. ProsthoObjects3D was pulled earlier and removed |

Unverified: AlphaDent image-level license beyond the repository and Hugging Face card; STS-Tooth not opened.

## Phase 3 verification and generated data

Checked on 2026-12-17 against the official pages. A source is used only when its own page shows a license that permits use, de-identification or synthetic origin, and open access with no request form.

| Source | Official page | Check | Verdict |
|---|---|---|---|
| Synthea sample patients (MITRE) | synthea.mitre.org/downloads (the page says it is moving to synthetichealth.github.io/downloads.html) | Page states the data is generated by an open-source simulator, "free from cost, privacy, and security restrictions", usable "without restriction". No form, no account. Patients are simulated, so there is no consent question. | **PASS.** 30 patients used (names, birth dates, sex, city, payer, conditions, medications, allergies). |
| DENTEX validation panoramics | zenodo.org/records/7812323 | CC BY 4.0 on the record, open download, ethics approval stated in the paper (arXiv 2305.19112). | **PASS** (unchanged). Used without annotations; no "Dataset annotations (demo)" overlay ships because annotations for the validation images are not in the public archive. |
| AlphaDent intraoral photos | github.com/ZFTurbo/AlphaDent, huggingface.co/datasets/ZFTurbo/AlphaDent | Hugging Face card is empty; the GitHub page has no license file or consent statement. | **FAIL. Removed.** Nothing from it ships. |
| Public appointment no-show datasets | Not opened | Not evaluated. The most common ones are on sign-in sites and come from another country and setting. | **Not used.** The no-show score is rules-based and says so on screen. |
| Price transparency files, drug and allergy lists | Not opened | Not evaluated. | **Not used.** Fees come from the internal catalog in `src/domain/procedures.ts`. |
| Permissively licensed practice-management code | Not evaluated | No code from any other project is copied. Open Dental was read for general ideas only and is not a source. | **Code studied, not copied: none.** |

### Generated data (not imported from anywhere)
Produced by `src/server/seed.ts` and `src/server/seedGenerated.ts` from fixed random seeds. Re-running gives the same result.

- About 170 invented patients: names combined from short word lists, random birth dates, invented member ids, four Bay Area cities. No phone, email, street address or government id is created for anyone.
- 12 months of past visits for those and the Synthea patients, with a few habitually missed bookings so the no-show list has something to show.
- A matching ledger: a charge for each completed visit, insurance and patient payments after that, and open balances only for the last ten days and for one scenario patient.
- Extra recalls and proposed treatment items, internal procedure codes (SR-nnn), resin inventory, cases at every stage, claims.
- Staff, practice name ("Maple Street Dental (fictional)") and all clinical notes are invented.
