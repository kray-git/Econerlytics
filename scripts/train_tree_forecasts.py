#!/usr/bin/env python3
"""
Train tree-based forecast models for CO2 and renewable-share on the enriched panel.

Models evaluated (walk-forward, one-year-ahead):
  - Random Forest
  - Extra Trees
  - Hist Gradient Boosting
  - Gradient Boosting
  - XGBoost

Baselines (for comparison only; not selected as the production model):
  - Persistence
  - Short linear trend (last ≤5 observed points)

The lowest-MAE tree model per target is refit on all eligible history and
projected recursively through 2030. Results are written to
src/data/forecast-models.json for the frontend.

Usage:
  python scripts/train_tree_forecasts.py
  python scripts/train_tree_forecasts.py --data src/data/data.json --out src/data/forecast-models.json
"""
from __future__ import annotations

import argparse
import json
import math
import warnings
from collections import defaultdict
from pathlib import Path

import numpy as np
from sklearn.ensemble import (
    ExtraTreesRegressor,
    GradientBoostingRegressor,
    HistGradientBoostingRegressor,
    RandomForestRegressor,
)
from sklearn.preprocessing import LabelEncoder

warnings.filterwarnings("ignore", category=UserWarning)
warnings.filterwarnings("ignore", category=FutureWarning)

try:
    from xgboost import XGBRegressor
    HAS_XGB = True
except ImportError:
    HAS_XGB = False

ROOT = Path(__file__).resolve().parents[1]

# Row layout from build_data.py / data.json
IDX_COUNTRY = 0
IDX_YEAR = 1
IDX_CO2 = 2
IDX_RENEW_SHARE = 3

TARGETS = {
    "co2": {
        "idx": IDX_CO2,
        "unit": "kt CO₂e",
        "log1p": True,
        "lower": 0.0,
        "upper": None,
    },
    "renewShare": {
        "idx": IDX_RENEW_SHARE,
        "unit": "percentage points",
        "log1p": False,
        "lower": 0.0,
        "upper": 100.0,
    },
}

# Walk-forward origins: fit through origin, predict origin+1
# Later folds so lag history is available on the enriched panel
FOLD_ORIGINS = [2018, 2019, 2020, 2021, 2022]  # predict 2019..2023
N_LAGS = 3
RANDOM_STATE = 42
N_ESTIMATORS = 60
MAX_DEPTH = 6


def load_panel(path: Path):
    data = json.loads(path.read_text(encoding="utf-8"))
    countries = data["countries"]  # [name, lat, lon]
    rows = data["rows"]  # [ci, year, ...metrics]
    by_country: dict[int, dict[int, list]] = defaultdict(dict)
    for r in rows:
        by_country[r[IDX_COUNTRY]][r[IDX_YEAR]] = r
    return data, countries, by_country


def safe_float(x):
    if x is None:
        return None
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


def build_feature_row(
    ci: int,
    year: int,
    history: dict[int, list],
    target_idx: int,
    use_log_lags: bool,
):
    """Features available strictly before `year` (no leakage).

    Uses integer country id (trees split on it) instead of a 176-dim one-hot
    to keep training fast and memory light.
    """
    observed = sorted(
        (y, safe_float(history[y][target_idx]))
        for y in history
        if y < year and safe_float(history[y][target_idx]) is not None
    )
    if len(observed) < 1:
        return None, None

    lags = []
    gaps = []
    for k in range(1, N_LAGS + 1):
        if len(observed) >= k:
            y_k, v_k = observed[-k]
            lags.append(math.log1p(max(v_k, 0.0)) if use_log_lags else v_k)
            gaps.append(float(year - y_k))
        else:
            lags.append(0.0)
            gaps.append(0.0)

    delta1 = 0.0
    delta2 = 0.0
    if len(observed) >= 2:
        v0, v1 = observed[-1][1], observed[-2][1]
        if use_log_lags:
            delta1 = math.log1p(max(v0, 0.0)) - math.log1p(max(v1, 0.0))
        else:
            delta1 = v0 - v1
    if len(observed) >= 3:
        v0, v2 = observed[-1][1], observed[-3][1]
        if use_log_lags:
            delta2 = math.log1p(max(v0, 0.0)) - math.log1p(max(v2, 0.0))
        else:
            delta2 = v0 - v2

    last_y, last_v = observed[-1]
    feat = np.array(
        [float(ci), float(year), float(last_y), float(year - last_y), *lags, *gaps, delta1, delta2],
        dtype=np.float64,
    )
    return feat, last_v


