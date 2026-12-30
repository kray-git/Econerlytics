"""Evaluate transparent reference baselines and make descriptive paths through 2030.

There is no learned/fit ML model here. The only methods are persistence and a
least-squares line over up to five most recent reported observations. Python
standard library only. This is evaluation/projection code, not model training.
"""
from __future__ import annotations
import argparse, json, math
from collections import defaultdict
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
METRICS={"co2":{"idx":2,"unit":"kt CO₂e"},"renewShare":{"idx":3,"unit":"percentage points"}}

def trend_predict(hist, year):
    xm=sum(x for x,_ in hist)/len(hist); ym=sum(v for _,v in hist)/len(hist)
    den=sum((x-xm)**2 for x,_ in hist)
    slope=sum((x-xm)*(v-ym) for x,v in hist)/den if den else 0.0
    return ym+slope*(year-xm)

def score(pairs):
    errors=[actual-pred for actual,pred in pairs]
    return {"mae":sum(abs(e) for e in errors)/len(errors) if errors else 0.0,
            "rmse":math.sqrt(sum(e*e for e in errors)/len(errors)) if errors else 0.0}

def build(data):
    rows=data["rows"]; countries=data["countries"]
    by={i:{} for i in range(len(countries))}
    for row in rows: by[row[0]][row[1]]=row
    evaluation={};projections={}
    for key,metric in METRICS.items():
        idx=metric["idx"];pers=[];linear=[];folds=set()
        for ci,years in by.items():
            if not years: continue
            for year in range(2017,max(years)+1):
                current=years.get(year);previous=years.get(year-1)
                cur=current[idx] if current else None;prev=previous[idx] if previous else None
                if cur is None or prev is None: continue
                hist=[(yr,r[idx]) for yr,r in sorted(years.items()) if yr<year and r[idx] is not None][-5:]
                if len(hist)<3: continue
                pred=trend_predict(hist,year)
                if key=="renewShare": pred=max(0,min(100,pred))
                pers.append((cur,prev));linear.append((cur,pred));folds.add(year)
        ps,ls=score(pers),score(linear)
        selected="persistence" if ps["mae"]<=ls["mae"] else "linearTrend"
        evaluation[key]={"unit":metric["unit"],"n":len(pers),"folds":sorted(folds),
            "selectedModel":"Persistence baseline" if selected=="persistence" else "Linear-trend reference",
            "selectedVariant":"last observed value" if selected=="persistence" else "least-squares line over last 5 reported values",
            "selectedMae":ps["mae"] if selected=="persistence" else ls["mae"],
            "selectedRmse":ps["rmse"] if selected=="persistence" else ls["rmse"],
            "baselines":{"persistenceBaseline":ps,"linearTrend":ls},"candidates":[],"selectedKey":selected}
        country_paths={}
        for ci,(name,_,_) in enumerate(countries):
            observed=[(yr,r[idx]) for yr,r in sorted(by[ci].items()) if r[idx] is not None]
            if not observed: continue
            history=observed[-5:];last_year,last_value=observed[-1]
            path=[]
            for year in range(last_year+1,2031):
                if selected=="persistence" or len(history)<2: value=last_value
                else: value=trend_predict(history,year)
                if key=="renewShare": value=max(0,min(100,value))
                else: value=max(0,value)
                path.append([year,round(value,2)])
            country_paths[name]=path
        projections[key]=country_paths
    method={"validation":"One-step-ahead pooled evaluation for target years 2017 through the last available year; both baselines use only reported history and matched country-year pairs.",
        "features":"No learned features or external covariates. Persistence repeats the latest reported value. Linear trend is ordinary least squares on up to the last five reported values.",
        "forecast":"For each country and indicator, draw a reference path through 2030 from its last reported value. Percentages are bounded to 0–100 and other nonnegative series at 0. These are descriptive scenarios, not predictions; no interval is estimated."}
    bundle={"evaluation":evaluation,"projections":projections,"method":method}
    co2=evaluation["co2"]
    data["audit"]["forecasts"]={
        "linearTrend":{"n":co2["n"],"mae_kt":co2["baselines"]["linearTrend"]["mae"],"rmse_kt":co2["baselines"]["linearTrend"]["rmse"]},
        "persistenceBaseline":{"n":co2["n"],"mae_kt":co2["baselines"]["persistenceBaseline"]["mae"],"rmse_kt":co2["baselines"]["persistenceBaseline"]["rmse"]},
        "co2":{"selectedModel":co2["selectedModel"],"n":co2["n"],"folds":co2["folds"],"selectedMae":co2["selectedMae"],"selectedRmse":co2["selectedRmse"],
            "persistenceMae":co2["baselines"]["persistenceBaseline"]["mae"],"persistenceRmse":co2["baselines"]["persistenceBaseline"]["rmse"],
            "linearTrendMae":co2["baselines"]["linearTrend"]["mae"],"linearTrendRmse":co2["baselines"]["linearTrend"]["rmse"]},
        "renewShare":{"selectedModel":evaluation["renewShare"]["selectedModel"],"n":evaluation["renewShare"]["n"],"folds":evaluation["renewShare"]["folds"],
            "selectedMae":evaluation["renewShare"]["selectedMae"],"selectedRmse":evaluation["renewShare"]["selectedRmse"],
            "persistenceMae":evaluation["renewShare"]["baselines"]["persistenceBaseline"]["mae"],"persistenceRmse":evaluation["renewShare"]["baselines"]["persistenceBaseline"]["rmse"],
            "linearTrendMae":evaluation["renewShare"]["baselines"]["linearTrend"]["mae"],"linearTrendRmse":evaluation["renewShare"]["baselines"]["linearTrend"]["rmse"]}}
    return bundle,data

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--data",default=ROOT/"src/data/data.json")
    ap.add_argument("--output",default=ROOT/"src/data/forecast-models.json")
    a=ap.parse_args()
    data_path=Path(a.data)
    data=json.loads(data_path.read_text(encoding="utf-8"))
    bundle,data=build(data)
    Path(a.output).parent.mkdir(parents=True,exist_ok=True)
    Path(a.output).write_text(json.dumps(bundle,separators=(",",":"),ensure_ascii=False),encoding="utf-8")
    data_path.write_text(json.dumps(data,separators=(",",":"),ensure_ascii=False),encoding="utf-8")
    print(json.dumps({"output":str(a.output),"evaluations":bundle["evaluation"],"candidates":0,"projections":{k:len(v) for k,v in bundle["projections"].items()}},indent=2))
if __name__=="__main__":
    main()
