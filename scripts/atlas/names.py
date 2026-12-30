"""Region names, notes and Wikipedia titles that the sources do not give correctly.

Overture's English names include literal translations ("Lake" for Beheira), misspellings and local case forms.
The names are applied when the place files are written, so the order of regions in the map files does not change.
"""

RENAME = dict(line.split("=", 1) for line in """
AD-06=Sant Julià de Lòria|AE-UQ=Umm Al Quwain|AU-ACT=Australian Capital Territory
AZ-AGS=Agdash|AZ-ISM=Ismayilli|AZ-SIY=Siyazan|AZ-YAR=Yardimli|AZ-SAH=Shahbuz|AZ-FUZ=Fuzuli|AZ-SM=Sumgait|AZ-SA=Shaki (city)|AZ-SAK=Shaki|AZ-ZAQ=Zagatala|AZ-GA=Ganja
BE-BRU=Brussels|BF-02=Cascades|BF-03=Centre|BF-04=Centre-Est|BF-05=Centre-Nord|BF-06=Centre-Ouest|BF-07=Centre-Sud|BF-08=Est|BF-09=Hauts-Bassins|BF-10=Nord|BF-11=Plateau-Central|BF-13=Sud-Ouest|BR-DF=Federal District (Brasília)|BY-MI=Minsk Region|BY-HO=Gomel|BY-VI=Vitebsk|BW-JW=Jwaneng
CD-KC=Kasaï-Central|CD-KS=Kasaï|CD-BU=Bas-Uélé|CD-HU=Haut-Uélé
CG-16=Pointe-Noire|CG-BZV=Brazzaville|CH-BS=Basel-Stadt|CH-VS=Valais|CI-YM=Yamoussoukro|CI-AB=Abidjan
CL-AI=Aysén|CL-AR=Araucanía|CL-BI=Biobío|CL-NB=Ñuble|CL-VS=Valparaíso|CL-MA=Magallanes and Chilean Antarctica|CN-XZ=Tibet (Xizang)|CO-SAP=San Andrés and Providencia|CR-SJ=San José|CU-01=Pinar del Río|CU-07=Sancti Spíritus|CU-08=Ciego de Ávila
CZ-20=Central Bohemia|CZ-31=South Bohemia|CZ-64=South Moravia|CZ-80=Moravia-Silesia
DK-84=Capital Region (Copenhagen)|DO-01=National District|DZ-37=Tindouf|DZ-58=El Menia|DZ-65=Aïn Oussera|DZ-36=El Taref
DZ-06=Béjaïa|DZ-08=Béchar|DZ-10=Bouïra|DZ-19=Sétif|DZ-34=Bordj Bou Arréridj|DZ-35=Boumerdès|DZ-47=Ghardaïa|DZ-52=Béni Abbès
EG-GZ=Giza|EG-IS=Ismailia|EG-MN=Minya|EG-KB=Qalyubia|EG-SHR=Sharqia|EG-BNS=Beni Suef|EG-BH=Beheira|EG-SHG=Sohag|EG-GH=Gharbia
ES-RI=La Rioja|ES-CM=Castilla-La Mancha|ET-SW=South West Ethiopia|ET-HA=Harari
FO-eysturoy-region=Eysturoy|FO-nor-oyar-region=Norðoyar|FO-sandoy-region=Sandoy|FO-streymoy-region=Streymoy|FO-su-uroy-region=Suðuroy|FO-vagar-region=Vágar
FR-GES=Grand Est|FR-IDF=Île-de-France|FR-BFC=Bourgogne-Franche-Comté
GE-KK=Kvemo Kartli|GE-SZ=Samegrelo-Zemo Svaneti|GR-F=Ionian Islands|GR-K=North Aegean|GR-G=Western Greece
GU-talo-fo-fo=Talofofo|GW-GA=Gabú|HR-21=Zagreb (city)|HT-OU=Ouest
IL-M=Central|IL-Z=Northern|IL-D=Southern|IL-TA=Tel Aviv|IQ-NA=Najaf|IQ-QA=Qadisiyah|IQ-MU=Muthanna|IQ-AN=Anbar
IR-14=Chaharmahal and Bakhtiari|IR-17=Kohgiluyeh and Boyer-Ahmad|IT-32=Trentino-Alto Adige/Südtirol|IT-36=Friuli-Venezia Giulia
JP-28=Hyōgo|JP-39=Kōchi|JP-44=Ōita|JO-AJ=Ajloun|JO-JA=Jerash|JO-MN=Ma'an|KE-29=Murang'a|KG-GB=Bishkek|KG-GO=Osh (city)|KH-18=Preah Sihanouk|KH-1=Banteay Meanchey|KH-10=Kratié|KH-21=Takéo|KM-M=Mohéli
KP-01=Pyongyang|KW-MU=Mubarak Al-Kabeer|KZ-15=Aktobe|LR-RI=River Cess|LU-ES=Esch-sur-Alzette
LV-007=Alūksne|LV-111=Augšdaugava|LV-015=Balvi|LV-016=Bauska|LV-022=Cēsis|LV-026=Dobele|LV-033=Gulbene|LV-041=Jelgava Municipality|LV-042=Jēkabpils
LV-047=Krāslava|LV-050=Kuldīga|LV-054=Limbaži|LV-058=Ludza|LV-056=Līvāni|LV-062=Mārupe|LV-067=Ogre|LV-068=Olaine|LV-073=Preiļi|LV-080=Ropaži
LV-077=Rēzekne Municipality|LV-087=Salaspils|LV-088=Saldus|LV-089=Saulkrasti|LV-091=Sigulda|LV-094=Smiltene|LV-099=Tukums|LV-101=Valka|LV-113=Valmiera
LV-106=Ventspils Municipality|LV-011=Ādaži|LV-052=Ķekava
LY-JU=Jufra|LY-ZA=Zawiya|LY-JG=Nafusa Mountains|MA-07=Marrakesh-Safi
MD-SN=Transnistria|MM-18=Naypyidaw|MN-041=Khövsgöl|MN-064=Govisümber
MR-10=Guidimakha|MT-65=Żebbuġ (Gozo)|MT-48=St Julian's|MT-50=San Lawrenz|MT-51=St Paul's Bay|MU-CC=Saint Brandon (Cargados Carajos)
MV-03=Lhaviyani|MV-04=Vaavu|MV-29=Gnaviyani (Fuvahmulah)|MV-05=Laamu|MV-08=Thaa|MV-26=Kaafu (Malé Atoll)|MV-12=Meemu|MV-02=Alif Alif|MV-27=Gaafu Alif|MV-13=Raa
MV-24=Shaviyani|MV-14=Faafu|MV-07=Haa Alif|MV-00=Alif Dhaal|MV-28=Gaafu Dhaalu|MV-20=Baa|MV-25=Noonu|MV-17=Dhaalu|MV-23=Haa Dhaalu
MX-MEX=State of Mexico|MZ-MPM=Maputo (city)|NG-FC=Federal Capital Territory (Abuja)|NL-FR=Friesland|NP-P3=Bagmati
PE-CAL=Callao|PY-9=Paraguarí|PG-CPK=Chimbu|PG-NCD=National Capital District (Port Moresby)
PL-02=Lower Silesia|PL-04=Kuyavia-Pomerania|PL-14=Masovia|PL-18=Subcarpathia|PL-20=Podlaskie|PL-22=Pomerania|PL-24=Silesia|PL-26=Świętokrzyskie|PL-28=Warmia-Masuria|PL-32=West Pomerania
RU-KHM=Khanty-Mansi|RU-PRI=Primorye|RU-SE=North Ossetia-Alania
SA-02=Mecca|SC-13=Grand'Anse Mahé|SA-11=Al Bahah|SA-14=Asir|SA-06=Ha'il
SD-GZ=Gezira|SD-KH=Khartoum|SD-GD=Gedaref|SD-KN=North Kordofan|SD-KS=South Kordofan|SD-GK=West Kordofan
SM-07=San Marino (city)|SY-HA=Al-Hasakah|SY-QU=Quneitra|SY-RA=Raqqa|SY-SU=Suwayda|SY-DR=Daraa|SY-ID=Idlib
TD-EE=Ennedi-Est|TH-31=Buriram|TH-16=Lopburi|TH-20=Chonburi|TH-25=Prachinburi|TH-33=Sisaket|TH-39=Nong Bua Lamphu|TR-17=Çanakkale|TR-35=İzmir|TW-TAO=Taoyuan|TN-33=Kef|TZ-15=Zanzibar Urban-West|TZ-11=Zanzibar South and Central
TC-east-caicos=South Caicos and East Caicos|UA-23=Zaporizhzhia|UM-76=Navassa Island|US-DC=District of Columbia|UZ-SA=Samarkand|VE-A=Capital District (Caracas)|VE-X=La Guaira|XK-prishtina=Pristina
VE-B=Anzoátegui|VE-F=Bolívar|VE-I=Falcón|VE-J=Guárico|VE-L=Mérida|VE-S=Táchira
VN-HN=Hanoi|VN-HP=Haiphong|VN-DN=Da Nang|VN-56=Bắc Ninh|VN-13=Quảng Ninh|VN-SG=Ho Chi Minh City
YE-SA=Sanaa (city)|YE-SN=Sanaa|YE-SD=Saada|YE-TA=Taiz|YE-AM=Amran
""".strip().replace("\n", "|").split("|"))

