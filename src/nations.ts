// The hand-written side of history: what countries were called, their flags, governments, alliances, wars and rivals.
// Dates read "1939.9.1". "until=" lists give the value that held until each date; "from" lists give the value from each date on.
// Flags are drawn from short recipes, see flags.ts. A bare country code means the present-day flag.

const EMPIRE = 'h:#111,#fff,#d2122e', REICH = EMPIRE + ';p:#111,.5,.5,.3', SOVIET = 'f:#c8102e;g:☭,#ffd900,.2,.3,.46;s:#ffd900,.2,.09,.07', ENSIGN = 'f:#c8102e;i:GBR,0,0,.5,.5', PANARAB = 'h:#ce1126,#fff,#111';
const YUGO = 'h:#003893,#fff,#de0000', SAVOY = 'i:ITA,0,0,1,1;r:#0b4ea2,.415,.32,.17,.38;r:#c8102e,.43,.345,.14,.33;r:#fff,.43,.48,.14,.06;r:#fff,.485,.345,.03,.33', HAMMER = 'h:#111,#d00,#ffcc00;o:#ffcc00,.5,.5,.25;o:#c00,.5,.5,.2;g:⚒,#ffcc00,.5,.5,.3';

// ---------- states that are gone: code | name | adjective | colour | capital | flag
export const EXTRA = `
DZG | Danzig | Danziger | #a8564a | Gdańsk | f:#d0021b;r:#fff,.2,.42,.14,.05;r:#fff,.25,.34,.035,.2;r:#fff,.2,.72,.14,.05;r:#fff,.25,.64,.035,.2;d:#ffd23c,.19 .24,.19 .12,.23 .18,.27 .08,.31 .18,.35 .12,.35 .24
HJZ | Hejaz | Hejazi | #c9a45c | Mecca | h:#111,#007a3d,#fff;t:#ce1126
JSH | Jabal Shammar | Shammari | #b9763f | Hail | f:#00603c;r:#fff,.22,.44,.56,.12
YMD | South Yemen | South Yemeni | #b5524c | Aden | ${PANARAB};t:#00a2e8;s:#ce1126,.14,.5,.13
TIB | Tibet | Tibetan | #9b6a4d | Lhasa | f:#c1272d;z:#233b8e,.5,.6,1.3,6;d:#fff,.18 1,.5 .5,.82 1;o:#ffd500,.5,.42,.13;r:#ffd500,0,0,1,.05;r:#ffd500,0,.95,1,.05;r:#ffd500,0,0,.035,1
CHC | Communist China | Communist Chinese | #b8332f | Yan'an | ${SOVIET}
MEN | Mengjiang | Mengjiang | #c8a24a | Hohhot | h:#f8c300*1.5,#0b4ea2*.7,#fff*.7,#d7282f*1.6,#fff*.7,#0b4ea2*.7,#f8c300*1.5
MAN | Manchukuo | Manchu | #cf9d3e | Changchun | f:#ffd600;r:#d00,0,0,.42,.13;r:#0055a4,0,.13,.42,.13;r:#fff,0,.26,.42,.13;r:#111,0,.39,.42,.13
TVA | Tuva | Tuvan | #7d6b9e | Kyzyl | f:#c8102e;o:#ffd900,.22,.3,.13;s:#c8102e,.22,.3,.09
SPN | Nationalist Spain | Nationalist Spanish | #8c6b3f | Burgos | h:#ad1519,#fabd00*2,#ad1519
DDR | East Germany | East German | #a85a52 | Berlin | ${HAMMER}
RVN | South Vietnam | South Vietnamese | #d8b64a | Ho Chi Minh City | f:#ffde00;r:#d00,0,.26,1,.1;r:#d00,0,.45,1,.1;r:#d00,0,.64,1,.1`;

// ---------- names: until=Name/adjective
export const NAMES = `
RUS 1917.9.14=Russian Empire/Russian; 1922.12.30=Soviet Russia/Soviet; 1991.12.26=Soviet Union/Soviet
DEU 1918.11.9=German Empire/German; 1933.1.30=Germany/German; 1945.5.8=German Reich/German; 1949.5.23=Germany/German; 1990.10.3=West Germany/West German
AUT 1918.11.12=Austria-Hungary/Austro-Hungarian
TUR 1923.10.29=Ottoman Empire/Ottoman
GBR 1947.8.15=British Empire/British
ITA 1946.6.2=Kingdom of Italy/Italian
JPN 1947.5.3=Empire of Japan/Japanese
FRA 1940.7.10=France/French; 1942.11.11=Vichy France/French; 1944.8.25=Free France/Free French
SRB 1918.12.1=Serbia/Serbian; 2003.2.4=Yugoslavia/Yugoslav; 2006.6.3=Serbia and Montenegro/Serbian
CZE 1993.1.1=Czechoslovakia/Czechoslovak
IND 1947.8.15=British Raj/Indian
IRN 1935.3.21=Persia/Persian
THA 1939.6.23=Siam/Siamese
SAU 1932.9.23=Nejd/Nejdi
JOR 1949.4.26=Transjordan/Transjordanian
EGY 1958.2.1=Egypt/Egyptian; 1961.9.28=United Arab Republic/Arab
COD 1964.8.1=Congo-Léopoldville/Congolese; 1971.10.27=DR Congo/Congolese; 1997.5.17=Zaire/Zairian
BFA 1984.8.4=Upper Volta/Voltaic
BEN 1975.11.30=Dahomey/Dahomeyan
LKA 1972.5.22=Ceylon/Ceylonese
MMR 1989.6.18=Burma/Burmese
ZWE 1980.4.18=Rhodesia/Rhodesian
VNM 1976.7.2=North Vietnam/North Vietnamese
YEM 1967.11.30=Yemen/Yemeni; 1990.5.22=North Yemen/North Yemeni
MKD 2019.2.12=Macedonia/Macedonian
TZA 1964.4.26=Tanganyika/Tanganyikan
MYS 1963.9.16=Malaya/Malayan
IRL 1937.12.29=Irish Free State/Irish
SWZ 2018.4.19=Swaziland/Swazi
TWN 1971.10.25=Republic of China/Nationalist Chinese`;

// ---------- flags: until=recipe
export const FLAGS = `
RUS 1917.11.7=RUS | 1991.8.22=${SOVIET}
DEU 1919.8.11=${EMPIRE} | 1933.3.12=DEU | 1945.5.8=${REICH}
AUT 1918.11.12=h:#c8102e,#fff,#c8102e;r:#477050,.5,.667,.5,.333;o:#ffd23c,.27,.5,.13;o:#ffd23c,.73,.5,.13;o:#c8102e,.27,.5,.09;o:#477050,.73,.5,.09
SRB 1918.12.1=h:#c6363c,#0c4076,#fff | 1941.4.18=${YUGO} | 1945.11.29=${YUGO} | 1992.4.27=${YUGO};s:#ffd700,.5,.5,.37;s:#de0000,.5,.5,.3 | 2006.6.3=${YUGO}
ITA 1946.6.2=${SAVOY}
CHN 1928.12.29=h:#df1b12,#ffb600,#01639d,#fff,#111 | 1949.10.1=TWN
IND 1947.8.15=${ENSIGN};s:#ffd700,.76,.5,.22,8;o:#1f4e9e,.76,.5,.1
CAN 1965.2.15=${ENSIGN};r:#fff,.7,.34,.13,.32;r:#2a7d3f,.7,.5,.13,.16
ZAF 1928.5.31=${ENSIGN};o:#fff,.76,.5,.17;o:#e07b00,.76,.5,.12 | 1994.4.27=h:#ff7900,#fff,#003da5;i:GBR,.36,.41,.08,.18;r:#ff7900,.46,.41,.08,.06;r:#003da5,.46,.53,.08,.06;r:#c8102e,.56,.41,.08,.09;r:#1a7a3a,.56,.5,.08,.09
IRN 1979.2.11=h:#239f40,#fff,#da0000;z:#e0a800,.5,.47,.17,12;o:#e0a800,.5,.47,.09
EGY 1953.6.18=f:#007a3d;c:#fff,.42,.5,.36;s:#fff,.53,.32,.08;s:#fff,.6,.5,.08;s:#fff,.53,.68,.08 | 1958.2.1=${PANARAB};o:#c09300,.5,.5,.12 | 1972.1.1=${PANARAB};s:#007a3d,.36,.5,.12;s:#007a3d,.64,.5,.12
IRQ 1958.7.14=h:#111,#fff,#007a3d;d:#ce1126,0 0,.3 .28,.3 .72,0 1;s:#fff,.14,.36,.1,7;s:#fff,.14,.64,.1,7 | 2004.6.28=${PANARAB};s:#007a3d,.28,.5,.11;s:#007a3d,.5,.5,.11;s:#007a3d,.72,.5,.11
SYR 1958.2.1=h:#007a3d,#fff,#111;s:#ce1126,.28,.5,.11;s:#ce1126,.5,.5,.11;s:#ce1126,.72,.5,.11 | 1963.3.8=h:#007a3d,#fff,#111;s:#ce1126,.28,.5,.11;s:#ce1126,.5,.5,.11;s:#ce1126,.72,.5,.11 | 2024.12.8=${PANARAB};s:#007a3d,.33,.5,.12;s:#007a3d,.67,.5,.12
LBY 1969.9.1=LBY | 1977.11.11=${PANARAB} | 2011.8.23=f:#239e46
ETH 1975.9.12=h:#078930,#fcdd09,#da121a;s:#7a4a1a,.5,.5,.14 | 1996.2.6=h:#078930,#fcdd09,#da121a
COD 1971.10.27=f:#4189dd;s:#f7d618,.5,.55,.3;s:#f7d618,.08,.1,.06;s:#f7d618,.08,.26,.06;s:#f7d618,.08,.42,.06;s:#f7d618,.08,.58,.06;s:#f7d618,.08,.74,.06;s:#f7d618,.08,.9,.06 | 1997.5.17=f:#3ca03c;o:#ffd900,.5,.5,.34;r:#7a4a1a,.47,.44,.06,.27;o:#d00,.5,.35,.1
ZWE 1980.4.18=v:#007a33,#fff,#007a33;o:#c9a227,.5,.5,.14
MMR 2010.10.21=f:#fe0000;r:#2e3192,0,0,.45,.5;s:#fff,.225,.25,.19;s:#2e3192,.225,.25,.09
AFG 1978.4.27=v:#111,#be0000,#009900;o:#fff,.5,.5,.13 | 1992.4.28=f:#be0000;o:#ffd900,.2,.28,.13 | 2001.12.22=h:#009900,#fff,#111 | 2021.8.15=v:#111,#be0000,#009900;o:#fff,.5,.5,.13
GRC 1978.12.22=f:#0d5eaf;k:#fff,.2,.5
THA 1917.9.28=f:#da121a;o:#fff,.5,.52,.2
GEO 2004.1.14=f:#8d1b3d;r:#111,0,0,.4,.2;r:#fff,0,.2,.4,.2
BLR 1995.6.7=h:#fff,#c8313e,#fff
ESP 1931.4.14=ESP | 1939.4.1=h:#da121a,#fcdd09,#6a1f5b
MNG 1924.11.26=f:#ffd23c;s:#0b4ea2,.5,.5,.25,8
KHM 1970.10.9=KHM | 1975.4.17=f:#0f47af;r:#e00025,0,0,.4,.5;s:#fff,.8,.2,.08;s:#fff,.88,.2,.08;s:#fff,.72,.2,.08 | 1989.4.30=f:#e00025;d:#ffd23c,.3 .7,.3 .5,.38 .5,.38 .4,.46 .4,.5 .28,.54 .4,.62 .4,.62 .5,.7 .5,.7 .7
SOM 1960.7.1=SOM
ALB 1946.1.10=ALB`;

