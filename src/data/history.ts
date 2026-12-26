// Who owned and who held every piece of the world on any day from 1914 to today, as a list of changes to today's map.
// Countries keep one code through time: RUS is the Russian Empire, the Soviet Union and Russia; AUT is Austria-Hungary, then Austria;
// TUR the Ottoman Empire, SRB Yugoslavia, CZE Czechoslovakia, IND the British Raj. The extra codes are in nations.ts.
// shortcut: front lines are drawn for a few days of each war year; a day in between shows the nearest of them. Draw more when a start needs its exact line.
import { M, N, cellPart, cityCell, homeOf, latDeg, lonDeg } from '../engine/geo.ts';

export const day = (s: string) => { const [y, m = 1, d = 1] = s.split('.').map(Number); return y * 10000 + m * 100 + d; }; // "1939.9.1" to 19390901

// ---------- owner of each of today's countries: "CODE A<date B<date" means A until the first date, B until the second, then CODE itself
const TABLE = `
ALB ALB<1939.4.7 ITA<1943.9.8 DEU<1944.11.29
AUT AUT<1938.3.12 DEU<1945.5.8
BIH AUT<1918.12.1 SRB<1941.4.10 HRV<1945.5.8 SRB<1992.3.3
BLR RUS<1991.8.25
CYP GBR<1960.8.16
CYN GBR<1960.8.16 CYP<1974.8.16
CZE AUT<1918.10.28 CZE<1939.3.15 DEU<1945.5.9
EST RUS<1918.2.24 EST<1940.8.6 RUS<1991.9.6
FIN RUS<1917.12.6
HRV AUT<1918.12.1 SRB<1941.4.10 HRV<1945.5.8 SRB<1991.6.25
HUN AUT<1918.11.16
IRL GBR<1922.12.6
ISL DNK<1944.6.17
LTU RUS<1918.2.16 LTU<1940.8.3 RUS<1991.9.6
LVA RUS<1918.11.18 LVA<1940.8.5 RUS<1991.9.6
MDA RUS<1918.4.9 ROU<1940.6.28 RUS<1941.7.26 ROU<1944.8.24 RUS<1991.8.27
MKD SRB<1991.9.8
MLT GBR<1964.9.21
MNE MNE<1918.11.26 SRB<2006.6.3
POL DEU<1918.11.11
SVK AUT<1918.10.28 CZE<1939.3.14 SVK<1945.5.8 CZE<1993.1.1
SVN AUT<1918.12.1 SRB<1991.6.25
UKR RUS<1991.8.24
VAT ITA<1929.2.11
XKX SRB<2008.2.17
ARM RUS<1918.5.28 ARM<1920.12.2 RUS<1991.9.21
AZE RUS<1918.5.28 AZE<1920.4.28 RUS<1991.10.18
GEO RUS<1918.5.26 GEO<1921.2.25 RUS<1991.4.9
KAZ RUS<1991.12.16
KGZ RUS<1991.8.31
TJK RUS<1991.9.9
TKM RUS<1991.10.27
UZB RUS<1991.9.1
ARE GBR<1971.12.2
BHR GBR<1971.8.15
IRQ TUR<1918.10.30 GBR<1932.10.3
ISR TUR<1918.10.30 GBR<1948.5.14
JOR TUR<1918.10.30 GBR<1946.5.25
KWT GBR<1961.6.19
LBN TUR<1918.10.30 FRA<1943.11.22
PSE TUR<1918.10.30 GBR<1948.5.14 JOR<1967.6.10
QAT GBR<1971.9.3
SYR TUR<1918.10.30 FRA<1946.4.17 SYR<1958.2.1 EGY<1961.9.28
BGD IND<1947.8.15 PAK<1971.12.16
BRN GBR<1984.1.1
IDN NLD<1949.12.27
KHM FRA<1953.11.9
KOR JPN<1945.9.2 USA<1948.8.15
PRK JPN<1945.9.2 RUS<1948.9.9
LAO FRA<1953.10.22
LKA GBR<1948.2.4
MDV GBR<1965.7.26
MMR IND<1937.4.1 GBR<1948.1.4
MYS GBR<1957.8.31
PAK IND<1947.8.14
PHL USA<1946.7.4
SGP GBR<1963.9.16 MYS<1965.8.9
TLS PRT<1975.12.7 IDN<1999.10.25
TWN JPN<1945.9.2 CHN<1949.12.7
VNM FRA<1954.7.21
AGO PRT<1975.11.11
BDI DEU<1916.6.27 BEL<1962.7.1
BEN FRA<1960.8.1
BFA FRA<1960.8.5
BWA GBR<1966.9.30
CAF FRA<1960.8.13
CIV FRA<1960.8.7
CMR DEU<1916.2.20 FRA<1960.1.1
COD BEL<1960.6.30
COG FRA<1960.8.15
COM FRA<1975.7.6
CPV PRT<1975.7.5
DJI FRA<1977.6.27
DZA FRA<1962.7.5
EGY GBR<1922.2.28
ERI ITA<1941.4.8 GBR<1952.9.15 ETH<1993.5.24
ESH ESP<1976.2.26
ETH ETH<1936.5.9 ITA<1941.5.5
GAB FRA<1960.8.17
GHA GBR<1957.3.6
GIN FRA<1958.10.2
GMB GBR<1965.2.18
GNB PRT<1974.9.10
GNQ ESP<1968.10.12
KEN GBR<1963.12.12
LBY ITA<1943.2.4 GBR<1951.12.24
LSO GBR<1966.10.4
MAR FRA<1956.3.2
MDG FRA<1960.6.26
MLI FRA<1960.6.20
MOZ PRT<1975.6.25
MRT FRA<1960.11.28
MUS GBR<1968.3.12
MWI GBR<1964.7.6
NAM DEU<1915.7.9 ZAF<1990.3.21
NER FRA<1960.8.3
NGA GBR<1960.10.1
RWA DEU<1916.5.19 BEL<1962.7.1
SDN GBR<1956.1.1
SEN FRA<1960.6.20
SLE GBR<1961.4.27
SOL GBR<1940.8.19 ITA<1941.3.16 GBR<1960.7.1 SOM<1991.5.18
SOM ITA<1941.3.1 GBR<1950.4.1 ITA<1960.7.1
SSD GBR<1956.1.1 SDN<2011.7.9
STP PRT<1975.7.12
SWZ GBR<1968.9.6
SYC GBR<1976.6.29
TCD FRA<1960.8.11
TGO DEU<1914.8.26 FRA<1960.4.27
TUN FRA<1956.3.20
TZA DEU<1917.11.25 GBR<1961.12.9
UGA GBR<1962.10.9
ZMB GBR<1964.10.24
ZWE GBR<1965.11.11
ATG GBR<1981.11.1
BHS GBR<1973.7.10
BLZ GBR<1981.9.21
BRB GBR<1966.11.30
DMA GBR<1978.11.3
GRD GBR<1974.2.7
GUY GBR<1966.5.26
JAM GBR<1962.8.6
KNA GBR<1983.9.19
LCA GBR<1979.2.22
SUR NLD<1975.11.25
TTO GBR<1962.8.31
VCT GBR<1979.10.27
FJI GBR<1970.10.10
FSM DEU<1914.10.7 JPN<1944.7.1 USA<1986.11.3
KIR GBR<1979.7.12
MHL DEU<1914.9.29 JPN<1944.2.23 USA<1986.10.21
NRU DEU<1914.11.6 AUS<1968.1.31
PLW DEU<1914.10.8 JPN<1944.11.27 USA<1994.10.1
PNG AUS<1975.9.16
SLB GBR<1978.7.7
TON GBR<1970.6.4
TUV GBR<1978.10.1
VUT GBR<1980.7.30
WSM DEU<1914.8.29 NZL<1962.1.1`;