# Shown on the region card. Dates and facts are from the sources named in README.md.
NOTES = {
    "UA-43": "Occupied by Russia since 2014. The UN General Assembly recognises it as part of Ukraine.",
    "UA-40": "Occupied by Russia since 2014. The UN General Assembly recognises it as part of Ukraine.",
    **{k: "Russia declared it annexed in September 2022. The UN General Assembly recognises it as part of Ukraine." for k in ("UA-14", "UA-09", "UA-23", "UA-65")},
    "MD-SN": "Internationally recognised as part of Moldova. A separate administration has governed it since 1992.",
    "GE-AB": "Internationally recognised as part of Georgia. A separate administration governs it.",
    "MM-17": "The United Wa State Party governs the east of the state, outside the control of the national government.",
    "GE-SK": "The north of the region is South Ossetia. A separate administration governs it, and most countries recognise it as part of Georgia.",
    "IN-JK": "India governs this part of Kashmir. Pakistan claims it.",
    "IN-LA": "India governs this part of Kashmir. Pakistan claims it. China holds Aksai Chin, to the east.",
    "IN-AR": "India governs the state. China claims most of it.",
    **{k: "Pakistan governs this part of Kashmir. India claims it." for k in ("PK-JK", "PK-GB")},
    "CY-kyrenia": "In the north of Cyprus. A separate administration governs it, which only Turkey recognises.",
    "CY-famagusta": "A separate administration, which only Turkey recognises, governs most of the district.",
    "CY-nicosia": "A separate administration, which only Turkey recognises, governs the north of the district.",
    **{k: "Governed by Somaliland, which declared independence from Somalia in 1991. Few countries recognise it." for k in ("SO-AW", "SO-WO", "SO-sahil", "SO-TO")},
    **{k: "Somaliland, which declared independence from Somalia in 1991, claims the region but does not control all of it." for k in ("SO-SA", "SO-SO")},
    **{k: "Guyana governs the region. Venezuela claims it, with all the land west of the Essequibo River." for k in ("GY-BA", "GY-CU", "GY-PM", "GY-PT", "GY-UT")},
    **{f"BF-{k}": f"Its name has been {n} since July 2025." for k, n in {"02": "Tannounyan", "03": "Kadiogo", "04": "Nakambé", "05": "Kuilsé", "06": "Nando", "07": "Nazinon", "09": "Guiriko", "10": "Yaadga", "11": "Oubri", "13": "Djôrô"}.items()},
    **{f"BF-{k}": f"In July 2025 it was divided into the regions {n}." for k, n in {"01": "Bankui and Sourou", "08": "Goulmou, Sirba and Tapoa", "12": "Liptako and Soum"}.items()},
    **{f"BI-{k}": f"In July 2025 it became a part of the new province of {n}." for n, keys in {"Buhumuza": "CA MY RY", "Bujumbura": "BB BM BL CI", "Burunga": "BR MA RM RT", "Butanyerera": "KY KI NG", "Gitega": "GI KR MU MW"}.items() for k in keys.split()},
    **{k: "On 1 January 2027 the Capital Region and Zealand merge into the region of Eastern Denmark." for k in ("DK-84", "DK-85")},
    "PS-west-bank": "The UN regards it as occupied by Israel. It includes East Jerusalem, which Israel has annexed.",
    "PS-gaza-strip": "The UN regards it as occupied by Israel.",
}
# Shown on the overview of the place.
STATUS = {
    "EH": "The UN lists Western Sahara as a territory that does not yet govern itself. Morocco controls most of it, and the Polisario Front controls the east.",
    "XK": "Kosovo declared independence from Serbia in 2008. About half of the UN members recognise it. Serbia does not.",
    "TW": "Taiwan has its own government. China claims it as a part of its territory, and few countries have formal relations with Taiwan.",
    "PS": "Most members of the UN recognise the State of Palestine. The UN regards the West Bank and the Gaza Strip as occupied by Israel.",
    "FK": "A British territory. Argentina claims the islands.",
    "GS": "A British territory. Argentina claims the islands.",
    "GI": "A British territory. Spain claims it.",
    "IO": "A British territory. A treaty that the United Kingdom and Mauritius signed in May 2025 gives the islands to Mauritius. It was not in force in October 2026.",
    "NR": "The country changed its English name from Nauru to Naoero in July 2026. Many sources, and most texts on these pages, still say Nauru.",
}
# How a place is divided, where "26 cantons" (the regions of the map, counted) does not say it, as of December 2026. "-": nothing is shown.
DIVISIONS = dict(line.split(" ", 1) for line in """
AG 6 parishes, and the islands of Barbuda and Redonda
AM 10 provinces and the city of Yerevan
AR 23 provinces and the autonomous city of Buenos Aires
AS 3 districts and 2 atolls; nobody lives on Rose Atoll, which the map leaves out
AU 6 states, 2 territories that govern themselves, and small external and coastal territories
AX -
AZ 67 districts and 11 cities; the districts of Nakhchivan form an autonomous republic
BA 2 entities and the district of Brčko
BB 11 parishes
BE 3 regions; Flanders and Wallonia have 5 provinces each
BF 17 regions since July 2025; the map shows the 13 earlier ones with their French names
BI 5 provinces since July 2025; the map shows the 18 earlier ones
BM 9 parishes, and the municipalities of Hamilton and St George's
BQ 3 islands, each a special municipality of the Netherlands
BR 26 states and the Federal District
BS 31 districts; the national government runs New Providence directly
BW 10 districts, 2 cities and 4 towns
BY 6 regions and the capital Minsk
CA 10 provinces and 3 territories
CF 20 prefectures and the city of Bangui since December 2020; the map shows the 17 units before that
CG 15 departments since October 2024; the map shows the 12 earlier ones
CI 12 districts, and the autonomous districts of Abidjan and Yamoussoukro
CK -
CN 22 provinces, 5 autonomous regions, 4 municipalities and 2 special administrative regions (Hong Kong and Macau); China also claims Taiwan as a province
CO 32 departments and the capital district of Bogotá
CU 15 provinces and the special municipality of Isla de la Juventud
CX -
CZ 13 regions and the capital Prague
DJ 5 regions and the city of Djibouti
DK 5 regions until the end of 2026; on 1 January 2027 the Capital Region and Zealand become one, Eastern Denmark
DO 31 provinces and the National District
DZ 69 provinces, 11 of them new since November 2025
EE 15 counties with 79 municipalities
EH not settled; Morocco counts the part that it controls to three of its own regions
ES 17 autonomous communities, the autonomous cities of Ceuta and Melilla, and small islands off the coast of Morocco
ET 12 regional states and 2 chartered cities
FI 19 regions; one of them is Åland, which has a page of its own
FJ 4 divisions with 14 provinces, and the island of Rotuma
FO 29 municipalities; the map shows the 6 regions
FR 18 regions; 5 of them lie overseas and have pages of their own
GB England, Scotland, Wales and Northern Ireland; the map divides England into its 9 regions
GD 6 parishes, and the islands of Carriacou and Petite Martinique
GE 9 regions, the capital Tbilisi, and the autonomous republics of Adjara and Abkhazia
GF 3 arrondissements with 22 communes
GG 10 parishes on Guernsey; Alderney and Sark govern themselves
GL 5 municipalities; the national park and Pituffik lie outside them
GM 5 regions, the capital Banjul and the municipality of Kanifing
GN 7 regions and the capital Conakry
GP 2 arrondissements with 32 communes
GR 13 regions and the monastic community of Mount Athos
GS -
GU 19 villages
HK 18 districts
HR 20 counties and the capital Zagreb
HU 19 counties and the capital Budapest; 25 cities have the rights of a county
ID 38 provinces; Aceh, Jakarta, Yogyakarta and the six provinces of Papua have a special status
IE 26 counties with 31 local authorities
IM 24 local authorities
IN 28 states and 8 union territories
IS 8 regions, used for statistics; the municipalities are the local governments
IT 20 regions, 5 of them with a special autonomy
KG 7 regions and 2 cities
KH 24 provinces and the capital Phnom Penh
KI 3 groups of islands
KM 3 islands, each with its own government
KN 14 parishes, 9 on Saint Kitts and 5 on Nevis
KP 9 provinces and 4 cities under special administration
KR 8 provinces, 5 metropolitan cities, Seoul, Sejong, and the special city of Jeonnam-Gwangju, formed in July 2026
KZ 17 regions and 3 cities; Russia leases a fourth, Baikonur
LA 17 provinces and the capital prefecture of Vientiane
LB 9 governorates
LI 11 municipalities
LT 10 counties with 60 municipalities
LV 35 municipalities and 7 state cities
LY -
MA 12 regions; two of them lie wholly or mostly in Western Sahara
MC -
MD 32 districts, 3 cities, the autonomous region of Gagauzia, and Transnistria
MG 24 regions
MK 80 municipalities and the City of Skopje; the map shows the 8 regions used for statistics
ML 19 regions and the capital district of Bamako
MM 7 states, 7 regions and the union territory of Naypyidaw
MN 21 provinces and the capital Ulaanbaatar
MO 7 parishes, and the Cotai district on reclaimed land
MP 4 municipalities
MQ 4 arrondissements with 34 communes
MT 68 local councils
MU 9 districts, the autonomous island of Rodrigues, and the small islands of Agalega and Saint Brandon
MV 21 atolls and cities with their own council
MX 31 states and Mexico City
MY 13 states and 3 federal territories
MZ 10 provinces and the capital Maputo
NE 7 regions and the capital district of Niamey
NG 36 states and the Federal Capital Territory
NI 15 departments and 2 autonomous regions on the Caribbean coast
NL 12 provinces; Bonaire, Sint Eustatius and Saba are special municipalities with a page of their own
NO 15 counties
NR 14 districts; the map shows the 8 constituencies
NU 14 villages
NZ 16 regions and the Chatham Islands
PA 10 provinces and 4 indigenous regions
PE 24 departments and the constitutional province of Callao
PF 5 administrative subdivisions
PG 20 provinces, the autonomous region of Bougainville and the National Capital District
PH 18 regions with 82 provinces
PK 4 provinces, the capital territory of Islamabad, and the Pakistani parts of Kashmir: Azad Kashmir and Gilgit-Baltistan
PL 16 provinces (voivodeships)
PM 2 communes
PS 16 governorates, 11 in the West Bank and 5 in the Gaza Strip
PT 18 districts, and the autonomous regions of the Azores and Madeira
PY 17 departments and the capital Asunción
RE 24 communes
RO 41 counties and the capital Bucharest
RS 24 districts and the city of Belgrade, without Kosovo
RU 46 provinces, 21 republics, 9 territories, 4 autonomous districts, 2 federal cities and 1 autonomous province; Russia also claims Crimea, Sevastopol and four more regions of Ukraine
RW 4 provinces and the capital Kigali
SA 13 provinces
SB 9 provinces and the capital Honiara
SC 27 districts; the Outer Islands belong to none of them
SG 5 regions, used for planning; the city has one level of government
SH 3 parts: Saint Helena, Ascension and Tristan da Cunha
SI 212 municipalities; the map shows the 12 regions used for statistics
SJ -
SL 4 provinces, and the Western Area around Freetown
SO -
SS 10 states, 2 administrative areas, and Abyei, which Sudan also claims
ST 6 districts on São Tomé, and the autonomous region of Príncipe
SY 14 governorates
TC -
TF 5 districts: Crozet, Kerguelen, Saint-Paul and Amsterdam, the Scattered Islands, and Adélie Land
TH 76 provinces and the capital Bangkok
TJ 3 provinces, one of them autonomous; the capital Dushanbe; and districts under the central government
TL 13 municipalities and the special administrative region of Oecusse
TM 5 provinces and the capital Ashgabat
TO 5 groups of islands
TT 9 regions, 3 boroughs, 2 cities and the island of Tobago
TV 8 islands, each with its own council
TW 6 special municipalities, 3 cities and 13 counties
UA 24 provinces, the autonomous republic of Crimea, and the cities of Kyiv and Sevastopol
UG 134 districts and the capital Kampala; the map shows the 4 regions used for statistics
UM -
US 50 states and the District of Columbia
UZ 12 regions, the autonomous republic of Karakalpakstan and the city of Tashkent
VE 23 states, the Capital District, and the Federal Dependencies, a group of small islands
VG -
VI 2 districts: Saint Croix, and Saint Thomas with Saint John
VN 28 provinces and 6 municipalities since July 2025
WF 3 kingdoms: Uvea, Sigave and Alo
WS 11 districts
XK 7 districts with 38 municipalities
YT 17 communes
ZW 8 provinces, and the cities of Harare and Bulawayo
""".strip().splitlines())