// ---------- who governs: ideology by period (the rest comes from the yearly data on governments)
export type Ideology = 'democracy' | 'monarchy' | 'autocracy' | 'communism' | 'fascism' | 'theocracy';
export const RULE = `
communism RUS 1917.11.7-1991.8.24; MNG 1924.11.26-1990.7.29; TVA 1921-1945; CHC 1914-1950; CHN 1949.10.1-; PRK 1948-; VNM 1945-; POL 1947.1.19-1989.9.12; CZE 1948.2.25-1989.12.10; HUN 1947.8.31-1989.10.23; ROU 1947.12.30-1989.12.22; BGR 1946.9.15-1990.6.10; ALB 1944.11.29-1991.4; SRB 1945.3.7-1992.4.27; DDR 1949-1990.3.18; CUB 1959.2.16-; LAO 1975.12.2-; KHM 1975.4.17-1991.10.23; ETH 1974.9.12-1991.5.28; AGO 1975-1992; MOZ 1975-1994; YMD 1967-1990; AFG 1978.4.27-1992.4.16; COG 1969-1992; BEN 1975-1990; SOM 1969.10.21-1980; NIC 1979.7.19-1990.4.25; GRD 1979.3-1983.10
fascism ITA 1922.10.31-1943.9.8; DEU 1933.1.30-1945.5.8; SPN 1936-1939; ESP 1939.4.1-1945.9; JPN 1932.5.15-1945.9.2; SVK 1939-1945; HRV 1941-1945; MAN 1932-1945; MEN 1937-1945; ROU 1940.9.4-1944.8.23; HUN 1944.10.15-1945.4
theocracy IRN 1979.2.11-; VAT 1929-; TIB 1914-1951; AFG 1996.9.27-2001.12.7; AFG 2021.8.15-
monarchy RUS 1914-1917.3.15; DEU 1914-1918.11.9; AUT 1914-1918.11.12; TUR 1914-1922.11.1; SAU 1914-; HJZ 1914-1926; JSH 1914-1922; JPN 1914-1932.5.15; ETH 1914-1974.9.12; IRN 1914-1979.2.11; THA 1914-1932.6.24; MAR 1956-; JOR 1946-; OMN 1914-; KWT 1961-; QAT 1971-; BHR 1971-; ARE 1971-; BRN 1984-; SWZ 1968-; NPL 1914-1990.4.8; BTN 1914-2008.3.24; AFG 1914-1973.7.17; EGY 1922-1952.7.23; IRQ 1932-1958.7.14; LBY 1951-1969.9.1; YEM 1918-1962.9.26; BGR 1914-1946.9.15; ROU 1938.2.10-1940.9.4; ALB 1928.9.1-1939.4.7; SRB 1929.1.6-1941; MNE 1914-1918; LIE 1914-; MCO 1914-; IND 1914-1947.8.15
autocracy PRT 1926.5.28-1974.4.25; ESP 1945.9-1975.11.20; POL 1926.5.14-1939; AUT 1933.3.4-1938; GRC 1936.8.4-1941; GRC 1967.4.21-1974.7.24; HUN 1920.3.1-1944.10.15; LTU 1926.12.17-1940; LVA 1934.5.15-1940; EST 1934.3.12-1940; FRA 1940.7.10-1942.11.11; ARG 1976.3.24-1983.12.10; BRA 1964.4.1-1985.3.15; CHL 1973.9.11-1990.3.11; KOR 1961.5.16-1987.12; TWN 1949.12.7-1987.7.15; RVN 1955-1975; DEU 1945.5.8-1949.5.23
democracy DEU 1918.11.9-1933.1.30; DEU 1949.5.23-; GBR 1914-; FRA 1914-1940.7.10; FRA 1942.11.11-; USA 1914-; CAN 1914-; AUS 1914-; NZL 1914-; BEL 1914-; NLD 1914-; CHE 1914-; IRL 1922-; CZE 1918-1938; DNK 1914-; NOR 1914-; SWE 1914-; ITA 1946.6.2-; JPN 1952.4.28-; FIN 1917.12.6-; ISR 1948-; LUX 1914-; ISL 1944-; DZG 1920-1939; ZAF 1914-1948; HUN 1989.10.23-; IND 1947.8.15-; UKR 1991.8.24-; IDN 1999.6.7-; POL 1989.9.12-; AUT 1945-`;

// ---------- capitals and town names of the time: until=City
export const CAPITALS = `
RUS 1918.3.12=St. Petersburg; TUR 1923.10.13=Istanbul; DEU 1949.5.23=Berlin, 1990.10.3=Bonn; CHN 1928.6.8=Beijing, 1937.11.20=Nanjing, 1946.5.5=Chongqing, 1949.4.23=Nanjing, 1949.10.1=Chongqing
BRA 1960.4.21=Rio de Janeiro; PAK 1967.8.14=Karachi; AUS 1927.5.9=Melbourne; NGA 1991.12.12=Lagos; TZA 1996.1.1=Dar es Salaam, 2100=Dodoma; CIV 1983.3.21=Abidjan, 2100=Yamoussoukro; ZAF 2100=Pretoria; KAZ 1997.12.10=Almaty; MMR 2005.11.6=Yangon
FRA 1940.7.1=Paris, 1942.11.11=Vichy, 1944.8.25=Algiers; ESP 1936.11.6=Madrid, 1937.10.31=Valencia, 1939.4.1=Barcelona; LTU 1939.10.28=Kaunas; SAU 1932=Riyadh; IND 1912=Kolkata; BDI 2019=Bujumbura; IDN 2028=Jakarta`;
export const TOWNS = `
St. Petersburg: 1914.9.1=St. Petersburg, 1924.1.26=Petrograd, 1991.9.6=Leningrad; Volgograd: 1925.4.10=Tsaritsyn, 1961.11.10=Stalingrad; Istanbul: 1930.3.28=Constantinople; Ankara: 1930.3.28=Angora; Izmir: 1930.3.28=Smyrna; Oslo: 1925=Kristiania; Kyiv: 1991.8.24=Kiev; Ho Chi Minh City: 1976.7.2=Saigon
Mumbai: 1995=Bombay; Kolkata: 2001=Calcutta; Chennai: 1996=Madras; Dhaka: 1983=Dacca; Yangon: 1989.6.18=Rangoon; Jakarta: 1942.8=Batavia; Beijing: 1949.10.1=Peking; Nanjing: 1949.10.1=Nanking; Guangzhou: 1949.10.1=Canton; Chongqing: 1949.10.1=Chungking; Shenyang: 1945.8.22=Mukden; Changchun: 1932.3.1=Changchun, 1945.8.22=Hsinking; Dalian: 1945.8.22=Dairen; Ulaanbaatar: 1924.11=Urga
Kinshasa: 1966.7=Léopoldville; Lubumbashi: 1966.7=Élisabethville; Kisangani: 1966.7=Stanleyville; Harare: 1982.4.18=Salisbury; Maputo: 1976.2.3=Lourenço Marques; N'Djamena: 1973.4=Fort-Lamy; Banjul: 1973.4=Bathurst
Almaty: 1921=Verny, 1993=Alma-Ata; Bishkek: 1926=Pishpek, 1991.2=Frunze; Dushanbe: 1929=Dushanbe, 1961=Stalinabad; Donetsk: 1924=Yuzovka, 1961=Stalino; Samara: 1935=Samara, 1991=Kuybyshev; Nizhny Novgorod: 1932=Nizhny Novgorod, 1990=Gorky; Yekaterinburg: 1924=Yekaterinburg, 1991=Sverdlovsk; Tbilisi: 1936=Tiflis; Yerevan: 1936=Erivan; Kaliningrad: 1946.7.4=Königsberg
Wrocław: 1945.5.8=Breslau; Gdańsk: 1945.3.30=Danzig; Szczecin: 1945.5.8=Stettin; Poznań: 1918.12.27=Posen; Katowice: 1922.6.20=Kattowitz; Olsztyn: 1945.5.8=Allenstein; Lviv: 1918.11.1=Lemberg, 1939.9.22=Lwów, 1991.8.24=Lvov; Vilnius: 1920.10.9=Vilna, 1939.10.28=Wilno; Chernivtsi: 1918.11.11=Czernowitz, 1940.6.28=Cernăuți; Bratislava: 1919.3=Pressburg; Rijeka: 1947.2=Fiume; Strasbourg: 1918.11.11=Strassburg; Tallinn: 1918.2.24=Reval; Helsinki: 1917.12.6=Helsingfors; Klaipėda: 1923.1.15=Memel, 1939.3.23=Klaipėda, 1945.1.28=Memel; Podgorica: 1946=Podgorica, 1992=Titograd; Chemnitz: 1953.5=Chemnitz, 1990.6=Karl-Marx-Stadt`;