def collect_fold_data(
    by_country,
    n_countries: int,
    target_idx: int,
    origin: int,
    country_encoder: LabelEncoder,
    use_log_target: bool,
    use_log_lags: bool,
):
    """Train set: all (country, year) with year <= origin and target observed.
    Test set: year == origin+1 with target observed and at least one prior lag.
    """
    X_train, y_train = [], []
    X_test, y_test, test_meta = [], [], []

    for ci, history in by_country.items():
        years = sorted(history.keys())
        for year in years:
            target = safe_float(history[year][target_idx])
            if target is None:
                continue
            feat, _ = build_feature_row(
                ci, year, history, target_idx, use_log_lags
            )
            if feat is None:
                continue
            y_val = math.log1p(max(target, 0.0)) if use_log_target else target
            if year <= origin:
                X_train.append(feat)
                y_train.append(y_val)
            elif year == origin + 1:
                X_test.append(feat)
                y_test.append(target)  # always native scale for metrics
                test_meta.append((ci, year))

    if not X_train or not X_test:
        return None
    return (
        np.asarray(X_train),
        np.asarray(y_train),
        np.asarray(X_test),
        np.asarray(y_test),
        test_meta,
    )


def invert_target(pred, use_log: bool, lower, upper):
    if use_log:
        pred = np.expm1(pred)
    pred = np.maximum(pred, lower if lower is not None else -np.inf)
    if upper is not None:
        pred = np.minimum(pred, upper)
    return pred


def mae_rmse(y_true, y_pred):
    err = y_true - y_pred
    return float(np.mean(np.abs(err))), float(np.sqrt(np.mean(err ** 2)))


def make_models():
    models = {
        "Random Forest": lambda: RandomForestRegressor(
            n_estimators=N_ESTIMATORS,
            max_depth=MAX_DEPTH,
            min_samples_leaf=2,
            n_jobs=-1,
            random_state=RANDOM_STATE,
        ),
        "Extra Trees": lambda: ExtraTreesRegressor(
            n_estimators=N_ESTIMATORS,
            max_depth=MAX_DEPTH,
            min_samples_leaf=2,
            n_jobs=-1,
            random_state=RANDOM_STATE,
        ),
        "Hist Gradient Boosting": lambda: HistGradientBoostingRegressor(
            max_depth=MAX_DEPTH,
            max_iter=N_ESTIMATORS,
            learning_rate=0.08,
            random_state=RANDOM_STATE,
        ),
        "Gradient Boosting": lambda: GradientBoostingRegressor(
            n_estimators=N_ESTIMATORS,
            max_depth=4,
            learning_rate=0.08,
            random_state=RANDOM_STATE,
        ),
    }
    if HAS_XGB:
        models["XGBoost"] = lambda: XGBRegressor(
            n_estimators=N_ESTIMATORS,
            max_depth=MAX_DEPTH,
            learning_rate=0.08,
            subsample=0.9,
            colsample_bytree=0.9,
            random_state=RANDOM_STATE,
            n_jobs=-1,
            verbosity=0,
        )
    return models


def evaluate_trees(by_country, n_countries, target_key, target_cfg):
    target_idx = target_cfg["idx"]
    use_log = target_cfg["log1p"]
    lower, upper = target_cfg["lower"], target_cfg["upper"]
    models_factory = make_models()

    # Accumulate predictions across folds for each model variant
    # Variants: native-scale target vs log1p target (for CO2 both; renew only native)
    variants = [("native-scale target", False)]
    if use_log:
        variants.append(("log1p target", True))

    results = {
        name: {variant: {"pairs": []} for variant, _ in variants}
        for name in models_factory
    }
    fold_years = []

    for origin in FOLD_ORIGINS:
        for variant_name, log_target in variants:
            pack = collect_fold_data(
                by_country,
                n_countries,
                target_idx,
                origin,
                None,
                log_target,
                use_log,  # lag transform follows target family
            )
            if pack is None:
                continue
            X_tr, y_tr, X_te, y_te, _meta = pack
            if len(X_tr) < 50 or len(X_te) < 5:
                continue
            fold_years.append(origin + 1)
            for name, factory in models_factory.items():
                model = factory()
                model.fit(X_tr, y_tr)
                raw = model.predict(X_te)
                pred = invert_target(raw, log_target, lower, upper)
                for yt, yp in zip(y_te, pred):
                    results[name][variant_name]["pairs"].append((float(yt), float(yp)))

    candidates = []
    for name in models_factory:
        best_for_model = None
        for variant_name, _ in variants:
            pairs = results[name][variant_name]["pairs"]
            if len(pairs) < 10:
                continue
            y_true = np.array([p[0] for p in pairs])
            y_pred = np.array([p[1] for p in pairs])
            mae, rmse = mae_rmse(y_true, y_pred)
            entry = {
                "name": name,
                "variant": variant_name,
                "mae": mae,
                "rmse": rmse,
                "n": int(len(pairs)),
            }
            if best_for_model is None or mae < best_for_model["mae"]:
                best_for_model = entry
        if best_for_model is not None:
            candidates.append(best_for_model)

    candidates.sort(key=lambda c: c["mae"])
    folds = sorted(set(fold_years))
    return candidates, folds


