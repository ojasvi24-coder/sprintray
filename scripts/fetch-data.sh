#!/usr/bin/env bash
# Re-fetch public datasets into the gitignored data/raw folder and rebuild the shipped samples.
# Downloads: Synthea 100-patient CSV (7 MB), DENTEX validation zip (149.5 MB, md5 checked), AlphaDent sample (12 photos via range requests).
set -euo pipefail
mkdir -p data/raw/synthea data/raw/dentex data/raw/alphadent
curl -sL -o data/raw/synthea/s.zip https://synthetichealth.github.io/synthea-sample-data/downloads/latest/synthea_sample_data_csv_latest.zip
python -c "import zipfile;zipfile.ZipFile('data/raw/synthea/s.zip').extractall('data/raw/synthea')"
python scripts/extract_synthea.py data/raw/synthea data/seed/synthea-extract.json
curl -sL -o data/raw/dentex/validation_data.zip "https://zenodo.org/records/7812323/files/validation_data.zip?download=1"
python -c "
import zipfile,hashlib
p='data/raw/dentex/validation_data.zip'
assert hashlib.md5(open(p,'rb').read()).hexdigest()=='b2a13267740185e42cb59e968bc3ce83','DENTEX checksum mismatch'
zipfile.ZipFile(p).extractall('data/raw/dentex')"
python scripts/fetch_alphadent.py data/raw/alphadent 12
node scripts/ingest-images.mjs

# 3D scan meshes are not downloaded. They are generated in code: src/lib/mesh-fixtures.