// ---------- numbers by year for the powers that mattered: code year:value ...; between years the value slides
export const AIR = `
USA 14.6:20 17:60 18:740 22:900 30:1500 36:1100 39:2100 41:7000 42:12000 43:22000 44:36000 45:42000 47:9000 50:6500 55:16000 62:12500 70:9500 80:7000 91:7600 100:4700 114:3600;RUS 14.6:240 17:700 20:350 30:1400 36:5000 39:9000 41:11000 42:7000 43:8500 44:10500 45:15500 50:14000 62:14500 80:11000 91:9000 92:5500 100:2600 114:1900;GBR 14.6:113 18:3300 22:600 30:800 36:1100 39:1900 41:3300 43:6000 45:8700 50:2000 62:1400 80:750 91:650 114:270;FRA 14.6:140 18:3220 22:2000 30:1500 36:1300 39:1400 40:1900 41:800 43:300 45:900 62:1200 80:700 91:750 114:370;DEU 14.58:230 18:2700 20:0 34:0 36:1300 39:3700 42:4300 44:4800 45:4500 46:0 56:0 62:700 91:650 114:250
ITA 14.6:58 18:1200 22:500 30:1000 36:1400 39:1800 41:2100 43:1700 44:250 62:450 91:400 114:260;JPN 14.6:16 18:100 30:500 36:1300 39:2500 41:3500 43:4300 45:6000 46:0 55:50 62:550 91:500 114:420;AUT 14.6:48 18:550 19:0 36:40 38:120 39:0 55:0 62:40 91:50;TUR 14.6:6 18:90 30:200 39:370 50:500 62:600 91:550 114:360;CHN 14.6:0 25:50 36:300 38:200 41:150 43:300 45:500 50:250 53:1500 62:2600 75:4200 91:5000 105:3000 114:2000;POL 20:120 36:500 39:580 40:0 46:200 50:500 62:950 91:550 114:110;CZE 20:50 36:550 39:900 46:200 62:600 91:450 114:40;ROU 18:60 36:250 41:500 45:450 50:250 62:300 91:450 114:50;HUN 36:60 41:350 44:250 46:0 62:150 91:150 114:15;SRB 18:0 36:400 41:450 46:300 55:700 62:550 91:450 100:120 114:60;GRC 36:100 40:160 50:120 62:250 91:380 114:240;BGR 36:60 41:250 62:300 91:250 114:25;FIN 30:40 39:150 41:400 45:380 62:80 91:110 114:62;ESP 36:300 39:600 62:400 91:250 114:170;SPN 36:120 37:350 39:600;SWE 18:20 36:150 39:250 45:800 62:900 91:450 114:130
NOR 30:30 39:80 62:180 91:85;NLD 30:60 39:150 50:200 62:250 91:190;BEL 14.6:16 18:120 39:200 62:250 91:180;DNK 39:50 62:150 91:100;CHE 30:80 39:90 45:500 62:400 91:280;CAN 30:20 39:50 41:500 43:1200 45:1500 50:200 62:550 91:190;AUS 30:40 39:160 41:350 43:1200 45:1700 50:150 62:200 91:150;NZL 39:40 45:400 62:60 91:30;ZAF 39:60 43:400 62:120 91:250;IND 36:30 43:150 47:100 62:550 71:750 91:830;PAK 47:20 65:250 91:470;ISR 48:30 56:150 67:250 73:400 91:590;EGY 39:60 56:200 67:420 73:600 91:480;SYR 48:10 67:100 73:330 91:590;IRQ 36:30 58:100 80:330 90:690 91:690 92:310 103:260 104:0;IRN 39:150 62:100 79:450 91:190;SAU 55:10 91:190;LBY 69:10 91:480;KOR 50:20 62:350 91:470;PRK 50:180 62:500 91:730;TWN 50:300 62:600 91:490;VNM 60:10 67:120 75:300 91:250;RVN 55:30 62:150 70:900 75:1100;CUB 58:60 62:200 91:160;ARG 30:80 62:250 91:170;BRA 30:80 62:350 91:300;THA 30:60 62:150 91:180;IDN 50:60 62:350 91:80;DDR 50:0 62:400 90:350;MAN 35:20 41:120 45:150;HRV 41:60 45:180`;
export const SEA = `
USA 14:985 18:1500 22:1450 30:1100 36:1150 39:1280 41:1550 42:1700 43:2800 44:5000 45:7500 46:4500 50:3500 55:4500 62:4700 75:3700 91:4700 100:3600 114:3300;GBR 14:2714 18:3400 22:1800 30:1350 36:1230 39:1400 41:1500 43:1900 45:2300 50:1200 62:1000 80:750 91:620 114:370;DEU 14:1305 18:1450 19:110 30:110 36:180 39:350 41:400 43:460 45:300 46:0 56:0 62:90 80:180 91:200 114:130;FRA 14:900 18:880 30:560 36:600 39:690 40:750 41:500 43:200 45:350 62:400 91:400 114:330;ITA 14:498 18:500 30:400 36:460 39:640 41:620 43:450 44:250 50:150 62:180 91:230;JPN 14:700 18:800 30:800 36:840 39:950 41:1120 43:1000 44:850 45:350 46:0 55:60 62:140 80:220 91:320 114:460;RUS 14:680 17:750 20:150 30:180 36:230 39:300 41:350 45:350 50:600 55:1200 62:1700 75:2900 91:3800 95:2600 105:1200 114:950;AUT 14:372 18:350 19:0
CHN 14:50 36:55 38:10 45:30 49:60 50:30 62:120 75:300 91:500 105:600 114:900;TUR 14:75 39:40 62:60 91:130;GRC 14:40 39:25 62:50 91:130;SWE 14:90 39:90 62:80 91:40;NOR 14:30 39:30 62:30 91:35;DNK 14:30 39:20 62:30;NLD 14:120 39:160 41:120 43:60 45:100 62:160 91:110;ESP 14:70 36:180 39:100 62:130 91:170;SPN 36:60 39:120;PRT 14:30 62:50 91:40;BRA 14:90 39:70 62:130 91:120;ARG 14:110 39:110 82:120 91:110;CHL 14:70 39:75 62:70 91:60;PER 14:10 62:40 91:50;AUS 14:60 30:70 39:60 43:110 45:150 62:110 91:90;CAN 14:15 39:15 41:90 43:250 45:320 50:80 62:160 91:110;NZL 30:8 45:30 62:20;IND 36:8 45:40 62:120 91:230 114:360;PAK 47:10 62:40 91:70;IDN 50:15 62:110 91:80;EGY 39:5 62:50 91:60;ISR 48:4 67:12 91:15;SRB 30:10 41:18 62:50 91:45 106:0;ROU 14:5 39:12 62:20 91:40;BGR 14:2 62:20 91:30;POL 25:5 39:20 40:0 62:60 91:70;FIN 20:8 62:8;DDR 50:0 62:30 90:50;THA 14:5 39:25 91:50;KOR 50:8 62:60 91:160;PRK 50:3 62:15 91:60;TWN 50:70 62:140 91:190;VNM 60:2 91:30;RVN 55:8 70:60;CUB 14:3 62:15 91:25;IRN 39:6 62:10 79:70 91:50;IRQ 70:3 90:18 92:1;SAU 80:10 91:35;ZAF 45:10 62:40 91:30;BEL 30:3 62:35;LBY 75:10 91:45;PHL 47:10 91:30;MYS 62:8 91:25;SGP 70:5 91:12`;
export const TECH = `
USA 14:72 18:72 36:74 41:78 43:86 45:92 62:94 91:97;GBR 14:80 18:84 36:74 41:80 45:84 62:82 91:86;DEU 14:82 18:80 25:62 36:74 39:84 43:82 45:78 50:66 62:80 91:85;FRA 14:76 18:82 36:72 40:68 41:52 45:66 62:80 91:86;RUS 14:52 18:42 36:56 41:52 43:64 45:74 62:84 91:76 100:72;ITA 14:56 18:62 36:60 41:52 45:46 62:70 91:78;JPN 14:60 36:62 41:68 45:54 50:50 62:68 91:84;AUT 14:62 18:56 36:56;TUR 14:42 18:40 39:44 62:56;CHN 14:20 36:24 45:30 50:36 62:46 91:52 105:66;SRB 14:50 41:44 62:60 91:60;BGR 14:50 41:44;ROU 14:44 41:44;GRC 14:46 40:48;CZE 20:58 38:68 62:72;POL 20:48 39:48 62:66;HUN 36:48 41:46 62:62;FIN 20:50 41:62;IND 14:42 41:46 62:46 91:58;ISR 48:52 67:78 91:88;EGY 48:36 67:52 91:58;PRK 48:44 62:50 91:50;KOR 50:36 62:52 91:72;DDR 50:58 62:70 90:74;VNM 54:42 75:58;RVN 55:40 75:54;IRQ 80:54 91:54;CHC 35:30 49:40;MAN 32:38 45:42;SPN 36:50 39:56;ESP 14:46 36:46 62:56;CAN 14:62 45:80;AUS 14:62 45:78;NZL 14:60 45:74;ZAF 14:56 45:68 91:70;ETH 14:14 36:16 62:30;TIB 14:12 50:12;AFG 14:16 62:32 91:40;IRN 14:24 62:44 79:64;SAU 14:22 91:66;BEL 14:64 40:62;NLD 14:62 40:60;SWE 14:66 45:76 91:86;CHE 14:70 45:74;TWN 50:48 62:58 75:68 91:80;PAK 47:38 65:52 91:54;SYR 48:36 73:52 91:54;JOR 48:38 67:48 91:54;LBY 52:20 75:46 91:46;IDN 50:34 62:46 91:48;CUB 60:40 62:50 91:50`;
export const CALM = `
RUS 14:52 16:38 17:14 18:20 21:30 28:58 36:62 41:68 45:82 62:74 80:66 89:40 91:26 92:32 100:46;DEU 14:76 17:58 18:30 19:28 23:26 26:48 30:34 33:62 39:74 43:66 45:44 50:68 62:82;AUT 14:46 17:30 18:14 20:44 36:46 46:60 62:84;TUR 14:38 18:20 23:54 39:60;FRA 14:72 17:52 19:68 36:50 39:58 41:36 45:58 58:45 62:62 68:55 75:76;CHN 14:24 28:32 36:42 45:40 48:24 50:56 62:46 68:34 80:60;ESP 14:50 31:38 36:27 36.5:15 39:46 62:62 80:62;SPN 36:50 39:58;ITA 14:54 20:32 26:62 36:68 41:58 43:24 50:58;SRB 14:64 29:44 41:34 46:62 80:54 90:28 91:18 100:36;USA 14:82 32:66 41:88 68:66 91:86;IND 14:52 30:42 42:36 47:36 62:58;CZE 20:58 36:62 38:44 62:58 68:34 89:40 92:62;POL 20:50 36:56 62:56 80:32 89:46;HUN 36:56 56:18 62:50 89:52;DDR 50:44 53:32 62:52 89:22;IRN 14:24 36:50 62:46 78:16 81:52;IRQ 32:42 58:34 80:56 91:36;ETH 14:42 36:44 62:52 74:22 91:16;SOM 60:44 77:44 91:8;AFG 14:40 62:52 78:24 91:14;MEX 14:14 20:36 40:62;PRT 14:32 33:60 74:36 80:66;GRC 14:50 22:32 40:58 47:28 62:56 70:50;LBN 43:56 75:12 91:28;VNM 54:58 75:68;RVN 55:36 63:22 75:12;KHM 53:58 70:28 75:20 91:22;CUB 14:46 58:20 62:66 91:62;COD 60:12 65:28 75:48 91:26;AGO 75:14 91:22;MOZ 75:20 91:20;ALB 14:12 39:46 62:66 91:28;ROU 14:58 40:40 62:60 89:26;BGR 14:52 23:36 62:62 89:42`;
export const MEN = `
RUS 14:1420 14.54:1420 14.58:1900 14.75:4400 15:6000 16:5600 17:6700 17.9:4500 18.2:600 18.9:900;DEU 14:870 14.54:870 14.58:2400 14.75:3800 15:4500 16:4900 17:5200 18:5300 18.6:4600 18.86:3600;FRA 14:830 14.54:830 14.58:1800 14.75:3600 15:4200 16:4300 17:4200 18:4000 18.86:3900;AUT 14:480 14.54:480 14.58:1700 14.75:2800 15:3300 16:3500 17:3300 18:2900 18.8:2300;GBR 14:380 14.54:380 14.58:300 14.75:900 15:1700 16:2700 17:3500 18:3700 18.86:3400;SRB 14:60 14.54:60 14.57:420 15:350;MNE 14:5 14.54:5 14.58:45;BEL 14:48 14.54:48 14.6:230 15:120;TUR 14:210 14.54:210 14.7:600 15:900 16:800 17:520 18:400 18.8:300;ITA 14:290 15.2:300 15.4:1100 16:1900;JPN 14:290 15:290;ROU 14:130 16.6:560 16.7:650;BGR 14:85 15.6:85 15.8:600;USA 14:166 17.2:220 17.6:650;POL 39.4:350 39.67:950 39.9:1000;GBR 39:380 39.67:1050 40:1500;DEU 45.4:0 55.3:0 56:66;JPN 45.68:0 52.3:0 54:160;AUT 45.4:0 55.5:0 57:50;DEU 39.4:1500 39.67:3400 40:4300;FRA 39.4:850 39.67:2700 40:4000;JPN 37:1000 39.67:1650 41.9:2400;ESP 35:160 36.54:130 36.6:280 37:450 38:750 39.2:350 39.5:500;CHN 37.5:2000 39.67:2600 41.9:3800 45.6:4300 46.5:4300 48:3000 49:1500 49.7:700
ITA 35.75:900 36:1100 36.4:800 37:370;RUS 42.4:5100 43:8200 44:9600 45:11000 45.4:12000;DEU 41.9:7600 43:9400 44:9300 45:7800 45.35:4000;IND 14:240 16:500 18:573 22:190 36:190 39:237 41:900 43:2000 45:2250 47:400;CAN 14:33 16:300 18:364 20:5;AUS 14:45 16:250 18:300 20:5;NZL 14:25 16:70 18:80 20:3;ZAF 14:40 16:70 18:50 20:8;MAN 32:110 37:79 41:150 45:200;MEN 37:10 41:20 45:12;CHC 35:30 37:45 45:910 46:1270 47:1950 48:2800 49:4000 50:4000;SPN 36:120 37:420 38:650 39:950;TIB 14:7 50:9;TVA 21:1 45:1;HJZ 16:30 18:32 24:10 26:4;JSH 14:12 21:5;SAU 14:15 20:30 26:45;DZG 20:1.5 39:3;HRV 41:70 43:170 45:200;SVK 39:40 41:50 45:30;EGY 22:15 36:17;MNG 14:5 20:4;NPL 14:35 20:35;AFG 14:50 20:50;YEM 18:20 26:30;LUX 14:.3 20:.3;OMN 14:1 70:3;BTN 14:.5 70:3;ISR 48:30;EST 18:20 20:75 23:16;LVA 18:20 20:75 23:20;LTU 18:15 20:48 23:20;POL 18:80 20:700 23:270;CZE 18:60 20:150;FIN 18:80 20:35;HUN 18:60 20:35;ARM 18:30 20:30;GEO 18:25 21:30;AZE 18:25 20:30;UKR 18:60`;