# These regions have the ISO code of a larger unit, so their address uses the name.
BY_NAME = {"BE", "MW", "RS"}
# km² of regions whose outline runs around the lagoons, from Wikidata. The lagoon of Kiritimati alone has 160 km².
AREAS = {"KI-G": 279, "KI-L": 510, "KI-P": 28}

# What the regions of a place are called, where the source says only "region" or something that does not fit.
KINDS = dict(item.split("=") for item in (
    "AZ=district|BE=province|BQ=island|CK=island|DZ=province|ES=autonomous community|ET=region|GF=arrondissement|GL=municipality|GP=arrondissement|GS=island group|GU=village|HK=district|"
    "KI=island group|MH=municipality|MK=statistical region|MM=region|MO=parish|MP=municipality|MQ=arrondissement|MS=parish|MT=locality|MU=district|MW=district|NC=province|PR=municipality|PS=territory|PT=district|"
    "RE=commune|RS=district|SE=county|SG=region|SH=island|SI=statistical region|ST=island|TC=island|TD=province|TV=island|TW=county|UM=island|VI=district|WF=kingdom|WS=district|YT=commune"
).split("|"))
KIND_OF = dict(item.split("=") for item in (
    "BE-BRU=region|ES-CE=autonomous city|ES-ML=autonomous city|ES-plazas-de-soberania=islands and rocks|ET-AA=chartered city|ET-DD=chartered city|GL-northeast-greenland-national-park=national park|MU-AG=dependency|MU-CC=dependency|"
    "MU-RO=autonomous island|NZ-outlying-islands=islands|PT-20=autonomous region|PT-30=autonomous region|SC-outer-islands=islands|TC-east-caicos=islands|TW-CYI=city|TW-HSZ=city|TW-KEE=city|TW-KHH=special municipality|"
    "TW-NWT=special municipality|TW-TAO=special municipality|TW-TNN=special municipality|TW-TPE=special municipality|TW-TXG=special municipality"
).split("|"))
# The Wikipedia article of regions whose source record has no Wikidata id, or a wrong one. None: no article exists.
TITLES = {
    "AZ-baku": "Baku", "BW-JW": "Jwaneng", "GB-scotland": "Scotland", "GB-wales": "Wales", "GB-northern-ireland": "Northern Ireland", "GB-north-east": "North East England",
    "GB-north-west": "North West England", "GB-yorkshire-and-the-humber": "Yorkshire and the Humber", "GB-east-midlands": "East Midlands", "GB-west-midlands": "West Midlands (region)",
    "GB-east-of-england": "East of England", "GB-london": "London", "GB-south-east": "South East England", "GB-south-west": "South West England", "ID-SU": "North Sumatra", "KG-GO": "Osh",
    "PS-west-bank": "West Bank", "ST-S": "São Tomé Island", "TC-east-caicos": "South Caicos", "TC-grand-turk": "Grand Turk Island", "TC-providenciales": "Providenciales",
    "TC-salt-cay": "Salt Cay, Turks Islands", "UM-71": "Midway Atoll",
    "KY-bodden-town": "Bodden Town (district)", "KY-george-town": "George Town, Cayman Islands", "KY-north-side": "North Side, Cayman Islands", "KY-west-bay": "West Bay, Cayman Islands",
    "KY-sister-islands": None, "GL-northeast-greenland-national-park": "Northeast Greenland National Park", "SC-outer-islands": "Outer Islands (Seychelles)", "NZ-outlying-islands": "New Zealand outlying islands",
    **{f"CY-{n.lower()}": f"{n} District" for n in ("Famagusta", "Kyrenia", "Larnaca", "Limassol", "Nicosia", "Paphos")},
    **{f"MK-{n.lower()}": f"{n} Statistical Region" for n in ("Eastern", "Northeastern", "Pelagonia", "Polog", "Skopje", "Southeastern", "Southwestern", "Vardar")},
    **{f"SI-{k}": f"{n} Statistical Region" for k, n in {
        "carinthia": "Carinthia", "central-sava": "Central Sava", "central-slovenia": "Central Slovenia", "coastal-karst": "Coastal–Karst", "drava": "Drava", "gorizia": "Gorizia",
        "littoral-inner-carniola": "Littoral–Inner Carniola", "lower-sava": "Lower Sava", "mura": "Mura", "savinja": "Savinja", "southeast-slovenia": "Southeast Slovenia", "upper-carniola": "Upper Carniola"}.items()},
}

