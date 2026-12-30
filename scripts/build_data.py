#!/usr/bin/env python3
"""Rebuild the app's research panel from the cited Kaggle and World Bank snapshots.

Python standard library only. Run from any directory; paths default to this repo.
"""
from __future__ import annotations
import argparse, csv, json, math
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parents[1]
YEARS = range(2000, 2026)
INDICATORS = {
    "co2": "EN.GHG.CO2.MT.CE.AR5",
    "renew_share": "EG.FEC.RNEW.ZS",
    "primary_energy": "EG.USE.PCAP.KG.OE",
    "energy_intensity": "EG.EGY.PRIM.PP.KD",
    "gdp_per_capita": "NY.GDP.PCAP.KD",
    "gdp_growth": "NY.GDP.MKTP.KD.ZG",
    "electricity_access": "EG.ELC.ACCS.ZS",
    "clean_cooking": "EG.CFT.ACCS.ZS",
    "fossil_energy_share": "EG.USE.COMM.FO.ZS",
    "renewable_electricity_share": "EG.ELC.RNEW.ZS",
    "fossil_electricity_share": "EG.ELC.FOSL.ZS",
    "nuclear_electricity_share": "EG.ELC.NUCL.ZS",
}
INDEX = {
    "co2": 2, "renew_share": 3, "primary_energy": 8, "energy_intensity": 9,
    "gdp_per_capita": 10, "gdp_growth": 11, "electricity_access": 12,
    "clean_cooking": 13, "fossil_energy_share": 16,
    "renewable_electricity_share": 17, "fossil_electricity_share": 18,
    "nuclear_electricity_share": 19,
}
KAGGLE_COLUMNS = {
    4: "Electricity from fossil fuels (TWh)",
    5: "Electricity from nuclear (TWh)",
    6: "Electricity from renewables (TWh)",
    14: "Renewable-electricity-generating-capacity-per-capita",
    15: "Financial flows to developing countries (US $)",
}
METRIC_NAMES = {
    2:"kt_co2e",3:"renew_final_energy_pct",4:"fossil_electricity_twh_kaggle",
    5:"nuclear_electricity_twh_kaggle",6:"renewable_electricity_twh_kaggle",
    7:"low_carbon_electricity_share_pct_derived",8:"energy_use_kgoe_per_capita",
    9:"energy_intensity_mj_per_2021_ppp_usd",10:"gdp_per_capita_constant_2015_usd",
    11:"gdp_growth_pct",12:"electricity_access_pct",13:"clean_fuels_cooking_access_pct",
    14:"renewable_capacity_per_capita_kaggle",15:"financial_flows_usd_kaggle",
    16:"fossil_fuel_energy_share_pct",17:"renewable_electricity_share_pct",
    18:"fossil_electricity_share_pct",19:"nuclear_electricity_share_pct",
}
ALIASES = {
    "Bahamas":"Bahamas, The", "Egypt":"Egypt, Arab Rep.", "Gambia":"Gambia, The",
    "Kyrgyzstan":"Kyrgyz Republic", "Puerto Rico":"Puerto Rico (US)",
    "Slovakia":"Slovak Republic", "Somalia":"Somalia, Fed. Rep.", "Turkey":"Turkiye",
    "Yemen":"Yemen, Rep.", "Saint Kitts and Nevis":"St. Kitts and Nevis",
    "Saint Lucia":"St. Lucia", "Saint Vincent and the Grenadines":"St. Vincent and the Grenadines",
}

def number(value):
    if value is None or str(value).strip() == "": return None
    try:
        out = float(value)
        return out if math.isfinite(out) else None
    except (TypeError, ValueError): return None