// ---------- alliances: name | from-to | members, each with its own dates if they differ
const EMPIRE_KIN = 'GBR,CAN,AUS,NZL,ZAF,IND';
export const PACTS = `
Triple Entente | 1914-1918.3.3 | GBR,FRA,RUS
Serbian guarantee | 1914-1917.11.7 | RUS,SRB,MNE
British Empire | 1914-1947.8.15 | ${EMPIRE_KIN}
Anglo-Japanese Alliance | 1914-1923.8.17 | GBR,JPN
Anglo-Portuguese Alliance | 1914- | GBR,PRT
Central Powers | 1914-1918.11.11 | DEU,AUT:-1918.11.3,TUR:1914.8.2-1918.10.30,BGR:1915.9.6-1918.9.29
Triple Alliance | 1914-1915.5.3 | DEU,AUT,ITA
Belgian guarantee | 1914-1940.5.28 | GBR,BEL
Franco-Belgian Accord | 1920.9.7-1936.3.6 | FRA,BEL
Franco-Polish Alliance | 1921.2.19-1940.6.25 | FRA,POL
Little Entente | 1921.8.14-1938.9.30 | CZE,ROU,SRB
Franco-Czechoslovak Treaty | 1924.1.25-1938.9.30 | FRA,CZE
Polish-Romanian Alliance | 1921.3.3-1939.9.17 | POL,ROU
Balkan Pact | 1934.2.9-1940.10.28 | GRC,TUR,ROU,SRB
Franco-Soviet Treaty | 1935.5.2-1938.9.30 | FRA,RUS
Soviet-Mongolian Pact | 1921.11.5-1992 | RUS,MNG,TVA:-1944.10.11
Tokyo bloc | 1932.3.1-1945.8.22 | JPN,MAN,MEN
Pact of Steel | 1939.5.22-1943.9.8 | DEU,ITA
Axis | 1940.9.27-1945.5.8 | DEU,ITA:-1943.9.8,JPN,HUN:1940.11.20-1945.4.4,ROU:1940.11.23-1944.8.23,SVK,BGR:1941.3.1-1944.9.8,HRV:1941.6.15-1945.5.8,FIN:1941.6.25-1944.9.19,THA:1941.12.21-1945.8.16
German-Slovak Treaty | 1939.3.23-1940.9.27 | DEU,SVK
Anglo-Polish Alliance | 1939.8.25-1945.7.6 | GBR,POL
Entente Cordiale | 1919.6.28-1940.7.3 | GBR,FRA
Allied Powers | 1942.1.1-1946.3.5 | USA,GBR,RUS,CHN,CAN,AUS,NZL,ZAF,IND,POL,NLD,BEL,NOR,LUX,GRC,SRB,CZE:1945.5.9-1946.3.5,FRA:1943.6.3-1946.3.5,BRA:1942.8.22-1946.3.5,MEX:1942.5.22-1946.3.5,PHL,CHC:-1945.9.2
Rio Pact | 1947.9.2- | USA,ARG,BOL,BRA,CHL,COL,CRI,CUB:-1960,DOM,GTM,HTI,HND,MEX:-2002,NIC:-1979,PAN,PER,PRY,SLV,URY,VEN:-1999
NATO | 1949.4.4- | USA,GBR,CAN,FRA,BEL,NLD,LUX,DNK,NOR,ISL,ITA,PRT,GRC:1952.2.18-,TUR:1952.2.18-,DEU:1955.5.6-,ESP:1982.5.30-,CZE:1999.3.12-,HUN:1999.3.12-,POL:1999.3.12-,BGR:2004.3.29-,EST:2004.3.29-,LVA:2004.3.29-,LTU:2004.3.29-,ROU:2004.3.29-,SVK:2004.3.29-,SVN:2004.3.29-,ALB:2009.4.1-,HRV:2009.4.1-,MNE:2017.6.5-,MKD:2020.3.27-,FIN:2023.4.4-,SWE:2024.3.7-
Eastern Bloc | 1945.5.9-1955.5.14 | RUS,POL,CZE,HUN,ROU,BGR,ALB,DDR:1949.10.7-
Warsaw Pact | 1955.5.14-1991.7.1 | RUS,POL,CZE,HUN,ROU,BGR,DDR:-1990.9.24,ALB:-1961.12.3
Sino-Soviet Treaty | 1950.2.14-1961.10 | RUS,CHN
Soviet-North Korean Treaty | 1948.9.9-1991.9 | RUS,PRK
China-North Korea treaty | 1949.10.1- | CHN,PRK
ANZUS | 1951.9.1- | USA,AUS,NZL
US-Japan treaty | 1952.4.28- | USA,JPN
US-Korea treaty | 1950.6.27- | USA,KOR
US-Philippines treaty | 1946.7.4- | USA,PHL
Taiwan treaty | 1954.12.2-1980 | USA,TWN
SEATO | 1954.9.8-1977.6.30 | USA,GBR,FRA,AUS,NZL,PAK:-1973,PHL,THA,RVN:1955.10.26-1975.4.30
CENTO | 1955.2.24-1979.3.12 | GBR,TUR,PAK,IRN,IRQ:-1958.7.14
Arab League | 1948.5.15-1979.3.26 | EGY,SYR:-1958.2.1,SYR:1961.9.28-,JOR,IRQ,LBN,SAU,YEM
Soviet-Cuban ties | 1960.12.19-1991.9 | RUS,CUB
Soviet-Vietnamese Treaty | 1955-1991.12.26 | RUS,VNM
Malayan defence pact | 1957.10.12- | GBR,MYS,SGP:1965.8.9-,AUS:1971.11.1-,NZL:1971.11.1-
Indo-Soviet Treaty | 1971.8.9-1991.12.26 | RUS,IND
US-Israel ties | 1967.6.10- | USA,ISR
Soviet-Syrian Treaty | 1980.10.8-1991.12.26 | RUS,SYR
Gulf Cooperation Council | 1981.5.25- | SAU,ARE,QAT,KWT,BHR,OMN
Gulf coalition | 1990.8.8-1991.4.11 | USA,GBR,FRA,SAU,KWT,EGY,SYR,ARE,QAT,BHR,OMN,CAN,ITA
EU | 1999.5.1- | BEL,DNK,DEU,FIN,FRA,GRC,IRL,ITA,LUX,NLD,AUT,PRT,SWE,ESP,GBR:-2020.1.31,CYP:2004.5.1-,CZE:2004.5.1-,EST:2004.5.1-,HUN:2004.5.1-,LVA:2004.5.1-,LTU:2004.5.1-,MLT:2004.5.1-,POL:2004.5.1-,SVK:2004.5.1-,SVN:2004.5.1-,BGR:2007.1.1-,ROU:2007.1.1-,HRV:2013.7.1-
CSTO | 1992.5.15- | RUS,BLR,KAZ,KGZ,TJK,ARM:-2024.2.23,UZB:-1999.4.2,GEO:1993.12.9-1999.4.2,AZE:1993.9.24-1999.4.2
Sahel Alliance | 2023.9.16- | MLI,BFA,NER
Pacific Compact | 1994.10.1- | USA,PLW,FSM,MHL
Russia-North Korea pact | 2024.6.19- | RUS,PRK
Saudi-Pakistani pact | 2025.9.17- | SAU,PAK
Turkey-Azerbaijan pact | 1992- | TUR,AZE
Turkish guarantee | 1974.8.16- | TUR,CYN
India-Bhutan treaty | 1949.8.8- | IND,BTN`;

// ---------- wars under way: name | from-to | side one | side two, with dates where someone came late or left early
export const WARS = `
World War I | 1914.7.28-1918.11.11 | DEU:1914.8.1-,AUT:-1918.11.3,TUR:1914.11.2-1918.10.30,BGR:1915.10.14-1918.9.29 | FRA:1914.8.3-,RUS:1914.8.1-1917.12.15,SRB,MNE:1914.8.5-1916.1.25,BEL:1914.8.4-,GBR:1914.8.4-,CAN:1914.8.4-,AUS:1914.8.4-,NZL:1914.8.4-,ZAF:1914.8.4-,IND:1914.8.4-,JPN:1914.8.23-,ITA:1915.5.23-,PRT:1916.3.9-,HJZ:1916.6.10-,ROU:1916.8.27-1917.12.9,USA:1917.4.6-,CUB:1917.4.7-,GRC:1917.6.27-,THA:1917.7.22-,CHN:1917.8.14-,BRA:1917.10.26-
Saudi-Rashidi War | 1914-1921.11.2 | SAU | JSH
Polish-Soviet War | 1919.2.14-1920.10.18 | POL | RUS
Greco-Turkish War | 1919.5.15-1922.10.11 | GRC | TUR
Franco-Turkish War | 1918.12.7-1921.10.20 | FRA | TUR
Turkish-Armenian War | 1920.9.24-1920.12.2 | TUR | ARM
Hejaz War | 1924.9.1-1925.12.19 | SAU | HJZ
Chinese Civil War | 1930-1935.12.25 | CHN | CHC:1935.10.19-
Chaco War | 1932.9.9-1935.6.12 | BOL | PRY
Second Italo-Ethiopian War | 1935.10.3-1936.5.9 | ITA | ETH
Spanish Civil War | 1936.7.18-1939.4.1 | SPN | ESP
Sino-Japanese War | 1937.7.7-1941.12.7 | JPN,MAN,MEN:1937.10.28- | CHN,CHC
Winter War | 1939.11.30-1940.3.13 | RUS | FIN
World War II | 1939.9.1-1945.5.8 | DEU,SVK,ITA:1940.6.10-1943.9.8,HUN:1941.4.11-1945.4.4,ROU:1941.6.22-1944.8.23,BGR:1941.12.13-1944.9.8,FIN:1941.6.25-1944.9.19,HRV:1941.6.15- | POL,GBR:1939.9.3-,FRA:1939.9.3-1940.6.25,FRA:1942.11.11-,AUS:1939.9.3-,NZL:1939.9.3-,IND:1939.9.3-,ZAF:1939.9.6-,CAN:1939.9.10-,DNK:1940.4.9-,NOR:1940.4.9-,BEL:1940.5.10-,NLD:1940.5.10-,LUX:1940.5.10-,GRC:1940.10.28-,SRB:1941.4.6-,RUS:1941.6.22-,USA:1941.12.11-,BRA:1942.8.22-,MEX:1942.5.22-,ITA:1943.10.13-,ROU:1944.8.25-,BGR:1944.9.9-
Pacific War | 1941.12.7-1945.9.2 | JPN,MAN:-1945.8.18,MEN:-1945.8.18,THA:1942.1.25-1945.8.16 | USA,GBR,AUS,NZL,CAN,IND,CHN,NLD,ZAF,CHC,RUS:1945.8.9-
Chinese Civil War | 1946.6.26-1949.12.7 | CHN:-1949.10.1,TWN:1949.10.1- | CHC:-1949.10.1,CHN:1949.10.1-
Indo-Pakistani War | 1947.10.22-1949.1.1 | IND | PAK
Arab-Israeli War | 1948.5.15-1949.3.10 | ISR | EGY,JOR,SYR,LBN,IRQ
Korean War | 1950.6.25-1953.7.27 | PRK,CHN:1950.10.19- | KOR,USA,CAN,AUS,TUR,PHL,THA
Vietnam War | 1955.11.1-1975.4.30 | VNM | RVN,USA:1965.3.8-1973.1.27,KOR:1965.10-1973.1.27,AUS:1965.6-1972.12,THA:1967-1972,PHL:1966-1969
Suez Crisis | 1956.10.29-1956.11.7 | ISR,GBR,FRA | EGY
Sino-Indian War | 1962.10.20-1962.11.21 | CHN | IND
Second Kashmir War | 1965.8.5-1965.9.23 | PAK | IND
Six-Day War | 1967.6.5-1967.6.10 | ISR | EGY,JOR,SYR
Bangladesh War | 1971.12.3-1971.12.16 | IND | PAK
Yom Kippur War | 1973.10.6-1973.10.25 | EGY,SYR | ISR
Ogaden War | 1977.7.13-1978.3.15 | SOM | ETH
Uganda-Tanzania War | 1978.10.9-1979.4.11 | UGA | TZA
Sino-Vietnamese War | 1979.2.17-1979.3.16 | CHN | VNM
Toyota War | 1978.1-1987.9.11 | LBY | TCD
Iran-Iraq War | 1980.9.22-1988.8.20 | IRQ | IRN
Falklands War | 1982.4.2-1982.6.14 | ARG | GBR
Gulf War | 1990.8.2-1991.2.28 | IRQ | KWT,USA:1991.1.17-,GBR:1991.1.17-,FRA:1991.1.17-,SAU:1991.1.17-,EGY:1991.1.17-,ARE:1991.1.17-,CAN:1991.1.17-,ITA:1991.1.17-
Croatian War | 1991.6.27-1995.11.12 | SRB | HRV,BIH:1992.4.6-
Karabakh War | 1992.1-1994.5.12 | ARM | AZE
Eritrean-Ethiopian War | 1998.5.6-2000.6.18 | ERI | ETH
Second Congo War | 1998.8.2-2003.7.18 | RWA,UGA,BDI | COD,AGO,ZWE,NAM
Kosovo War | 1999.3.24-1999.6.10 | USA,GBR,FRA,DEU,ITA,CAN,NLD,ESP,TUR | SRB
Iraq War | 2003.3.20-2003.5.1 | USA,GBR,AUS,POL,KWT | IRQ
Russo-Georgian War | 2008.8.7-2008.8.12 | RUS | GEO
Second Karabakh War | 2020.9.27-2020.11.10 | AZE | ARM
Russo-Ukrainian War | 2022.2.24- | RUS | UKR`;

// ---------- offensives that began with the war: when | country | name | divisions | towns on the way
export const PLANS = `
1914.8.1-1914.8.15 | DEU | The Schlieffen Plan | 45 | Cologne,Liège,Brussels,Mons,Amiens
1914.8.1-1914.8.15 | DEU | The Schlieffen Plan | 35 | Cologne,Liège,Namur,Charleroi,Reims
1914.8.1-1914.8.15 | DEU | The Ardennes Advance | 25 | Cologne,Arlon,Reims`;

