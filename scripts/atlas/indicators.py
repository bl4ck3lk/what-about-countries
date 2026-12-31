"""Every statistic that the atlas shows per country. The app reads the same table from src/data/indicators.json."""
import math

# id: (subject, section, label, prefix, suffix, style, decimals, source, code, scale)
# style: "c" compact (1.4 million) for amounts, "f" full number with separators for shares and averages: only these can be compared with the world.
# A code that starts with "-" marks a figure around zero.
T = {
    # Land and climate
    "area": ("land", "Land", "Total area", "", " km²", "c", 0, "dyb", "", 1),
    "forest": ("land", "Land", "Forest", "", "% of land", "f", 1, "wb", "AG.LND.FRST.ZS", 1),
    "farmland": ("land", "Land", "Farmland and pasture", "", "% of land", "f", 1, "wb", "AG.LND.AGRI.ZS", 1),
    "arable": ("land", "Land", "Arable land", "", "% of land", "f", 1, "wb", "AG.LND.ARBL.ZS", 1),
    "protected": ("land", "Land", "Protected land", "", "% of land", "f", 1, "wb", "ER.LND.PTLD.ZS", 1),
    "rain": ("land", "Water and air", "Rain and snow", "", " mm a year", "f", 0, "wb", "AG.LND.PRCP.MM", 1),
    "water": ("land", "Water and air", "Renewable fresh water per person", "", " m³ a year", "f", 0, "wb", "ER.H2O.INTR.PC", 1),
    "stress": ("land", "Water and air", "Water withdrawn", "", "% of available supply", "f", 1, "wb", "ER.H2O.FWST.ZS", 1),
    "pm25": ("land", "Water and air", "Fine-particle air pollution", "", " µg/m³ PM2.5", "f", 1, "wb", "EN.ATM.PM25.MC.M3", 1),
    # People
    "pop": ("people", "Population", "Population", "", "", "c", 0, "wb", "SP.POP.TOTL", 1),
    "density": ("people", "Population", "Population density", "", " per km²", "f", 1, "wb", "EN.POP.DNST", 1),
    "popgrowth": ("people", "Population", "Population growth", "", "% a year", "f", 2, "wb", "-SP.POP.GROW", 1),
    "urban": ("people", "Population", "Urban population", "", "% of people", "f", 1, "wb", "SP.URB.TOTL.IN.ZS", 1),
    "median": ("people", "Population", "Median age", "", " years", "f", 1, "un", "MedianAgePop", 1),
    "young": ("people", "Population", "Under 15", "", "% of people", "f", 1, "un", "young", 1),
    "old": ("people", "Population", "Aged 65 and over", "", "% of people", "f", 1, "un", "old", 1),
    "fertility": ("people", "Population", "Births per woman", "", "", "f", 2, "un", "TFR", 1),
    "births": ("people", "Population", "Birth rate", "", " per 1,000 people", "f", 1, "un", "CBR", 1),
    "deaths": ("people", "Population", "Death rate", "", " per 1,000 people", "f", 1, "un", "CDR", 1),
    "netmig": ("people", "Population", "Net migration", "", " per 1,000 people", "f", 1, "un", "-CNMR", 1),
    "migrants": ("people", "Population", "Born abroad", "", "% of people", "f", 1, "wb", "SM.POP.TOTL.ZS", 1),
    "refugees": ("people", "Population", "Refugees from abroad", "", "", "c", 0, "unhcr", "refugees", 1),
    "displaced": ("people", "Population", "People displaced inside the country", "", "", "c", 0, "unhcr", "displaced", 1),
    "life": ("people", "Health", "Life expectancy", "", " years", "f", 1, "un", "LEx", 1),
    "infant": ("people", "Health", "Infant deaths", "", " per 1,000 births", "f", 1, "wb", "SP.DYN.IMRT.IN", 1),
    "maternal": ("people", "Health", "Maternal deaths", "", " per 100,000 births", "f", 0, "wb", "SH.STA.MMRT", 1),
    "doctors": ("people", "Health", "Doctors", "", " per 1,000 people", "f", 2, "wb", "SH.MED.PHYS.ZS", 1),
    "beds": ("people", "Health", "Hospital beds", "", " per 1,000 people", "f", 1, "wb", "SH.MED.BEDS.ZS", 1),
    "healthspend": ("people", "Health", "Health spending", "", "% of GDP", "f", 1, "wb", "SH.XPD.CHEX.GD.ZS", 1),
    "underfed": ("people", "Health", "Undernourished", "", "% of people", "f", 1, "wb", "SN.ITK.DEFC.ZS", 1),
    "overweight": ("people", "Health", "Overweight adults", "", "% of adults", "f", 1, "wb", "SH.STA.OWAD.ZS", 1),
    "smoking": ("people", "Health", "Tobacco users", "", "% of adults", "f", 1, "wb", "SH.PRV.SMOK", 1),
    "hdi": ("people", "Education and living conditions", "Human Development Index", "", "", "f", 3, "hdr", "hdi", 1),
    "literacy": ("people", "Education and living conditions", "Adult literacy", "", "% of adults", "f", 1, "wb", "SE.ADT.LITR.ZS", 1),
    "secondary": ("people", "Education and living conditions", "Secondary school enrolment", "", "% gross", "f", 1, "wb", "SE.SEC.ENRR", 1),
    "tertiary": ("people", "Education and living conditions", "Higher education enrolment", "", "% gross", "f", 1, "wb", "SE.TER.ENRR", 1),
    "eduspend": ("people", "Education and living conditions", "Education spending", "", "% of GDP", "f", 1, "wb", "SE.XPD.TOTL.GD.ZS", 1),
    "safewater": ("people", "Education and living conditions", "Safely managed drinking water", "", "% of people", "f", 1, "wb", "SH.H2O.SMDW.ZS", 1),
    "sanitation": ("people", "Education and living conditions", "Safely managed sanitation", "", "% of people", "f", 1, "wb", "SH.STA.SMSS.ZS", 1),
    "electrified": ("people", "Education and living conditions", "Access to electricity", "", "% of people", "f", 1, "wb", "EG.ELC.ACCS.ZS", 1),
    "homicide": ("people", "Education and living conditions", "Homicides", "", " per 100,000 people", "f", 1, "wb", "VC.IHR.PSRC.P5", 1),
    # Economy
    "gdp": ("economy", "Size and income", "GDP", "$", "", "c", 0, "imf", "NGDPD", 1e9),
    "gdpppp": ("economy", "Size and income", "GDP (PPP)", "$", "", "c", 0, "imf", "PPPGDP", 1e9),
    "gdppc": ("economy", "Size and income", "GDP per person", "$", "", "f", 0, "imf", "NGDPDPC", 1),
    "gdppcppp": ("economy", "Size and income", "GDP per person (PPP)", "$", "", "f", 0, "imf", "PPPPC", 1),
    "growth": ("economy", "Size and income", "Real GDP growth", "", "% a year", "f", 1, "imf", "-NGDP_RPCH", 1),
    "agri": ("economy", "What it produces", "Agriculture", "", "% of GDP", "f", 1, "wb", "NV.AGR.TOTL.ZS", 1),
    "industry": ("economy", "What it produces", "Industry, incl. construction", "", "% of GDP", "f", 1, "wb", "NV.IND.TOTL.ZS", 1),
    "manufacturing": ("economy", "What it produces", "Manufacturing", "", "% of GDP", "f", 1, "wb", "NV.IND.MANF.ZS", 1),
    "services": ("economy", "What it produces", "Services", "", "% of GDP", "f", 1, "wb", "NV.SRV.TOTL.ZS", 1),
    "households": ("economy", "How it is spent", "Household consumption", "", "% of GDP", "f", 1, "wb", "NE.CON.PRVT.ZS", 1),
    "publicuse": ("economy", "How it is spent", "Government consumption", "", "% of GDP", "f", 1, "wb", "NE.CON.GOVT.ZS", 1),
    "investment": ("economy", "How it is spent", "Investment", "", "% of GDP", "f", 1, "wb", "NE.GDI.TOTL.ZS", 1),
    "saving": ("economy", "How it is spent", "Gross savings", "", "% of GDP", "f", 1, "wb", "NY.GNS.ICTR.ZS", 1),
    "exports": ("economy", "How it is spent", "Exports of goods and services", "", "% of GDP", "f", 1, "wb", "NE.EXP.GNFS.ZS", 1),
    "imports": ("economy", "How it is spent", "Imports of goods and services", "", "% of GDP", "f", 1, "wb", "NE.IMP.GNFS.ZS", 1),
    "hightech": ("economy", "How it is spent", "High-technology share of manufactured exports", "", "%", "f", 1, "wb", "TX.VAL.TECH.MF.ZS", 1),
    "labour": ("economy", "Work", "Labour force", "", "", "c", 0, "wb", "SL.TLF.TOTL.IN", 1),
    "participation": ("economy", "Work", "People in the labour force", "", "% of ages 15+", "f", 1, "wb", "SL.TLF.CACT.ZS", 1),
    "womenwork": ("economy", "Work", "Women in the labour force", "", "% of women 15+", "f", 1, "wb", "SL.TLF.CACT.FE.ZS", 1),
    "unemployment": ("economy", "Work", "Unemployment", "", "% of labour force", "f", 1, "wb", "SL.UEM.TOTL.ZS", 1),
    "youthunemployment": ("economy", "Work", "Youth unemployment", "", "% of ages 15–24", "f", 1, "wb", "SL.UEM.1524.ZS", 1),
    "workfarm": ("economy", "Work", "Jobs in agriculture", "", "% of jobs", "f", 1, "wb", "SL.AGR.EMPL.ZS", 1),
    "workindustry": ("economy", "Work", "Jobs in industry", "", "% of jobs", "f", 1, "wb", "SL.IND.EMPL.ZS", 1),
    "workservices": ("economy", "Work", "Jobs in services", "", "% of jobs", "f", 1, "wb", "SL.SRV.EMPL.ZS", 1),
    "poverty": ("economy", "Poverty, inequality and research", "Living on under $3.00 a day", "", "% of people", "f", 1, "wb", "SI.POV.DDAY", 1),
    "gini": ("economy", "Poverty, inequality and research", "Gini index of inequality", "", " of 100", "f", 1, "wb", "SI.POV.GINI", 1),
    "top10": ("economy", "Poverty, inequality and research", "Income share of the richest tenth", "", "%", "f", 1, "wb", "SI.DST.10TH.10", 1),
    "research": ("economy", "Poverty, inequality and research", "Research and development", "", "% of GDP", "f", 2, "wb", "GB.XPD.RSDV.GD.ZS", 1),
    # Finance
    "inflation": ("finance", "Prices and interest rates", "Inflation", "", "% a year", "f", 1, "imf", "-PCPIPCH", 1),
    "exchange": ("finance", "Prices and interest rates", "Exchange rate", "", " per US dollar", "f", 2, "wb", "PA.NUS.FCRF", 1),
    "lending": ("finance", "Prices and interest rates", "Bank lending rate", "", "%", "f", 1, "wb", "FR.INR.LEND", 1),
    "deposit": ("finance", "Prices and interest rates", "Bank deposit rate", "", "%", "f", 1, "wb", "FR.INR.DPST", 1),
    "realrate": ("finance", "Prices and interest rates", "Real interest rate", "", "%", "f", 1, "wb", "-FR.INR.RINR", 1),
    "debt": ("finance", "Public finance", "Public debt", "", "% of GDP", "f", 1, "imf", "GGXWDG_NGDP", 1),
    "balance": ("finance", "Public finance", "Budget balance", "", "% of GDP", "f", 1, "imf", "-GGXCNL_NGDP", 1),
    "revenue": ("finance", "Public finance", "Central government revenue", "", "% of GDP", "f", 1, "wb", "GC.REV.XGRT.GD.ZS", 1),
    "tax": ("finance", "Public finance", "Central government tax revenue", "", "% of GDP", "f", 1, "wb", "GC.TAX.TOTL.GD.ZS", 1),
    "expense": ("finance", "Public finance", "Central government spending", "", "% of GDP", "f", 1, "wb", "GC.XPN.TOTL.GD.ZS", 1),
    "current": ("finance", "External accounts", "Current account balance", "", "% of GDP", "f", 1, "imf", "-BCA_NGDPD", 1),
    "reserves": ("finance", "External accounts", "Reserves, incl. gold", "$", "", "c", 0, "wb", "FI.RES.TOTL.CD", 1),
    "cover": ("finance", "External accounts", "Reserves cover", "", " months of imports", "f", 1, "wb", "FI.RES.TOTL.MO", 1),
    "extdebt": ("finance", "External accounts", "External debt", "", "% of national income", "f", 1, "wb", "DT.DOD.DECT.GN.ZS", 1),
    "fdi": ("finance", "External accounts", "Foreign direct investment, net inflow", "", "% of GDP", "f", 1, "wb", "-BX.KLT.DINV.WD.GD.ZS", 1),
    "remittances": ("finance", "External accounts", "Money sent home by migrants", "", "% of GDP", "f", 1, "wb", "BX.TRF.PWKR.DT.GD.ZS", 1),
    "credit": ("finance", "Banks and markets", "Credit to the private sector", "", "% of GDP", "f", 1, "wb", "FS.AST.PRVT.GD.ZS", 1),
    "money": ("finance", "Banks and markets", "Broad money", "", "% of GDP", "f", 1, "wb", "FM.LBL.BMNY.GD.ZS", 1),
    "badloans": ("finance", "Banks and markets", "Non-performing loans", "", "% of loans", "f", 1, "wb", "FB.AST.NPER.ZS", 1),
    "bankcapital": ("finance", "Banks and markets", "Bank capital", "", "% of assets", "f", 1, "wb", "FB.BNK.CAPA.ZS", 1),
    "stocks": ("finance", "Banks and markets", "Value of listed companies", "", "% of GDP", "f", 1, "wb", "CM.MKT.LCAP.GD.ZS", 1),
    "accounts": ("finance", "Banks and markets", "Adults with a bank or mobile-money account", "", "% of adults", "f", 1, "wb", "FX.OWN.TOTL.ZS", 1),
    # Farming
    "cerealyield": ("farming", "How it farms", "Cereal yield", "", " kg per hectare", "f", 0, "wb", "AG.YLD.CREL.KG", 1),
    "fertiliser": ("farming", "How it farms", "Fertiliser use", "", " kg per hectare of arable land", "f", 0, "wb", "AG.CON.FERT.ZS", 1),
    "irrigated": ("farming", "How it farms", "Irrigated farmland", "", "% of farmland", "f", 1, "wb", "AG.LND.IRIG.AG.ZS", 1),
    # Mining and energy
    "energyuse": ("energy", "Energy use", "Energy use per person", "", " kg of oil equivalent", "f", 0, "wb", "EG.USE.PCAP.KG.OE", 1),
    "poweruse": ("energy", "Energy use", "Electricity use per person", "", " kWh a year", "f", 0, "wb", "EG.USE.ELEC.KH.PC", 1),
    "renewables": ("energy", "Energy use", "Electricity from renewables", "", "% of production", "f", 1, "owid", "renewables_share_elec", 1),
    "lowcarbon": ("energy", "Energy use", "Electricity from low-carbon sources", "", "% of production", "f", 1, "owid", "low_carbon_share_elec", 1),
    "energyimports": ("energy", "Energy use", "Net energy imports", "", "% of energy use", "f", 0, "wb", "-EG.IMP.CONS.ZS", 1),
    "co2": ("energy", "Emissions", "CO₂ emissions", "", " t", "c", 0, "gcp", "co2", 1e6),
    "co2pc": ("energy", "Emissions", "CO₂ emissions per person", "", " t", "f", 1, "gcp", "co2_per_capita", 1),
    "ghgpc": ("energy", "Emissions", "Greenhouse gases per person", "", " t CO₂ equivalent", "f", 1, "wb", "EN.GHG.ALL.PC.CE.AR5", 1),
    "rents": ("energy", "Resource income", "Income from natural resources", "", "% of GDP", "f", 1, "wb", "NY.GDP.TOTL.RT.ZS", 1),
    # Transport and digital
    "internet": ("transport", "Digital", "Internet users", "", "% of people", "f", 1, "wb", "IT.NET.USER.ZS", 1),
    "broadband": ("transport", "Digital", "Fixed broadband lines", "", " per 100 people", "f", 1, "wb", "IT.NET.BBND.P2", 1),
    "mobile": ("transport", "Digital", "Mobile subscriptions", "", " per 100 people", "f", 0, "wb", "IT.CEL.SETS.P2", 1),
    "rail": ("transport", "Transport", "Railways", "", " km", "f", 0, "wb", "IS.RRS.TOTL.KM", 1),
    "airpax": ("transport", "Transport", "Air passengers carried", "", " a year", "c", 0, "wb", "IS.AIR.PSGR", 1),
    "airfreight": ("transport", "Transport", "Air freight", "", " tonne-km a year", "c", 0, "wb", "IS.AIR.GOOD.MT.K1", 1e6),
    "containers": ("transport", "Transport", "Container traffic in ports", "", " TEU a year", "c", 0, "wb", "IS.SHP.GOOD.TU", 1),
    "logistics": ("transport", "Transport", "Logistics performance", "", " of 5", "f", 1, "wb", "LP.LPI.OVRL.XQ", 1),
    # Government
    "voice": ("government", "How it is governed", "Voice and accountability", "", " of 100", "f", 0, "wb", "GOV_WGI_VA.SC", 1),
    "stability": ("government", "How it is governed", "Political stability", "", " of 100", "f", 0, "wb", "GOV_WGI_PV.SC", 1),
    "effectiveness": ("government", "How it is governed", "Government effectiveness", "", " of 100", "f", 0, "wb", "GOV_WGI_GE.SC", 1),
    "regulation": ("government", "How it is governed", "Regulatory quality", "", " of 100", "f", 0, "wb", "GOV_WGI_RQ.SC", 1),
    "ruleoflaw": ("government", "How it is governed", "Rule of law", "", " of 100", "f", 0, "wb", "GOV_WGI_RL.SC", 1),
    "corruption": ("government", "How it is governed", "Control of corruption", "", " of 100", "f", 0, "wb", "GOV_WGI_CC.SC", 1),
    "womenmp": ("government", "How it is governed", "Women in parliament", "", "% of seats", "f", 1, "wb", "SG.GEN.PARL.ZS", 1),
    "military": ("government", "Defence", "Military spending", "", "% of GDP", "f", 1, "wb", "MS.MIL.XPND.GD.ZS", 1),
    "troops": ("government", "Defence", "Armed forces personnel", "", "", "c", 0, "wb", "MS.MIL.TOTL.P1", 1),
}