// ---------- exceptions, painted over the table in this order: from-to | area | owner, or owner/holder ("." keeps the owner)
// areas: CODE, CODE:Province|Province, ~cut from tools/cuts.mjs, @shape from below, #City, =TAG owned by TAG so far; & and, + or, ! not
const EAST_GERMANY = 'DEU:Saxony|Brandenburg|Mecklenburg-Western Pomerania|Saxony-Anhalt|Thuringia', TRANSYLVANIA = 'ROU:Satu Mare|Arad|Bihor|Timiș|Caraș-Severin|Maramureș|Cluj|Bistrița-Năsăud|Sălaj|Hunedoara|Covasna|Brașov|Sibiu|Mureș|Harghita|Alba|Suceava';
const HEJAZ = "SAU:Makkah|Al Madinah|Tabuk|Al-Baha", SOUTH_YEMEN = "YEM:Hadhramaut|Al Mahrah|Lahij|Abyan|Shabwah|Ad Dali'", MANCHURIA = 'CHN:Heilongjiang|Jilin|Liaoning&!~kwantung+~cn-manchu', LEFT_BANK = 'MDA:Stîngă Nistrului|Camenca|Grigoriopol', KRESY = 'UKR:Lviv|Ternopil|Ivano-Frankivsk|Volyn|Rivne';
const RULES = `
-1918.11.11 | ~pl-at14 | AUT
-1918.11.11 | ~pl-ru14 | RUS
-1945.5.8 | ~pl-de37 | DEU
-1920.11.15 | ~danzig | DEU
1920.11.15-1939.9.1 | ~danzig | DZG
1939.9.1-1945.3.30 | ~danzig | DEU
-1945.4.9 | RUS:Kaliningrad | DEU
-1918.11.11 | FRA:Bas-Rhin|Haut-Rhin|Moselle | DEU
-1920.1.10 | ~be-eupen | DEU
-1920.6.15 | ~dk-slesvig | DEU
-1920.1.10 | ~memel | DEU
1920.1.10-1923.1.15 | ~memel | FRA
1939.3.23-1945.1.28 | ~memel | DEU
1920.1.10-1935.3.1 | DEU:Saarland | FRA
1947.2.15-1957.1.1 | DEU:Saarland | FRA
-1918.11.3 | ITA:Trentino-South Tyrol|Trentino+~it-littoral+MNE:Herceg Novi|Kotor | AUT
-1918.12.1 | ${TRANSYLVANIA}+SRB:North Bačka|West Bačka|North Banat|Srem|South Bačka|Central Banat|South Banat | AUT
-1918.11.11 | UKR:Lviv|Ternopil|Ivano-Frankivsk|Zakarpattia|Chernivtsi&!~ua-krem&!~ua-khotyn | AUT
1918.11.11-1939.9.17 | ${KRESY} | POL
1919.8.9-1939.9.17 | ~by-west | POL
1920.10.9-1939.10.28 | ~lt-vilnius | POL
1918.11.11-1939.3.15 | UKR:Zakarpattia | CZE
1939.3.15-1944.10.27 | UKR:Zakarpattia | HUN
1944.10.27-1945.6.29 | UKR:Zakarpattia | CZE
1918.11.28-1940.6.28 | UKR:Chernivtsi+~ua-budjak | ROU
1941.7.26-1944.4.1 | UKR:Chernivtsi+~ua-budjak | ROU
1918.4.9-1941.7.26 | ${LEFT_BANK} | RUS
1938.10.10-1945.5.9 | CZE&!~cz-rump | DEU
1938.11.2-1945.1.20 | ~sk-south | HUN
1940.8.30-1944.10.25 | ~ro-north | HUN
1918.11.4-1945.5.2 | HRV:Istria+~hr-it+SVN:Bovec|Tolmin|Nova Gorica|Sežana|Koper|Ilirska Bistrica|Postojna|Ajdovščina|Idrija | ITA
1941.4.11-1944.10.20 | SRB:North Bačka|West Bačka|South Bačka | HUN
1941.4.10-1944.10.20 | SRB:Srem | HRV
1941.5.18-1943.9.8 | HRV:Split-Dalmatia|Šibenik-Knin|Zadar | ITA
-1919.11.27 | ~gr-thrace+MKD:Strumica | BGR
-1947.3.31 | ~dodecanese | ITA
-1940.9.7 | BGR:Dobrich|Silistra | ROU
1917.12.6-1940.3.13 | ~fi-karelia | FIN
1941.8.31-1944.6.20 | ~fi-karelia | FIN
1920.10.14-1944.9.19 | ~petsamo | FIN
-1918.4.25 | TUR:Kars|Ardahan|Iğdır|Artvin | RUS
1919.4.19-1920.10.30 | TUR:Kars|Ardahan|Iğdır | ARM
1918.10.30-1939.6.23 | TUR:Hatay | FRA
-1916.6.10 | ${HEJAZ} | TUR
1916.6.10-1925.12.19 | ${HEJAZ} | HJZ
-1918.10.30 | SAU:'Asir|Jazan | TUR
-1921.11.2 | SAU:Ha'il|Northern Borders|Al-Jowf | JSH
-1918.10.30 | YEM | TUR
-1967.11.30 | ${SOUTH_YEMEN} | GBR
1967.11.30-1990.5.22 | ${SOUTH_YEMEN} | YMD
1948.5.14-1967.6.10 | PSE:Gaza | EGY
1967.6.10-1994.5.4 | PSE | PSE/ISR
1967.6.10-1982.4.25 | EGY:North Sinai|South Sinai | EGY/ISR
1990.8.2-1991.2.28 | KWT | KWT/IRQ
-1925.6.29 | SOM:Lower Juba|Middle Juba|Gedo | GBR
-1914.8.26 | GHA:Volta | DEU
1916.2.20-1961.10.1 | CMR:Northwest|Southwest | GBR
1943.2.4-1951.12.24 | LBY:Murzuq|Ghat|Sabha|Wadi al Hayaa|Ash Shati | FRA
-1956.4.7 | ~ma-rif | ESP
-1958.4.10 | ~ma-juby | ESP
-1976.2.26 | ~ma-sahara | ESP
-1935.6.14 | PRY:Boquerón | BOL
-1929.8.28 | PER:Tacna | CHL
-1949.3.31 | CAN:Newfoundland and Labrador | GBR
-1914.9.17 | PNG&!PNG:Western|Gulf|Central|Milne Bay|Oro|Southern Highlands | DEU
-1945.8.25 | ~karafuto | JPN
1921.8.14-1944.10.11 | RUS:Tuva Republic | TVA
-1951.5.23 | CHN:Tibet | TIB
1935.10.19-1937.9.22 | CHN&@yanan | CHC
1937.10.28-1945.8.15 | CHN&@mengjiang | MEN
1932.3.1-1945.8.22 | ${MANCHURIA} | MAN
1945.8.22-1946.5.3 | ${MANCHURIA} | CHN/RUS
1945.9.2-1947.7.1 | CHN&@cc46 | CHC
1946.5.3-1947.7.1 | CHN&@cc46north | CHC
1947.7.1-1948.11.2 | CHN&@cc48 | CHC
1948.11.2-1949.10.1 | CHN&@cc49 | CHC
-1945.8.22 | ~kwantung | JPN
1945.8.22-1955.5.25 | ~kwantung | CHN/RUS
-1997.7.1 | ~hongkong | GBR
1945.6.22-1972.5.15 | JPN:Okinawa Prefecture | USA
1954.7.21-1975.4.30 | VNM&@south17 | RVN
1941.5.9-1946.11.17 | KHM:Battambang|Banteay Meanchey|Siem Reap|Oddar Meanchey|Pailin | THA
1943.10.18-1945.9.2 | MYS:Kedah|Kelantan|Terengganu | THA
-1963.5.1 | IDN:Papua|West Papua | NLD
-1963.9.16 | MYS:Sabah|Sarawak | GBR
-1961.12.19 | IND:Goa | PRT
1949.10.7-1990.10.3 | ${EAST_GERMANY} | DDR
1994.5.12-2020.11.10 | AZE:Kalbajar|Qubadli|Zangilan|Jabrayil|Khojali|Khojavend|Agdam | AZE/ARM
2020.11.10-2023.9.20 | AZE:Khojali|Khojavend | AZE/ARM
2014.3.18- | UKR:Autonomous Republic of Crimea | UKR/RUS
2014.9.5-2022.3.25 | UKR&@donbas | UKR/RUS
2022.3.25- | $front | UKR/RUS
2022.3.25-2022.9.10 | UKR&@izium | UKR/RUS
2022.3.25-2022.11.11 | UKR&@kherson | UKR/RUS
1950.8.4-1950.9.15 | KOR&!@pusan | KOR/PRK
1950.10.19-1950.12.5 | PRK&!@yalu | PRK/KOR

1914.8.28-1918.11.11 | =FRA&@west+=BEL&@west+LUX | ./DEU
1914.12.6-1915.8.5 | =RUS&@east15 | ./DEU
1914.9.11-1915.6.22 | =AUT&@galicia15 | ./RUS
1915.8.5-1918.11.11 | =RUS&@east16 | ./DEU
1915.8.5-1918.11.3 | =RUS&@lublin | ./AUT
1915.6.22-1916.6.4 | =AUT&@tarnopol16 | ./RUS
1916.6.4-1917.8.3 | =AUT&@tarnopol17 | ./RUS
1918.3.3-1918.11.11 | UKR&=RUS+BLR&=RUS+LVA+EST | ./DEU
1917.9.3-1918.11.11 | LVA&@riga+EST:Saare|Hiiu | ./DEU
1915.11.25-1918.11.1 | =SRB | ./AUT
1915.11.25-1918.10.1 | =SRB&SRB:Pčinja|Bor|Zaječar|Pirot|Jablanica|Toplica|Nišava|Pomoravski|Rasina+=SRB&MKD | ./BGR
1916.1.25-1918.11.1 | =MNE | ./AUT
1916.12.6-1918.11.10 | =ROU&!ROU:Botoșani|Iași|Vaslui|Galați|Neamț|Bacău | ./DEU
1916.12.6-1918.11.10 | BGR:Dobrich|Silistra+ROU:Constanța|Tulcea | ./BGR
1917.11.12-1918.10.30 | ITA:Udine|Pordenone|Belluno|Treviso&=ITA | ./AUT
1915.5.20-1918.3.3 | TUR:Van|Ağrı | ./RUS
1916.7.25-1918.3.3 | TUR:Erzurum|Trabzon|Rize|Muş|Bitlis|Bayburt|Gümüşhane|Erzincan | ./RUS
1914.11.23-1918.10.30 | IRQ:Basra|Maysan|Dhi Qar | ./GBR
1917.3.11-1918.10.30 | IRQ&!IRQ:Nineveh|Kirkuk|Erbil|Duhok|Sulaymaniyah|Al Anbar | ./GBR
1917.12.9-1918.10.30 | PSE+ISR&!ISR:Northern | ./GBR
1916.9.4-1917.11.25 | TZA&!@lindi | ./GBR
1919.5.15-1922.9.9 | TUR:İzmir|Aydın|Manisa | ./GRC
1920.7.8-1922.9.9 | TUR:Balıkesir|Uşak|Bursa|Bilecik|Denizli | ./GRC
1921.7.24-1922.9.9 | TUR:Kütahya|Eskişehir|Afyonkarahisar | ./GRC
1920.7.25-1922.10.11 | TUR:Kırklareli|Edirne|Tekirdağ | ./GRC
1919.11.1-1921.10.20 | TUR:Adana|Osmaniye|Mersin|Gaziantep|Kahramanmaraş|Şanlıurfa | ./FRA

1936.7.18-1939.4.1 | =ESP&!ESP | SPN
1936.7.18-1937.6.19 | ESP&@spain37 | SPN
1937.6.19-1938.4.15 | ESP&@spain38 | SPN
1938.4.15-1939.4.1 | ESP&@spain39 | SPN
1937.12.13-1938.10.27 | =CHN&@china38 | ./JPN
1938.10.27-1945.9.2 | =CHN&@china40+CHN:Hainan | ./JPN
1944.11.10-1945.9.2 | =CHN&@china45 | ./JPN
1941.12.25-1945.9.2 | ~hongkong | ./JPN
1941.7.28-1945.9.2 | =FRA&VNM+=FRA&LAO+=FRA&KHM | ./JPN
1941.12.24-1945.9.2 | MYS:Kedah|Kelantan|Terengganu|Perak|Pahang&=GBR+PHL&@luzon | ./JPN
1942.5.20-1945.9.2 | =USA&PHL+=NLD&IDN+TLS+=GBR&MYS+SGP+BRN+=GBR&MMR+NRU | ./JPN
1942.5.20-1943.11.23 | SLB+KIR | ./JPN
1942.5.20-1945.9.2 | PNG:Sandaun|East Sepik|Madang|West New Britain|East New Britain|New Ireland|of Bougainville | ./JPN
1942.5.20-1943.9.16 | PNG:Morobe|Manus | ./JPN
1944.12.15-1945.9.2 | PHL&@leyte | ./USA
1944.12.15-1945.9.2 | MMR&@burma45 | ./GBR
1939.9.28-1941.6.27 | ~pl-by39 | RUS
1939.9.28-1945.1.17 | =POL | ./DEU
1944.7.22-1945.1.17 | =POL&@soviet45 | ./POL
1940.4.9-1945.5.5 | DNK:Southern Denmark|Central Denmark|Zealand | ./DEU
1940.6.10-1945.5.8 | NOR | ./DEU
1940.5.15-1944.9.17 | NLD&@europe | ./DEU
1944.9.17-1945.5.5 | NLD&@holland45 | ./DEU
1940.5.18-1944.9.10 | BEL+LUX | ./DEU
1944.12.20-1945.1.25 | BEL&@bulge+LUX&@bulge | ./DEU
1940.5.25-1940.6.17 | =FRA&@somme | ./DEU
1940.6.17-1944.8.25 | =FRA&@occupied | ./DEU
1942.11.11-1944.8.25 | =FRA&@europe | ./DEU
1944.11.23-1945.2.9 | FRA&@colmar | ./DEU
1940.12.10-1941.4.20 | ALB:Gjirokastër|Korçë | ./GRC
1941.4.17-1944.10.20 | =SRB | ./DEU
1944.10.20-1945.5.8 | =SRB&SVN | ./DEU
1941.4.17-1943.9.8 | MNE+XKX | ./ITA
1941.4.17-1944.10.20 | MKD+SRB:Pčinja|Pirot | ./BGR
1941.4.30-1944.10.12 | GRC&=GRC | ./DEU
1941.4.30-1943.9.8 | GRC:Epirus|Thessalia|Peloponnese|West Greece|Central Greece|Ionian Islands | ./ITA
1941.4.30-1944.10.12 | GRC:East Macedonia and Thrace | ./BGR
1943.9.8-1945.5.8 | ~dodecanese | ./DEU
1941.7.10-1941.8.20 | =RUS&@east41a | ./DEU
1941.8.20-1941.10.1 | =RUS&@east41b | ./DEU
1941.10.1-1941.12.5 | =RUS&@east41c | ./DEU
1941.12.5-1942.2.10 | =RUS&@front42 | ./DEU
1942.2.10-1942.11.19 | =RUS&@north42 | ./DEU
1942.2.10-1942.7.5 | =RUS&@south42a | ./DEU
1942.7.5-1942.8.10 | =RUS&@south42b | ./DEU
1942.8.10-1942.11.19 | =RUS&@south42c&!#Volgograd | ./DEU
1942.11.19-1943.2.2 | =RUS&@front43+#Volgograd | ./DEU
1943.2.2-1943.8.5 | =RUS&@east43a | ./DEU
1943.8.5-1943.9.15 | =RUS&@east43b | ./DEU
1943.9.15-1943.11.6 | =RUS&@east43c | ./DEU
1943.11.6-1944.4.10 | =RUS&@front44+UKR:Autonomous Republic of Crimea | ./DEU
1944.4.10-1944.7.10 | =RUS&@east44a | ./DEU
1944.4.10-1944.8.24 | MDA&@moldova44+ROU:Botoșani|Suceava | ./RUS
1944.7.10-1944.10.13 | =RUS&@baltic44 | ./DEU
1945.2.3-1945.5.8 | =DEU&@oder45 | ./RUS
1945.3.10-1945.4.8 | =DEU&@rhine45 | ./USA
1945.4.8-1945.5.8 | =DEU&@elbe45 | ./USA
1941.10.16-1944.3.20 | ~ua-transnistria | ./ROU
1941.9.10-1944.6.20 | =RUS&@karelia42 | ./FIN
1941.9.10-1944.10.7 | =RUS&@lapland42 | ./DEU
1944.10.13-1945.5.8 | LVA&@courland | ./DEU
1944.12.26-1945.4.4 | =HUN&@soviet45+=SVK&@soviet45 | ./RUS
1943.9.8-1944.6.4 | ITA&@italy44 | ./DEU
1944.6.4-1945.4.25 | ITA&@italy45 | ./DEU
1941.12.24-1942.1.28 | LBY:Butnan|Al Qubbah|Jabal al Akhdar|Marj|Benghazi|Ajdabiya|Kufra | ./GBR
1941.2.7-1941.4.11 | LBY:Butnan|Al Qubbah|Jabal al Akhdar|Marj|Benghazi|Ajdabiya|Kufra | ./GBR
1942.11.13-1943.2.4 | LBY:Butnan|Al Qubbah|Jabal al Akhdar|Marj|Benghazi|Ajdabiya|Kufra | ./GBR
1942.12.25-1943.2.4 | LBY:Sirte|Jufra | ./GBR
1942.12.1-1943.5.13 | TUN&@tunisia43 | ./DEU

1945.5.8-1949.5.23 | DEU:Bavaria|Hesse|Baden-Württemberg | DEU/USA
1945.5.8-1949.5.23 | DEU:North Rhine-Westphalia|Lower Saxony|Schleswig-Holstein | DEU/GBR
1945.5.8-1949.5.23 | DEU:Rhineland-Palatinate+DEU:Saarland&=DEU+DEU:Baden-Württemberg&@freiburg | DEU/FRA
1945.5.8-1949.10.7 | ${EAST_GERMANY} | DEU/RUS
1945.5.8-1955.7.27 | AUT:Lower Austria|Burgenland | AUT/RUS
1945.5.8-1955.7.27 | AUT:Upper Austria|Salzburg | AUT/USA
1945.5.8-1955.7.27 | AUT:Styria|Carinthia | AUT/GBR
1945.5.8-1955.7.27 | AUT:Tyrol|Vorarlberg | AUT/FRA
1945.9.2-1952.4.28 | JPN&=JPN | JPN/USA`;