// ---------- who dislikes (or likes) whom: from-to: A B score, -100 to 100
export const VIEWS = `
1914-1919: DEU FRA -85,DEU GBR -55,DEU RUS -65,AUT SRB -95,AUT RUS -70,AUT ITA -45,TUR RUS -65,TUR GRC -70,TUR BGR -30,BGR SRB -70,BGR GRC -55,BGR ROU -55,USA MEX -50,SAU HJZ -65,SAU TUR -40
1914-1932: SAU JSH -90,PER CHL -55,BOL CHL -50,BOL PRY -55,JPN CHN -60,RUS JPN -40
1919-1946: DEU POL -72,DEU FRA -75,HUN ROU -75,HUN CZE -72,HUN SRB -60,ITA SRB -58,BGR SRB -55,BGR GRC -55,BGR ROU -40,RUS POL -75,RUS ROU -62,RUS FIN -55,RUS EST -50,RUS LVA -50,RUS LTU -45,RUS JPN -70,RUS GBR -45,LTU POL -65,POL CZE -40,JPN CHN -95,GRC ALB -35,IRL GBR -45,PER ECU -60,COL PER -40
1920-1936: TUR GRC -55,TUR ARM -80,TUR FRA -35
1933-1946: DEU RUS -80,DEU GBR -60,DEU CZE -70,DEU AUT -40,ITA ETH -85,ITA GRC -60,ITA FRA -50,ITA GBR -50,JPN USA -70,JPN GBR -60,JPN NLD -45,CHC CHN -70,DEU USA -55,ESP SPN -100,DEU ITA 60,DEU JPN 45,ITA JPN 35,DEU SPN 55,ITA SPN 55
1939.8.23-1941.6.22: DEU RUS -35
1946-1991.12.26: USA RUS -82,GBR RUS -65,FRA RUS -55,DEU RUS -70,TUR RUS -60,NOR RUS -45,JPN RUS -55,DEU DDR -72,DEU POL -45,DEU CZE -40,SRB ALB -55,GRC ALB -45,GRC BGR -45,ITA SRB -30,FIN RUS -20,ARG CHL -50
1948-1979: ISR EGY -92,ISR JOR -62
1948-: ISR SYR -80,ISR LBN -60,ISR IRQ -70,IND PAK -90,KOR PRK -95,PAK AFG -50,PRK JPN -70
1949.10-1972: CHN USA -80
1949.10-: CHN TWN -92
1949-1963: IDN NLD -72
1954-1975: VNM RVN -96
1955-: GRC TUR -55
1959-: CHN IND -60
1960-1991.9: CUB USA -90
1960-1991: ETH SOM -85,VNM USA -75
1961-1989: CHN RUS -68,CHN MNG -40
1962-1967: SAU EGY -60,SAU YEM -45,IDN MYS -80
1963-: DZA MAR -65
1965-1994: ZAF AGO -72,ZAF MOZ -62,ZAF ZMB -50,ZWE ZMB -50,ZAF TZA -45
1969-2003: IRN IRQ -82,IRQ KWT -55,IRQ SYR -60,IRQ ISR -80
1974-1991: LBY EGY -60,LBY TCD -70,LBY USA -65,LBY TUN -40
1975-1991: CHN VNM -78,KHM VNM -80,KHM THA -55,VNM THA -45
1976-1990: ARG GBR -72
1979-: IRN USA -86,IRN ISR -92,IRN SAU -50
1990-2003: IRQ USA -88,IRQ GBR -70,IRQ SAU -70
1991-2001: SRB HRV -88,SRB BIH -80,HRV BIH -35,SRB SVN -40,SRB USA -50,SRB ALB -70
1991-: ARM AZE -80,GEO RUS -50,GRC MKD -30,CYP TUR -75,CYP CYN -70
1992-2014: RUS USA -30,RUS EST -40,RUS LVA -40,RUS UKR -20
1993-: ETH ERI -60,SDN SSD -45,SDN TCD -45,COD RWA -80,BDI RWA -55
2008-: SRB XKX -85,PRK USA -80,CHN JPN -58,CHN PHL -55,CHN VNM -35,CHN USA -50
2014.3-: RUS UKR -95,RUS POL -72,RUS EST -70,RUS LVA -70,RUS LTU -70,RUS FIN -58,RUS ROU -52,RUS GBR -70,RUS USA -55,RUS DEU -55,RUS FRA -52,RUS MDA -55,BLR POL -55,BLR LTU -55,BLR UKR -65,USA UKR 35,POL UKR 45,GBR UKR 60,FRA UKR 55,DEU UKR 55,SAU YEM -60,ISR YEM -65,ISR PSE -85,TUR ISR -45,EGY ETH -55,MAR ESH -90,SOM SOL -75
2018-: VEN GUY -70,VEN COL -40,VEN USA -50,MLI DZA -45,NER NGA -30,NER BEN -35,BFA CIV -40,KGZ TJK -35,SDN ARE -50,THA KHM -70,CUB USA -60,CUB VEN 40,CHN RUS 50,RUS IRN 45,RUS SRB 40,RUS IND 30,CHN PAK 65,IND ISR 40,USA TWN 55,EGY SAU 40,TUR PAK 55,TUR SOM 45,IND ARM 30,FRA ARM 40
1914-: GRC CYP 85,USA GBR 45,USA CAN 55,USA FRA 35,USA SAU 30`;

