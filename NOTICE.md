# Data notices, attribution and license terms

## World Bank Open Data series

The application uses World Bank API country-indicator observations for the codes below. 

| App field | Indicator and series page | Attribution / contributing data source | License note |
|---|---|---|---|
| CO₂e national total | [`EN.GHG.CO2.MT.CE.AR5`](https://data.worldbank.org/indicator/EN.GHG.CO2.MT.CE.AR5) | The World Bank: World Development Indicators: EDGAR Community GHG Database, Joint Research Centre (JRC), European Commission; International Energy Agency (IEA) | World Bank Open Data terms; check the source terms before commercial reuse |
| Renewable share of final energy | [`EG.FEC.RNEW.ZS`](https://data.worldbank.org/indicator/EG.FEC.RNEW.ZS) | The World Bank: World Development Indicators: IEA Energy Statistics Data Browser, International Energy Agency | World Bank Open Data terms; check source terms before commercial reuse |
| Energy use per capita | [`EG.USE.PCAP.KG.OE`](https://data.worldbank.org/indicator/EG.USE.PCAP.KG.OE) | The World Bank: World Development Indicators: IEA Energy Statistics Data Browser, International Energy Agency | World Bank Open Data terms; check source terms before commercial reuse |
| Energy intensity | [`EG.EGY.PRIM.PP.KD`](https://data.worldbank.org/indicator/EG.EGY.PRIM.PP.KD) | The World Bank: World Development Indicators: Tracking SDG 7, The Energy Progress Report (IEA, IRENA, UN Statistics Division, World Bank and WHO) | **CC BY-NC 3.0 IGO** is stated in indicator source metadata; non-commercial terms apply |
| GDP per capita | [`NY.GDP.PCAP.KD`](https://data.worldbank.org/indicator/NY.GDP.PCAP.KD) | The World Bank: World Development Indicators: country official statistics / national statistical organizations and central banks; OECD national accounts; World Bank staff estimates | World Bank Open Data terms; retain attribution |
| GDP growth | [`NY.GDP.MKTP.KD.ZG`](https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG) | The World Bank: World Development Indicators: country official statistics / national statistical organizations and central banks; OECD national accounts; World Bank staff estimates | World Bank Open Data terms; retain attribution |
| Access to electricity | [`EG.ELC.ACCS.ZS`](https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS) | The World Bank: World Development Indicators: SDG 7.1.1 Electrification Dataset, World Bank / ESMAP | World Bank Open Data terms; the indicator metadata identifies the ESMAP source dataset |
| Clean cooking access | [`EG.CFT.ACCS.ZS`](https://data.worldbank.org/indicator/EG.CFT.ACCS.ZS) | The World Bank: World Development Indicators: Tracking SDG 7, The Energy Progress Report (IEA, IRENA, UNSD, World Bank and WHO) | **CC BY-NC 3.0 IGO** is stated in indicator source metadata; non-commercial terms apply |
| Fossil fuel energy share | [`EG.USE.COMM.FO.ZS`](https://data.worldbank.org/indicator/EG.USE.COMM.FO.ZS) | The World Bank: World Development Indicators: IEA Energy Statistics Data Browser, International Energy Agency | World Bank Open Data terms; check source terms before commercial reuse |
| Renewable electricity output share | [`EG.ELC.RNEW.ZS`](https://data.worldbank.org/indicator/EG.ELC.RNEW.ZS) | The World Bank: World Development Indicators: IEA Energy Statistics Data Browser, International Energy Agency | World Bank Open Data terms; check source terms before commercial reuse |
| Fossil electricity output share | [`EG.ELC.FOSL.ZS`](https://data.worldbank.org/indicator/EG.ELC.FOSL.ZS) | The World Bank: World Development Indicators: IEA Energy Statistics Data Browser, International Energy Agency | World Bank Open Data terms; check source terms before commercial reuse |
| Nuclear electricity output share | [`EG.ELC.NUCL.ZS`](https://data.worldbank.org/indicator/EG.ELC.NUCL.ZS) | The World Bank: World Development Indicators: IEA Energy Statistics Data Browser, International Energy Agency | World Bank Open Data terms; check source terms before commercial reuse |


### World Bank-specific transformations and coverage

- CO₂ source values are **Mt CO₂e**, excluding LULUCF and standardized with IPCC AR5 global-warming-potential factors. The application converts Mt to kt by multiplying by 1,000. Values remain national totals, not per-capita emissions.
- `EG.EGY.PRIM.PP.KD` uses MJ per 2021 PPP GDP dollar. `EG.USE.PCAP.KG.OE` uses kg oil equivalent per capita. GDP per capita is constant 2015 US$ per person.
- The app's low-carbon electricity share is a derived sum of the World Bank renewable and nuclear electricity shares, and is left null if either input is missing.
- Country labels were matched using reviewed World Bank name aliases. The source label “Congo” was left unmapped because the match is ambiguous. French Guiana and Nauru have no corresponding World Bank country-series match in this panel. These entities remain in the panel; the affected World Bank values remain null.
- Missing values are not imputed, interpolated or carried forward. Annual country medians are unweighted and must not be interpreted as population-weighted global rates.

## Kaggle dataset

The supplemental historical fields come from **Global Data on Sustainable Energy** by **Ansh Tanwar** (`anshtanwar`):

- Kaggle dataset: https://www.kaggle.com/datasets/anshtanwar/global-data-on-sustainable-energy
- Author's CSV mirror: https://github.com/AnshTanwar/Global-Data-on-Sustainable-Energy
- The Kaggle dataset page lists **Creative Commons Attribution 4.0 International (CC BY 4.0)**. Credit: “Ansh Tanwar, Global Data on Sustainable Energy, Kaggle.” Keep the attribution and link when reusing or redistributing permitted material.
- Kaggle-derived fields retained as supplements include electricity generation by source (TWh), renewable generating capacity (watts per person), financial flows to developing countries (US$), coordinates and source-only context fields. The original source panel has 47 entity-year gaps; those Kaggle-derived fields stay null for those gaps even when a World Bank observation exists for the same entity-year.

This application-ready bundle is a transformed, combined dataset; it is not a copy of the full Kaggle CSV. The bundle combines source terms, including the two CC BY-NC 3.0 IGO World Bank indicators above. **The combination is not a grant of commercial reuse rights.**

## Attribution and endorsement

World Bank branding or data attribution does not imply that the World Bank, its Executive Directors, or the countries they represent endorse this project or its interpretations. Kaggle attribution does not imply endorsement by Ansh Tanwar beyond the dataset license.