def persistence_and_trend(by_country, target_idx, folds, lower, upper):
    """Same fold years as trees for a fair baseline comparison."""
    pers_pairs, trend_pairs = [], []
    fold_set = set(folds)
    for ci, history in by_country.items():
        years = sorted(y for y in history if safe_float(history[y][target_idx]) is not None)
        vals = {y: safe_float(history[y][target_idx]) for y in years}
        for year in years:
            if year not in fold_set:
                continue
            prevs = [vals[y] for y in years if y < year]
            if not prevs:
                continue
            actual = vals[year]
            # persistence
            pers_pairs.append((actual, prevs[-1]))
            # linear trend on last ≤5
            hist = [(y, vals[y]) for y in years if y < year][-5:]
            if len(hist) >= 2:
                xs = np.array([h[0] for h in hist], dtype=float)
                ys = np.array([h[1] for h in hist], dtype=float)
                xm, ym = xs.mean(), ys.mean()
                den = ((xs - xm) ** 2).sum()
                slope = ((xs - xm) * (ys - ym)).sum() / den if den else 0.0
                pred = ym + slope * (year - xm)
            else:
                pred = prevs[-1]
            if lower is not None:
                pred = max(pred, lower)
            if upper is not None:
                pred = min(pred, upper)
            trend_pairs.append((actual, pred))

    def score(pairs):
        if not pairs:
            return {"mae": 0.0, "rmse": 0.0, "n": 0}
        yt = np.array([p[0] for p in pairs])
        yp = np.array([p[1] for p in pairs])
        mae, rmse = mae_rmse(yt, yp)
        return {"mae": mae, "rmse": rmse, "n": len(pairs)}

    return score(pers_pairs), score(trend_pairs)


def project_country(
    ci,
    history,
    target_idx,
    model,
    use_log_target,
    use_log_lags,
    lower,
    upper,
    last_year,
    horizon_end=2030,
):
    """Recursive projection using the fitted global model."""
    series = {
        y: safe_float(history[y][target_idx])
        for y in history
        if safe_float(history[y][target_idx]) is not None
    }
    if not series:
        return []
    path = []
    for year in range(last_year + 1, horizon_end + 1):
        synth = {}
        for y, v in series.items():
            row = [0] * 20
            row[IDX_YEAR] = y
            row[target_idx] = v
            synth[y] = row
        feat, _ = build_feature_row(ci, year, synth, target_idx, use_log_lags)
        if feat is None:
            pred = series[max(series)]
        else:
            raw = model.predict(feat.reshape(1, -1))[0]
            pred = float(invert_target(np.array([raw]), use_log_target, lower, upper)[0])
        series[year] = pred
        path.append([year, round(pred, 2)])
    return path


def fit_final_and_project(
    by_country,
    n_countries,
    target_key,
    target_cfg,
    selected_name,
    selected_variant,
):
    target_idx = target_cfg["idx"]
    use_log_target = "log1p" in selected_variant
    use_log_lags = target_cfg["log1p"]
    lower, upper = target_cfg["lower"], target_cfg["upper"]

    X, y = [], []
    for ci, history in by_country.items():
        for year in sorted(history.keys()):
            target = safe_float(history[year][target_idx])
            if target is None:
                continue
            feat, _ = build_feature_row(ci, year, history, target_idx, use_log_lags)
            if feat is None:
                continue
            y_val = math.log1p(max(target, 0.0)) if use_log_target else target
            X.append(feat)
            y.append(y_val)

    X = np.asarray(X)
    y = np.asarray(y)
    factory = make_models()[selected_name]
    model = factory()
    model.fit(X, y)

    projections = {}
    for ci, history in by_country.items():
        observed_years = [
            y for y in history if safe_float(history[y][target_idx]) is not None
        ]
        if not observed_years:
            continue
        last_year = max(observed_years)
        path = project_country(
            ci,
            history,
            target_idx,
            model,
            use_log_target,
            use_log_lags,
            lower,
            upper,
            last_year,
        )
        projections[ci] = path
    return model, projections


