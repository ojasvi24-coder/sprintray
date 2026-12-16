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

# Scan meshes: ProsthoObjects3D (CC BY 4.0), doi:10.5281/zenodo.18488594. One 142 MB archive, md5 from the Zenodo record.
mkdir -p data/raw/prostho public/meshes
curl -sL -o data/raw/prostho/MetaData.csv "https://zenodo.org/records/18488594/files/MetaData.csv?download=1"
curl -sL -o data/raw/prostho/601-650.zip "https://zenodo.org/records/18488594/files/601-650.zip?download=1"
python -c "
import hashlib
assert hashlib.md5(open('data/raw/prostho/601-650.zip','rb').read()).hexdigest()=='7cc8ebb961ba8cffb9a3bea63984ea00','ProsthoObjects3D checksum mismatch'"
pip install --quiet trimesh fast-simplification
python scripts/ingest_meshes.py data/raw/prostho/601-650.zip data/raw/prostho/MetaData.csv public/meshes src/data/meshes.json 40000