// ---------- peoples without a state of their own: name | adjective | colour | flag | where | restlessness by year (0-100)
export const REGIONS = `
Catalonia | Catalan | #e2b13c | h:#fcdd09,#da121a,#fcdd09,#da121a,#fcdd09,#da121a,#fcdd09,#da121a,#fcdd09 | ESP:Barcelona|Girona|Lleida|Tarragona | 14:25 34:55 75:35 110:30 117:60 125:30
Basque Country | Basque | #4f9b63 | f:#d52b1e;x:#009b48,.18;k:#fff,.13,.5 | ESP:Biscay|Gipuzkoa|Araba / Álava|Navarre | 14:20 36:45 75:60 100:45 125:20
Galicia | Galician | #7fb5d6 | f:#fff;d:#5cb0e0,0 0,.12 0,1 .88,1 1,.88 1,0 .12 | ESP:A Coruña|Lugo|Ourense|Pontevedra | 14:10 125:12 | Santiago de Compostela
Scotland | Scottish | #3f6fb5 | f:#005eb8;x:#fff,.2 | @scotland&GBR | 14:8 75:18 114:50 125:42 | Edinburgh
Wales | Welsh | #4b9a57 | h:#fff,#00ab39;s:#d30731,.5,.5,.32,6 | @wales&GBR | 14:8 125:22
Northern Ireland | Northern Irish | #6aa06a | f:#fff;k:#c8102e,.2,.5;s:#fff,.5,.5,.2,6;s:#c8102e,.5,.5,.12,6 | @ulster&GBR | 14:55 22:45 69:80 98:40 125:25
Brittany | Breton | #6d7f91 | h:#111,#fff,#111,#fff,#111,#fff,#111,#fff,#111;r:#fff,0,0,.4,.44 | FRA:Finistère|Côtes-d'Armor|Morbihan|Ille-et-Vilaine | 14:8 125:12
Corsica | Corsican | #b8a27a | f:#fff;o:#111,.5,.5,.24;r:#fff,.36,.4,.28,.06 | FRA:Corse-du-Sud|Haute-Corse | 14:12 75:35 125:30
Flanders | Flemish | #dcc04a | f:#ffde00;s:#111,.5,.5,.36,7 | BEL:West Flanders|East Flanders|Antwerp|Limburg|Flemish Brabant | 14:20 125:35
Wallonia | Walloon | #c9853f | f:#ffde00;s:#d00,.5,.5,.32,6 | BEL:Hainaut|Namur|Liège|Luxembourg|Walloon Brabant | 14:10 125:15
Bavaria | Bavarian | #7aa7d9 | h:#fff,#0098d4 | DEU:Bavaria | 14:12 19:45 25:15 125:12
Sardinia | Sardinian | #c96f5c | f:#fff;k:#d00,.2,.5 | ITA:Sassari|Nuoro|Cagliari|Olbia-Tempio|Ogliastra|Oristano|Carbonia-Iglesias|Medio Campidano | 14:12 125:15
Sicily | Sicilian | #d6a13d | d:#d8232a,0 0,1 0,0 1;d:#ffd200,1 0,1 1,0 1;s:#8a5a1a,.5,.5,.16,3 | ITA:Palermo|Catania|Messina|Trapani|Agrigento|Enna|Caltanissetta|Ragusa|Syracuse | 14:15 43:45 50:20 125:12
Veneto | Venetian | #b04a4a | f:#a3192d;s:#ffd200,.5,.5,.3,8 | ITA:Venice|Verona|Vicenza|Padua|Treviso|Belluno|Rovigo | 14:10 95:25 125:15 | Venice
Silesia | Silesian | #c9a23f | h:#ffd200,#0098d4 | POL:Silesian Voivodeship|Opole Voivodeship | 14:20 21:50 125:10
Transnistria | Transnistrian | #8d6f9c | h:#d00,#090,#d00 | MDA:Stîngă Nistrului|Camenca|Grigoriopol | 88:20 92:85 125:55
Crimea | Crimean | #7f9ec4 | h:#1f5fbf*.6,#fff*2.4,#d8232a*.6 | UKR:Autonomous Republic of Crimea | 14:20 91:45 125:40 | Simferopol
Republika Srpska | Bosnian Serb | #a2655f | h:#c6363c,#0c4076,#fff;o:#fff,.5,.5,.12 | BIH:Banja Luka|Doboj|Bijeljina|Vlasenica|Trebinje|Foča|Sarajevo-Romanija | 90:70 95:40 125:35
Abkhazia | Abkhaz | #5f9a78 | h:#009639,#fff,#009639,#fff,#009639,#fff,#009639;r:#d00,0,0,.45,.43 | GEO:Abkhazia | 14:15 89:60 93:80 125:70
Chechnya | Chechen | #6fa050 | f:#00a550;r:#fff,0,.6,1,.08;r:#d00,0,.7,1,.08;r:#fff,0,.8,1,.08 | RUS:Chechen Republic | 14:50 44:60 60:25 91:85 100:80 125:35
Dagestan | Dagestani | #5d8f9c | h:#009846,#1f78b4,#d8232a | RUS:Republic of Dagestan | 14:40 91:45 125:32
Tatarstan | Tatar | #7f8f3f | h:#009846*3,#fff*.5,#d8232a*3 | RUS:Republic of Tatarstan|Bashkortostan | 14:20 91:55 125:18
Yakutia | Yakut | #7ab8d8 | f:#0099d8;r:#fff,0,.75,1,.05;r:#d00,0,.8,1,.05;r:#00a651,0,.85,1,.15;o:#fff,.5,.38,.2 | RUS:Sakha Republic | 14:10 91:30 125:15
Buryatia | Buryat | #6d86c4 | h:#0052b4*2,#fff,#ffda44;o:#ffda44,.12,.28,.08 | RUS:Republic of Buryatia | 14:10 91:20 125:14
Siberia | Siberian | #9ab7a0 | h:#fff,#1a7a3a | RUS:Novosibirsk|Omsk|Tomsk|Kemerovo|Altay|Krasnoyarsk Krai|Irkutsk|Republic of Khakassia|Gorno-Altay|Tyumen | 14:15 18:55 25:10 125:10
Far Eastern Republic | Far Eastern | #5a7fae | f:#d00;r:#0052b4,0,0,.45,.5 | RUS:Primorsky Krai|Khabarovsk Krai|Amur|Jewish|Zabaykalsky Krai | 14:10 20:60 25:10 125:12
Karelia | Karelian | #8ab4a8 | h:#d00,#0095d9,#009846 | RUS:Karelia | 14:10 18:35 125:8
Kurdistan | Kurdish | #c8803a | h:#d8232a,#fff,#1a8a3a;z:#ffc72c,.5,.5,.26,14;o:#ffc72c,.5,.5,.14 | TUR:Diyarbakır|Hakkâri|Şırnak|Van|Bitlis|Muş|Siirt|Batman|Mardin|Bingöl|Tunceli|Ağrı|Şanlıurfa+IRQ:Erbil|Duhok|Sulaymaniyah|Kirkuk+IRN:Kurdistan|West Azerbaijan|Kermanshah+SYR:Al-Hasakah | 14:40 25:65 45:40 75:55 91:75 117:60 125:45 | Erbil
Baluchistan | Baloch | #b07a4a | h:#d8232a,#1a8a3a;t:#0095d9;s:#fff,.14,.5,.13 | PAK:Balochistan+IRN:Sistan and Baluchestan | 14:25 48:50 73:60 125:60
Khalistan | Punjabi Sikh | #e08a2c | f:#ff9933;o:#1f3f8f,.5,.5,.2;o:#ff9933,.5,.5,.13 | IND:Punjab | 47:30 84:75 95:30 125:15 | Amritsar
Kashmir | Kashmiri | #5aa08c | h:#1a7a3a*4,#fff*.7,#1a7a3a*.7,#fff*.7,#1a7a3a*.7,#fff*.7,#1a7a3a*.7;r:#ff9933,0,0,.35,.5;c:#fff,.72,.28,.2 | IND:Jammu and Kashmir|Ladakh | 47:75 65:60 89:80 125:45
Assam | Assamese | #8fae4f | h:#d8232a,#ffd200,#1a7a3a | IND:Assam|Nagaland|Manipur|Mizoram|Meghalaya|Tripura|Arunachal Pradesh | 47:40 60:55 90:55 125:28
Tamil Nadu | Tamil | #c0563f | h:#111,#d00 | IND:Tamil Nadu | 47:20 65:45 125:12
Tamil Eelam | Tamil | #b8463a | f:#d00;o:#ffd200,.5,.5,.3;z:#111,.5,.5,.18,8 | LKA:Jaffna|Mannar|Mullaitivu|Vavuniya|Trincomalee|Batticaloa|Kilinochchi|Ampara | 48:20 83:80 109:70 110:20 125:15 | Jaffna
East Turkestan | Uyghur | #6fb2cf | f:#0099d8;c:#fff,.42,.5,.4;s:#fff,.6,.5,.15 | CHN:Xinjiang | 14:35 33:65 44:70 50:35 109:50 125:28
Inner Mongolia | Mongol | #8fa8c8 | h:#d8232a,#0066b3,#d8232a;o:#ffd200,.5,.5,.14 | CHN:Inner Mongolia | 14:30 37:45 50:15 125:12 | Hohhot
Hong Kong | Hong Konger | #d27a9a | f:#de2910;z:#fff,.5,.5,.28,5 | ~hongkong | 14:5 67:35 119:70 125:30
Shan State | Shan | #b0a04a | h:#ffd200,#1a8a3a,#d00;o:#fff,.5,.5,.2 | MMR:Shan State | 48:50 125:65
Kachin | Kachin | #7a9a5a | h:#d00,#1a8a3a;g:⚔,#fff,.5,.5,.5 | MMR:Kachin State | 48:40 62:60 125:70
Arakan | Rakhine | #8a7ab8 | h:#fff,#d00;o:#ffd200,.5,.5,.16 | MMR:Rakhine State | 48:35 125:72
Aceh | Acehnese | #a85a4a | f:#d00;r:#111,0,.1,1,.05;r:#111,0,.85,1,.05;c:#fff,.45,.5,.34;s:#fff,.6,.5,.12 | IDN:Aceh | 14:50 50:45 76:60 104:55 110:15 125:12
West Papua | Papuan | #7f9fc0 | h:#0066b3,#fff,#0066b3,#fff,#0066b3,#fff,#0066b3;r:#d00,0,0,.35,1;s:#fff,.17,.5,.2 | IDN:Papua|West Papua | 63:50 125:50
Bangsamoro | Moro | #6a9f5f | v:#1a7a3a*3,#fff,#ffd200,#d00;s:#ffd200,.25,.5,.2 | PHL:Lanao del Sur|Maguindanao|Sulu|Basilan | 14:45 72:75 114:45 125:22
Patani | Patani Malay | #5f9f8a | h:#d00,#1a7a3a;c:#fff,.5,.5,.34 | THA:Pattani|Yala|Narathiwat | 14:25 104:65 125:50
Ryukyu | Ryukyuan | #6db7c4 | h:#0066b3,#fff,#d00;s:#fff,.16,.18,.12 | JPN:Okinawa Prefecture | 14:12 45:35 72:30 125:18
Rojava | Rojavan | #d0a83a | h:#ffd200,#d00,#1a8a3a;s:#d00,.5,.2,.1 | SYR:Al-Raqqah | 14:10 112:60 125:45
Khuzestan | Ahwazi | #9aa85a | ${PANARAB};s:#1a8a3a,.5,.5,.14 | IRN:Khuzestan | 14:30 25:40 80:45 125:35
Cyrenaica | Cyrenaican | #7a7a7a | f:#111;c:#fff,.46,.5,.4;s:#fff,.6,.5,.12 | LBY:Butnan|Al Qubbah|Jabal al Akhdar|Marj|Benghazi|Ajdabiya|Kufra | 14:55 32:20 45:30 111:60 125:55
Kabylia | Kabyle | #7fae5a | h:#0095d9,#fff,#1a8a3a;z:#ffd200,.5,.5,.24,12 | DZA:Tizi Ouzou|Béjaïa|Bouïra | 14:15 54:60 63:50 80:45 125:35
Azawad | Tuareg | #c4a45a | h:#1a8a3a,#d00,#111;t:#ffd200 | MLI:Kidal|Gao|Tombouctou | 60:35 90:55 112:85 125:75
Biafra | Biafran | #8f5a4a | h:#d00,#111,#1a7a3a;z:#ffd200,.5,.6,.2,11 | NGA:Abia State|Anambra State|Ebonyi State|Enugu State|Imo State|Rivers State|Bayelsa State|Cross River State|Akwa Ibom State | 60:35 67:92 70:30 125:42 | Enugu
Ambazonia | Ambazonian | #5b8fc4 | h:#0066cc,#fff,#0066cc,#fff,#0066cc,#fff,#0066cc;r:#0066cc,0,0,.35,.43;o:#fff,.17,.2,.12 | CMR:Northwest|Southwest | 61:20 90:30 117:75 125:65 | Buea
Cabinda | Cabindan | #a06fae | h:#0066b3,#ffd200,#111 | AGO:Cabinda | 63:45 75:65 125:35
Katanga | Katangese | #b8784a | d:#d00,0 0,1 0,0 1;d:#fff,1 0,1 1,0 1;d:#1a8a3a,1 .12,1 1,.12 1 | COD:Katanga | 60:92 63:55 77:60 125:35
Zanzibar | Zanzibari | #6fb8a8 | h:#0095d9,#111,#1a8a3a | TZA:Unguja South | 64:45 125:28
Darfur | Darfuri | #a89a5a | h:#fff,#1a8a3a,#111,#d00 | SDN:North Darfur|South Darfur|East Darfur|Central Darfur | 14:35 56:30 103:85 125:80
Tigray | Tigrayan | #c05a4a | f:#d00;t:#ffd200,.7;s:#d00,.2,.5,.16 | ETH:Tigray | 14:20 43:45 75:65 91:55 120:90 125:55
Oromia | Oromo | #5f8f5a | h:#111,#d00,#fff;o:#1a8a3a,.5,.5,.16 | ETH:Oromia | 14:25 74:45 125:48
Ogaden | Ogadeni | #8fb0c8 | h:#1a8a3a,#fff,#d00;t:#0095d9;s:#fff,.14,.5,.12 | ETH:Somali | 14:25 63:55 77:85 125:32
Quebec | Québécois | #4a7fc4 | f:#003da5;k:#fff,.2,.5;g:⚜,#fff,.24,.24,.36;g:⚜,#fff,.76,.24,.36;g:⚜,#fff,.24,.78,.36;g:⚜,#fff,.76,.78,.36 | CAN:Quebec | 14:15 17:35 70:60 95:65 125:32 | Québec
Alberta | Albertan | #5a8fc0 | f:#005daa;r:#fff,.4,.3,.2,.4;r:#2a8a4a,.4,.52,.2,.18 | CAN:Alberta | 14:8 125:30 | Edmonton
Texas | Texan | #b0553f | h:#fff,#bf0a30;r:#002868,0,0,.333,1;s:#fff,.166,.5,.24 | USA:Texas | 14:8 125:20 | Austin
California | Californian | #c9a04a | f:#fff;r:#b71234,0,.86,1,.14;s:#b71234,.14,.2,.13;d:#7a4a1a,.3 .72,.33 .5,.45 .42,.62 .42,.72 .5,.74 .72,.66 .72,.62 .6,.44 .6,.4 .72 | USA:California | 14:6 125:16 | Sacramento
Alaska | Alaskan | #4a6fae | f:#0f204b;s:#ffb612,.76,.2,.09;s:#ffb612,.6,.34,.06;s:#ffb612,.5,.42,.06;s:#ffb612,.4,.5,.06;s:#ffb612,.3,.6,.06;s:#ffb612,.14,.62,.06;s:#ffb612,.34,.8,.06;s:#ffb612,.16,.8,.06 | USA:Alaska | 14:6 125:14 | Juneau
Hawaii | Hawaiian | #7fc0a8 | h:#fff,#d00,#003da5,#fff,#d00,#003da5,#fff,#d00;i:GBR,0,0,.45,.5 | USA:Hawaii | 14:25 125:16
Greenland | Greenlandic | #a8c8d8 | h:#fff,#d00;o:#d00,.36,.5,.33;d:#fff,.14 .5,.58 .5,.55 .66,.46 .78,.36 .83,.26 .78,.17 .66 | DNK:Qaasuitsup|Kujalleq|Sermersooq|Qeqqata|Northeast Greenland National Park | 14:4 79:15 125:30
Santa Cruz | Cruceño | #6aa85a | h:#1a8a3a,#fff,#1a8a3a | BOL:Santa Cruz|Beni|Pando|Tarija | 14:12 108:55 125:30
Zulia | Zulian | #5a9fc0 | h:#0066b3,#111;z:#ffd200,.5,.5,.24,16 | VEN:Zulia | 14:15 125:18
Rio Grande do Sul | Gaucho | #5fa06a | d:#1a8a3a,0 0,1 0,0 1;d:#ffd200,1 0,1 1,0 1;d:#d00,.62 0,1 0,.38 1,0 1 | BRA:Rio Grande do Sul|Santa Catarina|Paraná | 14:15 23:35 125:12
Araucania | Mapuche | #8a9a5a | h:#0066b3,#1a8a3a,#d00;o:#ffd200,.5,.5,.24;o:#111,.5,.5,.17 | CHL:Araucanía|Los Ríos|Los Lagos|Biobío | 14:25 125:35
Western Australia | West Australian | #d0a04a | f:#00247d;i:GBR,0,0,.5,.5;o:#ffd200,.76,.5,.22;o:#111,.76,.5,.11 | AUS:Western Australia | 14:10 33:55 45:10 125:8
Bougainville | Bougainvillean | #5a8fae | f:#0066b3;o:#111,.5,.5,.28;s:#d00,.5,.5,.2,7 | PNG:of Bougainville | 75:40 89:85 105:35 125:50`;

