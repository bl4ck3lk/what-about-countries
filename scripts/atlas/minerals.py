"""Names, map symbols and groups for everything that is mined, pumped or smelted."""

# key: (map symbol, name, group, rough price in dollars per tonne). The price only orders lists; it is never shown.
GOODS = {
    "oil": ("Oil", "Crude oil", "fuel", 550), "gas": ("Gas", "Natural gas", "fuel", 300), "coal": ("Coal", "Coal", "fuel", 110), "uranium": ("U", "Uranium", "fuel", 190000), "peat": ("Peat", "Peat", "fuel", 40),
    "gold": ("Au", "Gold", "precious", 77e6), "silver": ("Ag", "Silver", "precious", 9.1e5), "platinum": ("Pt", "Platinum-group metals", "precious", 32e6), "palladium": ("Pd", "Palladium", "precious", 32e6), "diamond": ("Dia", "Diamonds", "precious", 0), "gems": ("Gem", "Gemstones", "precious", 5e5),
    "iron": ("Fe", "Iron ore", "steel", 105), "steel": ("Steel", "Steel", "steel", 700), "manganese": ("Mn", "Manganese", "steel", 480), "chromium": ("Cr", "Chromium", "steel", 290), "nickel": ("Ni", "Nickel", "steel", 16800),
    "molybdenum": ("Mo", "Molybdenum", "steel", 47000), "tungsten": ("W", "Tungsten", "steel", 40000), "vanadium": ("V", "Vanadium", "steel", 22000), "niobium": ("Nb", "Niobium", "steel", 45000), "ferroalloy": ("FeA", "Ferroalloys", "steel", 1300), "silicon": ("Si", "Silicon", "steel", 2400),
    "copper": ("Cu", "Copper", "base", 9150), "aluminium": ("Al", "Aluminium", "base", 2420), "bauxite": ("Bx", "Bauxite", "base", 60), "alumina": ("Alu", "Alumina", "base", 500), "zinc": ("Zn", "Zinc", "base", 2780), "lead": ("Pb", "Lead", "base", 2070),
    "tin": ("Sn", "Tin", "base", 30200), "titanium": ("Ti", "Titanium minerals", "base", 330), "magnesium": ("Mg", "Magnesium", "base", 2700), "antimony": ("Sb", "Antimony", "base", 21000), "bismuth": ("Bi", "Bismuth", "base", 9000), "mercury": ("Hg", "Mercury", "base", 40000),
    "lithium": ("Li", "Lithium", "tech", 60000), "cobalt": ("Co", "Cobalt", "tech", 26000), "rareearth": ("REE", "Rare earths", "tech", 9000), "graphite": ("C", "Graphite", "tech", 700), "tantalum": ("Ta", "Tantalum", "tech", 170000), "gallium": ("Ga", "Gallium", "tech", 450000),
    "germanium": ("Ge", "Germanium", "tech", 1.8e6), "indium": ("In", "Indium", "tech", 350000), "zirconium": ("Zr", "Zirconium minerals", "tech", 1900), "rhenium": ("Re", "Rhenium", "tech", 1.4e6), "tellurium": ("Te", "Tellurium", "tech", 80000), "selenium": ("Se", "Selenium", "tech", 25000), "beryllium": ("Be", "Beryllium", "tech", 1.3e6), "helium": ("He", "Helium", "tech", 0),
    "phosphate": ("P", "Phosphate rock", "industrial", 100), "potash": ("K", "Potash", "industrial", 500), "nitrogen": ("N", "Nitrogen fertiliser", "industrial", 450), "fertiliser": ("Fert", "Fertilisers", "industrial", 350), "sulfur": ("S", "Sulphur", "industrial", 90), "salt": ("Salt", "Salt", "industrial", 50), "sodaash": ("Na", "Soda ash", "industrial", 170),
    "boron": ("B", "Boron", "industrial", 450), "iodine": ("I", "Iodine", "industrial", 65000), "bromine": ("Br", "Bromine", "industrial", 2500), "fluorspar": ("F", "Fluorspar", "industrial", 450), "barite": ("Ba", "Barite", "industrial", 170), "magnesite": ("Mgs", "Magnesite", "industrial", 200), "strontium": ("Sr", "Strontium", "industrial", 200),
    "kaolin": ("Kln", "Kaolin", "industrial", 150), "clay": ("Clay", "Clays", "industrial", 20), "feldspar": ("Fsp", "Feldspar", "industrial", 90), "talc": ("Talc", "Talc", "industrial", 250), "mica": ("Mica", "Mica", "industrial", 200), "asbestos": ("Asb", "Asbestos", "industrial", 1500), "diatomite": ("Dtm", "Diatomite", "industrial", 400),
    "perlite": ("Prl", "Perlite and pumice", "industrial", 50), "zeolite": ("Zeo", "Zeolites", "industrial", 150), "gypsum": ("Gyp", "Gypsum", "industrial", 15), "garnet": ("Grt", "Garnet", "industrial", 220), "syndiamond": ("SDia", "Synthetic diamonds", "industrial", 0),
    "cement": ("Cem", "Cement", "building", 90), "lime": ("Lime", "Lime", "building", 120), "stone": ("Stone", "Stone", "building", 12), "sand": ("Sand", "Sand and gravel", "building", 10),
}
GROUPS = {
    "fuel": "Fuels", "precious": "Gold, silver, platinum and gems", "steel": "Iron, steel and alloy metals", "base": "Copper and other base metals",
    "tech": "Battery and electronics metals", "industrial": "Fertiliser and industrial minerals", "building": "Building materials",
}

