# Source snapshots used by the reproducibility scripts

These are unmodified inputs to `scripts/build_data.py` (except the World Bank series response is saved as the compact response used by the project's retrieval workflow).

- `global-data-on-sustainable-energy.csv`: Ansh Tanwar, *Global Data on Sustainable Energy*, Kaggle dataset and author CSV mirror. Dataset: https://www.kaggle.com/datasets/anshtanwar/global-data-on-sustainable-energy . Mirror: https://github.com/AnshTanwar/Global-Data-on-Sustainable-Energy . The Kaggle listing states CC BY 4.0; attribution details are in `../NOTICE.md`.
- `worldbank-series.json`: country-indicator observations for the 12 World Bank series in the app, retrieved from the World Bank Indicators API. Snapshot metadata reports `lastupdated: 2026-12-16`. API: https://api.worldbank.org/ . See `../NOTICE.md` for the per-series definitions and terms; two indicators list CC BY-NC 3.0 IGO terms.
- `worldbank-countries.json`: the World Bank country / aggregate metadata response used to resolve country names and ISO codes. The pipeline excludes aggregate regions when matching. It deliberately leaves “Congo” unmapped because the Kaggle label is ambiguous.

To rebuild the application-ready JSON, use the three snapshots as documented in `../README.md`. The processed CSV is derived output, not a replacement for these source snapshots. Empty CSV cells represent missing values; they are not zero.