# Official names where the country box of Wikipedia has none or an old one.
OFFICIAL_NAMES = {
    "AF": "Islamic Republic of Afghanistan; the Taliban government calls it the Islamic Emirate",
    "MM": "Republic of the Union of Myanmar", "NR": "Republic of Naoero", "ST": "Democratic Republic of São Tomé and Príncipe", "TR": "Republic of Türkiye", "TW": "Republic of China",
}
# Official names in the languages and scripts of the place, compared with Wikidata. Without an official form, the short name.
LOCAL_NAMES = dict(line.split(" ", 1) for line in """
AD Principat d'Andorra
AE الإمارات العربية المتحدة
AF افغانستان
AL Republika e Shqipërisë
AM Հայաստանի Հանրապետություն
AO República de Angola
AR República Argentina
AS Amerika Sāmoa
AT Republik Österreich
AW Land Aruba / Pais Aruba
AX Åland
AZ Azərbaycan Respublikası
BA Bosna i Hercegovina / Босна и Херцеговина
BD গণপ্রজাতন্ত্রী বাংলাদেশ
BE Koninkrijk België / Royaume de Belgique / Königreich Belgien
BG Република България
BH مملكة البحرين
BI Republika y'u Burundi / République du Burundi
BJ République du Bénin
BL Collectivité de Saint-Barthélemy
BN Negara Brunei Darussalam
BO Estado Plurinacional de Bolivia
BQ Caribisch Nederland
BR República Federativa do Brasil
BT འབྲུག་རྒྱལ་ཁབ
BV Bouvetøya
BY Рэспубліка Беларусь / Республика Беларусь
CD République démocratique du Congo
CF Ködörösêse tî Bêafrîka / République centrafricaine
CG République du Congo
CH Schweizerische Eidgenossenschaft / Confédération suisse / Confederazione Svizzera / Confederaziun svizra
CI République de Côte d'Ivoire
CK Kūki ʻĀirani
CL República de Chile
CM République du Cameroun
CN 中华人民共和国
CO República de Colombia
CR República de Costa Rica
CU República de Cuba
CV República de Cabo Verde
CW Land Curaçao / Pais Kòrsou
CY Κυπριακή Δημοκρατία / Kıbrıs Cumhuriyeti
CZ Česká republika
DE Bundesrepublik Deutschland
DJ République de Djibouti / جمهورية جيبوتي
DK Kongeriget Danmark
DO República Dominicana
DZ الجمهورية الجزائرية الديمقراطية الشعبية
EC República del Ecuador
EE Eesti Vabariik
EG جمهورية مصر العربية
EH الصحراء الغربية
ER ሃገረ ኤርትራ / دولة إرتريا
ES Reino de España
ET ኢትዮጵያ
FI Suomen tasavalta / Republiken Finland
FJ Matanitu ko Viti
FO Føroyar
FR République française
GA République gabonaise
GE საქართველო
GF Guyane
GL Kalaallit Nunaat
GN République de Guinée
GP Guadeloupe
GQ República de Guinea Ecuatorial / République de Guinée équatoriale / República da Guiné Equatorial
GR Ελληνική Δημοκρατία
GT República de Guatemala
GU Guåhan
GW República da Guiné-Bissau
HK 中華人民共和國香港特別行政區
HN República de Honduras
HR Republika Hrvatska
HT République d'Haïti / Repiblik d Ayiti
HU Magyarország
ID Republik Indonesia
IE Éire
IL מדינת ישראל
IM Ellan Vannin
IN भारत गणराज्य
IQ جمهورية العراق / کۆماری عێراق
IR جمهوری اسلامی ایران
IS Ísland
IT Repubblica Italiana
JE Jèrri
JO المملكة الأردنية الهاشمية
JP 日本国
KE Jamhuri ya Kenya
KG Кыргыз Республикасы
KH ព្រះរាជាណាចក្រកម្ពុជា
KM Udzima wa Komori / Union des Comores / الاتحاد القمري
KP 조선민주주의인민공화국
KR 대한민국
KW دولة الكويت
KZ Қазақстан Республикасы
LA ສາທາລະນະລັດ ປະຊາທິປະໄຕ ປະຊາຊົນລາວ
LB الجمهورية اللبنانية
LI Fürstentum Liechtenstein
LK ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය / இலங்கை சனநாயக சோசலிசக் குடியரசு
LS Muso oa Lesotho
LT Lietuvos Respublika
LU Groussherzogtum Lëtzebuerg / Grand-Duché de Luxembourg / Großherzogtum Luxemburg
LV Latvijas Republika
LY دولة ليبيا
MA المملكة المغربية
MC Principauté de Monaco
MD Republica Moldova
ME Crna Gora / Црна Гора
MF Collectivité de Saint-Martin
MG Repoblikan'i Madagasikara / République de Madagascar
MH Aolepān Aorōkin Ṃajeḷ
MK Република Северна Македонија / Republika e Maqedonisë së Veriut
ML République du Mali
MM ပြည်ထောင်စုသမ္မတမြန်မာနိုင်ငံတော်
MN Монгол Улс
MO 中華人民共和國澳門特別行政區 / Região Administrativa Especial de Macau
MP Sankattan Siha Na Islas Mariånas
MR الجمهورية الإسلامية الموريتانية
MT Repubblika ta' Malta
MU République de Maurice
MV ދިވެހިރާއްޖޭގެ ޖުމުހޫރިއްޔާ
MW Dziko la Malaŵi
MX Estados Unidos Mexicanos
MZ República de Moçambique
NC Nouvelle-Calédonie
NE Jamhuriyar Nijar / République du Niger
NI República de Nicaragua
NL Koninkrijk der Nederlanden
NO Kongeriket Norge / Kongeriket Noreg
NP नेपाल
NR Ripublik Naoero
NU Niuē
NZ Aotearoa
OM سلطنة عمان
PA República de Panamá
PE República del Perú
PF Polynésie française / Pōrīnetia Farāni
PH Republika ng Pilipinas
PK اسلامی جمہوریہ پاکستان
PL Rzeczpospolita Polska
PM Saint-Pierre-et-Miquelon
PR Estado Libre Asociado de Puerto Rico
PS دولة فلسطين
PT República Portuguesa
PW Beluu er a Belau
PY República del Paraguay / Tetã Paraguái
QA دولة قطر
RE La Réunion
RO România
RS Република Србија
RU Российская Федерация
RW Repubulika y'u Rwanda
SA المملكة العربية السعودية
SC Repiblik Sesel / République des Seychelles
SD جمهورية السودان
SE Konungariket Sverige
SG Republik Singapura / 新加坡共和国 / சிங்கப்பூர் குடியரசு
SI Republika Slovenija
SK Slovenská republika
SM Repubblica di San Marino
SN République du Sénégal
SO Jamhuuriyadda Federaalka Soomaaliya / جمهورية الصومال الفيدرالية
SR Republiek Suriname
ST República Democrática de São Tomé e Príncipe
SV República de El Salvador
SX Land Sint Maarten
SY الجمهورية العربية السورية
SZ Umbuso weSwatini
TD République du Tchad / جمهورية تشاد
TF Terres australes et antarctiques françaises
TG République togolaise
TH ราชอาณาจักรไทย
TJ Ҷумҳурии Тоҷикистон
TL Repúblika Demokrátika Timór-Leste / República Democrática de Timor-Leste
TM Türkmenistan
TN الجمهورية التونسية
TO Puleʻanga Fakatuʻi ʻo Tonga
TR Türkiye Cumhuriyeti
TW 中華民國
TZ Jamhuri ya Muungano wa Tanzania
UA Україна
UY República Oriental del Uruguay
UZ Oʻzbekiston Respublikasi
VA Stato della Città del Vaticano / Status Civitatis Vaticanæ
VE República Bolivariana de Venezuela
VN Cộng hòa Xã hội chủ nghĩa Việt Nam
VU Ripablik blong Vanuatu / République de Vanuatu
WF Wallis-et-Futuna
WS Malo Saʻoloto Tutoʻatasi o Sāmoa
XK Republika e Kosovës / Republika Kosovo
YE الجمهورية اليمنية
ZA iRiphabhuliki yaseNingizimu Afrika / iRiphabliki yoMzantsi Afrika / Republiek van Suid-Afrika
""".strip().splitlines())
# The answer to "What is the capital?" where one name is not enough. For all other places the map marks the capital.
CAPITALS = {
    "BI": "Gitega (political capital); Bujumbura (commercial capital)",
    "BJ": "Porto-Novo (constitutional capital); Cotonou (seat of government)",
    "BO": "Sucre (constitutional capital); La Paz (seat of government)",
    "CI": "Yamoussoukro (legislative capital); Abidjan (administrative and economic capital)",
    "CL": "Santiago; the national legislature sits in Valparaíso",
    "EH": "No agreed capital; Laayoune is the largest city",
    "GQ": "Ciudad de la Paz, by a decree of January 2026; before that Malabo",
    "GS": "None; the administration works from King Edward Point near Grytviken",
    "ID": "Jakarta; a new capital, Nusantara, is under construction on Borneo",
    "IL": "Jerusalem, the seat of government; its status is disputed",
    "IO": "None; administered from London",
    "LK": "Sri Jayawardenepura Kotte (legislative capital); Colombo (commercial capital)",
    "MM": "Naypyidaw; Yangon was the capital until 2006",
    "MS": "Plymouth, abandoned in 1997 after volcanic eruptions; the government works from Brades",
    "NL": "Amsterdam; the government and the parliament are in The Hague",
    "NR": "None; the government offices are in the district of Yaren",
    "PS": "East Jerusalem is the proclaimed capital; the government works from Ramallah",
    "SZ": "Mbabane (administrative capital); Lobamba (royal and legislative capital)",
    "TF": "None; the administration is in Saint-Pierre on Réunion, and Port-aux-Français is the main base",
    "TK": "None; each atoll has its own administrative centre",
    "ZA": "Pretoria (administrative capital); Cape Town (legislative capital); Bloemfontein (judicial capital)",
}