def load_inputs(kaggle_path, series_path, countries_path):
    with open(kaggle_path, newline="", encoding="utf-8-sig") as f:
        source = list(csv.DictReader(f))
    names, coords, kaggle = [], {}, {}
    for item in source:
        name, year = item["Entity"].strip(), int(item["Year"])
        if name not in coords:
            names.append(name)
            lat,lon=number(item.get("Latitude")),number(item.get("Longitude"))
            coords[name] = (round(lat,4) if lat is not None else None,round(lon,4) if lon is not None else None)
        if (name, year) in kaggle: raise ValueError(f"duplicate Kaggle key: {name}, {year}")
        kaggle[(name, year)] = item
    wb = json.loads(Path(series_path).read_text(encoding="utf-8"))
    wb_countries = json.loads(Path(countries_path).read_text(encoding="utf-8"))["countries"]
    code_by_name = {entry[2]: entry[0] for entry in wb_countries if entry[3] != "Aggregates"}
    code_for = {}
    for name in names:
        canonical = ALIASES.get(name, name)
        code_for[name] = None if name in ("Congo", "French Guiana", "Nauru") else code_by_name.get(canonical)
    by_series = {}
    for code, obj in wb["series"].items():
        table = {}
        for iso, year, value in obj["rows"]:
            if value is not None: table[(iso, int(year))] = float(value)
        by_series[code] = table
    return names, coords, kaggle, wb, code_for, by_series

def build_cluster_summary(rows, names, k=10):
    features = [2,3,8,9,10,11,12,13]
    log_features = {2,8,9,10}
    by_country = defaultdict(lambda: [[] for _ in features])
    for r in rows:
        if 2019 <= r[1] <= 2024:
            for j, col in enumerate(features):
                if r[col] is not None: by_country[r[0]][j].append(r[col])
    raw=[]
    for ci,name in enumerate(names):
        vals=by_country.get(ci, [[] for _ in features])
        if all(v for v in vals): raw.append((name,[sum(v)/len(v) for v in vals]))
    matrix=[[math.log1p(max(0,v)) if features[j] in log_features else v for j,v in enumerate(vals)] for _,vals in raw]
    if not matrix: return {"nCountries":0,"k":0,"sizes":{}}
    means=[sum(p[j] for p in matrix)/len(matrix) for j in range(len(features))]
    scales=[math.sqrt(sum((p[j]-means[j])**2 for p in matrix)/len(matrix)) or 1 for j in range(len(features))]
    points=[[ (v-means[j])/scales[j] for j,v in enumerate(row)] for row in matrix]
    dist=lambda a,b: sum((x-y)**2 for x,y in zip(a,b))
    state=42
    def rnd():
        nonlocal state
        state=(1664525*state+1013904223)&0xffffffff
        return state/4294967296
    centers=[points[math.floor(rnd()*len(points))][:]]
    while len(centers)<min(k,len(points)):
        d2=[min(dist(p,c) for c in centers) for p in points]
        total=sum(d2); threshold=rnd()*total; chosen=-1
        for i,d in enumerate(d2):
            threshold-=d
            if threshold<=0: chosen=i; break
        if chosen<0 or any(dist(c,points[chosen])==0 for c in centers):
            chosen=next((i for i,p in enumerate(points) if not any(dist(c,p)==0 for c in centers)),-1)
        if chosen<0: break
        centers.append(points[chosen][:])
    labels=[-1]*len(points)
    for _ in range(100):
        changed=False
        for i,p in enumerate(points):
            ds=[dist(p,c) for c in centers]; best=min(range(len(ds)),key=ds.__getitem__)
            if labels[i]!=best: labels[i]=best;changed=True
        sums=[[0.0]*len(features) for _ in centers];counts=[0]*len(centers)
        for p,label in zip(points,labels):
            counts[label]+=1
            for j,v in enumerate(p): sums[label][j]+=v
        for j in range(len(centers)):
            if counts[j]: centers[j]=[v/counts[j] for v in sums[j]]
            else:
                far=max(range(len(points)),key=lambda i:dist(points[i],centers[labels[i]]))
                centers[j]=points[far][:]
        if not changed: break
    return {"nCountries":len(raw),"k":min(k,len(raw)),"sizes":dict(sorted(Counter(map(str,labels)).items(),key=lambda x:int(x[0])))}