// ---------- how strongly peoples that later got (or once had) their own state want out: code year:restlessness
export const RESTLESS = `
IRL 14:55 16:70 19:92 22:0;POL 14:42 18:80 39:70 45:40;FIN 14:35 17:75 40:40;EST 14:22 17:55 40:55 60:38 88:85;LVA 14:22 17:55 40:55 60:35 88:82;LTU 14:26 17:55 40:62 53:50 60:35 88:92;UKR 14:20 18:65 22:35 33:50 41:48 50:42 60:18 89:55 91:72;BLR 14:8 18:35 89:28 91:42;GEO 14:22 18:65 24:50 40:18 89:85;ARM 14:45 18:70 40:15 89:70;AZE 14:18 18:60 40:15 90:78;MDA 14:18 18:55 41:45 60:18 89:72;KAZ 14:18 16:60 31:55 60:12 91:40;UZB 14:20 18:60 25:45 60:12 91:42;TKM 14:20 18:60 25:40 60:10 91:36;KGZ 14:18 16:65 25:35 60:10 91:42;TJK 14:16 25:40 60:10 91:46
CZE 14:38 18:85 39:65 45:30;SVK 14:20 18:60 38:55 60:12 92:62;HRV 14:32 18:60 30:55 39:60 50:15 71:45 91:92;BIH 14:55 18:50 41:50 50:10 91:80;SVN 14:24 18:55 50:8 91:92;MKD 14:45 25:50 41:55 50:12 91:62;XKX 14:50 45:45 68:50 81:62 98:95;MNE 18:45 41:65 50:6 91:30 106:60;HUN 14:16 18:72;ROU 14:36;SRB 14:40 41:80;GRC 14:40 41:75;ALB 39:55;NOR 40:55;DNK 40:45;NLD 40:48;BEL 14:55 40:48;LUX 40:35;FRA 14:35 40:50;ETH 36:72;ISL 14:25 44:0;CYP 14:18 31:45 33:30 50:52 55:82 60:20 74:60;MLT 14:12 58:35
IND 14:22 19:48 30:55 42:66;PAK 14:18 30:35 39:36 46:75;BGD 14:18 42:45 52:42 60:46 66:62 71:95;LKA 14:10 47:25;MMR 14:24 30:50 36:40 45:60;MYS 14:12 45:26 48:55 55:30 63:22;SGP 14:8 55:45;IDN 14:18 26:50 30:38 41:46 45:92;PHL 14:30 34:20 41:26 42:75;VNM 14:32 30:55 30:58 33:40 40:46 41:62 46:92 54:50 63:62 75:55;LAO 14:16 41:25 46:50;KHM 14:14 42:20 46:42;KOR 14:42 19:75 30:40 45:35;PRK 14:42 19:75 30:40 45:20;TWN 14:32 30:25 47:55 49:20;MNG 14:20;TLS 14:15 56:20 59:35 76:88 99:98;PNG 14:10 73:20
IRQ 14:26 20:82 30:35;SYR 14:36 25:78 36:50 45:75;LBN 14:32 25:35 43:62;JOR 14:22 21:25;ISR 14:15 36:45 46:78;PSE 14:16 36:75 47:65 67:60 88:82 100:85 123:88;SAU 14:40;YEM 14:50;KWT 14:8 90:70;QAT 14:8;BHR 14:10 56:30;ARE 14:10;EGY 14:36 19:85
MAR 14:58 21:80 34:35 46:46 53:78;DZA 14:28 39:38 45:62 54:92;TUN 14:22 38:45 46:50 52:78;LBY 14:72 32:30 43:35;SDN 14:16 24:45 53:55;SSD 14:20 50:35 55:68 63:72 83:85 105:80 111:98;ERI 14:12 50:30 52:35 61:62 75:80 91:97;SOM 14:42 20:35 45:35;SOL 14:55 20:25 45:30 88:85;DJI 14:15 67:45;KEN 14:18 46:34 52:82 60:45;UGA 14:12 46:18 55:28;TZA 14:20 55:28;RWA 14:12 55:25 59:55;BDI 14:12 59:42;COD 14:16 55:30 59:72;COG 14:14 58:35;GAB 14:8;CAF 14:16 28:50 58:25;TCD 14:20 58:25;CMR 14:18 46:30 55:62 60:35;NGA 14:14 50:35;NER 14:18 58:22;MLI 14:18 58:28;BFA 14:18 58:22;SEN 14:10 58:28;GIN 14:14 52:30 57:62;CIV 14:16 49:42;GHA 14:12 44:24 48:55;TGO 14:12 57:30;BEN 14:14 57:28;SLE 14:12 55:30;GMB 14:8;GNB 14:22 58:32 63:88;GNQ 14:14 55:22 63:42;MRT 14:20 58:28;AGO 14:22 57:32 61:82;MOZ 14:18 60:36 64:82;ZMB 14:12 56:28 60:50;ZWE 14:16 58:36 64:55;MWI 14:16 55:28 59:55;BWA 14:6;LSO 14:8;SWZ 14:6;NAM 14:38 20:25 66:55 88:70;MDG 14:16 40:26 47:85 55:42;MUS 14:6;COM 14:8;SYC 14:6;CPV 14:12 70:35;STP 14:12 70:35;ESH 14:20 73:70 76:80 91:60 125:48
CYN 74:20;JAM 14:12 38:42;TTO 14:10 37:40;GUY 14:10 53:42;SUR 14:8;BLZ 14:8;BRB 14:10 37:35;BHS 14:6;DEU 20:60 39:85 45:18 53:42 61:28 88:45 89:90;JPN 45:14;AUT 38:25 45:12;CHN 31:58 45:45 46:12;YMD 14:20 50:26 55:45 63:72 67:20 94:45 100:25 125:55;HJZ 14:45 16:80 26:30 40:8;TVA 14:20 44:18 91:25 125:10;TIB 14:20 51:55 59:85 60:45 89:60 108:65 125:35`;

// ---------- land whose people felt they belonged to another country than today's: from-to | area | code
export const CORES = `
-1945.5.8 | ~pl-de37+~danzig+RUS:Kaliningrad+~memel | DEU
-1945.5.9 | CZE&!~cz-rump | DEU
-1944.9.19 | ~fi-karelia+~petsamo | FIN
-1945.8.25 | ~karafuto | JPN
-1922.9.13 | TUR:İzmir | GRC
1945.5.8- | RUS:Kaliningrad | RUS`;