def run(data_path: Path, out_path: Path):
    data, countries, by_country = load_panel(data_path)
    n_countries = len(countries)
    print(f"Loaded {n_countries} countries, {len(data['rows'])} rows from {data_path}")

    evaluation = {}
    projections = {}
    models_factory = make_models()
    print("Models:", list(models_factory.keys()))

    for target_key, target_cfg in TARGETS.items():
        print(f"\n=== Evaluating {target_key} ===")
        candidates, folds = evaluate_trees(
            by_country, n_countries, target_key, target_cfg
        )
        if not candidates:
            raise RuntimeError(f"No valid tree candidates for {target_key}")

        pers, trend = persistence_and_trend(
            by_country,
            target_cfg["idx"],
            folds,
            target_cfg["lower"],
            target_cfg["upper"],
        )

        best = candidates[0]
        print(f"  Best tree: {best['name']} ({best['variant']})  MAE={best['mae']:.4f}")
        print(f"  Persistence MAE={pers['mae']:.4f}  LinearTrend MAE={trend['mae']:.4f}")
        print(f"  Folds: {folds}  n_pairs≈{best['n']}")

        evaluation[target_key] = {
            "unit": target_cfg["unit"],
            "n": best["n"],
            "folds": folds,
            "selectedModel": best["name"],
            "selectedVariant": best["variant"],
            "selectedMae": best["mae"],
            "selectedRmse": best["rmse"],
            "selectedKey": best["name"].replace(" ", ""),
            "baselines": {
                "persistenceBaseline": {
                    "mae": pers["mae"],
                    "rmse": pers["rmse"],
                    "n": pers["n"],
                },
                "linearTrend": {
                    "mae": trend["mae"],
                    "rmse": trend["rmse"],
                    "n": trend["n"],
                },
            },
            "candidates": [
                {
                    "name": c["name"],
                    "variant": c["variant"],
                    "mae": c["mae"],
                    "rmse": c["rmse"],
                }
                for c in candidates
            ],
        }

        print(f"  Fitting final {best['name']} and projecting to 2030…")
        _, proj_by_ci = fit_final_and_project(
            by_country,
            n_countries,
            target_key,
            target_cfg,
            best["name"],
            best["variant"],
        )
        projections[target_key] = {
            countries[ci][0]: path for ci, path in proj_by_ci.items() if path
        }

    method = {
        "validation": (
            "Expanding-window one-year walk-forward. For each origin in "
            f"{FOLD_ORIGINS[0]}–{FOLD_ORIGINS[-1]}, fit global tree models on "
            "observed country-year targets through that origin, then predict the "
            "next year. Only lagged values available before the target year are "
            "features. Predictions are clamped to physical bounds."
        ),
        "features": (
            f"Integer country id (tree-split), year, last observation year, gap, "
            f"last {N_LAGS} observed values (log1p for CO₂ variants), gaps to those "
            "observations, and two recent level changes. Missing years are "
            "represented by observation gaps rather than imputed values."
        ),
        "forecast": (
            "Winning tree per indicator is refit on all eligible reported history "
            "and recursively projected from the country's last reported year "
            "through 2030. No prediction intervals; future trajectories can "
            "flatten because trees do not extrapolate beyond learned splits."
        ),
        "models": list(models_factory.keys()),
        "randomState": RANDOM_STATE,
        "nEstimators": N_ESTIMATORS,
        "panel": {
            "source": "World Bank WDI + Kaggle Global Data on Sustainable Energy",
            "yearMin": data["audit"]["yearMin"],
            "yearMax": data["audit"]["yearMax"],
            "rows": data["audit"]["rows"],
            "entities": data["audit"]["entities"],
        },
    }

    bundle = {
        "evaluation": evaluation,
        "projections": projections,
        "method": method,
    }

    # Update audit.forecasts with tree summary for compatibility
    co2_ev = evaluation["co2"]
    data.setdefault("audit", {}).setdefault("forecasts", {})
    data["audit"]["forecasts"]["selectedTree"] = {
        "model": co2_ev["selectedModel"],
        "variant": co2_ev["selectedVariant"],
        "n": co2_ev["n"],
        "mae_kt": co2_ev["selectedMae"],
        "rmse_kt": co2_ev["selectedRmse"],
        "folds": co2_ev["folds"],
    }
    data["audit"]["forecasts"]["persistenceBaseline"] = {
        "n": co2_ev["baselines"]["persistenceBaseline"]["n"],
        "mae_kt": co2_ev["baselines"]["persistenceBaseline"]["mae"],
        "rmse_kt": co2_ev["baselines"]["persistenceBaseline"]["rmse"],
    }
    data["audit"]["forecasts"]["linearTrend"] = {
        "n": co2_ev["baselines"]["linearTrend"]["n"],
        "mae_kt": co2_ev["baselines"]["linearTrend"]["mae"],
        "rmse_kt": co2_ev["baselines"]["linearTrend"]["rmse"],
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(bundle, indent=2), encoding="utf-8")
    print(f"\nWrote {out_path}")

    # Also refresh data.json audit forecasts so frontend audit stays consistent
    data_path.write_text(json.dumps(data), encoding="utf-8")
    print(f"Updated audit.forecasts in {data_path}")

    return bundle


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--data",
        type=Path,
        default=ROOT / "src" / "data" / "data.json",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=ROOT / "src" / "data" / "forecast-models.json",
    )
    args = parser.parse_args()
    run(args.data, args.out)


if __name__ == "__main__":
    main()