# Names used in the USGS facility and production tables.
USGS = {
    "Gold": "gold", "Silver": "silver", "Platinum": "platinum", "Palladium": "platinum", "Rhodium": "platinum", "Iridium": "platinum", "Ruthenium": "platinum", "Osmium": "platinum", "Diamond": "diamond", "Diamond (industrial)": "diamond", "Gemstones": "gems",
    "Iron ore": "iron", "Raw steel": "steel", "Steel products": "steel", "Direct-reduced iron": "steel", "Pig iron": "steel", "Manganese": "manganese", "Chromium": "chromium", "Nickel": "nickel", "Molybdenum": "molybdenum", "Tungsten": "tungsten", "Vanadium": "vanadium", "Niobium": "niobium",
    "Niobium and tantalum": "tantalum", "Tantalum": "tantalum", "Ferroalloys": "ferroalloy", "Silicon": "silicon", "Copper": "copper", "Aluminum": "aluminium", "Bauxite": "bauxite", "Alumina": "alumina", "Zinc": "zinc", "Lead": "lead", "Tin": "tin", "Titanium": "titanium", "Magnesium": "magnesium",
    "Antimony": "antimony", "Bismuth": "bismuth", "Mercury": "mercury", "Lithium": "lithium", "Cobalt": "cobalt", "Rare earths": "rareearth", "Scandium": "rareearth", "Graphite": "graphite", "Gallium": "gallium", "Germanium": "germanium", "Indium": "indium", "Zirconium": "zirconium", "Rhenium": "rhenium",
    "Tellurium": "tellurium", "Selenium": "selenium", "Beryllium": "beryllium", "Beryl": "beryllium", "Helium": "helium", "Phosphate rock": "phosphate", "Phosphate": "phosphate", "Potash": "potash", "Nitrogen": "nitrogen", "Methanol": "nitrogen", "Fertilizers": "fertiliser", "Sulfur": "sulfur", "Salt": "salt",
    "Soda ash": "sodaash", "Boron": "boron", "Iodine": "iodine", "Bromine": "bromine", "Fluorspar": "fluorspar", "Barite": "barite", "Magnesite": "magnesite", "Strontium": "strontium", "Celestite": "strontium", "Kaolin": "kaolin", "Clays": "clay", "Bentonite": "clay", "Ball clay": "clay", "Ball Clay": "clay",
    "Fire clay": "clay", "Common clay": "clay", "Feldspar": "feldspar", "Talc and related materials": "talc", "Mica": "mica", "Vermiculite": "mica", "Asbestos": "asbestos", "Diatomite": "diatomite", "Perlite": "perlite", "Pumice and related materials": "perlite", "Zeolites": "zeolite", "Gypsum": "gypsum",
    "Garnet": "garnet", "Cement": "cement", "Clinker": "cement", "Lime": "lime", "Stone, size and shape unspecified": "stone", "Stone, crushed": "stone", "Stone, dimension": "stone", "Sand and gravel, unspecified": "sand", "Sand and gravel, construction": "sand", "Sand and gravel, industrial": "sand",
    "Peat": "peat", "Uranium": "uranium",
}