// ---------- leaders the data file does not have: code | from name ...
export const LEADERS = `
IND 1910.11.23 Lord Hardinge|1916.4.4 Lord Chelmsford|1921.4.2 Lord Reading|1926.4.3 Lord Irwin|1931.4.18 Lord Willingdon|1936.4.18 Lord Linlithgow|1943.10.1 Lord Wavell|1947.2.21 Lord Mountbatten
CAN 1911.10.10 Borden;AUS 1914.9.17 Fisher|1915.10.27 Hughes;NZL 1912.7.10 Massey;ZAF 1910.5.31 Botha
CHC 1935.1.15 Mao Zedong;CHN 1937.12.14 Chiang Kai-shek|1940.3.31 Chiang Kai-shek|1944.11.21 Chiang Kai-shek;DEU 1945.5.23 Allied Control Council;SPN 1936.10.1 Franco;MAN 1932.3.9 Puyi;MEN 1937.10.28 Demchugdongrub;TIB 1913.2 Thubten Gyatso|1934.1 Reting Rinpoche|1940.2.22 Tenzin Gyatso;TVA 1932 Salchak Toka;HJZ 1916.6.10 Hussein bin Ali|1924.10.3 Ali bin Hussein;JSH 1910 Saud bin Abdulaziz;DZG 1920.12 Heinrich Sahm|1933.6 Hermann Rauschning|1934.11 Arthur Greiser;HRV 1941.4.10 Ante Pavelić;SVK 1939.3.14 Jozef Tiso;SAU 1902 Ibn Saud;KWT 1977.12.31 Jaber Al-Ahmad Al-Sabah|1990.8.3 Jaber Al-Ahmad Al-Sabah
USA 2017.1.20 Donald Trump|2021.1.20 Joe Biden|2025.1.20 Donald Trump;GBR 2016.7.13 Theresa May|2019.7.24 Boris Johnson|2022.9.6 Liz Truss|2022.10.25 Rishi Sunak|2024.7.5 Keir Starmer;FRA 1942.11.11 Henri Giraud|1943.6.3 Charles de Gaulle|2017.5.14 Emmanuel Macron;DEU 2021.12.8 Olaf Scholz|2025.5.6 Friedrich Merz;JPN 2020.9.16 Yoshihide Suga|2021.10.4 Fumio Kishida|2024.10.1 Shigeru Ishiba;ITA 2016.12.12 Paolo Gentiloni|2018.6.1 Giuseppe Conte|2021.2.13 Mario Draghi|2022.10.22 Giorgia Meloni;BRA 2016.8.31 Michel Temer|2019.1.1 Jair Bolsonaro|2023.1.1 Lula da Silva;KOR 2017.5.10 Moon Jae-in|2022.5.10 Yoon Suk Yeol;UKR 2019.5.20 Volodymyr Zelenskyy`;
/** Names in the data file that read better in full. */
export const FULLNAMES: Record<string, string> = Object.fromEntries(`Roosevelt, F.=Franklin D. Roosevelt|G.H.W. Bush=George H. W. Bush|G.W. Bush=George W. Bush|Obama=Barack Obama|Wilson=Woodrow Wilson|Truman=Harry S. Truman|Eisenhower=Dwight D. Eisenhower|Kennedy=John F. Kennedy|Nixon=Richard Nixon|Carter=Jimmy Carter|Reagan=Ronald Reagan|Clinton=Bill Clinton|Hitler=Adolf Hitler|Stalin=Joseph Stalin|Churchill=Winston Churchill|Mussolini=Benito Mussolini|Lenin=Vladimir Lenin|Khrushchev=Nikita Khrushchev|Brezhnev=Leonid Brezhnev|Gorbachev=Mikhail Gorbachev|Yeltsin=Boris Yeltsin|Putin=Vladimir Putin|Thatcher=Margaret Thatcher|De Gaulle=Charles de Gaulle|Tito=Josip Broz Tito|Asquith=H. H. Asquith|Lloyd-George=David Lloyd George|Chamberlin=Neville Chamberlain|Atlee=Clement Attlee|MacMillan=Harold Macmillan|Adenauer=Konrad Adenauer|Kohl=Helmut Kohl|Merkel=Angela Merkel|Franco=Francisco Franco|Castro=Fidel Castro|Nasser=Gamal Abdel Nasser|Nehru=Jawaharlal Nehru|Petain=Philippe Pétain|Daladier=Édouard Daladier|Francis Joseph I=Franz Joseph I|Joshua (Lij Yasu)=Lij Iyasu|Yuan Shih-kai=Yuan Shikai|Viviani=René Viviani|baron de Broqueville Charles=Charles de Broqueville|Selassie=Haile Selassie|Ataturk=Mustafa Kemal Atatürk|Inonu=İsmet İnönü|Smigly-Rydz=Edward Śmigły-Rydz|Benes=Edvard Beneš|Baldwin=Stanley Baldwin|Laval=Pierre Laval|Salandra=Antonio Salandra|Okuma=Ōkuma Shigenobu|M. Abe=Nobuyuki Abe|Okada=Keisuke Okada|Etter=Philipp Etter|Borden=Robert Borden|Hoffman=Arthur Hoffmann|Lucco=Ramón Barros Luco|Menocal=Mario García Menocal|Zahle=Carl Theodor Zahle|Dato y Iradier=Eduardo Dato|Konstantinos I=Constantine I|Sultan Ahmad=Ahmad Shah Qajar|Huerta=Victoriano Huerta|Nikola I Petrovic-Njegos=Nicholas I|van der Linden=Pieter Cort van der Linden|Knudsen=Gunnar Knudsen|Chandra Rana=Chandra Shumsher Rana|Massey=William Massey|Benavides=Óscar Benavides|Benavidez=Óscar Benavides|Arriaga=Manuel de Arriaga|Alexander=Alexander I|Hammarskjold=Hjalmar Hammarskjöld|Jose Batlle y Ordonez=José Batlle y Ordóñez|Gomez=Juan Vicente Gómez|Botha=Louis Botha|H. R. da Fonseca=Hermes da Fonseca|de la Plaza=Victorino de la Plaza|Montes=Ismael Montes|Zogu=Zog I|Justo=Agustín Justo|Lyons=Joseph Lyons|Schuschnigg=Kurt Schuschnigg|van ZeeLand=Paul van Zeeland|Tejada Sorzano=José Luis Tejada|Vargas=Getúlio Vargas|King=W. L. Mackenzie King|Meyer=Albert Meyer|Alessandri y Palma=Arturo Alessandri|Lopez Pumarejo=Alfonso López|Stauning=Thorvald Stauning|Portela=Manuel Portela|Pats=Konstantin Päts|Svinhufud=Pehr Evind Svinhufvud|Demertzis=Konstantinos Demertzis|Ubico Castaneda=Jorge Ubico|Vincent=Sténio Vincent|Horthy=Miklós Horthy|de Valera=Éamon de Valera|Reza Khan=Reza Shah|Smetona=Antanas Smetona|Bech=Joseph Bech|Ulmanis=Kārlis Ulmanis|Cardenas=Lázaro Cárdenas|Colijn=Hendrikus Colijn|Nygaardsvold=Johan Nygaardsvold|Savage=Michael Joseph Savage|Salazar=António Salazar|Ayala Eusebio=Eusebio Ayala|Aziz=Ibn Saud|Hansson=Per Albin Hansson|Phahon=Phraya Phahon|Terra=Gabriel Terra|Lopez Contreras=Eleazar López Contreras|Yahya=Imam Yahya|Hertzog=J. B. M. Hertzog|Ortiz=Roberto Ortiz|Menzies=Robert Menzies|Pierlot=Hubert Pierlot|Aguirre Cerda=Pedro Aguirre Cerda|Santos=Eduardo Santos|Kallio=Kyösti Kallio|Metaxas=Ioannis Metaxas|de Geer=Dirk Jan de Geer|Plaek Pibulsongkram=Plaek Phibunsongkhram|Hoxha=Enver Hoxha|Farrell=Edelmiro Farrell|Chifley=Ben Chifley|Renner=Karl Renner|van Acker=Achiel Van Acker|Georgiev=Kimon Georgiev|Mannerheim=C. G. E. Mannerheim|Rakoski=Mátyás Rákosi|Mohammad Reza=Mohammad Reza Pahlavi|Parri=Ferruccio Parri|EL Khoury=Bechara El Khoury|Tubman=William Tubman|Avila Camacho=Manuel Ávila Camacho|Schermerhorn=Willem Schermerhorn|Gerhardsen=Einar Gerhardsen|Fraser=Peter Fraser|Bierut=Bolesław Bierut|Michael=Michael I|Smuts=Jan Smuts|Medina Angarita=Isaías Medina|Guido=José María Guido|Gorbach=Alfons Gorbach|Mwambutsa=Mwambutsa IV|Lefevre=Théo Lefèvre|Maga=Hubert Maga|Yameogo=Maurice Yaméogo|Zhivkov=Todor Zhivkov|Paz Estenssoro=Víctor Paz Estenssoro|Goulart=João Goulart|Dacko=David Dacko|Diefenbaker=John Diefenbaker|Alessandri Rodriguez=Jorge Alessandri|Mao Tse-Tung=Mao Zedong|Houphouet-Boigny=Félix Houphouët-Boigny|Ahidjo=Ahmadou Ahidjo|Kasavubu=Joseph Kasa-Vubu|Youlou=Fulbert Youlou|Guillermo-Leon=Guillermo León Valencia|Orlich=Francisco Orlich|Makarios=Makarios III|Novotny=Antonín Novotný|Krag=Jens Otto Krag|Bella=Ahmed Ben Bella|Kekkonen=Urho Kekkonen|Mba=Léon M'ba|Nkrumah=Kwame Nkrumah|Toure=Ahmed Sékou Touré|Karamanlis=Konstantinos Karamanlis|Francois Duvalier=François Duvalier|Kadar=János Kádár|LeMass=Seán Lemass|Karrim Kassem=Abd al-Karim Qasim|Ben Gurion=David Ben-Gurion|Fanfani=Amintore Fanfani|Bustamante=Alexander Bustamante|Hussein Ibn Talal El-Hashim=King Hussein|Ikeda=Hayato Ikeda|Sihanouk=Norodom Sihanouk|Hee Park=Park Chung Hee|Chehab=Fouad Chehab|Idris=Idris I|S Bandaranaike=Sirimavo Bandaranaike|Tsiranana=Philibert Tsiranana|Lopez Mateos=Adolfo López Mateos|Keita=Modibo Keïta|Tsedenbal=Yumjaagiin Tsedenbal|Ould Daddah=Moktar Ould Daddah|Rahman=Tunku Abdul Rahman|Diori=Hamani Diori|Balewa=Abubakar Tafawa Balewa|de Quay=Jan de Quay|Holyoake=Keith Holyoake|Macapagal=Diosdado Macapagal|Gomulka=Władysław Gomułka|Stroessner=Alfredo Stroessner|Georghiu-Dej=Gheorghe Gheorghiu-Dej|Kayibanda=Grégoire Kayibanda|Saud=King Saud|Fahd=King Fahd|Khalid=King Khalid|Abboud=Ibrahim Abboud|Senghor=Léopold Senghor|Margai,M=Milton Margai|Osman Daar=Aden Abdulle Osman|Erlander=Tage Erlander|El-Kudsi=Nazim al-Qudsi|Tombalbaye=François Tombalbaye|Olympio=Sylvanus Olympio|Sarit=Sarit Thanarat|Williams=Eric Williams|Ben Ali Bourguiba=Habib Bourguiba|Nyerere=Julius Nyerere|Obote=Milton Obote|Betancourt=Rómulo Betancourt|AL-Sallal=Abdullah al-Sallal|Verwoerd=Hendrik Verwoerd|Ulbricht=Walter Ulbricht|Honecker=Erich Honecker|Najibullah=Mohammad Najibullah|Dos Santos=José Eduardo dos Santos|Alia=Ramiz Alia|An-Nahayan=Zayed Al Nahyan|Menem=Carlos Menem|Hawke=Bob Hawke|Vranitzky=Franz Vranitzky|Buyoya=Pierre Buyoya|Martens=Wilfried Martens|Kerekou=Mathieu Kérékou|Campaore=Blaise Compaoré|Ahmed=Shahabuddin Ahmed|Popov=Dimitar Popov|Pindling=Lynden Pindling|Price=George Price|Paz Zamora=Jaime Paz Zamora|Mello=Fernando Collor|Sandiford=Erskine Sandiford|Masire=Quett Masire|Kolingba=André Kolingba|Mulroney=Brian Mulroney|Aylwin=Patricio Aylwin|Biya=Paul Biya|Mobutu=Mobutu Sese Seko|Nguesso=Denis Sassou Nguesso|Vassiliou=George Vassiliou|Calfa=Marián Čalfa|Gouled Aptidon=Hassan Gouled Aptidon|Schluter=Poul Schlüter|Balaguer=Joaquín Balaguer|Benjedid=Chadli Bendjedid|Borja Cevallos=Rodrigo Borja|Mubarak=Hosni Mubarak|Sadat=Anwar Sadat|Gonzalez Marquez=Felipe González|Mengistu Marriam=Mengistu Haile Mariam|Koivisto=Mauno Koivisto|Mara=Kamisese Mara|Mitterand=François Mitterrand|Pompidou=Georges Pompidou|Giscard D'Estaing=Valéry Giscard d'Estaing|Chirac=Jacques Chirac|Sarkozy=Nicolas Sarkozy|Hollande=François Hollande|Bongo=Omar Bongo|Major=John Major|Blair=Tony Blair|Brown=Gordon Brown|Cameron=David Cameron|Wilson, H.=Harold Wilson|Heath=Edward Heath|Callaghan=James Callaghan|Eden=Anthony Eden|MacDonald=Ramsay MacDonald|Bonar Law=Andrew Bonar Law|Rawlings=Jerry Rawlings|Conte=Lansana Conté|Jawara=Dawda Jawara|Vieira=João Bernardo Vieira|Nguema Mbasogo=Teodoro Obiang|Mitsotakis=Konstantinos Mitsotakis|Hoyte=Desmond Hoyte|Antall=József Antall|Shekhar=Chandra Shekhar|I. Gandhi=Indira Gandhi|R. Gandhi=Rajiv Gandhi|Haughey=Charles Haughey|Rafsanjani=Akbar Rafsanjani|Shamir=Yitzhak Shamir|Rabin=Yitzhak Rabin|Begin=Menachem Begin|Meir=Golda Meir|Eshkol=Levi Eshkol|Netanyahu=Benjamin Netanyahu|Sharon=Ariel Sharon|Andreotti=Giulio Andreotti|Manley=Michael Manley|Kaifu=Toshiki Kaifu|Moi=Daniel arap Moi|Kenyatta=Jomo Kenyatta|Roh Tae Woo=Roh Tae-woo|Phomivan=Kaysone Phomvihane|Sawyer=Amos Sawyer|Qaddafi=Muammar Gaddafi|Premadasa=Ranasinghe Premadasa|Santer=Jacques Santer|Ratsiraka=Didier Ratsiraka|Salinas=Carlos Salinas|Traore=Moussa Traoré|Adami=Eddie Fenech Adami|Ochirbat=Punsalmaagiin Ochirbat|Chissano=Joaquim Chissano|Banda=Hastings Banda|Mahatir Bin Mohammad=Mahathir Mohamad|Nujoma=Sam Nujoma|Babangida=Ibrahim Babangida|Lubbers=Ruud Lubbers|Brundtland=Gro Harlem Brundtland|Bolger=Jim Bolger|Qabus Bin Said=Sultan Qaboos|Sharif=Nawaz Sharif|Bhutto=Zulfikar Ali Bhutto|Musharraf=Pervez Musharraf|Endara=Guillermo Endara|Fujimori=Alberto Fujimori|Aquino=Corazon Aquino|Marcos=Ferdinand Marcos|Walesa=Lech Wałęsa|Jaruzelski=Wojciech Jaruzelski|Gierek=Edward Gierek|Soares=Mário Soares|Roman=Petre Roman|Ceausescu=Nicolae Ceaușescu|Antonescu=Ion Antonescu|Habyarimana=Juvénal Habyarimana|Al-Bashir=Omar al-Bashir|Diouf=Abdou Diouf|Milosevic=Slobodan Milošević|Carlsson=Ingvar Carlsson|Mswati=Mswati III|Al-Assad H.=Hafez al-Assad|Deby=Idriss Déby|Eyadema=Gnassingbé Eyadéma|Choonhavan=Chatichai Choonhavan|Akbulut=Yıldırım Akbulut|Lee Teng-Hui=Lee Teng-hui|Mwinyi=Ali Hassan Mwinyi|Museveni=Yoweri Museveni|Andres Perez=Carlos Andrés Pérez|Saleh al-Hashidi=Ali Abdullah Saleh|deKlerk=F. W. de Klerk|Mandela=Nelson Mandela|Kaunda=Kenneth Kaunda|Mugabe=Robert Mugabe|Tojo=Hideki Tojo|Konoe, F.=Fumimaro Konoe|Hirota=Kōki Hirota|Hiranuma=Kiichirō Hiranuma|Yonai=Mitsumasa Yonai|Koiso=Kuniaki Koiso|Suzuki, Kantaro=Kantarō Suzuki|Badoglio=Pietro Badoglio|Bonomi=Ivanoe Bonomi|de Gasperi=Alcide De Gasperi|Berlusconi=Silvio Berlusconi|Renzi=Matteo Renzi|Azana y Diez=Manuel Azaña|Largo Caballero=Francisco Largo Caballero|Negrin=Juan Negrín|Zapatero=José Luis Zapatero|Aznar=José María Aznar|Blum=Léon Blum|Reynaud=Paul Reynaud|Poincare=Raymond Poincaré|Clemenceau=Georges Clemenceau|Doenitz=Karl Dönitz|von Hindenburg=Paul von Hindenburg|Hindenburg=Paul von Hindenburg|Ebert=Friedrich Ebert|Bruning=Heinrich Brüning|Stresemann=Gustav Stresemann|Brandt=Willy Brandt|Schmidt=Helmut Schmidt|Erhard=Ludwig Erhard|Schroeder=Gerhard Schröder|Harding=Warren G. Harding|Coolidge=Calvin Coolidge|Hoover=Herbert Hoover|Johnson=Lyndon B. Johnson|Ford=Gerald Ford|Kerensky=Alexander Kerensky|Malenkov=Georgy Malenkov|Andropov=Yuri Andropov|Chernenko=Konstantin Chernenko|Medvedev=Dmitry Medvedev|Trudeau=Pierre Trudeau|Pearson=Lester B. Pearson|Curtin=John Curtin|Hatta=Mohammad Hatta|Al-Bakr=Ahmed Hassan al-Bakr|Hassan Al-Bakr=Ahmed Hassan al-Bakr|Ayatollah Khomeini=Ruhollah Khomeini|Khamenei=Ali Khamenei|Ahmadinejad=Mahmoud Ahmadinejad|Erdogan=Recep Tayyip Erdoğan|Morsi=Mohamed Morsi|al-Sisi=Abdel Fattah el-Sisi|Galtieri=Leopoldo Galtieri|Pinochet=Augusto Pinochet|Allende=Salvador Allende|Peron=Juan Perón|Batista=Fulgencio Batista|Chavez=Hugo Chávez|Poroshenko=Petro Poroshenko|Yanukovich=Viktor Yanukovych|Kuchma=Leonid Kuchma|Kravchuk=Leonid Kravchuk|Shevardnadze=Eduard Shevardnadze|Saakashvili=Mikheil Saakashvili|Tudjman=Franjo Tuđman|Izetbegovic=Alija Izetbegović|Mossadeg=Mohammad Mossadegh|Dubcek=Alexander Dubček|Masaryk=Tomáš Masaryk|Hacha=Emil Hácha|Gottwald=Klement Gottwald|Havel=Václav Havel|Nagy=Imre Nagy|Pilsudski=Józef Piłsudski|Paderewski=Ignacy Paderewski|Paasikivi=Juho Paasikivi|Ryti=Risto Ryti|Churchill, W.=Winston Churchill`.split('|').map(p => p.split('=')));