# World Bank code for the places that the main source leaves out. After it come other sources, such as the national accounts of the United Nations (see statistics() in nation.py).
FALLBACK = {
    "gdp": "NY.GDP.MKTP.CD", "gdpppp": "NY.GDP.MKTP.PP.CD", "gdppc": "NY.GDP.PCAP.CD", "gdppcppp": "NY.GDP.PCAP.PP.CD", "growth": "NY.GDP.MKTP.KD.ZG", "inflation": "FP.CPI.TOTL.ZG", "debt": "GC.DOD.TOTL.GD.ZS",
    "current": "BN.CAB.XOKA.GD.ZS", "life": "SP.DYN.LE00.IN", "fertility": "SP.DYN.TFRT.IN", "co2pc": "EN.GHG.CO2.PC.CE.AR5",
}

# Errors of the sources, which clean() in nation.py takes out.
# A value outside its limits has a wrong unit or currency. Real extremes lie inside: money 481% of GDP (Hong Kong), debt 600% (Liberia), revenue 345% (Timor-Leste, whose oil income was larger than its GDP).
LIMITS = {
    "revenue": (0.01, 500), "tax": (0.01, 500), "expense": (0.01, 500), "debt": (0, 1000), "money": (0, 1000), "credit": (0, 1000), "saving": (-100, 400), "investment": (-15, 100), "industry": (-10, 105),
    "research": (0, 10), "eduspend": (0.1, 30), "bankcapital": (-50, 100), "farmland": (0, 95), "energyuse": (30, math.inf),
}
# In these a zero means that nobody has counted.
NO_ZERO = {"agri", "industry", "manufacturing", "services", "households", "publicuse", "investment", "exports", "imports", "co2", "troops"}
# These move slowly: one or two years at four times, or a quarter, of the years on both sides are an error.
STEADY = {"money", "credit", "stocks", "eduspend", "beds", "doctors", "irrigated", "protected"}
# Single years that contradict the years beside them, the other statistics of the country, or common sense.
WRONG = {
    ("beds", "HT"): range(2018, 2026),  # seven times the beds of 2013
    ("mobile", "FJ"): range(2023, 2025),  # five times the subscriptions of 2022
    ("credit", "KW"): range(2025, 2026), ("credit", "SO"): range(1960, 1990), ("credit", "SY"): range(1960, 2012), ("money", "SO"): range(1960, 1990),
    ("agri", "LB"): range(2025, 2026), ("industry", "LB"): range(2025, 2026), ("services", "LB"): range(2025, 2026),  # industry falls from 20% to 2% in one year
    ("services", "NP"): range(1960, 1965), ("saving", "VE"): range(1991, 2012), ("balance", "GQ"): range(1980, 1996), ("debt", "CG"): range(1989, 2000), ("debt", "SN"): range(1996, 1997),
    ("rail", "AR"): range(2005, 2006), ("rail", "BR"): range(2004, 2005),
    ("poweruse", "BT"): range(2020, 2030),  # without the exports to India, which take most of the production
    **{(key, cc): range(1960, 2030) for key in ("co2pc", "ghgpc") for cc in ("AS", "GU", "MP", "VI")},  # about 2 kg of CO₂ a year for each person, although oil makes their electricity
}

SOURCES = {
    "wb": ["World Bank", "https://data.worldbank.org/indicator/"], "imf": ["IMF World Economic Outlook, October 2026", "https://www.imf.org/external/datamapper/"], "un": ["UN World Population Prospects 2024", "https://population.un.org/wpp/"], "hdr": ["UNDP Human Development Report 2026", "https://hdr.undp.org/data-center"],
    "owid": ["Ember and Energy Institute, via Our World in Data", "https://ourworldindata.org/energy"], "gcp": ["Global Carbon Project, via Our World in Data", "https://ourworldindata.org/co2-emissions"], "dyb": ["UN Demographic Yearbook 2025", "https://unstats.un.org/unsd/demographic-social/products/dyb/"], "una": ["UN National Accounts", "https://unstats.un.org/unsd/snaama/"],
    "unhcr": ["UNHCR Refugee Data", "https://www.unhcr.org/refugee-statistics/"], "wd": ["Wikidata", "https://www.wikidata.org/"], "map": ["Measured on the outline from Overture Maps", "https://docs.overturemaps.org/guides/divisions/"],
}
