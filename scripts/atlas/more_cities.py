"""Cities and towns that step 4 would miss: GeoNames has no people for them or an old figure, or files them under another name or as a section of a city.

Found in December 2026 by a comparison with the United Nations table of cities, Wikidata and OpenStreetMap. Each record was checked by hand.
"""
# The county-level cities of China, and the prefecture-level cities Longnan and Nagqu: GeoNames number -> name, Wikidata entry. GeoNames often has the name of the
# town in which the government sits. The population grid counts their people, see correct_populations(). Not here: Sansha and
# six farm cities of Xinjiang (Baiyang, Kokdala, Kunyu, Shuanghe, Tiemenguan, Xinxing).
CHINA = {
    8521719: ("Alashankou", "Q5247247"), 1797401: ("Anguo", "Q544241"), 1818016: ("Anlu", "Q557934"), 8054538: ("Arxan", "Q717743"), 1816868: ("Barkam", "Q808243"), 1816832: ("Bazhou", "Q812672"), 1529594: ("Beitun", "Q814946"),
    1816337: ("Binzhou", "Q863480"), 1816256: ("Botou", "Q894763"), 1815917: ("Cenxi", "Q1054501"), 1808310: ("Changge", "Q1062018"), 1815618: ("Changning", "Q574675"), 1815476: ("Changyuan", "Q1062184"),
    1811281: ("Chengjiang", "Q1028262"), 1798473: ("Chibi", "Q615021"), 1814965: ("Chishui", "Q65367"), 12746871: ("Chongzhou", "Q1076195"), 1785548: ("Dangyang", "Q1159699"), 8394482: ("Danyang", "Q925293"),
    2037823: ("Dashiqiao", "Q1171889"), 1281378: ("Delingha", "Q1025031"), 1813016: ("Dengfeng", "Q877609"), 2037705: ("Dengta", "Q1187128"), 1786659: ("Dexing", "Q1207214"), 2037691: ("Diaobingshan", "Q1209087"),
    1814470: ("Donggang", "Q1241371"), 2037611: ("Dongning", "Q1241426"), 1809831: ("Dujiangyan", "Q1023900"), 1793892: ("Emeishan", "Q1335318"), 2037485: ("Erenhot", "Q1001036"), 2036266: ("Ergun", "Q1209710"),
    1806248: ("Fengcheng", "Q1375351"), 2037391: ("Fengzhen", "Q1341574"), 1811116: ("Fenyang", "Q929190"), 1529506: ("Fukang", "Q240239"), 1797120: ("Fuqing", "Q262208"), 1810939: ("Fuquan", "Q1339246"), 2035189: ("Fuyu", "Q185940"),
    2037330: ("Fuyuan", "Q1333360"), 2037325: ("Gaizhou", "Q1331447"), 1785657: ("Gao'an", "Q1229428"), 1810614: ("Gaobeidian", "Q252959"), 1810435: ("Gaoping", "Q1363661"), 2037252: ("Genhe", "Q1354108"),
    10378130: ("Gongqingcheng", "Q987256"), 1789897: ("Gongyi", "Q1359997"), 1801982: ("Guanghan", "Q607961"), 1809486: ("Guiping", "Q963782"), 1788406: ("Guixi", "Q1335331"), 8053958: ("Gujiao", "Q943710"),
    1809116: ("Hai'an", "Q1371411"), 1789799: ("Haining", "Q286266"), 1808977: ("Hanchuan", "Q1337056"), 1808614: ("Hejian", "Q1601618"), 1808593: ("Hejin", "Q769598"), 2036933: ("Helong", "Q699125"), 1808361: ("Hengzhou", "Q1355002"),
    1795842: ("Heshan", "Q1023921"), 12334859: ("Heshan", "Q1359423"), 1808181: ("Hezuo", "Q1364651"), 6569940: ("Holingol", "Q1023729"), 1807818: ("Houma", "Q975264"), 1807671: ("Huairen", "Q638136"),
    12361372: ("Huanghua", "Q1207090"), 1812488: ("Huating", "Q1201540"), 1806986: ("Huaying", "Q1359879"), 1806854: ("Huili", "Q1200276"), 1806787: ("Huixian", "Q1207058"), 13450567: ("Hulin", "Q1361161"),
    2036653: ("Hunchun", "Q128674"), 1806624: ("Huozhou", "Q1207117"), 13561750: ("Huyanghe", "Q9435117"), 2036579: ("Ji'an", "Q1016720"), 1806167: ("Jian'ou", "Q1374860"), 1789243: ("Jiande", "Q1027331"),
    1806273: ("Jiangshan", "Q1023799"), 10941990: ("Jianli", "Q1356616"), 1806124: ("Jianyang", "Q774508"), 1923909: ("Jinggangshan", "Q1376419"), 1805639: ("Jingjiang", "Q428587"), 1788772: ("Jingxi", "Q1342058"),
    1805379: ("Jinshi", "Q1374715"), 1805336: ("Jinzhou", "Q939420"), 8394463: ("Jurong", "Q1334109"), 1529377: ("Khorgos", "Q10565907"), 1529355: ("Kuytun", "Q991171"), 1816924: ("Langzhong", "Q1200170"),
    1804442: ("Lanxi", "Q1023793"), 1804195: ("Laoling", "Q1026399"), 1804243: ("Leizhou", "Q1209167"), 1804156: ("Leping", "Q1335313"), 1804451: ("Lianyuan", "Q1344742"), 1809289: ("Lingbao", "Q1198819"),
    2037913: ("Linghai", "Q1362450"), 1803422: ("Linhai", "Q713317"), 2036069: ("Linjiang", "Q594843"), 1803325: ("Linxiang", "Q1025442"), 1803327: ("Linzhou", "Q1198639"), 1803790: ("Lipu", "Q283300"), 1802788: ("Liyang", "Q1365505"),
    1805709: ("Longchang", "Q1199688"), 1893461: ("Longgang", "Q11181489"), 1802550: ("Longkou", "Q1207037"), 11778484: ("Longnan", "Q519810"), 1802495: ("Longnan", "Q1336164"), 1802257: ("Longquan", "Q1361355"),
    1802187: ("Luanzhou", "Q1196536"), 1805399: ("Lufeng", "Q577208"), 1801967: ("Luoding", "Q1022980"), 1799946: ("Lushan", "Q1375439"), 8045774: ("Mainling", "Q955403"), 1281003: ("Mangnai", "Q1201941"),
    1280623: ("Mangshi", "Q1023762"), 2035836: ("Manzhouli", "Q890671"), 1800684: ("Mengzhou", "Q1198787"), 1800430: ("Mile", "Q1200896"), 1800531: ("Miluo", "Q1023886"), 2033111: ("Mishan", "Q203738"), 2033822: ("Mohe", "Q163094"),
    2038482: ("Muling", "Q1231461"), 1280517: ("Nagqu", "Q1012460"), 1800065: ("Nangong", "Q1014384"), 1788402: ("Nanxiong", "Q934465"), 2035601: ("Nenjiang", "Q1344863"), 2035588: ("Ning'an", "Q1321612"),
    1808535: ("Ningguo", "Q385913"), 1799352: ("Ningxiang", "Q1374884"), 2035511: ("Panshi", "Q1361953"), 1808138: ("Panzhou", "Q1200299"), 1792916: ("Pengzhou", "Q1360118"), 1801019: ("Pingguo", "Q1355261"),
    1813869: ("Pinghu", "Q706228"), 2035465: ("Pingquan", "Q1196506"), 2035411: ("Qian'an", "Q1016726"), 1800882: ("Qianshan", "Q1375307"), 1798230: ("Qianxi", "Q1200585"), 1806840: ("Qidong", "Q713340"),
    1790331: ("Qingtongxia", "Q938707"), 1797610: ("Qingzhen", "Q1339926"), 1797557: ("Qinyang", "Q1359226"), 1803365: ("Qionglai", "Q1209143"), 1797438: ("Qixia", "Q1359073"), 1797417: ("Qiyang", "Q1199641"),
    1797333: ("Qufu", "Q210287"), 11608592: ("Renhuai", "Q1355792"), 7643679: ("Ruichang", "Q1207850"), 1790568: ("Ruijin", "Q1025459"), 8541400: ("Rushan", "Q1241830"), 1803359: ("Ruzhou", "Q1207131"),
    6645575: ("Shaodong", "Q283126"), 1529239: ("Shawan", "Q1023098"), 1793684: ("Shehong", "Q970433"), 1795647: ("Shengzhou", "Q1023802"), 1795617: ("Shenmu", "Q1201124"), 1795578: ("Shenzhou", "Q1362440"),
    1811533: ("Shifang", "Q1028157"), 1795006: ("Shishi", "Q1025430"), 2034761: ("Shulan", "Q1205127"), 1794253: ("Sihui", "Q1209153"), 1788797: ("Songzi", "Q1357999"), 1793533: ("Taixing", "Q1365433"),
    1793015: ("Tianchang", "Q1022909"), 1792702: ("Tongcheng", "Q1197854"), 2034407: ("Tongjiang", "Q1022983"), 1790942: ("Tongxiang", "Q1204548"), 1281488: ("Tsona", "Q1123521"), 2034340: ("Tumen", "Q713323"),
    1791739: ("Wanyuan", "Q1355944"), 1805031: ("Weihui", "Q1344805"), 1791464: ("Wenling", "Q524250"), 1791358: ("Wu'an", "Q1375613"), 2034137: ("Wudalianchi", "Q1362976"), 1791271: ("Wugang", "Q1296644"),
    1529099: ("Wusu", "Q1023067"), 1791346: ("Wuwei", "Q1198193"), 1805083: ("Xiangcheng", "Q1359958"), 1789174: ("Xiaoyi", "Q1332210"), 1788947: ("Xingping", "Q1201091"), 1788911: ("Xingyang", "Q1360089"),
    1800433: ("Xinmi", "Q1337399"), 1788466: ("Xinzheng", "Q1024662"), 1797119: ("Xuanwei", "Q373629"), 1787873: ("Xunyang", "Q1201108"), 1796682: ("Yangzhong", "Q1371321"), 1786759: ("Yicheng", "Q1199240"),
    1802170: ("Yidu", "Q282948"), 1786634: ("Yingde", "Q1028091"), 1784580: ("Yizheng", "Q1375588"), 1786401: ("Yong'an", "Q1375570"), 10303676: ("Yongcheng", "Q1199067"), 1797543: ("Yuanjiang", "Q1374948"),
    1785979: ("Yucheng", "Q1198528"), 1785952: ("Yueqing", "Q699777"), 8401397: ("Yuhuan", "Q1371422"), 13535802: ("Yumen", "Q729562"), 1785566: ("Yuzhou", "Q1344848"), 1805688: ("Zhangping", "Q197378"),
    1785083: ("Zhangshu", "Q197394"), 1783851: ("Zhuozhou", "Q198244"), 1783688: ("Zixing", "Q206996"), 1783641: ("Zouping", "Q227061"), 2033058: ("Zunhua", "Q230146"),
}
# GeoNames number -> name, Wikidata entry, people. The people place a city in the list; settle() looks for the official figure with its year. Without people the grid counts.
OTHERS = {
    # Argentina
    3832661: ("Guaymallén", "Q512660", 321966), 3433723: ("González Catán", "Q994917", 238067), 3848354: ("Las Heras", "Q2707626", 203507), 3854964: ("Godoy Cruz", "Q1189982", 191299), 12663362: ("Virrey del Pino", "Q6163801", 156132),
    3429635: ("Rafael Castillo", "Q2471226", 147965), 3433923: ("Florencio Varela", "Q2359107", 146704), 3832712: ("Villa Krause", "Q2064953", 136617), 3433359: ("Ituzaingó", "Q615244", 129510),
    3852629: ("La Banda", "Q1494067", 128834), 3427776: ("Temperley", "Q596012", 121451), 3429617: ("Ramos Mejía", "Q2076464", 120346), 3430589: ("Monte Grande", "Q1017554", 109644), 11149844: ("Trujui", "Q2534448", 108019),
    3838760: ("Rivadavia", "Q943767", 101666), 3431366: ("Libertad", "Q2677927", 100324),
    7701326: ("Jhenaidah", "Q2167452", 140271), 7649230: ("Magura", "Q4274209", 114249), 7646420: ("Chuadanga", "Q2061316", 97532),  # Bangladesh
    11048876: ("A'ali", "Q2351767", 100553),  # Bahrain
    3457221: ("Mesquita", "Q984780", 178830),  # Brazil
    3499489: ("Los Alcarrizos", "Q2560011", 186818), 11154944: ("Villa Hermosa", "Q4012090", 89204),  # Dominican Republic
    361179: ("El Hawamdeya", "Q337458", 158278),  # Egypt
    255524: ("Peristeri", "Q652895", 133630), 261414: ("Kallithea", "Q478518", 97616),  # Greece
    # Indonesia
    1639051: ("Pangkalan Kerinci", "Q7130963", 158968), 1624219: ("Tembilahan", "Q6542770", 139591), 6722733: ("Perawang", "Q3375088", 126605), 1640706: ("Kebumen", "Q4079521", 124589), 1629708: ("Rengat", "Q3425451", 106685),
    1645099: ("Duri", "Q19725516", 0),
    # India
    1261641: ("Barabanki", "Q3780142", 146831), 1264292: ("Mainpuri", "Q2287173", 136557), 1275679: ("Bijnor", "Q796664", 115381), 1279134: ("Akbarpur", "Q416835", 111447), 1256529: ("Shikohabad", "Q2717915", 107404),
    1256671: ("Shamli", "Q2450994", 107266), 1277551: ("Ballia", "Q7180187", 104424), 1277044: ("Baraut", "Q708505", 103764), 1267588: ("Kasganj", "Q2019118", 101277), 1268293: ("Kalyani", "Q2734589", 100575),
    1261631: ("Nawada", "Q1929549", 98029), 1266436: ("Cooch Behar", "Q313640", 77935), 1279003: ("Alipurduar", "Q548210", 65232),
    1863905: ("Funabashi", "Q271417", 642907), 11790343: ("Mitaka", "Q242885", 195391), 1864031: ("Fukaya", "Q734532", 141268),  # Japan
    2040062: ("Tanchon", "Q513537", 240873), 12119059: ("Kimchaek", "Q714873", 155284), 12566864: ("Huichon", "Q698719", 136093), 1874225: ("Munchon", "Q494606", 122934), 1878389: ("Chongju", "Q213169", 102659),  # North Korea
    1832426: ("Yongin", "Q18459", 1084817), 1837364: ("Siheung", "Q42113", 514274), 1839102: ("Pocheon", "Q42155", 163388), 1846278: ("Jecheon", "Q42143", 129066), 8604736: ("Sacheon", "Q42100", 113335),  # South Korea
    1242511: ("Kaduwela", "Q6345803", 252000), 1240465: ("Kesbewa", "Q6394910", 185100),  # Sri Lanka
    10374906: ("Dcheira El Jihadia", "Q3020034", 113041),  # Morocco
    1283272: ("Kalaiya", "Q2506989", 136222), 9610386: ("Mechinagar", "Q1520560", 133073), 7953886: ("Birtamod", "Q4916985", 116192), 7954173: ("Damak", "Q1458001", 107227), 6254851: ("Kohalpur", "Q3416596", 101667),  # Nepal
    412230: ("Al Amerat", "Q4703473", 127107),  # Oman
    3691474: ("Tarapoto", "Q927933", 144839),  # Peru
    # Philippines
    1688042: ("Santa Maria", "Q54768", 322525), 1698548: ("Naic", "Q62799", 236978), 1681339: ("Trece Martires", "Q63160", 227892), 1687534: ("Santo Tomas", "Q59799", 226772), 1683340: ("Tanauan", "Q1730", 209697),
    1690206: ("San Carlos", "Q43165", 208330), 1702934: ("Malaybalay", "Q1856", 195046), 1705440: ("Lubao", "Q55705", 190355), 1699805: ("Mexico", "Q55712", 187597), 1688954: ("San Miguel", "Q54763", 179792),
    7405396: ("General Mariano Alvarez", "Q62638", 176927), 1693077: ("Polomolok", "Q173944", 176671), 1687164: ("Sariaya", "Q104078", 172018), 1706393: ("Liloan", "Q316056", 158387), 1716924: ("Consolacion", "Q315945", 153931),
    1692914: ("Porac", "Q55721", 147551), 1713601: ("Floridablanca", "Q55700", 146095), 1683319: ("Tanay", "Q106839", 145597), 1703010: ("Malasiqui", "Q41985", 144344), 1717729: ("Cauayan", "Q50178", 143539),
    1698030: ("Nasugbu", "Q59745", 141063), 1718436: ("Carcar", "Q315851", 140308), 1715507: ("Daraga", "Q493008", 138000), 1712627: ("Guagua", "Q55702", 137948), 1684016: ("Talavera", "Q55592", 137444),
    1686501: ("Silay", "Q1020696", 136802), 1704067: ("Magalang", "Q55709", 133883), 1690219: ("San Carlos", "Q1025390", 133175), 1724088: ("Bongao", "Q155195", 131887), 1712488: ("Guimba", "Q55552", 131468),
    1691487: ("Rosario", "Q59758", 131365), 1687543: ("Santo Tomas", "Q314486", 131100), 1714766: ("Dinalupihan", "Q54457", 124188), 1719329: ("Candaba", "Q55699", 124019), 1706474: ("Ligao", "Q1701", 119779),
    1712819: ("Glan", "Q174403", 117017), 1707761: ("Lamitan", "Q1714", 116652), 1706629: ("Libmanan", "Q208814", 113254), 1691483: ("Rosario", "Q63102", 112572), 1717738: ("Cauayan", "Q195287", 110899),
    1697911: ("Naujan", "Q107573", 109122), 1706188: ("Lingayen", "Q41978", 108510), 1702445: ("Malungon", "Q174468", 108429), 1708291: ("Labo", "Q356708", 108319), 1688642: ("San Rafael", "Q54765", 108256),
    1722985: ("Bulan", "Q174132", 106919), 1712520: ("Guihulngan", "Q195197", 106576), 1688321: ("Santa Cruz", "Q314965", 104793), 1686234: ("Sindangan", "Q132605", 104514), 1700712: ("Masbate", "Q191651", 104011),
    # Pakistan
    11785389: ("Wah Cantonment", "Q1251261", 400733), 1174220: ("Khanewal", "Q1253395", 281890), 1166234: ("Samundri", "Q377396", 186371), 1388328: ("Kot Abdul Malik", "Q6433723", 162030), 1176229: ("Jamshoro", "Q112817", 158239),
    1176037: ("Jatoi", "Q6164643", 155196), 11785970: ("Taxila", "Q30304289", 121952), 1168864: ("Nowshera", "Q2003745", 120275),
    2271488: ("Arraiolos", "Q2199440", 3133),  # Portugal
    3437809: ("Luque", "Q946497", 259705),  # Paraguay
    524311: ("Murino", "Q1978797", 116293),  # Russia
    378487: ("Renk", "Q775361", 0),  # South Sudan
    166277: ("Sayyidah Zaynab", "Q4120581", 136427), 172988: ("Armanaz", "Q168807", 10296), 174144: ("Ihsim", "Q12181932", 5870), 173389: ("Al-Qadmus", "Q305241", 5551),  # Syria
    7510995: ("Si Wilai", "Q7506474", 11139), 1884764: ("Phon Charoen", "Q7187159", 10374),  # Thailand
    11903877: ("Sidi Hassine", "Q3129751", 173331),  # Tunisia
    748636: ("Darıca", "Q986398", 201468), 744687: ("Kapaklı", "Q5247279", 142662),  # Turkey
    4180531: ("Augusta", "Q181962", 202081), 5373492: ("Jurupa Valley", "Q3736036", 105053), 5287262: ("Buckeye", "Q986528", 91502),  # United States
    7602710: ("Ciudad de la Costa", "Q869403", 112449),  # Uruguay
    # Venezuela
    3628374: ("San Francisco", "Q2677085", 446757), 3481456: ("Tocuyito", "Q913356", 186755), 3634116: ("Los Guayos", "Q1817441", 173878), 3753107: ("Santa Rita", "Q1027004", 169158), 3631614: ("Naguanagua", "Q927527", 161658),
    3627296: ("Santa Lucía", "Q3472806", 133543), 3628462: ("San Diego", "Q1018781", 93257), 3806799: ("San Sebastián", "Q3068588", 21046), 3644022: ("El Callao", "Q3049763", 17543), 3647382: ("Camatagua", "Q2934642", 14819),
    3639880: ("Guayabal", "Q3118821", 12748), 3627384: ("Santa Elena de Arenales", "Q3472626", 12197), 3627609: ("Santa Ana", "Q3472559", 9252), 3646537: ("Caripe", "Q2938834", 9116), 3648580: ("Barbacoas", "Q2883879", 8156),
    1580541: ("Hội An", "Q36160", 121716),  # Vietnam
}
MORE = {number: (*city, 0) for number, city in CHINA.items()} | OTHERS
