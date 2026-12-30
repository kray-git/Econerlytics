"""Tests for panel integrity and tree-forecast artifacts."""
from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "src" / "data" / "data.json"
FORECAST_PATH = ROOT / "src" / "data" / "forecast-models.json"

TREE_NAMES = {
    "Random Forest",
    "Extra Trees",
    "Hist Gradient Boosting",
    "Gradient Boosting",
    "XGBoost",
}


@pytest.fixture(scope="module")
def panel():
    assert DATA_PATH.exists(), f"missing {DATA_PATH}"
    return json.loads(DATA_PATH.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def forecasts():
    assert FORECAST_PATH.exists(), f"missing {FORECAST_PATH}"
    return json.loads(FORECAST_PATH.read_text(encoding="utf-8"))


# ── Panel / data.json ────────────────────────────────────────────────────────

def test_panel_has_required_keys(panel):
    for key in ("countries", "rows", "annual", "audit", "clusters"):
        assert key in panel


def test_panel_country_count(panel):
    assert len(panel["countries"]) == panel["audit"]["entities"] == 176


def test_panel_row_count_and_years(panel):
    audit = panel["audit"]
    assert audit["rows"] == len(panel["rows"])
    assert audit["yearMin"] == 2000
    assert audit["yearMax"] >= 2024  # enriched panel extends past Kaggle 2020
    assert audit["rows"] >= 4500


def test_panel_no_duplicate_entity_year(panel):
    keys = [(r[0], r[1]) for r in panel["rows"]]
    assert len(keys) == len(set(keys))
    assert panel["audit"]["duplicateEntityYear"] == 0


def test_panel_row_width(panel):
    # country_idx, year + 18 metrics
    assert all(len(r) == 20 for r in panel["rows"])


def test_panel_co2_coverage(panel):
    audit = panel["audit"]
    assert audit["completeCO2rows"] > 4000
    assert audit["co2LatestYear"] >= 2023


def test_panel_sources_metadata(panel):
    meta = panel.get("metadata") or {}
    sources = meta.get("sources") or {}
    assert "worldBank" in sources or audit_has_wb_signal(panel)


def audit_has_wb_signal(panel) -> bool:
    # Enriched panel has years beyond 2020 in the rectangular layout
    return panel["audit"]["yearMax"] > 2020


# ── forecast-models.json ─────────────────────────────────────────────────────

def test_forecast_bundle_keys(forecasts):
    assert set(forecasts.keys()) >= {"evaluation", "projections", "method"}


def test_forecast_targets_present(forecasts):
    assert "co2" in forecasts["evaluation"]
    assert "renewShare" in forecasts["evaluation"]
    assert "co2" in forecasts["projections"]
    assert "renewShare" in forecasts["projections"]


def test_selected_models_are_trees(forecasts):
    for key in ("co2", "renewShare"):
        selected = forecasts["evaluation"][key]["selectedModel"]
        assert selected in TREE_NAMES, f"{key} selected non-tree model: {selected}"


def test_candidates_are_trees_only(forecasts):
    for key in ("co2", "renewShare"):
        cands = forecasts["evaluation"][key]["candidates"]
        assert len(cands) >= 3
        for c in cands:
            assert c["name"] in TREE_NAMES
            assert isinstance(c["mae"], (int, float)) and c["mae"] >= 0
            assert isinstance(c["rmse"], (int, float)) and c["rmse"] >= 0


def test_baselines_documented(forecasts):
    for key in ("co2", "renewShare"):
        bl = forecasts["evaluation"][key]["baselines"]
        assert "persistenceBaseline" in bl
        assert "linearTrend" in bl
        assert bl["persistenceBaseline"]["mae"] >= 0


def test_metrics_finite(forecasts):
    for key in ("co2", "renewShare"):
        ev = forecasts["evaluation"][key]
        for field in ("selectedMae", "selectedRmse"):
            v = ev[field]
            assert isinstance(v, (int, float)) and math.isfinite(v)


def test_projections_shape(forecasts):
    for key in ("co2", "renewShare"):
        paths = forecasts["projections"][key]
        assert len(paths) >= 100
        sample = next(iter(paths.values()))
        assert isinstance(sample, list) and len(sample) >= 1
        year, value = sample[0]
        assert isinstance(year, int) and 2021 <= year <= 2030
        assert isinstance(value, (int, float)) and math.isfinite(value)


def test_projections_reach_2030(forecasts):
    for key in ("co2", "renewShare"):
        for country, path in list(forecasts["projections"][key].items())[:20]:
            years = [p[0] for p in path]
            assert max(years) == 2030, f"{key}/{country} does not reach 2030"


def test_method_documents_trees(forecasts):
    method = forecasts["method"]
    models = method.get("models") or []
    assert any("Forest" in m or "Boost" in m or "Trees" in m for m in models) or "tree" in method.get("validation", "").lower() or "tree" in method.get("forecast", "").lower()


def test_selected_is_best_candidate(forecasts):
    for key in ("co2", "renewShare"):
        ev = forecasts["evaluation"][key]
        best = min(ev["candidates"], key=lambda c: c["mae"])
        assert best["name"] == ev["selectedModel"]
        assert abs(best["mae"] - ev["selectedMae"]) < 1e-6


# ── Training script presence ─────────────────────────────────────────────────

def test_training_script_exists():
    script = ROOT / "scripts" / "train_tree_forecasts.py"
    assert script.exists()
    text = script.read_text(encoding="utf-8")
    assert "RandomForestRegressor" in text
    assert "XGBRegressor" in text or "xgboost" in text.lower()
    assert "walk-forward" in text.lower() or "FOLD_ORIGINS" in text


def test_colab_notebook_exists():
    nb = ROOT / "notebooks" / "train_tree_forecasts.ipynb"
    assert nb.exists()
    data = json.loads(nb.read_text(encoding="utf-8"))
    assert data["nbformat"] == 4
    sources = " ".join(
        "".join(c.get("source") or []) for c in data["cells"]
    )
    assert "Random Forest" in sources
    assert "walk-forward" in sources.lower() or "FOLD_ORIGINS" in sources