// ---------- shapes for front lines and occupied ground, "longitude latitude"; a cell belongs to a shape when its middle is inside
const SHAPES: Record<string, string> = {
  europe: '-12 35.9, -5.6 35.95, -2 36.3, 1 38.2, 11.2 37.8, 12 36.5, 15 35.5, 24 34.6, 34 34.9, 45 44, 45 72, -12 72',
  west: '2.73 51.16, 2.9 50.85, 2.95 50.68, 2.82 50.4, 2.8 50.15, 2.75 49.95, 2.72 49.7, 2.95 49.55, 3.35 49.43, 3.75 49.42, 4.1 49.32, 4.8 49.22, 5.2 49.28, 5.5 49.25, 5.65 49.05, 5.52 48.88, 5.95 48.9, 6.4 48.78, 6.75 48.62, 7 48.38, 7.15 48.1, 7 47.85, 7.1 47.5, 9 47.4, 9 52, 2.7 52',
  east15: '20.3 53.15, 19.75 52.55, 20.05 52.25, 20.25 51.75, 20.45 51.3, 20.55 50.8, 20.55 50.35, 20.8 50.2, 17 50, 17 53.5',
  galicia15: '20.9 50.35, 20.92 49.95, 21.1 49.55, 21.7 49.42, 22.4 49.22, 23 49, 23.6 48.65, 24.4 48.35, 24.9 48, 25.2 47.75, 26.3 47.9, 27 48.5, 26.5 50.5, 24 50.7',
  east16: '23.6 57.1, 23.6 56.98, 23.95 56.8, 24.45 56.62, 25.3 56.5, 25.95 56.15, 26.5 55.9, 26.45 55.4, 26.75 54.95, 26.45 54.45, 26.15 53.9, 26 53.4, 26.1 52.85, 26.25 52.15, 25.95 51.6, 25.85 51.05, 25.75 50.55, 25.55 50.1, 25.35 49.6, 25.5 49.1, 26 48.6, 26.25 48.2, 20 48, 17 50, 17 56, 20 58',
  lublin: '19.2 50.2, 19.4 51.2, 20.6 51.6, 21.9 51.6, 22.6 51.9, 23.6 51.5, 24.3 51.5, 25.95 51.4, 25.75 50.55, 25.55 50.1, 22 49.8',
  tarnopol16: '25.4 49.9, 25.4 49.2, 25.7 48.7, 26.5 48.5, 26.5 49.9', tarnopol17: '25.1 50.2, 24.9 49.6, 24.6 49.1, 24.3 48.7, 24.9 47.7, 26.4 47.9, 26.5 50.3',
  riga: '23.5 57.6, 24.8 57.3, 25.2 56.9, 24.4 56.5, 23.5 56.7', lindi: '30 -8.2, 41 -8.2, 41 -12, 30 -12',
  spain37: '-9.6 44, -7.2 43.8, -6.9 43, -4.5 42.9, -3 42.9, -2.2 43.4, -1.5 43.5, .2 42.8, -.3 42.4, -.6 41.6, -.9 41, -1.2 40.3, -2.6 41, -3.4 41, -3.8 40.4, -4.3 39.8, -5.3 39.6, -5.5 38.8, -4.8 38.1, -4 37.7, -3.5 37.2, -3.4 36.9, -4.3 37, -5.2 36.4, -5.3 35.9, -7.5 36.9, -9.6 40; -19 30, -13 30, -13 26, -19 26; 2 40.1, 3.6 40.1, 3.6 39.2, 2 39.2',
  spain38: '-9.6 44, -1.5 43.6, .4 42.9, -.2 42.3, -.4 41.6, -.8 41.1, -1.2 40.3, -2.6 41, -3.4 41, -3.8 40.4, -4.3 39.8, -5.3 39.6, -5.5 38.8, -4.8 38.1, -4 37.7, -3.5 37.2, -3.2 36.7, -5.2 35.9, -7.5 36.9, -9.6 40; -19 30, -13 30, -13 26, -19 26; 2 40.1, 3.6 40.1, 3.6 39.2, 2 39.2',
  spain39: '-9.6 44, -1.5 43.6, .8 42.9, 1.1 42, .9 41.4, .75 40.9, .9 40.6, 0 39.9, -.9 40, -1.8 40.6, -2.6 41, -3.4 41, -3.8 40.4, -4.3 39.8, -5 39.3, -5 38.6, -4.6 38.1, -4 37.7, -3.5 37.2, -3.2 36.7, -5.2 35.9, -7.5 36.9, -9.6 40; -19 30, -13 30, -13 26, -19 26; 2 40.1, 3.6 40.1, 3.6 39.2, 2 39.2',
  yanan: '107.6 37.4, 107.9 36, 109 35.6, 110.2 36, 110.4 37.6, 109.5 38', mengjiang: '106.9 41.8, 106.9 40.2, 109.5 40.2, 111.2 39.8, 112.2 39.4, 113.9 39.6, 115.2 40.2, 116.4 41, 116.7 42.2, 120 44, 120 47, 116 48, 111 45.5, 107 42.5',
  china38: '112.2 40.6, 112.5 37.7, 113.8 36.2, 115.5 36.2, 116.5 36.9, 119.5 37.5, 120 40.2, 117 41.5; 118.3 32.4, 118.5 31, 120 30, 121.3 30.2, 122.3 31.2, 121.5 32.1, 119.5 32.4',
  china40: '110.9 40.9, 111 39, 111.2 37.5, 111 35.2, 113.6 34.95, 114.4 34.8, 115.2 33.6, 114.2 32.2, 113 31.6, 111.3 30.7, 112.3 29.9, 113.2 29.3, 114.8 29.5, 115.9 28.6, 117 29.7, 118.5 30.5, 119.8 30, 120.5 29.9, 122.4 29.8, 122.6 32, 121 35, 123 37.5, 119.9 40.1, 117 40.8; 112.6 22.4, 113 23.4, 114.4 23.3, 114.4 22.2',
  china45: '112.5 34.9, 112.7 32.6, 113.5 31.6, 112.5 29, 111.3 27, 109.3 25, 107.7 22.6, 107 22, 108.5 21.8, 110 23.8, 112.5 25, 113.3 23.5, 113.5 26, 113.8 29, 114.5 31.5, 114.6 34.8',
  cc46: '107.6 37.6, 108 35.9, 110.3 35.8, 111.2 37, 112.2 36, 114.2 35.8, 115.8 36, 117.6 35.6, 119 35.4, 119.3 37, 117.8 38.3, 116.2 38.3, 114.8 38.8, 114.6 40.3, 115.5 41.5, 113 41, 112.3 39.2, 110.8 38.2', cc46north: '122 48, 125.5 45.6, 126.7 45, 130 44.2, 131.5 44.8, 135.5 48.5, 127 54, 119 54, 117 49.5',
  cc48: '107.6 37.8, 107.6 35.8, 110.3 35.5, 111 34.9, 113.2 35, 114.5 34.2, 113.5 32, 115.5 31, 116.8 32.5, 115.5 34.6, 117.4 34.9, 119.2 35, 122.9 37.2, 120.8 38.2, 117.5 38.4, 115.8 38.6, 114.5 39, 114 41, 112.3 40.5, 111 39, 110 38.5; 116 50, 119 43, 120.5 41.6, 122 41.9, 124 43, 124.8 43.4, 125.3 42, 124.8 40.4, 128 41, 136 45, 136 49, 127 54, 119 54',
  cc49: '107.5 38, 108 35.5, 110.3 34.7, 111.5 33.2, 112.5 32.2, 114.5 32, 116.5 31.6, 118.3 32.5, 119.5 32.5, 121.9 32.2, 123 37, 121.6 38.6, 124 39.6, 136 44, 136 49, 127 54, 119 54, 116 50, 114 43, 112.3 40.5, 111 39', south17: '100 17.02, 115 17.02, 115 5, 100 5',
  luzon: '119 14, 122.6 14, 122.6 19.5, 119 19.5', leyte: '119.8 13.55, 121.6 13.55, 121.7 12.1, 119.8 12.1; 123.9 12.7, 126 12.7, 126 9.9, 124.2 9.9', burma45: '92 22, 92 19.8, 94 21.5, 95.2 23.2, 96.6 23.8, 98.2 24, 99.5 25, 99 29, 95 28',
  occupied: '-5.5 49.5, 1 51.5, 8.5 49.5, 8 47.4, 6.5 46.9, 5.9 46.6, 5.5 47, 4.9 46.8, 4 46.62, 3.3 46.6, 2.9 46.8, 2.1 47.2, 1 47.15, .75 46.6, .45 46, .35 45.5, .1 44.9, -.25 44.5, -.5 43.95, -.75 43.5, -1.1 43, -2.5 43.2',
  holland45: '3 51.9, 4.6 51.72, 5.3 51.8, 5.9 51.85, 6.05 51.6, 6.2 51.3, 8 51.3, 8 54, 3 54', bulge: '5.2 50.15, 5.7 50.4, 6.5 50.35, 6.5 49.88, 5.8 49.95', colmar: '7.1 47.9, 7.2 48.25, 7.7 48.4, 7.8 47.7',
  front42: '29 60, 30.25 59.82, 30.7 59.8, 31.05 59.97, 31.3 59.88, 31.65 59.45, 31.45 58.6, 31.3 58.05, 31.75 57.55, 32.6 57.15, 33.6 56.65, 34.6 56.2, 35.6 55.75, 35.9 55.2, 35.8 54.6, 35.9 54, 36.7 53.3, 37.1 52.6, 37.3 51.9, 37 51.1, 36.9 50.5, 37.05 49.6, 37.6 48.95, 38.2 48.5, 38.6 47.9, 38.8 47.15, 38 46.8, 35.3 46.2, 35.3 44.8, 33.3 44.2, 20 44.5, 19 55, 21 60.2',
  front43: '29 60, 30.25 59.82, 30.7 59.8, 31.05 59.97, 31.3 59.88, 31.65 59.45, 31.45 58.6, 31.3 58.05, 32.3 57.75, 32.9 57.55, 32.3 57.3, 32 56.9, 31 56.5, 31.9 56.1, 32.7 56, 33.6 56.3, 34.4 56.35, 34.9 56, 35 55.4, 34.4 54.9, 34.3 54.2, 35 53.9, 36.3 53.6, 36.9 53.1, 37.2 52.5, 38.3 52.2, 38.9 51.9, 39.15 51.5, 39.4 51, 39.9 50.2, 40.4 49.5, 40.9 48.9, 41.9 48.5, 42.5 47.9, 42.8 47.3, 43.9 46.6, 45 45.5, 45.2 44.3, 44.8 43.6, 43.6 43.3, 42.5 43.4, 41 43.7, 39.6 44, 38.9 44.4, 37.85 44.65, 37 44, 28 44.5, 20 44.5, 19 55, 21 60.2',
  front44: '29.6 59.95, 30.2 59.75, 30.9 59.7, 31.3 59.3, 31.4 58.7, 31.3 58.1, 31 57.5, 30.4 56.8, 30 56.3, 29.9 55.8, 30.5 55.3, 30.8 54.6, 31 54, 30.9 53.4, 30.3 52.8, 29.7 52.2, 28.9 51.6, 28.3 51, 28.4 50.3, 28.9 49.9, 30 49.7, 31.3 49.65, 31.9 49.3, 32.5 48.9, 33.2 48.4, 34 47.9, 34.6 47.5, 33.6 47.1, 32.8 46.65, 32.3 46.2, 20 44.5, 19 55, 21 60.2',
  east41a: '23.4 58.6, 25.3 58.6, 26.7 58.5, 27.4 58.3, 28 58, 28.6 57.9, 29 57.3, 29 56.8, 29.9 56.2, 30.7 55.6, 31 55.2, 31.6 54.9, 32.3 54.8, 32.2 54.4, 31.4 54, 30.5 53.8, 30.1 53.1, 29.3 52.9, 28.3 52.5, 27.5 52, 27.7 51.2, 28.6 50.7, 29.2 50.4, 29.2 49.8, 28.7 49.3, 28 48.6, 27.9 48.35, 20 48, 19 55, 21 57.5, 22.5 58.3',
  east41b: '22 59.6, 28.1 59.65, 29.3 59.85, 30.3 59.75, 30.7 59.8, 31.05 59.97, 31.3 59.6, 31.6 59.3, 31.4 58.6, 31.4 58, 32 57.6, 31.6 56.7, 31.6 56, 32.2 55.5, 32.7 55.1, 33.2 54.5, 33.2 54, 33.6 53.6, 33.9 53.1, 33.4 52.6, 33.5 52.1, 33.3 51.5, 33.2 51, 32 51.3, 31.3 51.4, 30.5 51.2, 30.2 50.7, 30.3 50.3, 30.8 50, 31.5 49.7, 32.1 49.4, 33 49.1, 33.7 49.2, 34 48.8, 35 48.5, 35.1 47.9, 34.6 47.5, 33.5 47, 33.3 46.6, 33.6 46.1, 32 46, 31.3 46.5, 30.9 46.7, 30.3 46.5, 30.3 46.1, 28 45, 20 45, 19 55',
  east41c: '22 59.6, 28.1 59.65, 29.3 59.85, 30.3 59.75, 30.7 59.8, 31.05 59.97, 31.6 59.9, 33.4 59.8, 33.6 59.5, 32.8 59.1, 31.9 58.9, 31.45 58.6, 31.5 58, 32.3 57.7, 33.3 57.1, 34.6 57.1, 35.8 57, 36 56.7, 35.8 56.2, 36.3 55.6, 36.6 55.3, 36.8 54.9, 37.2 54.4, 37.4 54.1, 37.1 53.5, 36.8 53.1, 37 52.4, 36.8 51.8, 36.9 51, 37 50.4, 37.1 49.7, 37.2 49.2, 37.9 48.7, 38.5 48.2, 38.9 47.5, 38.9 47.1, 38 46.8, 35.3 46.2, 35.3 44.8, 33.3 44.2, 20 44.5, 19 55',
  north42: '29 60, 30.25 59.82, 30.7 59.8, 31.05 59.97, 31.3 59.88, 31.65 59.45, 31.45 58.6, 31.3 58.05, 32.3 57.75, 32.9 57.55, 32.3 57.3, 32 56.9, 31 56.5, 31.9 56.1, 32.7 56, 33.6 56.3, 34.4 56.35, 34.9 56, 35 55.4, 34.4 54.9, 34.3 54.2, 35 53.9, 36.3 53.6, 36.9 53.1, 37.2 52.5, 19 52.5, 19 55, 21 60.2',
  south42a: '19 52.5, 37.2 52.5, 37.3 51.9, 37 51.1, 36.9 50.5, 37.05 49.6, 37.6 48.95, 38.2 48.5, 38.6 47.9, 38.8 47.15, 38 46.8, 35.3 46.2, 35.3 44.8, 33.3 44.2, 20 44.5',
  south42b: '19 52.5, 37.2 52.5, 38.3 52.2, 38.9 51.9, 39.15 51.5, 39.4 51, 40.1 50.4, 41 49.75, 42 49.6, 42.9 49.4, 43 48.6, 42.2 47.8, 41 47.5, 40 47.2, 39.2 47.1, 38 46.8, 35.3 46.2, 36.7 45.5, 36.7 44.9, 33.3 44.2, 20 44.5',
  south42c: '19 52.5, 37.2 52.5, 38.3 52.2, 38.9 51.9, 39.15 51.5, 39.4 51, 40.1 50.4, 41 49.75, 42 49.65, 42.9 49.55, 43.6 49.2, 44.75 48.95, 44.6 48.6, 44.3 48.2, 44.6 47.6, 45.2 46.6, 45.6 45.8, 45.3 44.6, 44.8 43.7, 44.3 43.3, 43.5 43.25, 42.5 43.4, 41.5 43.7, 40.2 44.2, 39.2 44.25, 38.6 44.5, 37.85 44.65, 37 44, 28 44.5, 20 44.5',
  east43a: '29 60, 30.25 59.82, 30.9 59.85, 31.3 59.7, 31.9 59.4, 31.6 58.9, 31.35 58.5, 31.45 58.1, 31.2 57.6, 30.9 57.1, 30.6 56.6, 30.7 56.2, 31 55.8, 31.8 55.6, 32.6 55.5, 33.2 55.1, 33.8 54.6, 34.1 54.1, 34.6 53.8, 35.5 53.75, 36.3 53.6, 36.7 53.2, 36.9 52.9, 36.4 52.5, 35.6 52.4, 34.9 52.3, 34.5 52.1, 34.5 51.6, 34.9 51.1, 35.6 50.85, 36.4 50.75, 36.85 50.5, 36.9 49.9, 36.9 49.4, 37.3 49.15, 38.3 48.95, 38.9 48.5, 38.8 48.1, 38.75 47.5, 38.8 47.15, 38 46.8, 35.3 46.2, 36 45.4, 36.8 45.6, 37.9 45.5, 38.1 44.95, 37.8 44.6, 36.5 44.4, 33.3 44.2, 20 44.5, 19 55, 21 60.2',
  east43b: '29 60, 30.25 59.82, 30.9 59.85, 31.3 59.7, 31.9 59.4, 31.6 58.9, 31.35 58.5, 31.45 58.1, 31.2 57.6, 30.9 57.1, 30.6 56.6, 30.7 56.2, 31 55.8, 31.8 55.6, 32.6 55.5, 33.2 55.1, 33.5 54.6, 34.1 54, 34.7 53.4, 34.7 52.9, 34.3 52.3, 33.9 51.7, 34 51, 34.6 50.7, 34.5 50.2, 35.3 49.8, 36 49.6, 36.8 49.4, 37.3 49.15, 38.2 48.9, 38.4 48.3, 38.3 47.6, 38 47.1, 37.5 46.8, 35.3 46.2, 36 45.4, 36.8 45.6, 37.9 45.5, 38.1 44.95, 37.8 44.6, 36.5 44.4, 33.3 44.2, 20 44.5, 19 55, 21 60.2',
  east43c: '29 60, 30.25 59.82, 30.9 59.85, 31.3 59.7, 31.9 59.4, 31.6 58.9, 31.35 58.5, 31.45 58.1, 31.2 57.6, 30.9 57.1, 30.4 56.6, 30.2 56.2, 30.6 55.8, 31 55.4, 31 54.8, 31.2 54.3, 31 53.7, 31.1 53.1, 31.4 52.6, 31.2 52, 30.6 51.6, 30.5 51.2, 30.55 50.6, 31.1 49.9, 31.6 49.7, 32.1 49.4, 33 49.1, 33.9 48.8, 34.7 48.55, 35.2 48.3, 35.4 47.9, 35.6 47.3, 35.45 46.9, 35.3 46.2, 36.7 45.5, 36.7 44.9, 33.3 44.2, 20 44.5, 19 55, 21 60.2',
  east44a: '27.9 59.6, 28.1 59.3, 27.9 59, 27.4 58.6, 27.5 58.1, 28.2 57.95, 28.5 57.6, 28.9 57.1, 29.3 56.5, 29.7 55.9, 30.1 55.5, 30.6 55.25, 30.6 54.8, 30.9 54.5, 30.9 54.1, 30.8 53.7, 30.2 53.2, 29.9 52.8, 29.4 52.5, 29 52.15, 28 52.1, 27 51.95, 26 51.9, 25 51.6, 24.85 51.2, 24.6 50.8, 25 50.35, 25.2 50, 25.4 49.6, 25.1 49.2, 24.9 48.8, 24.7 48.5, 24.5 48.2, 20 48.2, 19 55, 21 60.2',
  baltic44: '28.1 59.6, 28.1 59.3, 27.6 58.9, 27.3 58.4, 27.5 57.9, 27.2 57.3, 26.8 56.8, 25.9 56.4, 25 56.3, 24.2 56.5, 23.6 56.6, 23.2 56.3, 22.9 55.9, 22.7 55.4, 22.5 55.05, 21 55, 20 57, 22 59.5', moldova44: '26 49, 26.6 47.35, 28 47.35, 29.1 47.5, 29.2 46.9, 30 46.5, 30.5 48.5',
  oder45: '14.3 54.2, 14.6 53.3, 14.4 52.6, 14.7 52.1, 15 51.5, 16 51.2, 16.7 51.3, 17.3 50.9, 17.5 50.4, 18.3 50, 24 50, 24 55.5, 20 55, 19.7 54.4, 18 55', rhine45: '5.5 51.9, 6.1 51.9, 6.7 51.4, 6.8 51.1, 7.1 50.7, 7.6 50.35, 8.2 50, 8.4 49.5, 8.3 49, 7.8 48.6, 7.4 48.3, 5.5 48.3',
  elbe45: '8 53.3, 9.5 53, 10.8 53.2, 11.6 52.9, 11.7 52.1, 12.2 51.8, 12.3 51.2, 12.1 50.6, 12 50, 11.5 49.5, 11.1 49.2, 9.8 48.9, 8.9 48.5, 7.6 48, 5.5 48, 5.5 52.5, 7 53', somme: '1.3 51.2, 1.6 50.1, 2.3 49.9, 3.3 49.65, 4 49.45, 4.9 49.5, 5.4 49.6, 6.4 49.4, 6.4 50.5, 3 51.5',
  pusan: '128.4 37.2, 128.4 34.4, 130 34.4, 130 37.2', yalu: '124 40.1, 125.5 40, 126.5 40.4, 127.8 41, 128.8 41.4, 129.5 41.6, 131 41.6, 131 43.2, 124 43.2', izium: '36.6 50.3, 36.9 49.6, 36.9 49.1, 37.3 48.9, 38.3 49, 38.3 50.1, 37.4 50.4', kherson: '32 46.5, 32.3 47.1, 33.6 47.5, 34 47.5, 33.4 46.8, 32.6 46.5',
  karelia42: '32 61, 32.7 60.85, 33.5 60.75, 34.5 60.9, 35.5 61, 35.2 61.8, 34.6 62.5, 34.5 63, 33.5 63.3, 32 63.5, 31 64.2, 30.5 65, 30 65.6, 29.3 64.5, 31 62.8', lapland42: '30 65.6, 31.6 66.4, 32 67.2, 31.5 68.3, 32.2 69.4, 31 69.9, 28 69, 28 66',
  courland: '21 57.7, 22.7 57.8, 23.2 57.1, 22.8 56.7, 22.4 56.4, 21.8 56.35, 20.8 56.35', soviet45: '21 55.9, 21.4 55.2, 22.6 55.05, 22.7 54.7, 22.4 54.3, 22.6 53.9, 22 53.3, 21.5 53, 21.2 52.7, 20.95 52.45, 21.15 52.2, 21.55 51.9, 21.7 51.5, 21.85 51.2, 21.4 50.85, 20.9 50.6, 21.1 50.35, 21.4 50, 21.4 49.6, 21.5 49.2, 21.2 48.8, 20.6 48.5, 20 48.3, 19.4 48.2, 18.9 47.95, 18.3 47.7, 18.2 47.3, 18 46.95, 17.5 46.6, 17.3 46.2, 17.8 45.9, 18.6 45.7, 21 41, 45 41, 45 60, 24 60, 23.5 58',
  italy44: '13.2 41.1, 13.85 41.45, 14.05 41.75, 14.25 42.1, 14.5 42.45, 15 44, 14.5 47.2, 6.2 47.2, 6.2 43.6, 9.6 43.6, 10 42, 12 41.3', italy45: '9.6 43.9, 10.2 44, 10.6 44.12, 11.3 44.22, 11.8 44.33, 12.25 44.48, 14.5 44.7, 14.5 47.2, 6.2 47.2, 6.2 43.6, 8 43.6', tunisia43: '9.5 38, 9.5 33.2, 12 32.9, 12 38',
  scotland: '-9 54.55, -5 54.55, -3.6 54.9, -3 55, -2.2 55.55, -1.95 55.85, 0 58, 0 61.5, -9 61.5', wales: '-5.8 51.3, -2.95 51.3, -2.65 51.65, -3.1 52.2, -2.95 52.75, -3 53.2, -3.3 53.6, -5.8 53.6', ulster: '-8.3 53.9, -5.3 53.9, -5.3 55.4, -8.3 55.4',
  freiburg: '7 48.65, 10.4 48.4, 10.4 47.4, 7 47.4', donbas: '37.5 47.1, 37.6 48.05, 38 48.3, 38.6 48.6, 39 48.75, 40.4 48.7, 40.4 47.5, 38.2 46.9',
};
export const inShape = (name: string) => { // which cells lie inside
  const on = new Uint8Array(N); for (const ring of SHAPES[name].split(';')) { const P = ring.split(',').map(p => p.trim().split(' ').map(Number)); for (let c = 0; c < N; c++) { const x = lonDeg[c], y = latDeg[c]; let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[i], [bx, by] = P[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) r = !r; } if (r) on[c] = 1; } } return on;
};

