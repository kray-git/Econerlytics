#!/usr/bin/env python3
"""Write an analyst-friendly, headered CSV from the app's compiled JSON panel."""
import argparse, csv, json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
FIELDS=[
    ("co2e_kt_national_total",2),("renewable_final_energy_share_pct",3),
    ("fossil_electricity_generation_twh_kaggle",4),("nuclear_electricity_generation_twh_kaggle",5),
    ("renewable_electricity_generation_twh_kaggle",6),("low_carbon_electricity_share_pct_derived",7),
    ("energy_use_kgoe_per_person",8),("energy_intensity_mj_per_2021_ppp_usd",9),
    ("gdp_per_capita_constant_2015_usd",10),("gdp_growth_pct",11),
    ("electricity_access_pct",12),("clean_cooking_access_pct",13),
    ("renewable_capacity_watts_per_person_kaggle",14),("financial_flows_usd_kaggle",15),
    ("fossil_energy_share_pct",16),("renewable_electricity_output_share_pct",17),
    ("fossil_electricity_output_share_pct",18),("nuclear_electricity_output_share_pct",19),
]
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--input",default=ROOT/"src/data/data.json")
    ap.add_argument("--output",default=ROOT/"data/processed-panel.csv")
    a=ap.parse_args(); d=json.loads(Path(a.input).read_text(encoding="utf-8")); out=Path(a.output);out.parent.mkdir(parents=True,exist_ok=True)
    with out.open("w",newline="",encoding="utf-8-sig") as f:
        w=csv.writer(f);w.writerow(["entity_id","entity","year","latitude","longitude"]+[x[0] for x in FIELDS])
        for row in d["rows"]:
            name,lat,lon=d["countries"][row[0]]
            w.writerow([row[0],name,row[1],"" if lat is None else lat,"" if lon is None else lon]+["" if row[idx] is None else row[idx] for _,idx in FIELDS])
    print(f"Wrote {len(d['rows'])} observations to {out}")
if __name__=="__main__": main()