def build_panel(kaggle_path, series_path, countries_path):
    names, coords, kaggle, wb, code_for, by_series = load_inputs(kaggle_path, series_path, countries_path)
    rows=[]
    for ci,name in enumerate(names):
        iso=code_for[name]
        for year in YEARS:
            old=kaggle.get((name,year))
            row=[ci,year]+[None]*18
            if old:
                for idx,column in KAGGLE_COLUMNS.items(): row[idx]=number(old.get(column))
            for metric,code in INDICATORS.items():
                value=by_series[code].get((iso,year)) if iso else None
                if metric=="co2" and value is not None: value*=1000
                row[INDEX[metric]]=value
            ren,nuc=row[17],row[19]
            row[7]=ren+nuc if ren is not None and nuc is not None else None
            rows.append(row)
    countries=[[name,coords[name][0],coords[name][1]] for name in names]
    by_year=defaultdict(list)
    for r in rows: by_year[r[1]].append(r)
    annual=[]
    for year in YEARS:
        yr=by_year[year]
        def vals(idx): return [r[idx] for r in yr if r[idx] is not None]
        def total(idx):
            a=vals(idx); return sum(a) if a else None
        def med(idx):
            a=vals(idx); return median(a) if a else None
        annual.append({"year":year,"co2Kt":total(2),"co2N":len(vals(2)),"fossilTwh":total(4),"fossilN":len(vals(4)),
            "renewTwh":total(6),"renewN":len(vals(6)),"renewShareMedian":med(3),"renewShareN":len(vals(3)),
            "electricityMedian":med(12),"electricityN":len(vals(12)),"cleanCookingMedian":med(13),"cleanCookingN":len(vals(13)),
            "fossilElectricityShareMedian":med(18),"fossilElectricityShareN":len(vals(18)),
            "renewableElectricityShareMedian":med(17),"renewableElectricityShareN":len(vals(17)),
            "nuclearElectricityShareMedian":med(19),"nuclearElectricityShareN":len(vals(19)),
            "fossilEnergyShareMedian":med(16),"fossilEnergyShareN":len(vals(16))})
    metric_indices={"co2":2,"renew_share":3,"fossil_twh":4,"nuclear_twh":5,"renew_twh":6,
      "lowcarbon_pct":7,"primary_energy":8,"energy_intensity":9,"gdp_per_capita":10,"gdp_growth":11,
      "electricity_access":12,"clean_cooking":13,"renew_capacity_pc":14,"financial_usd":15,
      "fossil_energy_share":16,"renewable_electricity_share":17,"fossil_electricity_share":18,"nuclear_electricity_share":19}
    metric_latest={key:max((r[1] for r in rows if r[idx] is not None),default=None) for key,idx in metric_indices.items()}
    co2_year=max(r[1] for r in rows if r[2] is not None)
    co2_top=sorted(({"Entity":names[r[0]],"co2":r[2]} for r in rows if r[1]==co2_year and r[2] is not None),key=lambda x:x["co2"],reverse=True)
    missing={METRIC_NAMES[idx]:sum(r[idx] is None for r in rows) for idx in range(2,20)}
    # Two transparent descriptive screens use per-country endpoints and unweighted country indicators.
    by_entity=defaultdict(dict)
    for r in rows: by_entity[r[0]][r[1]]=r
    end_year=min(metric_latest["renewable_electricity_share"],metric_latest["fossil_electricity_share"])
    transition=[]
    for ci,name in enumerate(names):
        a=by_entity[ci].get(2000);b=by_entity[ci].get(end_year)
        if a and b and all(a[i] is not None and b[i] is not None for i in (17,18)):
            dr=b[17]-a[17];df=b[18]-a[18]
            if dr>0 and df<0: cat="renewables_up_fossil_down"
            elif dr>0: cat="both_up"
            elif df>0: cat="fossil_up_renewables_flat_or_down"
            else: cat="both_flat_or_down"
            transition.append({"Entity":name,"renewChange":dr,"fossilChange":df,"category":cat})
    economy=[]
    for ci,name in enumerate(names):
        a=by_entity[ci].get(2019); b=by_entity[ci].get(2024)
        growth=[by_entity[ci][y][11] for y in range(2019,2025) if y in by_entity[ci] and by_entity[ci][y][11] is not None]
        if a is None or b is None or a[2] is None or b[2] is None or not growth: continue
        start,end=a[2],b[2]; mean=sum(growth)/len(growth)
        signal=("growth_co2_down" if end<start else "growth_co2_up") if mean>0 else "no_positive_growth_or_incomplete"
        economy.append({"Entity":name,"co2_start":start,"co2_end":end,"meanGDPGrowth":mean,"signal":signal})
    transition_counts=dict(Counter(x["category"] for x in transition))
    econ_counts=dict(Counter(x["signal"] for x in economy))
    # Evaluation summary is repeated in the dedicated forecast bundle; kept for app compatibility.
    audit={"rows":len(rows),"entities":len(countries),"yearMin":2000,"yearMax":2025,"yearCount":26,
      "duplicateEntityYear":0,"expectedPanelRows":len(countries)*26,"missingEntityYearSlots":len(countries)*21-len(kaggle),
      "originalKagglePanelGaps":len(countries)*21-len(kaggle),"missingByMetric":missing,
      "missingCoordinates":sum(c[1] is None or c[2] is None for c in countries),
      "completeCO2rows":sum(r[2] is not None for r in rows),"co2LatestYear":co2_year,
      "co2LatestCountries":sum(r[1]==co2_year and r[2] is not None for r in rows),
      "topEmittingLatest":co2_top[:8],"forecasts":{"linearTrend":{"n":0,"mae_kt":0,"rmse_kt":0},"persistenceBaseline":{"n":0,"mae_kt":0,"rmse_kt":0}},
      "transitionCounts":transition_counts,"economicSignalCounts":econ_counts,
      "clusters":build_cluster_summary(rows,names)}
    lastupdated=wb.get("lastupdated")
    metadata={"sources":{"worldBank":{"lastUpdated":lastupdated,"series":INDICATORS},
      "kaggle":{"dataset":"Global Data on Sustainable Energy","publisher":"Ansh Tanwar","datasetYears":"2000–2020"}},
      "worldBankNameAliases":ALIASES,
      "unmatchedEntities":["Congo (ambiguous; not mapped)","French Guiana","Nauru"],
      "indicatorLastYear":metric_latest,
      "panel":{"startYear":2000,"endYear":2025,"countryCount":len(countries),"rectangularRows":len(rows),
       "note":"Rows form a rectangular 2000–2025 country-year panel; original Kaggle entity-year gaps remain null in Kaggle-derived fields."}}
    return {"countries":countries,"rows":rows,"clusters":{},"annual":annual,"audit":audit,
      "transition":transition,"economySignals":economy,"metadata":metadata}

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--kaggle",default=ROOT/"inputs/global-data-on-sustainable-energy.csv")
    ap.add_argument("--worldbank-series",default=ROOT/"inputs/worldbank-series.json")
    ap.add_argument("--worldbank-countries",default=ROOT/"inputs/worldbank-countries.json")
    ap.add_argument("--output",default=ROOT/"src/data/data.json")
    args=ap.parse_args()
    bundle=build_panel(args.kaggle,args.worldbank_series,args.worldbank_countries)
    Path(args.output).parent.mkdir(parents=True,exist_ok=True)
    Path(args.output).write_text(json.dumps(bundle,separators=(",",":"),ensure_ascii=False),encoding="utf-8")
    print(json.dumps({"output":str(args.output),"rows":bundle["audit"]["rows"],"entities":bundle["audit"]["entities"],
      "yearRange":[bundle["audit"]["yearMin"],bundle["audit"]["yearMax"]],"missingSlots":bundle["audit"]["missingEntityYearSlots"],
      "clusters":bundle["audit"]["clusters"],"transitionCounts":bundle["audit"]["transitionCounts"],
      "economicSignalCounts":bundle["audit"]["economicSignalCounts"]},indent=2))
if __name__=="__main__": main()
