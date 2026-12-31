"""People of the regions from census tables and statistics offices, entered by hand in December 2026.

people.py uses them where Wikidata and the info boxes in Wikipedia have no figures, wrong ones or figures of many different years.
Each place has a year, the source and "region people, region people, ...". The app shows the source after "from".
A region stands with its key or with its name in units.parquet. The sums agree with the official totals.
A region that is not in the table of its place keeps the estimate from the population grid.
"""
COUNTED = {
    "AD": (2019, "Wikipedia, “Parishes of Andorra”",
           "AD-07 22440, AD-02 4325, AD-03 11688, AD-08 14599, AD-04 10174, AD-05 4942, AD-06 9375"),
    "AL": (2023, "Wikipedia, “Counties of Albania”",
           "AL-01 140956, AL-09 107178, AL-02 226863, AL-03 232580, AL-04 240377, AL-05 60013, AL-06 173091, AL-07 61998, AL-08 99384, AL-10 154479, AL-11 758513, AL-12 146681"),
    "AS": (2020, "Wikipedia, “Administrative divisions of American Samoa”",
           "Eastern 17059, Western 31819, AS-manua 832, Swains Island 0"),
    "BM": (2016, "Wikipedia, “Administrative divisions of Bermuda”",
           "BM-devonshire 7087, BM-hamilton 5584, BM-paget 5899, BM-pembroke 10306, BM-city-of-hamilton 854, BM-st-george-s 4132, BM-town-of-st-george 1527, BM-sandys 6983, BM-smith-s 5984, BM-southampton 6421, BM-warwick 9002"),
    # The table gives some districts only together. These keep the estimate.
    "BS": (2022, "Wikipedia, “Local government in the Bahamas”",
           "Acklins 692, Berry Islands 1016, Bimini 2418, Cat Island 1601, Crooked Island and Long Cay 305, Harbour Island 1861, Inagua 856, Long Island 2887, Mayaguana 208, New Providence 296521, North Andros 4069, North Eleuthera 3923, Ragged Island 44, Rum Cay 90, San Salvador 825, Spanish Wells 1609, West Grand Bahama 5960"),
    # Central with Orapa.
    "BW": (2022, "Wikipedia, “Districts of Botswana”",
           "BW-SO 221928, BW-SE 111440, BW-KW 387983, BW-KL 121882, BW-CE 660733, BW-NE 69352, BW-CH 28743, BW-NW 198436, BW-GH 56555, BW-KG 58857, BW-GA 246325, BW-FR 103417, BW-LO 29772, BW-SP 42488, BW-JW 18784, BW-ST 2914"),
    # In the borders before October 2024.
    "CG": (2023, "Wikipedia, “Departments of the Republic of the Congo”",
           "CG-13 209701, CG-7 355570, CG-8 316599, CG-15 119328, CG-14 283421, CG-12 394532, CG-BZV 2145783, CG-11 363850, CG-2 100559, CG-9 334863, CG-5 119162, CG-16 1398812"),
    # Pukapuka with Nassau.
    "CK": (2021, "Wikipedia, “Cook Islands”",
           "Rarotonga 10898, Aitutaki 1782, Mangaia 471, Atiu 383, Mauke 249, Mitiaro 155, Palmerston 25, Pukapuka 548, Manihiki 215, Rakahanga 81, Penrhyn 233"),
    "CV": (2021, "Wikipedia, “Administrative divisions of Cape Verde”",
           "CV-TA 16620, CV-SM 12906, CV-SS 7452, CV-CR 25004, CV-SD 13958, CV-PR 142009, CV-RS 7632, CV-SO 6317, CV-CA 37472, CV-BR 5594, CV-SF 20732, CV-CF 4725, CV-MO 8062, CV-MA 6298, CV-BV 12613, CV-SL 33347, CV-RB 6978, CV-TS 5261, CV-SV 74016, CV-PN 15914, CV-RG 15022, CV-PA 5696"),
    # Kanifing from the census report, quoted at factcheckgambia.org; Banjul is the rest of Greater Banjul.
    "GM": (2024, "Wikipedia, “Subdivisions of the Gambia”",
           "Banjul 26461, Kanifing 379348, Central River 265516, Lower River 90624, North Bank 248475, Upper River 261160, West Coast 1151128"),
    "GU": (2020, "Wikipedia, “Villages of Guam”",
           "GU-agana-heights 3673, GU-asan 2011, GU-barrigada 7956, GU-chalan-pago-ordot 7064, GU-dededo 44908, GU-hagat 4515, GU-hagatna 943, GU-humatak 647, GU-inalahan 2317, GU-malesso 1604, GU-mangilao 13476, GU-mongmong-toto-maite 6380, GU-piti 1585, GU-santa-rita-sumai 6470, GU-sinajana 2611, GU-talo-fo-fo 3550, GU-tamuning 18489, GU-yigo 19339, GU-yona 6298"),
    # 2021 Census Report Part I, table 2.4.
    "IM": (2021, "the census report of the Isle of Man Government",
           "IM-douglas 26677, IM-ramsey 8288, IM-peel 5710, IM-castletown 3206, IM-port-erin 3730, IM-port-saint-mary 1989, IM-laxey 1656, IM-onchan 9039, IM-andreas 1400, IM-arbory 1899, IM-ballaugh 1041, IM-braddan 3404, IM-bride 359, IM-german 1056, IM-jurby 780, IM-lezayre 1230, IM-lonan 1647, IM-malew 2367, IM-marown 2220, IM-maughold 952, IM-michael 1522, IM-patrick 1487, IM-rushen 1661, IM-santon 749"),
    # Population Projections for India and States 2011-2036, table 21. The last census was in 2011.
    "IN": (2026, "a projection of the Ministry of Health and Family Welfare for 1 March 2026",
           "Jammu and Kashmir 13896000, Himachal Pradesh 7579000, Punjab 31318000, Chandigarh 1267000, Uttarakhand 11993000, Haryana 31299000, Delhi 22540000, Rajasthan 83642000, Uttar Pradesh 242859000, Bihar 132265000, Sikkim 708000, Arunachal Pradesh 1604000, Nagaland 2294000, Manipur 3311000, Mizoram 1272000, Tripura 4260000, Meghalaya 3440000, Assam 36717000, West Bengal 100522000, Jharkhand 40958000, Odisha 47147000, Chhattisgarh 31211000, Madhya Pradesh 89673000, Gujarat 74086000, Dadra and Nagar Haveli and Daman and Diu 1541000, Maharashtra 129308000, Andhra Pradesh 53709000, Karnataka 68962000, Goa 1598000, Lakshadweep 70000, Kerala 36207000, Tamil Nadu 77546000, Puducherry 1757000, Andaman and Nicobar Islands 406000, Telangana 38636000, Ladakh 305000"),
    # Estimate for the year 1404, read at iranstatis.com.
    "IR": (2025, "the Statistical Centre of Iran",
           "East Azerbaijan 4107000, West Azerbaijan 3555000, Ardabil 1300000, Isfahan 5453000, Alborz 3063000, Ilam 597000, Bushehr 1288000, Tehran 14557000, Chaharmahal and Bakhtiyari 1001000, South Khorasan 853000, Razavi Khorasan 7179000, North Khorasan 873000, Khuzestan 5152000, Zanjan 1124000, Semnan 797000, Sistan and Baluchestan 3345000, Fars 5159000, Qazvin 1352000, Qom 1472000, Kurdistan 1695000, Kerman 3439000, Kermanshah 1999000, Kohgiluye and Buyer Ahmad 763000, Golestan 2029000, Gilan 2570000, Lorestan 1791000, Mazandaran 3427000, Markazi 1474000, Hormozgan 2046000, Hamadan 1768000, Yazd 1335000"),
    "JE": (2021, "Wikipedia, “Parishes of Jersey”",
           "JE-st-helier 35822, JE-grouville 5401, JE-st-brelade 11012, JE-st-clement 9925, JE-st-john 3051, JE-saint-lawrence 5561, JE-st-martin 3948, JE-st-mary 1818, JE-st-ouen 4206, JE-st-peter 5264, JE-st-saviour 13904, JE-trinity 3355"),
    # Statistical Yearbook 2025, table 2.2.
    "JO": (2025, "the Department of Statistics, end of the year",
           "Amman 5004600, Balqa 614000, Zarqa 1704500, Madaba 236200, Irbid 2210500, Mafraq 686800, Jarash 296000, Ajlun 219900, Karak 395400, Tafilah 120300, Maan 197900, Aqaba 250900"),
    "KY": (2021, "Wikipedia, “Cayman Islands”",
           "West Bay 15335, George Town 34921, Bodden Town 14845, North Side 1902, East End 1846, Sister Islands 2257"),
    # 1 October 2022, the first figures in the borders of 2022.
    "KZ": (2022, "Wikipedia, “Regions of Kazakhstan”",
           "Abay 610183, Akmola 786012, Aqtöbe 924845, Almaty 2147113, Almaty Region 1497025, Astana 1340782, Atyrau 689674, East Kazakhstan 730818, Jambyl 1215482, Jetisu 698952, Karaganda 1134146, Kostanay 832445, Kyzylorda 830901, Mangystau 761401, North Kazakhstan 534966, Pavlodar 754829, Shymkent 1184113, Turkistan 2110502, West Kazakhstan 686655, Ulytau 221014"),
    "LR": (2022, "Wikipedia, “Counties of Liberia”",
           "Bomi 133705, Bong 467561, Gbarpolu 95995, Grand Bassa 293689, Grand Cape Mount 178867, Grand Gedeh 216692, Grand Kru 109342, Lofa 367376, Margibi 304946, Maryland 172587, Montserrado 1920965, Nimba 621841, Rivercess 90819, River Gee 124653, Sinoe 151149"),
    # No census in Bender and on the left bank of the Dniester.
    "MD": (2024, "Wikipedia, “Administrative divisions of Moldova”",
           "Anenii Noi 57687, Basarabeasca 14914, Briceni 46894, Cahul 72775, Cantemir 33181, Călărași 43864, Căușeni 57261, Cimișlia 30986, Criuleni 52926, Dondușeni 28108, Drochia 53738, Dubăsari 21781, Edineț 50429, Fălești 56039, Florești 53264, Glodeni 35829, Hîncești 69462, Ialoveni 74458, Leova 28835, Nisporeni 36413, Ocnița 31610, Orhei 79242, Rezina 30243, Rîșcani 43652, Sîngerei 55933, Soroca 58609, Strășeni 61362, Șoldănești 25394, Ștefan Vodă 42285, Taraclia 26435, Telenești 41452, Ungheni 75804, Chișinău 720128, Bălți 94546, Gagauzia 103668"),
    "ME": (2023, "Wikipedia, “Municipalities of Montenegro”",
           "Andrijevica 3910, Bar 45812, Berane 24645, Bijelo Polje 38662, Budva 27445, Old Royal Capital Cetinje 14494, Danilovgrad 18617, Gusinje 3933, Herceg Novi 30824, Kolašin 6700, Kotor 22746, Mojkovac 6728, Nikšić 65705, Petnjica 4957, Plav 9050, Pljevlja 24134, Plužine 2177, Podgorica 179505, Rožaje 23184, Šavnik 1569, Tivat 16338, Tuzi 12979, Ulcinj 20507, Žabljak 2941, Zeta 16071"),
    "MH": (2021, "Wikipedia, “List of islands of the Marshall Islands”",
           "Ailinglaplap 1175, Ailuk 235, Arno 1141, Aur 317, Ebon 469, Enewetak 296, Jabat 75, Jaluit 1409, Kili 415, Kwajalein 9789, Lae 133, Lib 156, Likiep 288, Majuro 23156, Maloelap 395, Mejit 230, Mili 497, Namdrik 299, Namu 525, Rongelap 0, Ujae 310, Utirik 264, Wotho 88, Wotje 816"),
    "MN": (2020, "Wikipedia, “Provinces of Mongolia”",
           "Arkhangai 94994, Bayankhongor 88672, Bayan-Ölgii 108530, Bulgan 62089, Darkhan-Uul 107018, Dornod 82054, Dornogovi 71014, Dundgovi 47104, Govi-Altai 57748, Govisumber 17928, Khentii 77957, Khovd 89712, Hovsgel 135095, Orkhon 107634, Ömnögovi 69187, Övörkhangai 116732, Selenge 110110, Sükhbaatar 63182, Töv 94250, Uvs 83223, Zavkhan 72823, Ulaanbaatar 1539810"),
    # Estimates of the statistics office.
    "MU": (2021, "Wikipedia, “Districts of Mauritius”",
           "MU-FL 138700, MU-GP 112600, MU-MO 83800, MU-PA 142400, MU-PW 365400, MU-PL 117500, MU-RR 108100, MU-BL 85200, MU-SA 68200, MU-RO 44200"),
    "MV": (2022, "Wikipedia, “Administrative divisions of the Maldives”",
           "MV-07 24598, MV-24 13698, MV-25 12503, MV-13 17581, MV-20 10631, MV-03 8992, MV-26 17749, MV-02 8017, MV-00 10540, MV-04 1995, MV-12 5490, MV-14 4869, MV-17 6637, MV-08 10260, MV-05 14699, MV-27 9190, MV-MLE 211908, MV-29 9177, MV-01 25062, MV-23 10131, MV-28 12758"),
    # Estimates of the statistics office.
    "MY": (2024, "Wikipedia, “States and federal territories of Malaysia”",
           "Johor 4186300, Kedah 2217500, Kelantan 1888500, Malacca 1047100, Negeri Sembilan 1240100, Pahang 1668200, Penang 1800400, Perak 2569600, Perlis 296800, Sabah 3742200, Sarawak 2518100, Selangor 7363400, Terengganu 1232100, Kuala Lumpur 2067500, Labuan 100800, Putrajaya 120300"),
    # National Bureau of Statistics, Demographic Bulletin 2023, annex 3. The last census was in 2006.
    "NG": (2023, "a projection of the National Population Commission for 2023",
           "Abia 4232255, Adamawa 5017720, Akwa Ibom 5044286, Anambra 6061011, Bauchi 8529872, Bayelsa 2583352, Benue 6259867, Borno 6207654, Cross River 4490963, Delta 5737314, Ebonyi 3315180, Edo 4874613, Ekiti 3667047, Enugu 4768489, Federal 3171148, Gombe 4058199, Imo 5548808, Jigawa 7687056, Kaduna 9249537, Kano 15671491, Katsina 10661373, Kebbi 5711801, Kogi 4557686, Kwara 3626882, Lagos 13710862, Nasarawa 2948849, Niger 6965970, Ogun 6512195, Ondo 5422399, Osun 4494970, Oyo 8127483, Plateau 4807502, Rivers 7616859, Sokoto 6501265, Taraba 3689513, Yobe 3728525, Zamfara 5990131"),
    # Estimates of the statistics office.
    "NI": (2023, "Wikipedia, “Departments of Nicaragua”",
           "Boaco 188809, Carazo 200894, Chinandega 445784, Chontales 193827, Estelí 233077, Granada 219244, Jinotega 499289, León 426850, Madriz 181328, Managua 1585801, Masaya 409265, Matagalpa 613262, Nueva Segovia 282800, Rivas 185514, Río San Juan 140786, North Caribbean Coast 563088, South Caribbean Coast 434270"),
    # Anabar with Anibare and Ijuw, Anetan with Ewa, Ubenide of four districts.
    "NR": (2021, "Wikipedia, “Nauru”",
           "Aiwo 1258, Anabar 1214, Anetan 1332, Boe 845, Buada 969, Meneng 1797, Ubenide 3462, Yaren 803"),
    # Monthly bulletin of December 2026, table 1.
    "OM": (2025, "the register of the National Centre for Statistics and Information, end of the year",
           "Muscat 1532486, Dhofar 532897, Musandam 56002, Al Buraimi 135509, Ad Dakhiliyah 570269, Al Batinah North 939746, Al Batinah South 585794, Ash Sharqiyah South 374962, Ash Sharqiyah North 321045, Ad Dhahirah 246823, Al Wusta 64024"),
    # Populations légales des subdivisions administratives de Polynésie française en 2022.
    "PF": (2022, "the census, published by INSEE",
           "Windward Islands 209980, Leeward Islands 36007, Marquesas Islands 9478, Austral Islands 6592, Tuamotu-Gambier 16729"),
    # Statistics office, 30 June.
    "PL": (2025, "Wikipedia, “Voivodeships of Poland”",
           "Lower Silesian 2862442, Kuyavian-Pomeranian 1977537, Lublin 1987787, Lubusz 966389, Łódź 2336680, Lesser Poland 3427656, Masovian 5506411, Opole 926482, Subcarpathian 2057923, Podlachia 1129475, Pomeranian 2358779, Silesian 4275429, Holy Cross 1152544, Warmian-Masurian 1343915, Greater Poland 3474825, West Pomeranian 1617418"),
    "PT": (2021, "Wikipedia, “Districts of Portugal”",
           "Azores 236413, Aveiro 700787, Beja 144401, Braga 846293, Bragança 122804, Castelo Branco 177962, Coimbra 408551, Évora 152444, Faro 467343, Guarda 142974, Leiria 458605, Lisbon 2275385, Madeira 250744, Portalegre 104923, Porto 1785405, Santarém 424973, Setúbal 874806, Viana do Castelo 231266, Vila Real 185695, Viseu 351292"),
    # The grid puts the people of Koror into Ngiwal.
    "PW": (2015, "Wikipedia, “States of Palau”",
           "Kayangel 54, Aimeliik 334, Airai 2455, Melekeok 277, Ngaraard 413, Ngarchelong 316, Ngardmau 185, Ngeremlengui 350, Ngatpang 282, Ngchesar 291, Ngiwal 282, Angaur 119, Koror 11444, Peleliu 484, Hatohobei 25, Sonsorol 40"),
    # December 2020, at npc.qa.
    "QA": (2020, "the census of the Planning and Statistics Authority",
           "QA-DA 1186023, QA-RA 826786, QA-WA 265102, QA-US 149701, QA-KH 140453, QA-MS 16730, QA-ZA 100083, QA-SH 161240"),
    "SA": (2022, "Wikipedia, “Provinces of Saudi Arabia”",
           "'Asir 2024285, Al-Bahah 339174, Al Jawf 595822, Al-Qassim 1336179, Eastern 5125254, Ḥa'il 746406, Jazan 1404997, Makkah 7769994, Medina 2389452, Najran 592300, Northern Borders 373577, Riyadh 8591748, Tabuk 886036"),
    # Census, read at citypopulation.de. It gives one figure for both parts of Perseverance: see UNKNOWN in people.py.
    "SC": (2022, "the National Bureau of Statistics",
           "SC-01 4685, SC-02 5382, SC-03 6555, SC-05 5046, SC-04 5974, SC-06 4795, SC-07 5063, SC-08 5603, SC-09 3129, SC-10 4829, SC-11 7263, SC-16 4236, SC-12 4496, SC-13 4140, SC-14 4344, SC-15 3934, SC-24 2719, SC-17 3383, SC-18 4055, SC-outer-islands 1032, SC-19 4622, SC-20 3750, SC-21 3243, SC-25 3828, SC-22 3692, SC-23 3871"),
    "SI": (2025, "Wikipedia, “Statistical regions of Slovenia”",
           "Mura 113172, Drava 331815, Carinthia 70358, Savinja 262814, Central Sava 57083, Lower Sava 75993, Southeast Slovenia 148670, Littoral–Inner Carniola 53826, Central Slovenia 569475, Upper Carniola 209921, Gorizia 118096, Coastal–Karst 119627"),
    "SM": (2025, "Wikipedia, “Subdivisions of San Marino”",
           "SM-01 2138, SM-06 6953, SM-02 1191, SM-07 4118, SM-03 3617, SM-04 1188, SM-05 2607, SM-08 1004, SM-09 11226"),
    # The article has a typing error at Oecusse. The total of the census leaves 80,685.
    "TL": (2022, "Wikipedia, “Municipalities of Timor-Leste”",
           "Lautém 70022, Baucau 134878, Viqueque 80176, Manatuto 50859, Dili 324738, Aileu 54324, Manufahi 60665, Liquiçá 83658, Ermera 137750, Ainaro 73115, Bobonaro 106639, Cova Lima 73933, Oecussi-Ambeno 80685, Atauro 10295"),
    "TN": (2024, "Wikipedia, “Governorates of Tunisia”",
           "Ariana 668552, Béja 311417, Ben Arous 722828, Bizerte 607388, Gabès 410847, Gafsa 388776, Jendouba 404352, Kairouan 600803, Kasserine 492741, Kébili 183201, Al Kaf 237686, Mahdia 449985, Manouba 418354, Médenine 537255, Monastir 599769, Nabeul 863172, Sfax 1047468, Sidi Bouzid 489991, Siliana 216242, Sousse 762281, Tataouine 162654, Tozeur 120036, Tunis 1075306, Zaghouan 201065"),
    "TO": (2016, "Wikipedia, “Administrative divisions of Tonga”",
           "TO-04 74611, TO-05 13738, TO-02 6125, TO-01 4945, TO-03 1232"),
    # Read in newspapers of February 2026, for example ekonomigazetesi.com. Wikidata's figures for 2021 are 8% below the register. The newspapers print the number of Bingöl for Hakkâri, too; the total of the statistical region leaves 279,681.
    "TR": (2025, "the register of the statistics office, 31 December",
           "TR-01 2283609, TR-02 617821, TR-03 751808, TR-04 491489, TR-05 342242, TR-06 5910320, TR-07 2777677, TR-08 167531, TR-09 1172107, TR-10 1284517, TR-11 228995, TR-12 282299, TR-13 360423, TR-14 327173, TR-15 277226, TR-16 3263011, TR-17 573976, TR-18 200549, TR-19 519590, TR-20 1060975, TR-21 1852356, TR-22 422438, TR-23 605678, TR-24 239625, TR-25 736877, TR-26 927956, TR-27 2222415, TR-28 455074, TR-29 138807, TR-30 279681, TR-31 1577531, TR-32 445303, TR-33 1956428, TR-34 15754053, TR-35 4504185, TR-36 268991, TR-37 379934, TR-38 1458991, TR-39 379595, TR-40 242777, TR-41 2161171, TR-42 2343409, TR-43 570478, TR-44 755854, TR-45 1477756, TR-46 1146278, TR-47 903576, TR-48 1099547, TR-49 389127, TR-50 320150, TR-51 374492, TR-52 768087, TR-53 346947, TR-54 1123693, TR-55 1392403, TR-56 332369, TR-57 225848, TR-58 631401, TR-59 1208441, TR-60 614141, TR-61 823323, TR-62 85083, TR-63 2265800, TR-64 374405, TR-65 1112013, TR-66 413208, TR-67 585203, TR-68 441136, TR-69 82836, TR-70 262355, TR-71 282830, TR-72 662626, TR-73 573666, TR-74 206663, TR-75 90392, TR-76 205071, TR-77 311635, TR-78 249614, TR-79 157363, TR-80 564123, TR-81 415622"),
    # Niutao with Niulakita.
    "TV": (2022, "Wikipedia, “Tuvalu”",
           "Funafuti 6602, Nanumanga 391, Nanumea 610, Niutao 586, Nui 514, Nukufetau 581, Nukulaelae 341, Vaitupu 1007"),
    # Statistics office, 1 April.
    "UZ": (2026, "Wikipedia, “Regions of Uzbekistan”",
           "Tashkent 3195900, Andijan 3533900, Bukhara 2112200, Fergana 4239400, Jizzakh 1559883, Namangan 3202700, Navoiy 1118595, Qashqadaryo 3731800, Samarqand 4396800, Sirdaryo 942630, Surxondaryo 3024900, Tashkent Region 3174600, Xorazm 2075000, Karakalpakstan 2046890"),
    "VI": (2020, "Wikipedia, “Saint Croix”, “Saint Thomas” and “Saint John”",
           "Saint Croix 41004, Saint Thomas - Saint John 46142"),
    "WF": (2023, "Wikipedia, “Wallis and Futuna”",
           "WF-UV 8088, WF-SG 1188, WF-AL 1875"),
    "WS": (2016, "Wikipedia, “Districts of Samoa”",
           "WS-TU 95907, WS-AA 23265, WS-AL 5029, WS-AT 22769, WS-VF 1621, WS-FA 13566, WS-GE 7840, WS-GI 4878, WS-VS 6543, WS-SA 5261, WS-PA 9300"),
    # Census, added up for the districts of the map. Mitrovica keeps the estimate, because its north did not take part.
    "XK": (2024, "Wikipedia, “Municipalities of Kosovo”",
           "XK-ferizaj 180583, XK-gjakova 152216, XK-gjilan 150176, XK-peja 146256, XK-prishtina 511307, XK-prizren 271386"),
}
# Single regions that Wikidata lacks. Xgħajra (MT-63) has the figure of Xewkija there.
ADDED = {
    "JP-01": (4985419, 2025, "Wikipedia, “Hokkaido”"),
    "TZ-02": (5383728, 2022, "the census tables of the United Nations"),
    "MP-rota": (1893, 2020, "Wikipedia, “Rota (island)”"),
    "MP-tinian": (2044, 2020, "Wikipedia, “Tinian”"),
    "HR-16": (143113, 2021, "Wikipedia, “Counties of Croatia”"),
} | {f"MT-{n}": (people, 2024, "the National Statistics Office") for n, people in {"12": 12054, "21": 3285, "31": 5249, "36": 1923, "42": 2380, "60": 5197, "63": 2508}.items()}