# The members of the main organisations in December 2026.
MEMBERS = {
    "United Nations": "AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TZ UA UG US UY UZ VC VE VN VU WS YE ZA ZM ZW",
    "G7": "CA DE FR GB IT JP US",
    "G20": "AR AU BR CA CN DE FR GB ID IN IT JP KR MX RU SA TR US ZA",
    "OECD": "AT AU BE CA CH CL CO CR CZ DE DK EE ES FI FR GB GR HU IE IL IS IT JP KR LT LU LV MX NL NO NZ PL PT SE SI SK TR US",
    "European Union": "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK",
    "Schengen Area": "AT BE BG CH CZ DE DK EE ES FI FR GR HR HU IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK",
    "European Free Trade Association": "CH IS LI NO",
    "Council of Europe": "AD AL AM AT AZ BA BE BG CH CY CZ DE DK EE ES FI FR GB GE GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM TR UA",
    "NATO": "AL BE BG CA CZ DE DK EE ES FI FR GB GR HR HU IS IT LT LU LV ME MK NL NO PL PT RO SE SI SK TR US",
    "Commonwealth of Nations": "AG AU BB BD BN BS BW BZ CA CM CY DM FJ GA GB GD GH GM GY IN JM KE KI KN LC LK LS MT MU MV MW MY MZ NA NG NR NZ PG PK RW SB SC SG SL SZ TG TO TT TV TZ UG VC VU WS ZA ZM",
    "BRICS": "AE BR CN EG ET ID IN IR RU SA ZA",
    "OPEC": "CG DZ GA GQ IQ IR KW LY NG SA VE",
    "Organisation of Islamic Cooperation": "AE AF AL AZ BD BF BH BJ BN CI CM DJ DZ EG GA GM GN GW GY ID IQ IR JO KG KM KW KZ LB LY MA ML MR MV MY MZ NE NG OM PK PS QA SA SD SL SN SO SR SY TD TG TJ TM TN TR UG UZ YE",
    "Arab League": "AE BH DJ DZ EG IQ JO KM KW LB LY MA MR OM PS QA SA SD SO SY TN YE",
    "Gulf Cooperation Council": "AE BH KW OM QA SA",
    "African Union": "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG ZA ZM ZW",
    "ECOWAS": "BJ CI CV GH GM GN GW LR NG SL SN TG",
    "East African Community": "BI CD KE RW SO SS TZ UG",
    "Southern African Development Community": "AO BW CD KM LS MG MU MW MZ NA SC SZ TZ ZA ZM ZW",
    "Organization of American States": "AG AR BB BO BR BS BZ CA CL CO CR DM DO EC GD GT GY HN HT JM KN LC MX PA PE PY SR SV TT US UY VC",
    "Mercosur": "AR BO BR PY UY",
    "Caribbean Community": "AG BB BS BZ DM GD GY HT JM KN LC MS SR TT VC",
    "APEC": "AU BN CA CL CN HK ID JP KR MX MY NZ PE PG PH RU SG TH TW US VN",
    "ASEAN": "BN ID KH LA MM MY PH SG TH TL VN",
    "South Asian Association for Regional Cooperation": "AF BD BT IN LK MV NP PK",
    "Pacific Islands Forum": "AU CK FJ FM KI MH NC NR NU NZ PF PG PW SB TO TV VU WS",
    "Shanghai Cooperation Organisation": "BY CN IN IR KG KZ PK RU TJ UZ",
    "Commonwealth of Independent States": "AM AZ BY KG KZ MD RU TJ UZ",
    "Eurasian Economic Union": "AM BY KG KZ RU",
    "Organization of Turkic States": "AZ KG KZ TR UZ",
}
MEMBER_NOTES = {
    ("EH", "African Union"): "as the Sahrawi Arab Democratic Republic", ("MD", "Commonwealth of Independent States"): "until 2027",
    ("PS", "United Nations"): "as an observer", ("VA", "United Nations"): "as an observer",
}
