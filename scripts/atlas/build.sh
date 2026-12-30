#!/bin/sh
# Rebuilds public/data/atlas from the original sources. It needs uv (https://docs.astral.sh/uv/), Node.js,
# about 10 GB of free disk space and several hours, most of it for downloads and for Wikipedia's rate limit.
# Downloads and intermediate files stay in .atlas-cache/, so a second run is much shorter.
#
#   scripts/atlas/build.sh            all steps
#   scripts/atlas/build.sh places     one step
set -e
cd "$(dirname "$0")/../.."
steps="${*:-fetch units geometry grids cities sites power nation people relief layers places check_estimates}"
for step in $steps; do
  echo "== $step"
  uv run --quiet --python 3.13 --with duckdb --with geopandas --with pyarrow --with shapely --with pyproj --with rasterio \
    --with scipy --with numpy --with pandas --with pillow --with openpyxl --with netcdf4 --with h5py --with rapidfuzz --with lxml \
    python "scripts/atlas/$step.py"
done
