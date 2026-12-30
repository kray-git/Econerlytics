# Processed panel (CSV)

**File:** `processed-panel.csv`

Human-readable companion to `src/data/data.json`. Same 4,576 country-year observations from the enriched **World Bank WDI + Kaggle** panel (2000–2025).

## Format

- Encoding: UTF-8 with BOM (`utf-8-sig`) so Excel opens cleanly  
- Delimiter: comma  
- Missing values: **empty cells** (never zero-filled)  
- Header row: descriptive field names  

## Columns

| Column | Description |
|--------|-------------|
| `entity_id` | Integer index into the app country list |
| `entity` | Country / territory name |
| `year` | Calendar year (2000–2025) |
| `latitude`, `longitude` | Country coordinates (Kaggle) |
| `co2e_kt_national_total` | National CO₂e total, kt (World Bank EN.GHG.CO2.MT.CE.AR5) |
| `renewable_final_energy_share_pct` | Renewable share of final energy, % (WB EG.FEC.RNEW.ZS) |
| `fossil_electricity_generation_twh_kaggle` | Fossil electricity, TWh (Kaggle) |
| `nuclear_electricity_generation_twh_kaggle` | Nuclear electricity, TWh (Kaggle) |
| `renewable_electricity_generation_twh_kaggle` | Renewable electricity, TWh (Kaggle) |
| `low_carbon_electricity_share_pct_derived` | Renewable + nuclear output share, % |
| `energy_use_kgoe_per_person` | Primary energy use, kg oe / person (WB) |
| `energy_intensity_mj_per_2021_ppp_usd` | Energy intensity, MJ per 2021 PPP USD (WB) |
| `gdp_per_capita_constant_2015_usd` | GDP per capita, constant 2015 USD (WB) |
| `gdp_growth_pct` | Real GDP growth, % (WB) |
| `electricity_access_pct` | Access to electricity, % (WB) |
| `clean_cooking_access_pct` | Clean cooking access, % (WB) |
| `renewable_capacity_watts_per_person_kaggle` | Renewable capacity per capita, W (Kaggle) |
| `financial_flows_usd_kaggle` | Financial flows to developing countries, USD (Kaggle) |
| `fossil_energy_share_pct` | Fossil fuel energy share, % (WB) |
| `renewable_electricity_output_share_pct` | Renewable electricity output share, % (WB) |
| `fossil_electricity_output_share_pct` | Fossil electricity output share, % (WB) |
| `nuclear_electricity_output_share_pct` | Nuclear electricity output share, % (WB) |

## Rebuild

```bash
python scripts/export_csv.py
# reads src/data/data.json → writes data/processed-panel.csv
```

## Notes

- CO₂e is a **national total**, not per capita.  
- Kaggle generation/capacity/flows generally end in 2020; World Bank series extend further.  
- This CSV is for offline analysis and readability. The app runtime uses the JSON bundle.  
- Tree models are scored with walk-forward MAE/RMSE only.
