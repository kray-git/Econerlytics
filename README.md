# Econerlytics — An Exploratory Global Energy Sustainability Transitions Project
Econerlytics is an interactive data analysis project that uses the Global Data Sustainable Energy dataset from World Bank and Kaggle exploring the relationship between energy transitions,  environmental impacts and sustainable development across countries leveraging machine  learning and statistical frameworks.

Rather than functioning as a conventional analytics dashboard, Econerlytics serves as an interactive research platform where visitors can explore global trends, compare countries, investigate trade-offs between indicators, and examine potential future trajectories.

## Highlights

- **Dataset panel**: 4,576 country-year rows across 176 entities covering **2000–2025**, merging World Bank WDI indicator series (with CO₂e coverage through 2024 via `EN.GHG.CO2.MT.CE.AR5`) with the Kaggle *Global Data on Sustainable Energy* dataset (Ansh Tanwar).
- **Project framework**: Structured around Environmental Impact, Energy Transitions, Economic Sustainability, and Energy & Social Development.
- **Tree-only forecasting**: Evaluates Random Forest, Extra Trees, Hist Gradient Boosting, Gradient Boosting, and XGBoost under expanding-window walk-forward validation, projecting the best-performing tree per target through 2030.
- **Transparent metrics**: Displays MAE/RMSE for every candidate tree alongside persistence and linear-trend baselines in the Forecast Lab UI.
- **Reproducibility pipeline**: End-to-end data rebuilding, CSV export, and model training via standalone Python scripts and Colab notebooks.
- **Automated testing**: Panel integrity and forecast artifact validation via `tests/test_data_and_forecasts.py`.

## Project Research Framework & Core Explorations

The platform organizes historical and predictive analysis across four interconnected pillars:

1. **Energy Consumption & Environmental Impact**: Tracks how national CO₂e emissions, primary energy consumption, and carbon intensity evolve alongside economic activity.
2. **Energy Transition & Sustainability**: Examines renewable energy adoption rates versus fossil fuel electricity generation, energy efficiency improvements, and *The Energy Transition Gap*.
3. **Economic Growth & Energy Sustainability**: Investigates *Economic-Environmental Decoupling* (absolute decoupling, relative decoupling, no observed decoupling, or economic contraction) by comparing GDP growth against emissions growth.
4. **Energy Access & Social Development**: Analyzes *The Energy Inclusion Gap* by comparing electricity access against clean cooking fuel access and financial flows to developing countries.

## Methodology

### 1. Data Preparation & Feature Engineering
- **Audit & Cleaning**: Standardizes country identifiers and column names, validates numerical ranges, and retains missing observations as empty/null values rather than zero-filling.
- **Derived Indicators**: Computes annual changes, growth rates, renewable-to-fossil generation ratios, carbon intensity relative to GDP, access gaps, and decoupling classifications.
- **Static-First Architecture**: Precomputes historical summaries, statistical outputs, and machine learning projections in Python and exports them to JSON (`src/data/`) so the React frontend renders interactively without requiring a live Python backend.

### 2. Comparative Analysis
- **Exploratory & Descriptive**: Evaluates variable distributions, regional averages, outliers, and multi-decade temporal trajectories.
- **Comparative & Inferential**: Compares countries, geographic regions, and energy generation structures using Pearson/Spearman correlations, linear regressions, and time-series analysis, explicitly distinguishing statistical association from causation.
- **Data Storytelling**: Frames key discoveries around *What the data shows*, *Why it matters*, and *What could be done* displayed as illustrative interpretations.

### 3. Predictive Machine Learning & Validation
- **Candidate Models**: Trains tree-based regressors (Random Forest, Extra Trees, Hist Gradient Boosting, Gradient Boosting, and XGBoost) to forecast national CO₂e (kt) and Renewable Energy Share (%).
- **Walk-Forward Validation**: Uses expanding-window chronological splits to prevent future-data leakage and evaluates models using Mean Absolute Error (MAE) and Root Mean Squared Error (RMSE) against persistence and linear-trend baselines.

### Selected Models (Current Artifact)

| Target | Selected tree | Variant | Walk-forward MAE |
| :--- | :--- | :--- | :--- |
| **CO₂e (kt)** | Gradient Boosting | native-scale | ~9,824 kt |
| **Renewable share (%)** | Random Forest | native-scale | ~1.25 pp |

*Note: Production forecast paths use the **best tree only**.*

## Quick Start (Frontend)

Install dependencies and start the local development server:

```bash
npm install
npm run dev
```

Typecheck, build, or preview the production bundle:

```bash
npm run typecheck
npm run build
npm run preview
```

## Train / Refresh Tree Forecasts

Regenerate model artifacts locally:

```bash
pip install -r requirements.txt
python scripts/train_tree_forecasts.py
# Writes src/data/forecast-models.json and updates audit.forecasts in src/data/data.json
```

Alternatively, open `notebooks/train_tree_forecasts.ipynb` in Google Colab, upload `src/data/data.json`, and download the generated `forecast-models.json`.

## Tests

Run the test suite to verify panel integrity and forecast artifacts:

```bash
pip install pytest scikit-learn xgboost pandas numpy
python -m pytest tests/ -v
```

## Project Layout

```text
sustainability-transitions/
├── src/
│   ├── App.tsx                 # React research UI
│   ├── main.tsx
│   ├── styles.css
│   └── data/
│       ├── data.json           # Enriched 2000–2025 dataset panel
│       └── forecast-models.json
├── scripts/
│   ├── train_tree_forecasts.py # Tree training + projection
│   ├── build_data.py           # Panel dataset rebuild (stdlib)
│   ├── build_forecast.py       # Legacy baseline-only helper
│   └── export_csv.py
├── notebooks/
│   └── train_tree_forecasts.ipynb
├── tests/
│   └── test_data_and_forecasts.py
├── inputs/                     # Source snapshots + provenance
├── data/
│   └── processed-panel.csv
├── requirements.txt
├── package.json
└── NOTICE.md
```

## Dataset (CSV)

A flat-file export of the hybrid dataset panel is available in the repository:

- **`data/processed-panel.csv`** — 4,576 rows, UTF-8 BOM, empty cells for missing values.
- **Documentation** — Column dictionary and rebuild steps are detailed in `data/README.md`.
- **Rebuild** — Regenerate the CSV anytime using `python scripts/export_csv.py`.

## Limitations & Data Notes

- **Scope of Emissions**: CO₂e is measured as a **national total (kt)** rather than per capita, and does not represent all greenhouse gases or comprehensive climate/biodiversity impacts.
- **Series Coverage**: Kaggle electricity generation series (TWh) end in 2020, whereas enriched World Bank indicators extend further (CO₂e through 2024).
- **Missing Data**: Missing observations are preserved as null/empty and are never zero-filled.
- **Forecast Uncertainty**: Machine learning projections (through 2030) are conditional estimates based on historical patterns rather than definitive outcomes. No SHAP or post-hoc explanation layer is included; models are benchmarked strictly via walk-forward MAE and RMSE.
- **Attribution & Licensing**: See `NOTICE.md` for dataset attribution and license caveats (certain World Bank indicator series carry CC BY-NC terms).

## Deployment

See `DEPLOYMENT.md` for full instructions. For **Vercel**, configure the project with:
- **Install Command**: `npm install`
- **Build Command**: `npm run build`
- **Output Directory**: `public`