# Words in other site lists, tried in this order.
WORDS = [
    ("coal", "coal"), ("lignite", "coal"), ("anthracite", "coal"), ("natural gas", "gas"), ("gas: natural", "gas"), ("liquefied", "gas"), ("petroleum", "oil"), ("oil", "oil"), ("condensate", "oil"), ("bitumen", "oil"), ("uranium", "uranium"),
    ("ferro", "ferroalloy"), ("silicomanganese", "ferroalloy"), ("steel", "steel"), ("pig iron", "steel"), ("iron", "iron"), ("gold", "gold"), ("silver", "silver"), ("platin", "platinum"), ("pgm", "platinum"), ("palladium", "platinum"), ("diamond", "diamond"), ("gem", "gems"),
    ("copper", "copper"), ("bauxite", "bauxite"), ("alumina", "alumina"), ("alumin", "aluminium"), ("zinc", "zinc"), ("lead", "lead"), ("tin", "tin"), ("titan", "titanium"), ("ilmenite", "titanium"), ("rutile", "titanium"), ("magnesite", "magnesite"), ("magnesium", "magnesium"), ("antimony", "antimony"),
    ("nickel", "nickel"), ("cobalt", "cobalt"), ("lithium", "lithium"), ("spodumene", "lithium"), ("rare earth", "rareearth"), ("graphite", "graphite"), ("tantalum", "tantalum"), ("niobium", "niobium"), ("columbium", "niobium"), ("zircon", "zirconium"), ("manganese", "manganese"), ("chrom", "chromium"),
    ("molybd", "molybdenum"), ("tungsten", "tungsten"), ("vanadium", "vanadium"), ("silicon", "silicon"), ("phosph", "phosphate"), ("potash", "potash"), ("nitrogen", "nitrogen"), ("ammonia", "nitrogen"), ("fertil", "fertiliser"), ("sulf", "sulfur"), ("salt", "salt"), ("soda ash", "sodaash"), ("trona", "sodaash"),
    ("boron", "boron"), ("borate", "boron"), ("iodine", "iodine"), ("bromine", "bromine"), ("fluor", "fluorspar"), ("barite", "barite"), ("kaolin", "kaolin"), ("clay", "clay"), ("bentonite", "clay"), ("feldspar", "feldspar"), ("talc", "talc"), ("mica", "mica"), ("asbestos", "asbestos"), ("diatom", "diatomite"),
    ("perlite", "perlite"), ("pumice", "perlite"), ("zeolit", "zeolite"), ("gypsum", "gypsum"), ("cement", "cement"), ("lime", "lime"), ("sand", "sand"), ("gravel", "sand"), ("stone", "stone"), ("marble", "stone"), ("granite", "stone"), ("germanium", "germanium"), ("gallium", "gallium"), ("beryl", "beryllium"), ("helium", "helium"), ("peat", "peat"), ("mercury", "mercury"),
]


# Phrases that decide before the single words: "iron and steel: iron ore" is ore, and "ferronickel" is nickel.
PHRASES = [("limestone", "stone"), ("iron ore", "iron"), ("ferronickel", "nickel"), ("mineral sands", "titanium"), ("rhodium", "platinum"), ("iridium", "platinum"), ("ruthenium", "platinum"),
           ("ruby", "gems"), ("sapphire", "gems"), ("tanzanite", "gems"), ("dolomite", "stone"), ("aggregates", "stone")]


def good_of(text):
    text = " " + (text or "").lower()
    for phrase, key in PHRASES:
        if phrase in text:
            return key
    return next((key for word, key in WORDS if " " + word in text or (len(word) > 4 and word in text)), None)