// ---------- reading the lists
const homeIndex = new Map(M.codes.map((c, i) => [c, i])), front = new Set(M.occ);
export type Test = (cell: number, owner: string[]) => boolean;
export const unknown: string[] = []; // names that match nothing, for the tests
/** Turns a written area such as "UKR:Lviv|Volyn+~danzig&!@front44" into a yes-or-no test for a cell. */
export function area(src: string): Test {
  const any = src.split('+').map(all => all.split('&').map(word => {
    const not = word[0] === '!', t = not ? word.slice(1) : word, rest = t.slice(1); let f: Test;
    if (t[0] === '=') f = (i, o) => o[i] === rest;
    else if (t[0] === '~') { const on = M.prov.map(p => (p[2] || '').split(' ').includes(rest)); if (!on.includes(true)) unknown.push(t); f = i => on[cellPart[i]]; }
    else if (t[0] === '@') { const on = inShape(rest); f = i => on[i] === 1; }
    else if (t[0] === '#') { const c = cityCell(rest); if (c < 0) unknown.push(t); f = i => i === c; }
    else if (t === '$front') f = i => front.has(i);
    else { const [code, names] = t.split(':'), h = homeIndex.get(code), only = names?.split('|'); if (h === undefined) unknown.push(t); if (!only) f = i => homeOf[i] === h; else { const on = M.prov.map(p => p[1] === h && only.includes(p[0])); for (const n of only) if (!M.prov.some(p => p[1] === h && p[0] === n)) unknown.push(code + ':' + n); f = i => on[cellPart[i]]; } }
    return not ? ((i, o) => !f(i, o)) as Test : f;
  }));
  return (i, o) => any.some(all => all.every(f => f(i, o)));
}
const table = TABLE.trim().split('\n').map(l => { const [code, ...steps] = l.split(' '); return [code, steps.map(s => { const [who, until] = s.split('<'); return [who, day(until)] as const; })] as const; });
const rules = RULES.trim().split('\n').filter(Boolean).map(l => { const [when, area, who] = l.split(' | '), [from, to] = when.split('-'), [owner, holder] = who.split('/'); return { from: from ? day(from) : 0, to: to ? day(to) : 1e9, area, owner, holder: holder || owner, test: null as Test | null }; });

/** Owner and holder of every cell on a day such as 19390901. */
export function bordersOn(date: number) {
  const owner = Array.from(homeOf, h => M.codes[h]); // today's map, then backwards
  const then = new Map(table.map(([code, steps]) => [code, steps.find(s => date < s[1])?.[0] ?? code])); for (let i = 0; i < N; i++) owner[i] = then.get(owner[i]) ?? owner[i];
  const holder = owner.slice();
  for (const r of rules) { if (date < r.from || date >= r.to) continue; const on = r.test ??= area(r.area); const hit: number[] = []; for (let i = 0; i < N; i++) if (on(i, owner)) hit.push(i); for (const i of hit) { if (r.owner !== '.') owner[i] = r.owner; holder[i] = r.holder; } }
  return { owner, holder };
}
export const checkRules = () => { for (const r of rules) r.test ??= area(r.area); return unknown; };
