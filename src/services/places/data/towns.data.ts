/**
 * @fileoverview The counties of every town in the Lower 48 and the District of Columbia, from the
 * Census Bureau's lists of places and county subdivisions. Written by `scripts/build-place-data.ts`:
 * change that, not this file.
 * @module services/places/data/towns.data
 */

/**
 * `state|county+county|name;name`. A county is its position, from 0, among its state's rows in
 * `counties.data.ts`. A name can be in several lines of a state, for a town each.
 */
const TOWNS = `
AL|0+25|Millbrook;Prattville
AL|0|Autaugaville;Billingsley;Marbury;Pine Level
AL|1|Bay Minette;Bon Secour;Daphne;Elberta;Fairhope;Foley;Gulf Shores;Lillian;Loxley;Magnolia Springs;Orange Beach;Perdido;Perdido Beach;Point Clear;Robertsdale;Silverhill;Spanish Fort;Stapleton;Stockton;Summerdale
AL|2|Bakerhill;Blue Springs;Clayton;Clio;Eufaula;Louisville
AL|3+62|Vance;Woodstock
AL|3|Brent;Centreville;West Blocton
AL|4+21|Garden City
AL|4+27|Altoona
AL|4+36|County Line;Trafford
AL|4|Allgood;Blountsville;Cleveland;Hayden;Highland Lake;Locust Fork;Nectar;Oneonta;Remlap;Rosa;Smoke Rise;Snead;Susan Moore
AL|5|Fitzpatrick;Midway;Union Springs
AL|6+17|McKenzie
AL|6|Georgiana;Greenville
AL|7+27|Glencoe;Southside
AL|7+60|Oxford
AL|7+9|Piedmont
AL|7|Alexandria;Anniston;Choccolocco;Hobson City;Jacksonville;Nances Creek;Ohatchee;Saks;Weaver;West End-Cobb Town;White Plains
AL|8+40+61|Waverly
AL|8|Abanda;Cusseta;Five Points;Fredonia;Huguley;La Fayette;Lanett;Penton;Standing Rock;Valley
AL|9+24|Collinsville;Sand Rock
AL|9|Broomtown;Cedar Bluff;Centre;Gaylesville;Leesburg;Spring Garden
AL|10+57|Calera
AL|10|Clanton;Jemison;Maplesville;Thorsby
AL|11+64|Cullomburg
AL|11|Butler;Gilbertown;Lisman;Needham;Pennington;Silas;Toxey
AL|12|Carlton;Coffeeville;Fulton;Grove Hill;Jackson;Rockville;Thomasville;Whatley
AL|13|Ashland;Delta;Hollins;Lineville;Millerville
AL|14|Edwardsville;Fruithurst;Heflin;Hollis Crossroads;Ranburne
AL|15+22|Enterprise
AL|15|Elba;Kinston;New Brockton
AL|16|Cherokee;Leighton;Littleville;Muscle Shoals;Sheffield;Tuscumbia
AL|17|Castleberry;Evergreen;Repton
AL|18|Equality;Goodwater;Hanover;Hissop;Kellyton;Mount Olive;Nixburg;Ray;Rockford;Stewartville;Weogufka
AL|19|Andalusia;Babbie;Carolina;Florala;Gantt;Heath;Horn Hill;Libertyville;Lockhart;Onycha;Opp;Red Level;River Falls;Sanford
AL|20|Brantley;Dozier;Glenwood;Luverne;Petrey;Rutledge
AL|21+47|Arab;Joppa
AL|21|Baileyton;Berlin;Colony;Cullman;Dodge City;East Point;Fairview;Good Hope;Hanceville;Holly Pond;South Vinemont;West Point
AL|22+33+34|Dothan
AL|22|Ariton;Clayhatchee;Daleville;Fort Rucker;Grimes;Level Plains;Midland City;Napier Field;Newton;Ozark;Pinckard
AL|23|Orrville;Selma;Selmont-West Selmont;Valley Grande
AL|24|Crossville;Fort Payne;Fyffe;Geraldine;Hammondville;Henagar;Ider;Lakeview;Mentone;Pine Ridge;Powell;Rainsville;Shiloh;Sylvania;Valley Head
AL|25+61|Tallassee
AL|25|Blue Ridge;Coosada;Deatsville;Eclectic;Elmore;Emerald Mountain;Holtville;Redland;Wetumpka
AL|26|Atmore;Brewton;East Brewton;Flomaton;Pollard;Riverview
AL|27+47|Boaz;Sardis City
AL|27|Attalla;Ballplay;Bristow Cove;Carlisle-Rockledge;Coats Bend;Egypt;Gadsden;Gallant;Hokes Bluff;Ivalee;Lookout Mountain;New Union;Rainbow City;Reece City;Ridgeville;Tidmore Bend;Walnut Grove;Whitesboro
AL|28+46|Glen Allen;Gu-Win;Winfield
AL|28|Belk;Berry;Fayette
AL|29|Belgreen;Hodges;Phil Campbell;Red Bay;Russellville;Spruce Pine;Vina
AL|30+34|Taylor
AL|30|Black;Coffee Springs;Eunola;Geneva;Hartford;Malvern;Samson;Slocomb
AL|31|Boligee;Eutaw;Forkland;Union
AL|32+62|Moundville
AL|32|Akron;Greensboro;Newbern
AL|33|Abbeville;Haleburg;Headland;Newville
AL|34|Ashford;Avon;Columbia;Cottonwood;Cowarts;Gordon;Kinsey;Madrid;Rehobeth;Webb
AL|35|Bridgeport;Dutton;Hollywood;Hytop;Langston;Paint Rock;Pisgah;Pleasant Groves;Scottsboro;Section;Skyline;Stevenson;Woodville
AL|36+57+58|Leeds
AL|36+57|Birmingham;Helena;Hoover;Vestavia Hills
AL|36+58|Argo;Trussville
AL|36+62|Lake View
AL|36+63|Sumiton
AL|36|Adamsville;Bessemer;Brighton;Brookside;Cardiff;Center Point;Clay;Concord;Edgewater;Fairfield;Forestdale;Fultondale;Gardendale;Grayson Valley;Graysville;Homewood;Hueytown;Irondale;Kimberly;Lipscomb;Maytown;McCalla;McDonald Chapel;Midfield;Minor;Morris;Mount Olive;Mountain Brook;Mulga;North Johns;Pinson;Pleasant Grove;Rock Creek;Sylvan Springs;Tarrant;Warrior;West Jefferson
AL|37|Beaverton;Detroit;Kennedy;Millport;Sulligent;Vernon
AL|38|Anderson;Florence;Killen;Lexington;Rogersville;St. Florian;Underwood-Petersville;Waterloo
AL|39+51|Trinity
AL|39|Courtland;Hatton;Hillsboro;Moulton;North Courtland;Town Creek
AL|40+43|Notasulga
AL|40+56|Phenix City
AL|40|Auburn;Loachapoka;Opelika;Smiths Station
AL|41+44+51|Huntsville
AL|41+44|Madison
AL|41+51|Decatur
AL|41|Ardmore;Athens;Elkmont;Lester;Mooresville
AL|42|Benton;Fort Deposit;Gordonville;Hayneville;Lowndesboro;Mosses;White Hall
AL|43|Franklin;Shorter;Tuskegee
AL|44|Gurley;Harvest;Hazel Green;Meridianville;Moores Mill;New Hope;New Market;Owens Cross Roads;Redstone Arsenal;Triana
AL|45|Dayton;Demopolis;Faunsdale;Linden;Myrtlewood;Nanafalia;Providence;Putnam;Sweet Water;Thomaston
AL|46+66|Haleyville
AL|46|Bear Creek;Brilliant;Guin;Hackleburg;Hamilton;Twin
AL|47|Albertville;Douglas;Grant;Guntersville;Union Grove
AL|48+64|Calvert
AL|48|Axis;Bayou La Batre;Belle Fontaine;Bucks;Chickasaw;Chunchula;Citronelle;Creola;Dauphin Island;Grand Bay;Gulfcrest;Mobile;Mount Vernon;Movico;Prichard;Saraland;Satsuma;Semmes;Theodore;Tillmans Corner
AL|49|Beatrice;Excel;Frisco City;Megargel;Monroeville;Peterman;Uriah;Vredenburgh
AL|50|Montgomery;Pike Road
AL|51|Eva;Falkville;Hartselle;Priceville;Somerville
AL|52|Marion;Uniontown
AL|53|Aliceville;Carrollton;Ethelsville;Gordo;Macedonia;McMullen;Memphis;Pickensville;Reform
AL|54|Banks;Brundidge;Goshen;Troy
AL|55|Graham;Morrison Crossroads;Roanoke;Rock Mills;Wadley;Wedowee;Woodland
AL|56|Hurtsboro;Ladonia
AL|57+58+60|Vincent
AL|57|Alabaster;Brantleyville;Brook Highland;Chelsea;Columbiana;Dunnavant;Eagle Point;Harpersville;Highland Lakes;Indian Springs Village;Meadowbrook;Montevallo;Pea Ridge;Pelham;Shelby;Shoal Creek;Sterrett;Vandiver;Westover;Wilsonville;Wilton
AL|58|Ashville;Margaret;Moody;Odenville;Pell City;Ragland;Riverside;Springville;Steele
AL|59|Bellamy;Cuba;Emelle;Epes;Gainesville;Geiger;Livingston;Panola;York
AL|60|Bon Air;Childersburg;Fayetteville;Lincoln;Mignon;Munford;Oak Grove;Sylacauga;Talladega;Talladega Springs;Waldo
AL|61|Alexander City;Camp Hill;Dadeville;Daviston;Goldville;Hackneyville;Jacksons' Gap;New Site;Our Town;Reeltown
AL|62|Brookwood;Coaling;Coker;Cottondale;Holt;Northport;Tuscaloosa
AL|63+66|Nauvoo
AL|63|Carbon Hill;Cordova;Dora;Eldridge;Jasper;Kansas;Oakman;Parrish;Sipsey
AL|64|Chatom;Deer Park;Fairford;Fruitdale;Hobson;Leroy;Malcolm;McIntosh;Millry;Sims Chapel;St. Stephens;Tibbie;Vinegar Bend
AL|65|Boykin;Camden;Catherine;Oak Hill;Pine Apple;Pine Hill;Yellow Bluff
AL|66|Addison;Arley;Double Springs;Lynn;Natural Bridge
AR|0+34|Humphrey
AR|0|Almyra;DeWitt;Gillett;St. Charles;Stuttgart
AR|1|Crossett;Fountain Hill;Hamburg;Montrose;North Crossett;Parkdale;Portland;West Crossett;Wilmot
AR|2+63|Big Flat
AR|2|Briarcliff;Buffalo City;Cotter;Gamaliel;Gassville;Henderson;Lakeview;Mountain Home;Norfork;Salesville
AR|3+71|Elm Springs;Springdale
AR|3|Avoca;Bella Vista;Bentonville;Bethel Heights;Cave Springs;Centerton;Cherokee City;Decatur;Garfield;Gateway;Gentry;Gravette;Highfill;Little Flock;Lost Bridge Village;Lowell;Maysville;Pea Ridge;Prairie Creek;Rogers;Siloam Springs;Springtown;Sulphur Springs
AR|4+7|Alpena
AR|4|Batavia;Bellefonte;Bergman;Diamond City;Everton;Harrison;Lead Hill;Omaha;South Lead Hill;Valley Springs;Zinc
AR|5|Banks;Hermitage;Warren
AR|6|Hampton;Harrell;Thornton;Tinsman
AR|7|Beaver;Berryville;Blue Eye;Eureka Springs;Green Forest;Holiday Island;Oak Grove
AR|8|Dermott;Eudora;Lake Village
AR|9|Alpine;Amity;Arkadelphia;Beirne;Caddo Valley;Gum Springs;Gurdon;Okolona;Whelen Springs
AR|10|Corning;Datto;Greenway;Knobel;McDougal;Nimmons;Peach Orchard;Piggott;Pollard;Rector;St. Francis;Success
AR|11+22|Quitman
AR|11+70|Fairfield Bay
AR|11|Concord;Drasco;Edgemont;Greers Ferry;Heber Springs;Higden;Tumbling Shoals;Wilburn
AR|12|Kingsland;New Edinburg;Rison;Rye;Staves;Woodlawn
AR|13|Emerson;Magnolia;McNeil;Taylor;Waldo
AR|14|Center Ridge;Hattieville;Jerusalem;Menifee;Morrilton;Oppelo;Plumerville;Springfield
AR|15|Bay;Black Oak;Bono;Bowman;Brookland;Caraway;Cash;Egypt;Jonesboro;Lake City;Monette
AR|16|Alma;Cedarville;Chester;Dora;Dyer;Kibler;Mountainburg;Mulberry;Rudy;Uniontown;Van Buren
AR|17+67|Jennette
AR|17|Anthonyville;Clarkedale;Crawfordsville;Earle;Edmondson;Gilmore;Horseshoe Lake;Jericho;Marion;Sunset;Turrell;West Memphis
AR|18|Cherry Valley;Fair Oaks;Hickory Ridge;Parkin;Vanndale;Wynne
AR|19|Carthage;Fordyce;Ivan;Princeton;Sparkman
AR|20+21|Tillar
AR|20|Arkansas City;Dumas;Halley;McGehee;Mitchellville;Reed;Watson
AR|21|Collins;Jerome;Lacey;Monticello;Wilmar;Winchester
AR|22+70|Damascus
AR|22|Conway;Enola;Greenbrier;Guy;Holland;Mayflower;Mount Vernon;Twin Groves;Vilonia;Wooster
AR|23|Alix;Altus;Branch;Charleston;Denning;Ozark;Wiederkehr Village
AR|24+32+66|Horseshoe Bend
AR|24+66|Ash Flat;Cherokee Village;Hardy
AR|24|Mammoth Spring;Salem;Viola
AR|25+61|Hot Springs Village
AR|25|Crystal Springs;Fountain Lake;Hot Springs;Lake Hamilton;Lonsdale;Mountain Pine;Pearcy;Piney;Rockwell
AR|26|Leola;Poyen;Prattsville;Sheridan;Tull
AR|27|Delaplaine;Lafe;Marmaduke;Oak Grove Heights;Paragould;Walcott
AR|28+30|Saratoga
AR|28+49|Emmet
AR|28|Blevins;Fulton;Hope;McCaskill;McNab;Oakhaven;Ozan;Patmos;Perrytown;Washington
AR|29|Bismarck;Donaldson;Friendship;Jones Mills;Magnet Cove;Malvern;Midway;Perla;Rockport
AR|30|Center Point;Dierks;Mineral Springs;Nashville;Tollette
AR|31+66|Cave City
AR|31|Batesville;Bethesda;Cushman;Desha;Floral;Magness;Moorefield;Newark;Oil Trough;Pleasant Plains;Salado;Southside;Sulphur Rock
AR|32|Calico Rock;Franklin;Guion;Melbourne;Mount Olive;Mount Pleasant;Oxford;Pineville;Violet Hill
AR|33|Amagon;Beedeville;Campbell Station;Diaz;Grubbs;Jacksonport;Newport;Swifton;Tuckerman;Tupelo;Weldon
AR|34|Altheimer;Pine Bluff;Redfield;Sherrill;Tucker;Wabbaseka;White Hall
AR|35|Clarksville;Coal Hill;Hagarville;Hartman;Knoxville;Lamar;Oark;Ozone
AR|36|Bradley;Buckner;Lewisville;Stamps
AR|37|Alicia;Black Rock;Hoxie;Imboden;Lynn;Minturn;Portia;Powhatan;Ravenden;Sedgwick;Smithville;Strawberry;Walnut Ridge
AR|38|Aubrey;Haynes;LaGrange;Marianna;Moro;Rondo
AR|39|Gould;Grady;Star City
AR|40|Alleene;Ashdown;Foreman;Ogden;Wilton;Winthrop;Yarborough Landing
AR|41|Blue Mountain;Booneville;Caulksville;Magazine;Morrison Bluff;New Blaine;Paris;Ratcliff;Scranton;Subiaco
AR|42+59|Scott
AR|42|Allport;Austin;Cabot;Carlisle;Coy;England;Humnoke;Keo;Lonoke;Ward
AR|43|Hindsville;Huntsville;Kingston;St. Paul;Wesley
AR|44|Bull Shoals;Flippin;Oakland;Pyatt;Summit;Yellville
AR|45|Fouke;Garland;Genoa;Texarkana
AR|46|Armorel;Bassett;Birdsong;Blytheville;Burdette;Dell;Dyess;Etowah;Gosnell;Joiner;Keiser;Leachville;Luxora;Manila;Marie;Osceola;Victoria;Wilson
AR|47|Brinkley;Clarendon;Fargo;Holly Grove;Indian Bay;Monroe;Roe
AR|48+54|Glenwood
AR|48|Black Springs;Caddo Gap;Mount Ida;Norman;Oden;Pencil Bluff
AR|49+51|Reader
AR|49|Bluff City;Bodcaw;Cale;Prescott;Rosston;Willisville
AR|50|Deer;Jasper;Mount Judea;Ponca;Wayton;Western Grove
AR|51|Bearden;Camden;Chidester;East Camden;Louann;Stephens
AR|52|Adona;Aplin;Bigelow;Casa;Fourche;Houston;Perry;Perryville
AR|53|Elaine;Helena-West Helena;Lake View;Lexa;Marvell;Mellwood;Oneida;Poplar Grove
AR|54|Antoine;Daisy;Delight;Kirby;Murfreesboro;Newhope
AR|55|Fisher;Harrisburg;Lepanto;Marked Tree;Payneway;Rivervale;Trumann;Tyronza;Waldenburg;Weiner
AR|56|Acorn;Board Camp;Cove;Grannis;Hatfield;Mena;Vandervoort;Wickes
AR|57|Appleton;Atkins;Dover;Hector;London;Pottsville;Russellville
AR|58|Biscoe;De Valls Bluff;Des Arc;Fredonia;Hazen;Ulm
AR|59+61|Alexander
AR|59|Cammack Village;College Station;Gibson;Hensley;Jacksonville;Landmark;Little Rock;Maumelle;McAlmont;Natural Steps;North Little Rock;Roland;Sherwood;Sweet Home;Woodson;Wrightsville
AR|60|Biggers;Maynard;O'Kean;Pocahontas;Ravenden Springs;Reyno;Warm Springs
AR|61|Avilla;Bauxite;Benton;Bryant;East End;Haskell;Sardis;Shannon Hills;Traskwood
AR|62+64|Mansfield
AR|62|Boles;Waldron
AR|63|Gilbert;Leslie;Marshall;Pindall;St. Joe;Witts Springs
AR|64|Barling;Bonanza;Central City;Fort Smith;Greenwood;Hackett;Hartford;Huntington;Lavaca;Midland
AR|65|Ben Lomond;De Queen;Gillham;Horatio;Lockesburg
AR|66|Evening Shade;Highland;Ozark Acres;Sidney;Williford
AR|67|Caldwell;Colt;Forrest City;Goodwin;Hughes;Madison;Palestine;Wheatley;Widener
AR|68|Fifty-Six;Fox;Mountain View;Pleasant Grove
AR|69|Calion;El Dorado;Felsenthal;Huttig;Junction City;Lawson;Mount Holly;Norphlet;Smackover;Strong;Urbana
AR|70|Bee Branch;Clinton;Dennard;Shirley
AR|71|Canehill;Cincinnati;Elkins;Evansville;Farmington;Fayetteville;Goshen;Greenland;Johnson;Lincoln;Morrow;Prairie Grove;Summers;Tontitown;West Fork;Winslow
AR|72|Bald Knob;Beebe;Bradford;El Paso;Floyd;Garner;Georgetown;Griffithville;Higginson;Judsonia;Kensett;Letona;McRae;Pangburn;Rose Bud;Russell;Searcy;West Point
AR|73|Augusta;Cotton Plant;Gregory;Hunter;McCrory;Patterson
AR|74|Belleville;Centerville;Corinth;Danville;Dardanelle;Havana;Ola;Plainview;Rover
AZ|0+9|McNary
AZ|0|Alpine;Burnside;Chinle;Concho;Cornfields;Del Muerto;Dennehotso;Eagar;Fort Defiance;Ganado;Greer;Houck;Klagetoh;Lukachukai;Lupton;Many Farms;Nazlini;Nutrioso;Oak Springs;Red Mesa;Red Rock;Rock Point;Rough Rock;Round Rock;Sanders;Sawmill;Sehili;Springerville;St. Johns;St. Michaels;Steamboat;Teec Nos Pos;Toyei;Tsaile;Vernon;Wide Ruins;Window Rock
AZ|1|Benson;Bisbee;Bowie;Douglas;Dragoon;Elfrida;Huachuca City;McNeal;Mescal;Miracle Valley;Naco;Palominas;Pirtleville;San Simon;Sierra Vista;Sierra Vista Southeast;St. David;Sunizona;Sunsites;Tombstone;Whetstone;Willcox
AZ|2+13|Sedona
AZ|2+9|Winslow West
AZ|2|Bellemont;Bitter Springs;Blue Ridge;Cameron;Doney Park;Flagstaff;Forest Lakes;Fort Valley;Fredonia;Grand Canyon Village;Greenehaven;Kachina Village;Kaibab Estates West;Kaibito;LeChee;Leupp;Moenkopi;Mormon Lake;Mountain View Ranches;Mountainaire;Munds Park;Oak Creek Canyon;Page;Parks;Red Lake;Supai;Timberline-Fernwood;Tolani Lake;Tonalea;Tuba City;Tusayan;Valle;Williams
AZ|3+11|Hayden;Top-of-the-World;Winkelman
AZ|3+4|Peridot
AZ|3|Bear Flat;Beaver Valley;Canyon Day;Carrizo;Cedar Creek;Central Heights-Midland City;Christopher Creek;Claypool;Copper Hill;Cutter;Deer Creek;Dripping Springs;East Globe;East Verde Estates;El Capitan;Flowing Springs;Freedom Acres;Geronimo Estates;Gisela;Globe;Haigler Creek;Hunter Creek;Icehouse Canyon;Jakes Corner;Kohls Ranch;Mead Ranch;Mesa del Caballo;Miami;Oxbow Estates;Payson;Pinal;Pine;Rock House;Roosevelt;Roosevelt Estates;Round Valley;Rye;San Carlos;Six Shooter Canyon;Star Valley;Strawberry;Tonto Basin;Tonto Village;Washington Park;Wheatfields;Whispering Pines;Young
AZ|4|Bryce;Bylas;Cactus Flats;Central;Fort Thomas;Pima;Safford;San Jose;Solomon;Swift Trail Junction;Thatcher
AZ|5|Clifton;Duncan;Franklin;Morenci;York
AZ|6|Alamo Lake;Bluewater;Bouse;Brenda;Cibola;Cienega Springs;Ehrenberg;La Paz Valley;Parker;Parker Strip;Poston;Quartzsite;Salome;Sunwest;Utting;Vicksburg;Wenden
AZ|7+11|Apache Junction;Queen Creek
AZ|7+13|Peoria;Wickenburg
AZ|7|Aguila;Anthem;Arlington;Avondale;Buckeye;Carefree;Cave Creek;Chandler;Circle City;Citrus Park;El Mirage;Fountain Hills;Gila Bend;Gila Crossing;Gilbert;Glendale;Goodyear;Guadalupe;Kaka;Komatke;Litchfield Park;Maricopa Colony;Mesa;Morristown;New River;Paradise Valley;Phoenix;Rio Verde;Scottsdale;Sun City;Sun City West;Sun Lakes;Surprise;Tempe;Theba;Tolleson;Tonopah;Wintersburg;Wittmann;Youngtown
AZ|8|Antares;Arizona Village;Beaver Dam;Bullhead City;Cane Beds;Centennial Park;Chloride;Clacks Canyon;Colorado City;Crozier;Crystal Beach;Desert Hills;Dolan Springs;Fort Mohave;Golden Shores;Golden Valley;Grand Canyon West;Hackberry;Kaibab;Katherine;Kingman;Lake Havasu City;Lazy Y U;Littlefield;McConnico;Meadview;Mesquite Creek;Moccasin;Mohave Valley;Mojave Ranch Estates;New Kingman-Butler;Oatman;Peach Springs;Pine Lake;Pinion Pines;Scenic;So-Hi;Topock;Truxton;Valentine;Valle Vista;Walnut Creek;White Hills;Wikieup;Willow Valley;Yucca
AZ|9|Chilchinbito;Cibecue;Clay Springs;Dilkon;East Fork;First Mesa;Fort Apache;Greasewood;Hard Rock;Heber-Overgaard;Holbrook;Hondah;Hotevilla-Bacavi;Indian Wells;Jeddito;Joseph City;Kayenta;Keams Canyon;Kykotsmovi Village;Lake of the Woods;Linden;Low Mountain;North Fork;Oljato-Monument Valley;Pinedale;Pinetop Country Club;Pinetop-Lakeside;Pinon;Rainbow City;Seba Dalkai;Second Mesa;Seven Mile;Shongopovi;Shonto;Show Low;Shumway;Snowflake;Sun Valley;Taylor;Tees Toh;Turkey Creek;Wagon Wheel;White Mountain Lake;Whitecone;Whiteriver;Winslow;Woodruff
AZ|10+11|Marana
AZ|10|Ajo;Ak Chin;Ali Chuk;Ali Chukson;Ali Molina;Anegam;Arivaca;Arivaca Junction;Avra Valley;Casas Adobes;Catalina;Catalina Foothills;Charco;Chiawuli Tak;Comobabi;Corona de Tucson;Cowlic;Drexel Heights;Elephant Head;Flowing Wells;Green Valley;Gu Oidak;Haivana Nakya;J-Six Ranchettes;Kleindale;Ko Vaya;Maish Vaya;Nelson;Nolic;Oro Valley;Picture Rocks;Pisinemo;Rillito;Rincon Valley;Sahuarita;San Miguel;Santa Rosa;Sells;South Komelik;South Tucson;Summerhaven;Summit;Tanque Verde;Three Points;Topawa;Tucson;Tucson Estates;Tucson Mountains;Vail;Valencia West;Ventana;Wahak Hotrontk;Why;Willow Canyon
AZ|11|Ak-Chin Village;Arizona City;Blackwater;Cactus Forest;Campo Bonito;Casa Blanca;Casa Grande;Chuichu;Coolidge;Dudleyville;Eloy;Florence;Gold Canyon;Goodyear Village;Kearny;Kohatk;Lower Santan Village;Mammoth;Maricopa;Oracle;Picacho;Queen Valley;Red Rock;Sacate Village;Sacaton;Sacaton Flats Village;Saddlebrooke;San Manuel;San Tan Valley;Santa Cruz;Stanfield;Stotonic Village;Superior;Sweet Water Village;Tat Momoli;Upper Santan Village;Vaiva Vo;Wet Camp Village
AZ|12|Amado;Beyerville;Elgin;Kino Springs;Nogales;Patagonia;Rio Rico;Sonoita;Tubac;Tumacacori-Carmen
AZ|13|Ash Fork;Bagdad;Big Park;Black Canyon City;Camp Verde;Chino Valley;Clarkdale;Congress;Cordes Lakes;Cornville;Cottonwood;Dewey-Humboldt;Jerome;Lake Montezuma;Mayer;Paulden;Peeples Valley;Prescott;Prescott Valley;Seligman;Spring Valley;Verde Village;Village of Oak Creek;Wilhoit;Williamson;Yarnell
AZ|14|Avenue B and C;Aztec;Buckshot;Dateland;Donovan Estates;Drysdale;El Prado Estates;Fortuna Foothills;Gadsden;Martinez Lake;Orange Grove Mobile Manor;Padre Ranchitos;Rancho Mesa Verde;San Luis;Somerton;Tacna;Wall Lane;Wellton;Wellton Hills;Yuma;Yuma Proving Ground
CA|0|Alameda;Albany;Ashland;Berkeley;Castro Valley;Cherryland;Dublin;Emeryville;Fairview;Fremont;Hayward;Livermore;Newark;Oakland;Piedmont;Pleasanton;San Leandro;San Lorenzo;Sunol;Union City
CA|1+2|Kirkwood
CA|1|Alpine Village;Bear Valley;Markleeville;Mesa Vista
CA|2|Amador City;Amador Pines;Buckhorn;Buena Vista;Camanche North Shore;Camanche Village;Drytown;Fiddletown;Ione;Jackson;Lockwood;Martell;Pine Grove;Pioneer;Plymouth;Red Corral;River Pines;Sutter Creek;Volcano
CA|3|Bangor;Berry Creek;Biggs;Butte Creek Canyon;Butte Meadows;Butte Valley;Cherokee;Chico;Clipper Mills;Cohasset;Concow;Durham;Forbestown;Forest Ranch;Gridley;Honcut;Kelly Ridge;Magalia;Nord;Oroville;Oroville East;Palermo;Paradise;Rackerby;Richvale;Robinson Mill;South Oroville;Stirling City;Thermalito;Yankee Hill
CA|4|Angels;Arnold;Avery;Copperopolis;Dorrington;Forest Meadows;Mokelumne Hill;Mountain Ranch;Murphys;Rail Road Flat;Rancho Calaveras;San Andreas;Vallecito;Valley Springs;Wallace;West Point
CA|5|Arbuckle;College City;Colusa;Grimes;Lodoga;Maxwell;Princeton;Stonyford;Williams
CA|6|Acalanes Ridge;Alamo;Alhambra Valley;Antioch;Bay Point;Bayview;Bethel Island;Blackhawk;Brentwood;Byron;Camino Tassajara;Castle Hill;Clayton;Clyde;Concord;Contra Costa Centre;Crockett;Danville;Diablo;Discovery Bay;East Richmond Heights;El Cerrito;El Sobrante;Hercules;Kensington;Knightsen;Lafayette;Martinez;Montalvin Manor;Moraga;Norris Canyon;North Gate;North Richmond;Oakley;Orinda;Pacheco;Pinole;Pittsburg;Pleasant Hill;Port Costa;Reliez Valley;Richmond;Rodeo;Rollingwood;San Miguel;San Pablo;San Ramon;Saranap;Shell Ridge;Tara Hills;Vine Hill;Walnut Creek
CA|7|Bertsch-Oceanview;Crescent City;Fort Dick;Gasquet;Hiouchi;Klamath;Smith River
CA|8+30|Tahoma
CA|8|Auburn Lake Trails;Cameron Park;Camino;Cold Springs;Coloma;Diamond Springs;El Dorado Hills;Georgetown;Grizzly Flats;Meyers;Placerville;Pollock Pines;Shingle Springs;South Lake Tahoe
CA|9|Auberry;Big Creek;Biola;Bowles;Calwa;Cantua Creek;Caruthers;Centerville;Clovis;Coalinga;Del Rey;Easton;Firebaugh;Fort Washington;Fowler;Fresno;Friant;Huron;Kerman;Kingsburg;Lanare;Laton;Malaga;Mayfair;Mendota;Millerton;Minkler;Monmouth;Old Fig Garden;Orange Cove;Parlier;Raisin City;Reedley;Riverdale;San Joaquin;Sanger;Selma;Shaver Lake;Squaw Valley;Sunnyside;Tarpey Village;Three Rocks;Tranquillity;West Park;Westside
CA|10|Artois;Elk Creek;Hamilton City;Orland;Willows
CA|11|Alderpoint;Arcata;Bayview;Benbow;Big Lagoon;Blue Lake;Cutten;Eureka;Fairhaven;Ferndale;Fieldbrook;Fields Landing;Fortuna;Garberville;Hoopa;Humboldt Hill;Hydesville;Indianola;Kep'el;Loleta;Manila;McKinleyville;Miranda;Myers Flat;Myrtletown;Orick;Phillipsville;Pine Hills;Redcrest;Redway;Rio Dell;Samoa;Scotia;Shelter Cove;Trinidad;Wautec;Weitchpec;Weott;Westhaven-Moonstone;Willow Creek
CA|12|Bombay Beach;Brawley;Calexico;Calipatria;Desert Shores;El Centro;El Centro Naval Air Facility;Heber;Holtville;Imperial;Niland;Ocotillo;Palo Verde;Salton City;Salton Sea Beach;Seeley;Westmorland;Winterhaven
CA|13|Big Pine;Bishop;Cartago;Charleston View;Darwin;Dixon Lane-MeadowCreek;Furnace Creek;Homewood Canyon;Independence;Keeler;Lone Pine;Mesa;Olancha;Pearsonville;Round Valley;Shoshone;Tecopa;Trona;Valley Wells;West Bishop;Wilkerson
CA|14|Alta Sierra;Arvin;Bakersfield;Bakersfield Country Club;Bear Valley Springs;Benton Park;Bodfish;Boron;Buttonwillow;California City;Casa Loma;Cherokee Strip;China Lake Acres;Choctaw Valley;Cottonwood;Delano;Derby Acres;Di Giorgio;Dustin Acres;East Bakersfield;East Niles;Edison;Edmundson Acres;Edwards AFB;El Adobe;Fellows;Ford City;Frazier Park;Fuller Acres;Glennville;Golden Hills;Goodmanville;Greenacres;Hillcrest;Inyokern;Johannesburg;Keene;Kernville;La Cresta;Lake Isabella;Lake of the Woods;Lakeside;Lamont;Lebec;Lost Hills;Maricopa;McFarland;McKittrick;Mettler;Mexican Colony;Mojave;Mountain Meadows;Mountain Mesa;North Edwards;Oildale;Old River;Old Stine;Olde Stockdale;Onyx;Pine Mountain Club;Potomac Park;Pumpkin Center;Randsburg;Rexland Acres;Ridgecrest;Ridgecrest Heights;Rivergrove;Rosamond;Rosedale;Shafter;Smith Corner;South Taft;Squirrel Mountain Valley;Stallion Springs;Stebbins;Taft;Taft Heights;Tarina;Tehachapi;Tupman;Valley Acres;Wasco;Weedpatch;Weldon;Wofford Heights;Woody
CA|15|Armona;Avenal;Corcoran;Grangeville;Hanford;Hardwick;Home Garden;Kettleman City;Lemoore;Lemoore Station;Stratford
CA|16|Clearlake;Clearlake Oaks;Clearlake Riviera;Cobb;Hidden Valley Lake;Kelseyville;Lakeport;Lower Lake;Lucerne;Middletown;Nice;North Lakeport;Soda Bay;Spring Valley;Upper Lake
CA|17|Bieber;Clear Creek;Doyle;Herlong;Janesville;Johnstonville;Litchfield;Little Valley;Madeline;Milford;Nubieber;Patton Village;Spaulding;Stones Landing;Susanville;Westwood
CA|18|Acton;Agoura Hills;Agua Dulce;Alhambra;Alondra Park;Altadena;Arcadia;Artesia;Avalon;Avocado Heights;Azusa;Baldwin Park;Bell;Bell Gardens;Bellflower;Beverly Hills;Bradbury;Burbank;Calabasas;Carson;Castaic;Cerritos;Charter Oak;Citrus;Claremont;Commerce;Compton;Covina;Cudahy;Culver City;Del Aire;Desert View Highlands;Diamond Bar;Downey;Duarte;East Los Angeles;East Pasadena;East Rancho Dominguez;East San Gabriel;East Whittier;El Monte;El Segundo;Elizabeth Lake;Florence-Graham;Gardena;Glendale;Glendora;Green Valley;Hacienda Heights;Hasley Canyon;Hawaiian Gardens;Hawthorne;Hermosa Beach;Hidden Hills;Huntington Park;Industry;Inglewood;Irwindale;La Cañada Flintridge;La Crescenta-Montrose;La Habra Heights;La Mirada;La Puente;La Verne;Ladera Heights;Lake Hughes;Lake Los Angeles;Lakewood;Lancaster;Lawndale;Lennox;Leona Valley;Littlerock;Lomita;Long Beach;Los Angeles;Lynwood;Malibu;Manhattan Beach;Marina del Rey;Mayflower Village;Maywood;Monrovia;Montebello;Monterey Park;North El Monte;Norwalk;Palmdale;Palos Verdes Estates;Paramount;Pasadena;Pepperdine University;Pico Rivera;Pomona;Quartz Hill;Rancho Palos Verdes;Redondo Beach;Rolling Hills;Rolling Hills Estates;Rose Hills;Rosemead;Rowland Heights;San Dimas;San Fernando;San Gabriel;San Marino;San Pasqual;Santa Clarita;Santa Fe Springs;Santa Monica;Sierra Madre;Signal Hill;South El Monte;South Gate;South Monrovia Island;South Pasadena;South San Gabriel;South San Jose Hills;South Whittier;Stevenson Ranch;Sun Village;Temple City;Topanga;Torrance;Val Verde;Valinda;Vernon;View Park-Windsor Hills;Vincent;Walnut;Walnut Park;West Athens;West Carson;West Covina;West Hollywood;West Puente Valley;West Rancho Dominguez;West Whittier-Los Nietos;Westlake Village;Westmont;Whittier;Willowbrook
CA|19|Ahwahnee;Bass Lake;Bonadelle Ranchos;Chowchilla;Coarsegold;Fairmead;La Vina;Madera;Madera Acres;Madera Ranchos;Nipinnawasee;North Fork;Oakhurst;Parksdale;Parkwood;Yosemite Lakes
CA|20|Alto;Belvedere;Black Point-Green Point;Bolinas;Corte Madera;Dillon Beach;Fairfax;Inverness;Kentfield;Lagunitas-Forest Knolls;Larkspur;Lucas Valley-Marinwood;Marin City;Mill Valley;Muir Beach;Nicasio;Novato;Point Reyes Station;Ross;San Anselmo;San Geronimo;San Rafael;Santa Venetia;Sausalito;Sleepy Hollow;Stinson Beach;Strawberry;Tamalpais-Homestead Valley;Tiburon;Tomales;Woodacre
CA|21|Bear Valley;Bootjack;Buck Meadows;Catheys Valley;Coulterville;Crane Creek;El Portal;Fish Camp;Greeley Hill;Hornitos;Lake Don Pedro;Mariposa;Midpines;Mt. Bullion;Wawona;Yosemite Valley;Yosemite West
CA|22|Albion;Anchor Bay;Boonville;Brooktrails;Calpella;Caspar;Cleone;Comptche;Covelo;Fort Bragg;Hopland;Laytonville;Leggett;Little River;Manchester;Mendocino;Philo;Point Arena;Potter Valley;Redwood Valley;Talmage;Ukiah;Willits
CA|23|Atwater;Ballico;Bear Creek;Cressey;Delhi;Dos Palos;Dos Palos Y;El Nido;Franklin;Gustine;Hilmar-Irwin;Le Grand;Livingston;Los Banos;McSwain;Merced;Planada;Santa Nella;Snelling;South Dos Palos;Stevinson;Tuttle;University of California-Merced;Volta;Winton
CA|24|Adin;Alturas;California Pines;Canby;Cedarville;Daphnedale Park;Eagleville;Fort Bidwell;Lake City;Likely;Lookout;New Pine Creek;Newell
CA|25|Aspen Springs;Benton;Bridgeport;Chalfant;Coleville;Crowley Lake;June Lake;Lee Vining;Mammoth Lakes;McGee Creek;Mono City;Sunny Slopes;Swall Meadows;Topaz;Twin Lakes;Virginia Lakes;Walker
CA|26+34|Aromas
CA|26|Boronda;Bradley;Carmel Valley Village;Carmel-by-the-Sea;Castroville;Chualar;Del Monte Forest;Del Rey Oaks;Elkhorn;Fort Hunter Liggett;Gonzales;Greenfield;King City;Las Lomas;Lockwood;Marina;Monterey;Moss Landing;Pacific Grove;Pajaro;Pine Canyon;Prunedale;Salinas;San Ardo;San Lucas;Sand City;Seaside;Soledad;Spreckels
CA|27|American Canyon;Angwin;Calistoga;Deer Park;Moskowite Corner;Napa;Oakville;Rutherford;Silverado Resort;St. Helena;Yountville
CA|28+30|Kingvale
CA|28|Alta Sierra;Floriston;Graniteville;Grass Valley;Lake Wildwood;Lake of the Pines;Nevada City;North San Juan;Penn Valley;Rough and Ready;Soda Springs;Truckee;Washington
CA|29|Aliso Viejo;Anaheim;Brea;Buena Park;Costa Mesa;Coto de Caza;Cypress;Dana Point;Fountain Valley;Fullerton;Garden Grove;Huntington Beach;Irvine;La Habra;La Palma;Ladera Ranch;Laguna Beach;Laguna Hills;Laguna Niguel;Laguna Woods;Lake Forest;Las Flores;Los Alamitos;Midway City;Mission Viejo;Modjeska;Newport Beach;North Tustin;Orange;Placentia;Rancho Mission Viejo;Rancho Santa Margarita;Rossmoor;San Clemente;San Juan Capistrano;Santa Ana;Seal Beach;Silverado;Stanton;Trabuco Canyon;Tustin;Villa Park;Westminster;Williams Canyon;Yorba Linda
CA|30|Alta;Auburn;Carnelian Bay;Cedar Flat;Colfax;Dollar Point;Dutch Flat;Foresthill;Granite Bay;Kings Beach;Lincoln;Loomis;Meadow Vista;Newcastle;North Auburn;Penryn;Rocklin;Roseville;Sheridan;Sunnyside-Tahoe City;Tahoe Vista
CA|31|Almanor;Beckwourth;Belden;Blairsden;Bucks Lake;C-Road;Canyondam;Caribou;Chester;Chilcoot-Vinton;Clio;Crescent Mills;Cromberg;Delleker;East Quincy;East Shore;Gold Mountain;Graeagle;Greenhorn;Greenville;Hamilton Branch;Indian Falls;Iron Horse;Johnsville;Keddie;La Porte;Lake Almanor Country Club;Lake Almanor Peninsula;Lake Almanor West;Lake Davis;Little Grass Valley;Mabie;Meadow Valley;Mohawk Vista;Paxton;Plumas Eureka;Portola;Prattville;Quincy;Spring Garden;Taylorsville;Tobin;Twain;Valley Ranch;Warner Valley;Whitehawk
CA|32|Aguanga;Anza;Banning;Beaumont;Bermuda Dunes;Blythe;Cabazon;Calimesa;Canyon Lake;Cathedral City;Cherry Valley;Coachella;Corona;Coronita;Desert Center;Desert Edge;Desert Hot Springs;Desert Palms;East Hemet;Eastvale;El Sobrante;French Valley;Garnet;Good Hope;Green Acres;Hemet;Highgrove;Home Gardens;Homeland;Idyllwild-Pine Cove;Indian Wells;Indio;Indio Hills;Jurupa Valley;La Quinta;Lake Elsinore;Lake Mathews;Lake Riverside;Lakeland Village;Lakeview;March ARB;Mead Valley;Meadowbrook;Mecca;Menifee;Mesa Verde;Moreno Valley;Mountain Center;Murrieta;Norco;North Shore;Nuevo;Oasis;Palm Desert;Palm Springs;Perris;Rancho Mirage;Ripley;Riverside;Romoland;Sage;San Jacinto;Sky Valley;Temecula;Temescal Valley;Thermal;Thousand Palms;Valle Vista;Vista Santa Rosa;Warm Springs;Whitewater;Wildomar;Winchester;Woodcrest
CA|33|Antelope;Arden-Arcade;Carmichael;Citrus Heights;Clay;Courtland;Elk Grove;Elverta;Fair Oaks;Florin;Folsom;Foothill Farms;Franklin;Freeport;Fruitridge Pocket;Galt;Gold River;Herald;Hood;Isleton;La Riviera;Lemon Hill;Mather;McClellan Park;North Highlands;Orangevale;Parkway;Rancho Cordova;Rancho Murieta;Rio Linda;Rosemont;Sacramento;Vineyard;Walnut Grove;Wilton
CA|34|Hollister;Ridgemark;San Juan Bautista;Tres Pinos
CA|35|Adelanto;Apple Valley;Baker;Barstow;Big Bear City;Big Bear Lake;Big River;Bloomington;Bluewater;Chino;Chino Hills;Colton;Crestline;Fontana;Fort Irwin;Grand Terrace;Hesperia;Highland;Homestead Valley;Joshua Tree;Lake Arrowhead;Lenwood;Loma Linda;Lucerne Valley;Lytle Creek;Mentone;Montclair;Morongo Valley;Mountain View Acres;Muscoy;Needles;Oak Glen;Oak Hills;Ontario;Phelan;Piñon Hills;Rancho Cucamonga;Redlands;Rialto;Running Springs;San Antonio Heights;San Bernardino;Searles Valley;Silver Lakes;Spring Valley Lake;Twentynine Palms;Upland;Victorville;Wrightwood;Yermo;Yucaipa;Yucca Valley
CA|36|Alpine;Bonita;Bonsall;Borrego Springs;Bostonia;Boulevard;Camp Pendleton Mainside;Camp Pendleton South;Campo;Carlsbad;Casa de Oro-Mount Helix;Chula Vista;Coronado;Crest;Del Dios;Del Mar;Descanso;El Cajon;Elfin Forest;Encinitas;Escondido;Eucalyptus Hills;Fairbanks Ranch;Fallbrook;Granite Hills;Harbison Canyon;Harmony Grove;Hidden Meadows;Imperial Beach;Jacumba;Jamul;Julian;La Mesa;La Presa;Lake San Marcos;Lakeside;Lemon Grove;Mount Laguna;National City;Oceanside;Pala;Pine Valley;Potrero;Poway;Rainbow;Ramona;Rancho San Diego;Rancho Santa Fe;San Diego;San Diego Country Estates;San Marcos;Santee;Solana Beach;Spring Valley;Valley Center;Vista;Winter Gardens
CA|37|San Francisco
CA|38|Acampo;August;Collierville;Country Club;Dogtown;Escalon;Farmington;French Camp;Garden Acres;Kennedy;Lathrop;Lincoln Village;Linden;Lockeford;Lodi;Manteca;Morada;Mountain House;Peters;Ripon;Stockton;Taft Mosswood;Terminous;Thornton;Tracy;Victor;Waterloo;Woodbridge
CA|39|Arroyo Grande;Atascadero;Avila Beach;Blacklake;California Polytechnic State University;Callender;Cambria;Cayucos;Creston;Edna;El Paso de Robles;Garden Farms;Grover Beach;Lake Nacimiento;Los Berros;Los Osos;Los Ranchos;Morro Bay;Nipomo;Oak Shores;Oceano;Paso Robles;Pismo Beach;San Luis Obispo;San Miguel;San Simeon;Santa Margarita;Shandon;Templeton;Whitley Gardens;Woodlands
CA|40|Atherton;Baywood Park;Belmont;Brisbane;Broadmoor;Burlingame;Colma;Daly City;East Palo Alto;El Granada;Emerald Lake Hills;Foster City;Half Moon Bay;Highlands;Hillsborough;La Honda;Ladera;Loma Mar;Menlo Park;Millbrae;Montara;Moss Beach;North Fair Oaks;Pacifica;Pescadero;Portola Valley;Redwood City;San Bruno;San Carlos;San Mateo;South San Francisco;West Menlo Park;Woodside
CA|41|Ballard;Buellton;Carpinteria;Casmalia;Cuyama;Eastern Goleta Valley;Garey;Goleta;Guadalupe;Isla Vista;Lompoc;Los Alamos;Los Olivos;Mission Canyon;Mission Hills;Montecito;New Cuyama;Orcutt;Santa Barbara;Santa Maria;Santa Ynez;Sisquoc;Solvang;Summerland;Toro Canyon;University of California-Santa Barbara;Vandenberg AFB;Vandenberg Village
CA|42|Alum Rock;Cambrian Park;Campbell;Cupertino;East Foothills;Fruitdale;Gilroy;Lexington Hills;Los Altos;Los Altos Hills;Los Gatos;Loyola;Milpitas;Monte Sereno;Morgan Hill;Mountain View;Palo Alto;San Jose;San Martin;Santa Clara;Saratoga;Stanford;Sunnyvale
CA|43|Amesti;Aptos;Aptos Hills-Larkin Valley;Ben Lomond;Bonny Doon;Boulder Creek;Brookdale;Capitola;Corralitos;Davenport;Day Valley;Felton;Freedom;Interlaken;La Selva Beach;Lompico;Mount Hermon;Pajaro Dunes;Paradise Park;Pasatiempo;Pleasure Point;Rio del Mar;Santa Cruz;Scotts Valley;Seacliff;Soquel;Twin Lakes;Watsonville;Zayante
CA|44|Anderson;Bella Vista;Big Bend;Burney;Cassel;Castella;Centerville;Cottonwood;Fall River Mills;French Gulch;Happy Valley;Hat Creek;Igo;Johnson Park;Jones Valley;Keswick;Lakehead;McArthur;Millville;Montgomery Creek;Mountain Gate;Oak Run;Old Station;Ono;Palo Cedro;Platina;Redding;Round Mountain;Shasta;Shasta Lake;Shingletown;Whitmore
CA|45|Alleghany;Calpine;Downieville;Goodyears Bar;Loyalton;Pike;Sattley;Sierra Brooks;Sierra City;Sierraville;Verdi
CA|46|Carrick;Dorris;Dunsmuir;Edgewood;Etna;Fort Jones;Gazelle;Greenview;Grenada;Happy Camp;Hornbrook;Lake Shastina;Macdoel;McCloud;Montague;Mount Hebron;Mount Shasta;Tennant;Tulelake;Weed;Yreka
CA|47|Allendale;Benicia;Dixon;Elmira;Fairfield;Green Valley;Hartley;Rio Vista;Suisun City;Vacaville;Vallejo
CA|48|Bloomfield;Bodega;Bodega Bay;Boyes Hot Springs;Carmet;Cazadero;Cloverdale;Cotati;El Verano;Eldridge;Fetters Hot Springs-Agua Caliente;Forestville;Fulton;Geyserville;Glen Ellen;Graton;Guerneville;Healdsburg;Jenner;Kenwood;Larkfield-Wikiup;Monte Rio;Occidental;Penngrove;Petaluma;Petaluma Center;Rohnert Park;Salmon Creek;Santa Rosa;Sea Ranch;Sebastopol;Sereno del Mar;Sonoma;Sonoma State University;Temelec;Timber Cove;Valley Ford;Windsor
CA|49|Airport;Bret Harte;Bystrom;Ceres;Cowan;Crows Landing;Del Rio;Denair;Diablo Grande;East Oakdale;Empire;Grayson;Hickman;Hughson;Keyes;Knights Ferry;La Grange;Modesto;Monterey Park Tract;Newman;Oakdale;Orange Blossom;Parklawn;Patterson;Riverbank;Riverdale Park;Rouse;Salida;Turlock;Valley Home;Waterford;West Modesto;Westley
CA|50|East Nicolaus;Live Oak;Meridian;Nicolaus;Rio Oso;Robbins;Sutter;Trowbridge;Yuba City
CA|51|Bend;Corning;Dales;Flournoy;Gerber;Lake California;Las Flores;Los Molinos;Manton;Mineral;Paskenta;Paynes Creek;Proberta;Rancho Tehama Reserve;Red Bluff;Richfield;Tehama;Vina
CA|52|Burnt Ranch;Coffee Creek;Douglas City;Hayfork;Hyampom;Junction City;Lewiston;Mad River;Post Mountain;Ruth;Salyer;Trinity Center;Trinity Village;Weaverville
CA|53|Allensworth;Alpaugh;California Hot Springs;Camp Nelson;Cedar Slope;Cutler;Delft Colony;Dinuba;Ducor;Earlimart;East Orosi;East Porterville;East Tulare Villa;El Monte Mobile Village;El Rancho;Exeter;Farmersville;Goshen;Hartland;Hypericum;Idlewild;Ivanhoe;Jovista;Kennedy Meadows;Lemon Cove;Lindcove;Lindsay;Linnell Camp;London;Matheny;McClenney Tract;Monson;Orosi;Panorama Heights;Patterson Tract;Pierpoint;Pine Flat;Pixley;Plainview;Ponderosa;Poplar-Cotton Center;Porterville;Posey;Poso Park;Richgrove;Rodriguez Camp;Sequoia Crest;Seville;Silver City;Springville;Strathmore;Sugarloaf Saw Mill;Sugarloaf Village;Sultana;Terra Bella;Teviston;Three Rivers;Tipton;Tonyville;Tooleville;Traver;Tulare;Visalia;Waukena;West Goshen;Wilsonia;Woodlake;Woodville;Woodville Farm Labor Camp;Yettem
CA|54|Cedar Ridge;Chinese Camp;Cold Springs;Columbia;East Sonora;Groveland;Jamestown;Long Barn;Mi-Wuk Village;Mono Vista;Phoenix Lake;Pine Mountain Lake;Sierra Village;Sonora;Soulsbyville;Strawberry;Tuolumne City;Tuttletown;Twain Harte
CA|55|Bell Canyon;Camarillo;Casa Conejo;Channel Islands Beach;El Rio;Fillmore;Lake Sherwood;Meiners Oaks;Mira Monte;Moorpark;Oak Park;Oak View;Ojai;Oxnard;Piru;Port Hueneme;San Buenaventura;Santa Paula;Santa Rosa Valley;Santa Susana;Saticoy;Simi Valley;Somis;Thousand Oaks;Ventura
CA|56|Brooks;Clarksburg;Davis;Dunnigan;El Macero;Esparto;Guinda;Knights Landing;Madison;Monument Hills;Rumsey;Tancred;University of California-Davis;West Sacramento;Winters;Woodland;Yolo
CA|57|Beale AFB;Camptonville;Challenge-Brownsville;Dobbins;Linda;Loma Rica;Marysville;Olivehurst;Plumas Lake;Smartsville;Wheatland
CO|0+2+18|Aurora
CO|0+2|Bennett;Strasburg;Watkins
CO|0+30|Arvada;Westminster
CO|0+62|Brighton;Lochbuie;Northglenn;Thornton
CO|0|Berkley;Commerce City;Derby;Federal Heights;North Washington;Shaw Heights;Sherrelwood;Todd Creek;Twin Lakes;Welby
CO|1|Alamosa;Alamosa East;Hooper
CO|2+18+30|Littleton
CO|2+30|Bow Mar;Columbine
CO|2|Aetna Estates;Brick Center;Byers;Centennial;Cherry Creek;Cherry Hills Village;Columbine Valley;Comanche Creek;Deer Trail;Dove Valley;Englewood;Four Square Mile;Foxfield;Glendale;Greenwood Village;Holly Hills;Inverness;Peoria;Sheridan
CO|3|Arboles;Pagosa Springs
CO|4|Campo;Pritchett;Springfield;Two Buttes;Vilas;Walsh
CO|5|Hasty;Las Animas;McClave
CO|6+30|Superior
CO|6+62|Erie;Longmont
CO|6|Allenspark;Altona;Bark Ranch;Bonanza Mountain Estates;Boulder;Crisman;Eldora;Eldorado Springs;Gold Hill;Gunbarrel;Hidden Lake;Jamestown;Lafayette;Lazy Acres;Leyner;Louisville;Lyons;Mountain Meadows;Nederland;Niwot;Paragon Estates;Pine Brook Hill;Seven Hills;St. Ann Highlands;Sugarloaf;Sunshine;Tall Timber;Valmont;Ward
CO|7|Broomfield
CO|8|Buena Vista;Garfield;Johnson Village;Maysville;Nathrop;Poncha Springs;Salida;Smeltertown
CO|9|Arapahoe;Cheyenne Wells;Kit Carson
CO|10+24|Central City
CO|10+30|Brook Forest
CO|10|Blue Valley;Downieville-Lawson-Dumont;Echo Hills;Empire;Floyd Hill;Georgetown;Idaho Springs;Pine Valley;Silver Plume;St. Mary's;Upper Bear Creek;Upper Witter Gulch
CO|11|Antonito;Capulin;Conejos;La Jara;Manassa;Romeo;Sanford
CO|12|Blanca;Fort Garland;San Acacio;San Luis
CO|13|Crowley;Olney Springs;Ordway;Sugar City
CO|14|Silver Cliff;Westcliffe
CO|15|Cedaredge;Crawford;Delta;Hotchkiss;Lazear;Orchard City;Paonia
CO|16|Denver
CO|17|Dove Creek;Rico
CO|18|Acres Green;Castle Pines;Castle Pines Village;Castle Rock;Franktown;Grand View Estates;Highlands Ranch;Larkspur;Lone Tree;Louviers;Meridian;Meridian Village;Parker;Perry Park;Roxborough Park;Sedalia;Sierra Ridge;Stepping Stone;Sterling Ranch;Stonegate;The Pinery;Westcreek
CO|19+49|Basalt
CO|19|Avon;Dotsero;Eagle;Edwards;El Jebel;Fulford;Gypsum;McCoy;Minturn;Red Cliff;Vail;Wolcott
CO|20+60|Green Mountain Falls
CO|20|Air Force Academy;Black Forest;Calhan;Cascade-Chipita Park;Cimarron Hills;Colorado Springs;Ellicott;Fort Carson;Fountain;Gleneagle;Manitou Springs;Monument;Palmer Lake;Peyton;Ramah;Rock Creek Park;Security-Widefield;Stratmoor;Woodmoor
CO|21|Elbert;Elizabeth;Kiowa;Matheson;Ponderosa Park;Simla
CO|22|Brookside;Cañon City;Coal Creek;Coaldale;Cotopaxi;Florence;Howard;Lincoln Park;Park Center;Penrose;Rockvale;Williamsburg
CO|23|Battlement Mesa;Carbonate;Carbondale;Catherine;Cattle Creek;Chacra;Glenwood Springs;Mulford;New Castle;No Name;Parachute;Rifle;Silt
CO|24|Black Hawk;Rollinsville
CO|25|Fraser;Granby;Grand Lake;Hot Sulphur Springs;Kremmling;Parshall;Tabernash;Winter Park
CO|26|Crested Butte;Gunnison;Marble;Mount Crested Butte;Pitkin;Somerset
CO|27|Cathedral;Lake City;Piedra
CO|28|Gardner;La Veta;Walsenburg
CO|29|Walden
CO|30|Applewood;Aspen Park;Dakota Ridge;East Pleasant View;Edgewater;Evergreen;Fairmount;Genesee;Golden;Idledale;Indian Hills;Ken Caryl;Kittredge;Lakeside;Lakewood;Morrison;Mountain View;West Pleasant View;Wheat Ridge
CO|31|Brandon;Eads;Haswell;Sheridan Lake;Towner
CO|32|Bethune;Burlington;Flagler;Seibert;Stratton;Vona
CO|33|Bayfield;Durango;Ignacio;Marvel;Southern Ute
CO|34|Leadville;Leadville North;Twin Lakes
CO|35+62|Berthoud;Johnstown;Timnath;Windsor
CO|35|Estes Park;Fort Collins;Laporte;Loveland;Red Feather Lakes;Wellington
CO|36|Aguilar;Branson;Cokedale;El Moro;Hoehne;Jansen;Kim;Lynn;Segundo;Starkville;Stonewall Gap;Trinidad;Valdez;Weston
CO|37|Arriba;Genoa;Hugo;Limon
CO|38|Atwood;Crook;Fleming;Iliff;Merino;Padroni;Peetz;Sterling
CO|39|Clifton;Collbran;De Beque;Fruita;Fruitvale;Grand Junction;Loma;Orchard Mesa;Palisade;Redlands
CO|40|City of Creede
CO|41|Craig;Dinosaur;Maybell
CO|42|Cortez;Dolores;Lewis;Mancos;Towaoc
CO|43|Montrose;Naturita;Nucla;Olathe;Redvale
CO|44|Blue Sky;Brush;Fort Morgan;Hillrose;Jackson Lake;Log Lane Village;Morgan Heights;Orchard;Saddle Ridge;Snyder;Trail Side;Weldona;Wiggins
CO|45|Cheraw;Fowler;La Junta;La Junta Gardens;Manzanola;North La Junta;Rocky Ford;Swink
CO|46|Colona;Loghill Village;Ouray;Portland;Ridgway
CO|47|Alma;Fairplay;Guffey;Hartsel
CO|48|Amherst;Haxtun;Holyoke;Paoli
CO|49|Aspen;Norrie;Redstone;Snowmass Village;Woody Creek
CO|50|Granada;Hartman;Holly;Lamar;Wiley
CO|51|Avondale;Beulah Valley;Blende;Boone;Colorado City;Pueblo;Pueblo West;Rye;Salt Creek;Vineland
CO|52|Meeker;Rangely
CO|53+55|Center
CO|53|Alpine;Del Norte;Gerrard;Monte Vista;South Fork
CO|54|Hayden;Oak Creek;Phippsburg;Steamboat Springs;Yampa
CO|55|Bonanza;Crestone;Moffat;Saguache
CO|56|Silverton
CO|57|Mountain Village;Norwood;Ophir;Placerville;Sawpit;Telluride
CO|58|Julesburg;Ovid;Sedgwick
CO|59|Blue River;Breckenridge;Copper Mountain;Dillon;Frisco;Heeney;Keystone;Montezuma;Silverthorne
CO|60|Cripple Creek;Divide;Florissant;Goldfield;Midland;Victor;Woodland Park
CO|61|Akron;Cope;Otis
CO|62|Aristocrat Ranchettes;Ault;Briggsdale;Dacono;Eaton;Evans;Firestone;Fort Lupton;Frederick;Garden City;Gilcrest;Greeley;Grover;Hudson;Keenesburg;Kersey;La Salle;Mead;Milliken;New Raymer;Nunn;Pierce;Platteville;Raymer;Severance
CO|63|Eckley;Idalia;Joes;Kirk;Laird;Vernon;Wray;Yuma
CT|0+2|Candlewood Lake Club
CT|0|Ball Pond;Bethel;Bigelow Corners;Bogus Hill;Botsford;Branchville;Bridgeport;Brookfield;Brookfield Center;Byram;Candlewood Isle;Candlewood Knolls;Candlewood Orchards;Candlewood Shores;Cannondale;Coleytown;Compo;Cos Cob;Danbury;Daniels Farm;Darien;Darien Downtown;Dodgingtown;East Village;Easton;Fairfield;Fairfield University;Georgetown;Glenville;Greens Farms;Greenwich;Hawleyville;Indian Field;Inglenook;Kellogg Point;Knollcrest;Lakes East;Lakes West;Lakeside Woods;Long Hill;Lordship;Mamanasco Lake;Mill Plain;Monroe;Murray;New Canaan;New Fairfield;Newtown;Noroton;Noroton Heights;Norwalk;Old Greenwich;Old Hill;Oronoque;Pemberwick;Plattsville;Poplar Plains;Redding;Redding Center;Ridgebury;Ridgefield;Riverside;Rock Ridge;Route 7 Gateway;Sacred Heart University;Sail Harbor;Sandy Hook;Saugatuck;Shelton;Sherman;South Wilton;Southport;Stamford;Staples;Stepney;Stratford;Stratford Downtown;Tashua;Taylor Corners;Tokeneke;Topstone;Trumbull;Trumbull Center;West Mountain;Weston;Westport;Westport Village;Wilton;Wilton Center
CT|1|Avon;Berlin;Bloomfield;Blue Hills;Bristol;Broad Brook;Burlington;Canton;Canton Valley;Collinsville;East Granby;East Hartford;East Windsor;Enfield;Farmington;Glastonbury;Glastonbury Center;Granby;Hartford;Hartland;Hazardville;Kensington;Manchester;Marlborough;New Britain;Newington;North Granby;Plainville;Plantsville;Rocky Hill;Salmon Brook;Sherwood Manor;Simsbury;Simsbury Center;South Windsor;Southington;Southwood Acres;Suffield;Suffield Depot;Tariffville;Terramuggus;Thompsonville;Weatogue;West Hartford;West Simsbury;Wethersfield;Windsor;Windsor Locks
CT|2|Bantam;Barkhamsted;Bethlehem;Bethlehem Village;Bridgewater;Canaan;Chimney Point;Colebrook;Cornwall;Cornwall Bridge;Falls Village;Gaylordsville;Goshen;Harwinton;Kent;Lakeville;Litchfield;Morris;New Hartford;New Hartford Center;New Milford;New Preston;Norfolk;North Canaan;Northwest Harwinton;Oakville;Pleasant Valley;Plymouth;Riverton;Roxbury;Salisbury;Sharon;Terryville;Thomaston;Torrington;Warren;Washington;Watertown;West Cornwall;Winchester;Winsted;Woodbury;Woodbury Center
CT|3|Chester;Chester Center;Clinton;Cromwell;Deep River;Deep River Center;Durham;East Haddam;East Hampton;Essex;Essex Village;Fenwick;Haddam;Higganum;Killingworth;Lake Pocotopaug;Middlefield;Middletown;Moodus;Old Saybrook;Old Saybrook Center;Portland;Saybrook Manor;Westbrook;Westbrook Center
CT|4|Ansonia;Beacon Falls;Bethany;Branford;Branford Center;Cheshire;Cheshire Village;Derby;East Haven;Guilford;Guilford Center;Hamden;Heritage Village;Madison;Madison Center;Meriden;Middlebury;Milford;Naugatuck;New Haven;North Branford;North Haven;Northford;Orange;Oxford;Prospect;Quinnipiac University;Seymour;Southbury;Wallingford;Wallingford Center;Waterbury;West Haven;Wolcott;Woodbridge;Woodmont
CT|5|Baltic;Bozrah;Colchester;Conning Towers-Nautilus Park;East Lyme;Franklin;Gales Ferry;Griswold;Groton;Groton Long Point;Jewett City;Lebanon;Ledyard;Lisbon;Long Hill;Lyme;Mashantucket;Montville;Mystic;New London;Niantic;Noank;North Stonington;Norwich;Old Lyme;Old Mystic;Oxoboxo River;Pawcatuck;Poquonock Bridge;Preston;Salem;Sprague;Stonington;Voluntown;Waterford
CT|6|Andover;Bolton;Columbia;Coventry;Coventry Lake;Crystal Lake;Ellington;Hebron;Mansfield;Mansfield Center;Rockville;Somers;South Coventry;Stafford;Stafford Springs;Storrs;Tolland;Union;Vernon;Willington
CT|7|Ashford;Brooklyn;Canterbury;Chaplin;Danielson;Dayville;East Brooklyn;Eastford;Hampton;Killingly;Lake Bungee;Lake Chaffee;Mechanicsville;Moosup;North Grosvenor Dale;Plainfield;Plainfield Village;Pomfret;Putnam;Quasset Lake;Quinebaug;Scotland;South Windham;South Woodstock;Sterling;Thompson;Wauregan;Willimantic;Windham;Witches Woods;Woodstock
DC|0|Washington
DE|0+1|Clayton;Smyrna
DE|0+2|Milford
DE|0|Bowers;Camden;Cheswold;Dover;Dover Base Housing;Farmington;Felton;Frederica;Harrington;Hartly;Highland Acres;Houston;Kent Acres;Kenton;Leipsic;Little Creek;Magnolia;Rising Sun-Lebanon;Riverview;Rodney Village;Viola;Woodside;Woodside East;Wyoming
DE|1|Arden;Ardencroft;Ardentown;Bear;Bellefonte;Brookside;Claymont;Delaware City;Edgemoor;Elsmere;Glasgow;Greenville;Hockessin;Middletown;New Castle;Newark;Newport;North Star;Odessa;Pike Creek;Pike Creek Valley;Port Penn;St. Georges;Townsend;Wilmington;Wilmington Manor
DE|2|Bethany Beach;Bethel;Blades;Bridgeville;Dagsboro;Delmar;Dewey Beach;Ellendale;Fenwick Island;Frankford;Georgetown;Greenwood;Henlopen Acres;Laurel;Lewes;Lincoln;Long Neck;Millsboro;Millville;Milton;Ocean View;Rehoboth Beach;Seaford;Selbyville;Slaughter Beach;South Bethany
FL|0|Alachua;Archer;Gainesville;Hawthorne;High Springs;La Crosse;Micanopy;Newberry;Waldo
FL|1|Glen St. Mary;Macclenny
FL|2|Callaway;Cedar Grove;Laguna Beach;Lower Grand Lagoon;Lynn Haven;Mexico Beach;Panama City;Panama City Beach;Parker;Pretty Bayou;Springfield;Tyndall AFB;Upper Grand Lagoon
FL|3|Brooker;Hampton;Lawtey;Starke
FL|4|Cape Canaveral;Cocoa;Cocoa Beach;Cocoa West;Grant-Valkaria;Indialantic;Indian Harbour Beach;June Park;Malabar;Melbourne;Melbourne Beach;Melbourne Village;Merritt Island;Micco;Mims;North Merritt Island;Palm Bay;Palm Shores;Patrick AFB;Port St. John;Rockledge;Satellite Beach;Scottsmoor;Sharpes;South Patrick Shores;Titusville;Tropical Park;Viera East;Viera West;West Canaveral Groves;West Melbourne
FL|5|Boulevard Gardens;Broadview Park;Coconut Creek;Cooper City;Coral Springs;Dania Beach;Davie;Deerfield Beach;Fort Lauderdale;Franklin Park;Hallandale Beach;Hillsboro Beach;Hillsboro Pines;Hollywood;Lauderdale Lakes;Lauderdale-by-the-Sea;Lauderhill;Lazy Lake;Lighthouse Point;Margate;Miramar;North Lauderdale;Oakland Park;Parkland;Pembroke Park;Pembroke Pines;Plantation;Pompano Beach;Roosevelt Gardens;Sea Ranch Lakes;Southwest Ranches;Sunrise;Tamarac;Washington Park;West Park;Weston;Wilton Manors
FL|6|Altha;Blountstown
FL|7+55|Englewood
FL|7|Charlotte Harbor;Charlotte Park;Cleveland;Grove City;Harbour Heights;Manasota Key;Port Charlotte;Punta Gorda;Rotonda;Solana
FL|8|Beverly Hills;Black Diamond;Citrus Hills;Citrus Springs;Crystal River;Floral City;Hernando;Homosassa;Homosassa Springs;Inverness;Inverness Highlands North;Inverness Highlands South;Lecanto;Pine Ridge;Sugarmill Woods
FL|9|Asbury Lake;Bellair-Meadowbrook Terrace;Fleming Island;Green Cove Springs;Keystone Heights;Lakeside;Middleburg;Oakleaf Plantation;Orange Park;Penney Farms
FL|10|Ave Maria;Berkshire Lakes;Chokoloskee;Everglades;Golden Gate;Goodland;Heritage Bay;Immokalee;Island Walk;Lely;Lely Resort;Marco Island;Marco Shores-Hammock Bay;Naples;Naples Manor;Naples Park;Orangetree;Pelican Bay;Pelican Marsh;Pine Ridge;Plantation Island;Verona Walk;Vineyards;Winding Cypress
FL|11|Five Points;Fort White;Lake City;Watertown
FL|12|Arcadia;Southeast Arcadia
FL|13|Cross City;Horseshoe Beach
FL|14|Atlantic Beach;Baldwin;Jacksonville;Jacksonville Beach;Neptune Beach
FL|15|Bellview;Brent;Century;Ensley;Ferry Pass;Gonzalez;Goulding;Molino;Myrtle Grove;Pensacola;Pensacola Station;Warrington;West Pensacola
FL|16+57|Marineland
FL|16+63|Flagler Beach
FL|16|Beverly Beach;Bunnell;Palm Coast
FL|17|Apalachicola;Carrabelle;Eastpoint;St. George Island
FL|18|Chattahoochee;Greensboro;Gretna;Havana;Midway;Quincy
FL|19+36|Fanning Springs
FL|19|Bell;Spring Ridge;Trenton
FL|20+24|Port LaBelle
FL|20|Buckhead Ridge;Moore Haven
FL|21|Port St. Joe;Wewahitchka
FL|22|Jasper;Jennings;White Springs
FL|23|Bowling Green;Fort Green;Fort Green Springs;Gardner;Lemon Grove;Limestone;Ona;Wauchula;Zolfo Springs
FL|24|Clewiston;Fort Denaud;Harlem;LaBelle;Montura;Pioneer
FL|25+50|Aripeka
FL|25|Bayport;Brookridge;Brooksville;Garden Grove;Hernando Beach;High Point;Hill 'n Dale;Istachatta;Lake Lindsey;Masaryktown;Nobleton;North Brooksville;North Weeki Wachee;Pine Island;Ridge Manor;South Brooksville;Spring Hill;Spring Lake;Timber Pines;Weeki Wachee;Weeki Wachee Gardens;Wiscon
FL|26|Avon Park;Lake Placid;Sebring
FL|27|Apollo Beach;Balm;Bloomingdale;Brandon;Carrollwood;Cheval;Citrus Park;Dover;East Lake-Orient Park;Egypt Lake-Leto;Fish Hawk;Gibsonton;Keystone;Lake Magdalene;Lutz;Mango;Northdale;Palm River-Clair Mel;Pebble Creek;Plant City;Progress Village;Riverview;Ruskin;Seffner;Sun City Center;Tampa;Temple Terrace;Thonotosassa;Town 'n' Country;University;Valrico;Westchase;Wimauma
FL|28|Bonifay;Esto;Noma;Ponce de Leon;Westville
FL|29|Fellsmere;Florida Ridge;Gifford;Indian River Shores;Orchid;Roseland;Sebastian;South Beach;Vero Beach;Vero Beach South;Vero Lake Estates;Wabasso;Wabasso Beach;West Vero Corridor;Windsor;Winter Beach
FL|30|Alford;Bascom;Campbellton;Cottondale;Graceville;Grand Ridge;Greenwood;Jacob City;Malone;Marianna;Sneads
FL|31|Aucilla;Lamont;Lloyd;Monticello;Wacissa;Waukeenah
FL|32|Day;Mayo
FL|33+47+48+52|Four Corners
FL|33|Altoona;Astatula;Astor;Clermont;Eustis;Ferndale;Fruitland Park;Groveland;Howey-in-the-Hills;Lady Lake;Lake Kathryn;Lake Mack-Forest Hills;Leesburg;Lisbon;Mascotte;Minneola;Montverde;Mount Dora;Mount Plymouth;Okahumpka;Paisley;Pine Lakes;Pittman;Silver Lake;Sorrento;Tavares;Umatilla;Yalaha
FL|34|Alva;Bokeelia;Bonita Springs;Buckingham;Burnt Store Marina;Cape Coral;Captiva;Charleston Park;Cypress Lake;Estero;Florida Gulf Coast University;Fort Myers;Fort Myers Beach;Fort Myers Shores;Gateway;Harlem Heights;Iona;Lehigh Acres;Lochmoor Waterway Estates;Matlacha;Matlacha Isles-Matlacha Shores;McGregor;North Fort Myers;Olga;Page Park;Palmona Park;Pine Island Center;Pine Manor;Pineland;Punta Rassa;San Carlos Park;Sanibel;St. James City;Suncoast Estates;Three Oaks;Tice;Verandah;Villas;Whiskey Creek
FL|35|Bradfordville;Capitola;Chaires;Fort Braden;Miccosukee;Tallahassee;Woodville
FL|36+40|Rainbow Lakes Estates
FL|36|Andrews;Bronson;Cedar Key;Chiefland;East Bronson;East Williston;Inglis;Manatee Road;Morriston;Otter Creek;Raleigh;Williston;Williston Highlands;Yankeetown
FL|37|Bristol;Hosford;Lake Mystic;Sumatra
FL|38|Greenville;Lee;Madison
FL|39+55|Lakewood Ranch;Longboat Key
FL|39|Anna Maria;Bayshore Gardens;Bradenton;Bradenton Beach;Cortez;Ellenton;Holmes Beach;Memphis;Palmetto;Samoset;South Bradenton;West Bradenton;West Samoset;Whitfield
FL|40+59|The Villages
FL|40|Belleview;Dunnellon;Lake Kerr;Liberty Triangle;Marion Oaks;McIntosh;Ocala;Ocala Estates;Ocklawaha;On Top of the World;Rainbow Park;Rainbow Springs;Reddick;Silver Springs;Silver Springs Shores;Silver Springs Shores East
FL|41|Hobe Sound;Indiantown;Jensen Beach;Jupiter Island;North River Shores;Ocean Breeze;Palm City;Port Salerno;Rio;Sewall's Point;Stuart
FL|42|Aventura;Bal Harbour;Bay Harbor Islands;Biscayne Park;Brownsville;Coral Gables;Coral Terrace;Country Club;Country Walk;Cutler Bay;Doral;El Portal;Fisher Island;Florida City;Fountainebleau;Gladeview;Glenvar Heights;Golden Beach;Golden Glades;Goulds;Hialeah;Hialeah Gardens;Homestead;Homestead Base;Indian Creek;Ives Estates;Kendale Lakes;Kendall;Kendall West;Key Biscayne;Leisure City;Medley;Miami;Miami Beach;Miami Gardens;Miami Lakes;Miami Shores;Miami Springs;Naranja;North Bay Village;North Miami;North Miami Beach;Ojus;Olympia Heights;Opa-locka;Palm Springs North;Palmetto Bay;Palmetto Estates;Pinecrest;Pinewood;Princeton;Richmond Heights;Richmond West;South Miami;South Miami Heights;Sunny Isles Beach;Sunset;Surfside;Sweetwater;Tamiami;The Crossings;The Hammocks;Three Lakes;Virginia Gardens;West Little River;West Miami;West Perrine;Westchester;Westview;Westwood Lakes
FL|43|Big Coppitt Key;Big Pine Key;Cudjoe Key;Duck Key;Islamorada, Village of Islands;Key Colony Beach;Key Largo;Key West;Layton;Marathon;North Key Largo;Stock Island;Tavernier
FL|44|Callahan;Fernandina Beach;Hilliard;Nassau Village-Ratliff;Yulee
FL|45|Cinco Bayou;Crestview;Destin;Eglin AFB;Fort Walton Beach;Hurlburt Field;Lake Lorraine;Laurel Hill;Mary Esther;Niceville;Ocean City;Shalimar;Valparaiso;Wright
FL|46|Cypress Quarters;Okeechobee;Taylor Creek
FL|47+56|Goldenrod
FL|47|Alafaya;Apopka;Azalea Park;Bay Hill;Bay Lake;Belle Isle;Bithlo;Christmas;Clarcona;Conway;Doctor Phillips;Eatonville;Edgewood;Fairview Shores;Gotha;Holden Heights;Horizon West;Hunters Creek;Lake Buena Vista;Lake Hart;Lake Mary Jane;Lockhart;Maitland;Meadow Woods;Oak Ridge;Oakland;Ocoee;Orlando;Orlovista;Paradise Heights;Pine Castle;Pine Hills;Rio Pinar;Sky Lake;South Apopka;Southchase;Taft;Tangelo Park;Tangerine;Tildenville;Union Park;University;Wedgefield;Williamsburg;Windermere;Winter Garden;Winter Park;Zellwood
FL|48+52|Poinciana
FL|48|Buenaventura Lakes;Campbell;Celebration;Kissimmee;St. Cloud;Yeehaw Junction
FL|49|Acacia Villas;Atlantis;Belle Glade;Boca Raton;Boynton Beach;Briny Breezes;Cabana Colony;Canal Point;Cloud Lake;Delray Beach;Glen Ridge;Golf;Greenacres;Gulf Stream;Gun Club Estates;Haverhill;Highland Beach;Hypoluxo;Juno Beach;Juno Ridge;Jupiter;Jupiter Farms;Jupiter Inlet Colony;Kenwood Estates;Lake Belvedere Estates;Lake Clarke Shores;Lake Harbor;Lake Park;Lake Worth Beach;Lantana;Limestone Creek;Loxahatchee Groves;Manalapan;Mangonia Park;North Palm Beach;Ocean Ridge;Pahokee;Palm Beach;Palm Beach Gardens;Palm Beach Shores;Palm Springs;Pine Air;Plantation Mobile Home Park;Riviera Beach;Royal Palm Beach;Royal Palm Estates;San Castle;Schall Circle;Seminole Manor;South Bay;South Palm Beach;Stacey Street;Tequesta;The Acreage;Watergate;Wellington;West Palm Beach;Westgate;Westlake
FL|50|Bayonet Point;Beacon Square;Connerton;Crystal Springs;Dade City;Dade City North;Elfers;Heritage Pines;Holiday;Hudson;Jasmine Estates;Key Vista;Lacoochee;Land O' Lakes;Meadow Oaks;Moon Lake;New Port Richey;New Port Richey East;Odessa;Pasadena Hills;Port Richey;Quail Ridge;River Ridge;San Antonio;Shady Hills;St. Leo;Trilby;Trinity;Wesley Chapel;Zephyrhills;Zephyrhills North;Zephyrhills South;Zephyrhills West
FL|51|Bardmoor;Bay Pines;Bear Creek;Belleair;Belleair Beach;Belleair Bluffs;Belleair Shore;Clearwater;Dunedin;East Lake;Feather Sound;Greenbriar;Gulfport;Harbor Bluffs;Indian Rocks Beach;Indian Shores;Kenneth City;Largo;Lealman;Madeira Beach;North Redington Beach;Oldsmar;Palm Harbor;Pinellas Park;Redington Beach;Redington Shores;Ridgecrest;Safety Harbor;Seminole;South Highpoint;South Pasadena;St. Pete Beach;St. Petersburg;Tarpon Springs;Tierra Verde;Treasure Island;West Lealman
FL|52|Alturas;Auburndale;Babson Park;Bartow;Bradley Junction;Combee Settlement;Crooked Lake Park;Crystal Lake;Cypress Gardens;Davenport;Dundee;Eagle Lake;Fort Meade;Frostproof;Fuller Heights;Fussels Corner;Grenelefe;Haines City;Highland City;Highland Park;Hillcrest Heights;Homeland;Indian Lake Estates;Inwood;Jan Phyl Village;Kathleen;Lake Alfred;Lake Hamilton;Lake Wales;Lakeland;Lakeland Highlands;Loughman;Medulla;Mulberry;Polk City;Wahneta;Waverly;Willow Oak;Winter Haven
FL|53|Crescent City;East Palatka;Interlachen;Palatka;Pomona Park;Welaka
FL|54|Allentown;Avalon;Bagdad;Berrydale;Brownsdale;Chumuckla;Cobbtown;Dickerson City;Dixonville;East Milton;Fidelis;Floridatown;Garcon Point;Gulf Breeze;Harold;Holley;Jay;Milton;Mount Carmel;Mulat;Munson;Navarre;Navarre Beach;Oriole Beach;Pace;Pea Ridge;Pine Level;Point Baker;Roeville;Springhill;Tiger Point;Wallace;Whitfield;Woodlawn Beach
FL|55|Bee Ridge;Desoto Acres;Desoto Lakes;Fruitville;Gulf Gate;Kensington Park;Lake Sarasota;Laurel;Nokomis;North Port;North Sarasota;Old Miakka;Osprey;Palmer Ranch;Pinecraft;Ridge Wood Heights;Sarasota;Sarasota Springs;Siesta Key;South Gate Ridge;South Sarasota;South Venice;Southgate;The Meadows;Vamo;Venice;Venice Gardens;Warm Mineral Springs
FL|56|Altamonte Springs;Black Hammock;Casselberry;Chuluota;Fern Park;Forest City;Geneva;Heathrow;Lake Mary;Longwood;Oviedo;Sanford;Wekiwa Springs;Winter Springs
FL|57|Butler Beach;Crescent Beach;Flagler Estates;Fruit Cove;Hastings;Nocatee;Palm Valley;Sawgrass;St. Augustine;St. Augustine Beach;St. Augustine Shores;St. Augustine South;Vilano Beach;World Golf Village
FL|58|Fort Pierce;Fort Pierce North;Fort Pierce South;Hutchinson Island South;Indian River Estates;Lakewood Park;Port St. Lucie;River Park;St. Lucie Village;White City
FL|59|Bushnell;Center Hill;Coleman;Lake Panasoffkee;Webster;Wildwood
FL|60|Branford;Live Oak
FL|61|Perry;Steinhatchee
FL|62|Lake Butler;Raiford;Worthington Springs
FL|63|Daytona Beach;Daytona Beach Shores;De Leon Springs;DeBary;DeLand;DeLand Southwest;Deltona;Edgewater;Glencoe;Holly Hill;Lake Helen;New Smyrna Beach;North DeLand;Oak Hill;Orange City;Ormond Beach;Ormond-by-the-Sea;Pierson;Ponce Inlet;Port Orange;Samsula-Spruce Creek;Seville;South Daytona;West DeLand
FL|64|Crawfordville;Panacea;Sopchoppy;St. Marks
FL|65|DeFuniak Springs;Freeport;Miramar Beach;Paxton
FL|66|Caryville;Chipley;Ebro;Vernon;Wausau
GA|0|Baxley;Graham;Surrency
GA|1|Axson;Pearson;Willacoochee
GA|2|Alma;Rockingham
GA|3|Newton
GA|4|Hardwick;Milledgeville
GA|5+67|Alto;Baldwin
GA|5+68|Gillsville;Lula
GA|5+77|Maysville
GA|5|Homer
GA|6+66+68+77|Braselton
GA|6+66|Auburn
GA|6|Bethlehem;Carl;Russell;Statham;Winder
GA|7+114|Taylorsville
GA|7|Adairsville;Cartersville;Emerson;Euharlee;Kingston;White
GA|8+76|Fitzgerald
GA|9+85|Ray City
GA|9|Alapaha;Enigma;Nashville
GA|10|Macon
GA|11+44|Empire
GA|11+86+142+157|Allentown
GA|11|Cochran
GA|12|Hickox;Hoboken;Hortense;Nahunta;Waynesville
GA|13+135|Barwick;Pavo
GA|13|Dixie;Morven;Quitman
GA|14|Pembroke;Richmond Hill
GA|15|Brooklet;Portal;Register;Statesboro
GA|16+120|Blythe
GA|16|Girard;Gough;Keysville;Midville;Sardis;Vidette;Waynesboro
GA|17|Flovilla;Jackson;Jenkinsburg
GA|18+48|Arlington
GA|18|Edison;Leary;Morgan
GA|19|Kings Bay Base;Kingsland;St. Marys;Waverly;Woodbine
GA|20|Metter;Pulaski
GA|21+47|Villa Rica
GA|21+70|Bremen;Temple
GA|21|Bowdon;Carrollton;Fairfield Plantation;Mount Zion;Roopville;Whitesburg
GA|22+145|Fort Oglethorpe;Lakeview
GA|22|Indian Springs;Ringgold
GA|23|Folkston;Homeland
GA|24|Bloomingdale;Dutch Island;Garden City;Henderson;Isle of Hope;Montgomery;Pooler;Port Wentworth;Savannah;Skidaway Island;Talahi Island;Thunderbolt;Tybee Island;Vernonburg;Whitemarsh Island;Wilmington Island
GA|25|Cusseta
GA|26|Lyerly;Menlo;Summerville;Trion
GA|27+111|Nelson
GA|27+59|Mountain Park
GA|27|Ball Ground;Canton;Holly Springs;Waleska;Woodstock
GA|28+107|Bogart
GA|28|Athens;Winterville
GA|29|Bluffton;Fort Gaines
GA|30+59|College Park
GA|30|Bonanza;Conley;Forest Park;Irondale;Jonesboro;Lake City;Lovejoy;Morrow;Riverdale
GA|31|Argyle;Cogdell;Du Pont;Fargo;Homerville
GA|32+47|Austell
GA|32+59|Roswell
GA|32|Acworth;Fair Oaks;Kennesaw;Kennesaw State University;Mableton;Marietta;Powder Springs;Smyrna;Vinings
GA|33|Ambrose;Broxton;Douglas;Nicholls
GA|34+136|Omega
GA|34|Berlin;Doerun;Ellenton;Funston;Moultrie;Norman Park
GA|35|Appling;Evans;Grovetown;Harlem;Martinez
GA|36|Adel;Cecil;Lenox;Sparks
GA|37+59|Chattahoochee Hills;Palmetto
GA|37+98|Haralson
GA|37|East Newnan;Grantville;Moreland;Newnan;Senoia;Sharpsburg;Turin
GA|38|Knoxville;Musella;Roberta
GA|39|Arabi;Cordele;Wenona
GA|40|New England;Trenton;West Brow;Wildwood
GA|41|Dawsonville
GA|42+59|Atlanta
GA|42|Avondale Estates;Belvedere Park;Brookhaven;Candler-McAfee;Chamblee;Clarkston;Decatur;Doraville;Druid Hills;Dunwoody;Gresham Park;Lithonia;North Decatur;North Druid Hills;Panthersville;Pine Lake;Redan;Scottdale;Stone Mountain;Stonecrest;Tucker
GA|43|Attapulgus;Bainbridge;Brinson;Climax;Faceville
GA|44+133|Milan
GA|44|Chauncey;Chester;Eastman;Rhine
GA|45|Byromville;Dooling;Lilly;Pinehurst;Unadilla;Vienna
GA|46|Albany;Putney
GA|47|Douglasville;Fairplay;Lithia Springs
GA|48|Blakely;Cedar Springs;Damascus;Jakin
GA|49|Echols County consolidated government
GA|50|Guyton;Rincon;Springfield
GA|51|Bowman;Dewy Rose;Elberton
GA|52+82|Adrian
GA|52|Canoochee;Garfield;Norristown;Nunez;Oak Park;Stillmore;Summertown;Swainsboro;Twin City
GA|53|Bellville;Claxton;Daisy;Hagan
GA|54|Blue Ridge;Epworth;McCaysville;Mineral Bluff;Morganton
GA|55|Brooks;Fayetteville;Peachtree City;Tyrone;Woolsey
GA|56|Berry College;Cave Spring;Lindale;Rome;Shannon
GA|57|Cumming
GA|58+126|Martin
GA|58+72+94|Royston
GA|58+72|Canon;Lavonia
GA|58|Carnesville;Franklin Springs;Gumlog
GA|59|Alpharetta;East Point;Fairburn;Hapeville;Johns Creek;Milton;Sandy Springs;South Fulton;Union City
GA|60|Cherry Log;East Ellijay;Ellijay
GA|61|Edge Hill;Gibson;Mitchell
GA|62|Brunswick;Country Club Estates;Dock Junction;Everett;Jekyll Island;St. Simons;Sterling
GA|63|Calhoun;Fairmount;Plainville;Ranger;Resaca
GA|64|Cairo;Calvary;Whigham
GA|65|Greensboro;Siloam;Union Point;White Plains;Woodville
GA|66+146|Loganville
GA|66+68|Buford;Rest Haven
GA|66|Berkeley Lake;Dacula;Duluth;Grayson;Lawrenceville;Lilburn;Norcross;Peachtree Corners;Snellville;Sugar Hill;Suwanee
GA|67+118|Tallulah Falls
GA|67|Clarkesville;Cornelia;Demorest;Mount Airy;Raoul
GA|68|Clermont;Flowery Branch;Gainesville;Oakwood
GA|69|Sparta
GA|70|Buchanan;Tallapoosa;Waco
GA|71+140|West Point
GA|71+98|Pine Mountain
GA|71|Antioch;Cataula;Ellerslie;Hamilton;Piney Grove;Shiloh;Waverly Hall
GA|72|Bowersville;Eagle Grove;Hartwell;Reed Creek
GA|73|Centralhatchee;Ephesus;Franklin;Glenn
GA|74+125|Heron Bay
GA|74|Hampton;Locust Grove;McDonough;Stockbridge
GA|75+110|Perry;Warner Robins
GA|75|Centerville;Robins AFB
GA|76|Ocilla
GA|77|Arcade;Commerce;Hoschton;Jefferson;Nicholson;Pendergrass;Talmo
GA|78|Monticello;Shady Dale
GA|79|Denton;Hazlehurst;Satilla
GA|80|Avera;Bartow;Louisville;Matthews;Stapleton;Wadley;Wrens
GA|81|Millen;Perkins
GA|82|Kite;Wrightsville
GA|83|Gray
GA|84|Aldora;Barnesville;Milner
GA|85|Lakeland;Stockton
GA|86|Cadwell;Dexter;Dublin;Dudley;East Dublin;Montrose;Rentz
GA|87|Leesburg;Smithville
GA|88|Allenhurst;Flemington;Fort Stewart;Gumbranch;Hinesville;Midway;Riceboro;Walthourville
GA|89|Lincolnton
GA|90|Ludowici
GA|91|Bemiss;Clyattville;Dasher;Hahira;Lake Park;Moody AFB;Naylor;Remerton;Valdosta
GA|92|Dahlonega
GA|93|Ideal;Marshallville;Montezuma;Oglethorpe
GA|94|Carlton;Colbert;Comer;Danielsville;Hull;Ila
GA|95|Buena Vista;Tazewell
GA|96|Dearing;Thomson
GA|97|Crescent;Darien;Eulonia
GA|98+129|Manchester
GA|98|Gay;Greenville;Lone Oak;Luthersville;Warm Springs;Woodbury
GA|99|Boykin;Colquitt
GA|100+135|Meigs
GA|100|Baconton;Camilla;Pelham;Sale City
GA|101|Bolingbroke;Culloden;Forsyth;Juliette;Smarr
GA|102+137|Vidalia
GA|102|Ailey;Alston;Higgston;Mount Vernon;Tarrytown;Uvalda
GA|103|Bostwick;Buckhead;Godfrey;Madison;Rutledge
GA|104|Chatsworth;Eton
GA|105|Columbus
GA|106+146|Social Circle
GA|106|Covington;Mansfield;Newborn;Oxford;Porterdale
GA|107|Bishop;North High Shoals;Watkinsville
GA|108|Arnoldsville;Crawford;Lexington;Maxeys
GA|109+114|Braswell
GA|109|Dallas;Hiram
GA|110|Byron;Fort Valley
GA|111|Jasper;Talking Rock
GA|112+147|Waycross
GA|112|Blackshear;Bristol;Mershon;Offerman;Patterson
GA|113|Concord;Hilltop;Meansville;Molena;Williamson;Zebulon
GA|114|Aragon;Cedartown;Rockmart
GA|115|Hawkinsville
GA|116|Crooked Creek;Eatonton
GA|117|Georgetown
GA|118|Clayton;Dillard;Mountain City;Sky Valley;Tiger
GA|119|Coleman;Cuthbert;Shellman
GA|120|Augusta;Hephzibah
GA|121|Conyers;Lakeview Estates;Milstead
GA|122|Ellaville
GA|123|Hiltonia;Newington;Oliver;Rocky Ford;Sylvania
GA|124|Donalsonville;Iron City
GA|125|East Griffin;Experiment;Griffin;Orchard Hill;Sunny Side
GA|126|Avalon;Toccoa
GA|127|Lumpkin;Richland
GA|128|Americus;Andersonville;De Soto;Leslie;Plains
GA|129|Box Springs;Geneva;Junction City;Talbotton;Woodland
GA|130|Crawfordville;Sharon
GA|131|Cobbtown;Collins;Glennville;Manassas;Mendes;Reidsville
GA|132|Butler;Howard;Reynolds
GA|133+152|McRae-Helena;Scotland
GA|133|Jacksonville;Lumber City
GA|134|Bronwood;Dawson;Parrott;Sasser
GA|135|Boston;Coolidge;Ochlocknee;Thomasville
GA|136|Phillipsburg;Tifton;Ty Ty;Unionville
GA|137|Lyons;Ohoopee;Santa Claus
GA|138|Hiawassee;Tate City;Young Harris
GA|139|Soperton
GA|140|Hogansville;LaGrange
GA|141|Ashburn;Rebecca;Sycamore
GA|142+157|Danville
GA|142|Jeffersonville
GA|143|Blairsville
GA|144|Hannahs Mill;Lincoln Park;Salem;Sunset Village;The Rock;Thomaston;Yatesville
GA|145|Chattanooga Valley;Chickamauga;Fairview;LaFayette;Lookout Mountain;Rock Spring;Rossville
GA|146|Between;Good Hope;Jersey;Monroe;Walnut Grove
GA|147|Deenwood;Dixie Union;Manor;Millwood;Waresboro
GA|148|Camak;Norwood;Warrenton
GA|149|Davisboro;Deepstep;Harrison;Oconee;Riddleville;Sandersville;Tennille;Warthen
GA|150|Gardi;Jesup;Odum;Screven
GA|151|Webster County unified government
GA|152|Alamo;Glenwood
GA|153|Cleveland;Helen;Sautee-Nacoochee;Yonah
GA|154|Cohutta;Dalton;Tunnel Hill;Varnell
GA|155|Abbeville;Pineview;Pitts;Rochelle;Seville
GA|156|Rayle;Tignall;Washington
GA|157|Gordon;Irwinton;Ivey;McIntyre;Toomsboro
GA|158|Poulan;Sumner;Sylvester;Warwick
IA|0+38|Adair;Casey;Stuart
IA|0|Bridgewater;Fontanelle;Greenfield;Orient
IA|1+86|Lenox
IA|1|Carbon;Corning;Nodaway;Prescott
IA|2+21|Postville
IA|2|Harpers Ferry;Lansing;New Albin;Waterville;Waukon
IA|3+67|Moravia
IA|3|Centerville;Cincinnati;Exline;Moulton;Mystic;Numa;Plano;Rathbun;Udell;Unionville
IA|4|Audubon;Brayton;Exira;Gray;Kimballton
IA|5+56|Walford
IA|5|Atkins;Belle Plaine;Blairstown;Garrison;Keystone;Luzerne;Mount Auburn;Newhall;Norway;Shellsburg;Urbana;Van Horne;Vinton;Watkins
IA|6+8|Janesville
IA|6+9|Jesup
IA|6|Cedar Falls;Dunkerton;Elk Run Heights;Evansdale;Gilbertville;Hudson;La Porte City;Raymond;Washburn;Waterloo
IA|7+24|Woodward
IA|7+76+84|Sheldahl
IA|7+84|Slater
IA|7|Beaver;Berkley;Boone;Boxholm;Fraser;Luther;Madrid;Ogden;Pilot Mound
IA|8+32|Sumner
IA|8|Denver;Frederika;Plainfield;Readlyn;Tripoli;Waverly
IA|9+32|Fairbank;Stanley
IA|9|Aurora;Brandon;Hazleton;Independence;Lamont;Quasqueton;Rowley;Winthrop
IA|10|Albert City;Alta;Lakeside;Linn Grove;Marathon;Newell;Rembrandt;Sioux Rapids;Storm Lake;Truesdale
IA|11+33|Greene
IA|11|Allison;Aplington;Aredale;Bristow;Clarksville;Dumont;New Hartford;Parkersburg;Shell Rock
IA|12+80|Lytton
IA|12+93|Farnhamville
IA|12|Jolley;Knierim;Lake City;Lohrville;Manson;Pomeroy;Rinard;Rockwell City;Somers;Twin Lakes;Yetter
IA|13+36|Ralston
IA|13+38|Coon Rapids
IA|13|Arcadia;Breda;Carroll;Dedham;Glidden;Halbur;Lanesboro;Lidderdale;Manning;Templeton;Willey
IA|14|Anita;Atlantic;Cumberland;Griswold;Lewis;Marne;Massena;Wiota
IA|15+51|West Branch
IA|15+69+81|Durant
IA|15+69|Wilton
IA|15|Bennett;Clarence;Downey;Lowden;Mechanicsville;Rochester;Stanwood;Tipton
IA|16+33|Nora Springs
IA|16|Burchinal;Clear Lake;Dougherty;Mason City;Meservey;Plymouth;Portland;Rock Falls;Rockwell;Swaledale;Thornton;Ventura
IA|17|Aurelia;Cherokee;Cleghorn;Larrabee;Marcus;Meriden;Quimby;Washta
IA|18+33|Nashua
IA|18+44|Protivin
IA|18|Alta Vista;Bassett;Fredericksburg;Ionia;Lawler;New Hampton;North Washington
IA|19|Murray;Osceola;Woodburn
IA|20|Dickens;Everly;Fostoria;Gillett Grove;Greenville;Peterson;Rossie;Royal;Spencer;Webb
IA|21+27|Edgewood
IA|21|Clayton;Elkader;Elkport;Farmersburg;Garber;Garnavillo;Guttenberg;Luana;Marquette;McGregor;Monona;North Buena Vista;Osterdock;St. Olaf;Strawberry Point;Volga
IA|22+48|Maquoketa
IA|22+81|Big Rock
IA|22|Andover;Calamus;Camanche;Charlotte;Clinton;DeWitt;Delmar;Goose Lake;Grand Mound;Lost Nation;Low Moor;Toronto;Welton;Wheatland
IA|23+42|Dunlap
IA|23|Arion;Aspinwall;Buck Grove;Charter Oak;Deloit;Denison;Dow City;Kiron;Manilla;Ricketts;Schleswig;Vail;Westside
IA|24+60+76+90|West Des Moines
IA|24+76|Clive;Granger;Grimes;Urbandale
IA|24|Adel;Bouton;Dallas Center;Dawson;De Soto;Dexter;Linden;Minburn;Perry;Redfield;Van Meter;Waukee
IA|25|Bloomfield;Drakesville;Floris;Pulaski
IA|26|Davis City;Decatur City;Garden Grove;Grand River;Lamoni;Le Roy;Leon;Pleasanton;Van Wert;Weldon
IA|27+30|Dyersville
IA|27|Colesburg;Delaware;Delhi;Dundee;Earlville;Greeley;Hopkinton;Manchester;Masonville;Ryan
IA|28|Augusta;Beaverdale;Burlington;Danville;Kingston;Mediapolis;Middletown;Oak Hills;Sperry;West Burlington;Yarmouth
IA|29|Arnolds Park;Lake Park;Milford;Okoboji;Orleans;Spirit Lake;Superior;Terril;Wahpeton;West Okoboji
IA|30+48|Zwingle
IA|30+52|Cascade
IA|30|Asbury;Balltown;Bankston;Bernard;Centralia;Dubuque;Durango;Epworth;Farley;Graf;Holy Cross;Luxemburg;New Vienna;Peosta;Rickardsville;Sageville;Sherrill;Worthington
IA|31|Armstrong;Dolliver;Estherville;Gruver;Ringsted;Wallingford
IA|32|Arlington;Clermont;Elgin;Fayette;Hawkeye;Maynard;Oelwein;Randalia;St. Lucas;Wadena;Waucoma;West Union;Westgate
IA|33|Charles City;Colwell;Floyd;Marble Rock;Rockford;Roseville;Rudd
IA|34+41|Ackley
IA|34+98|Dows
IA|34|Alexander;Bradford;Chapin;Coulter;Geneva;Hampton;Hansell;Latimer;Popejoy;Sheffield
IA|35+64|Tabor
IA|35+72|Shenandoah
IA|35|Anderson;Bartlett;Farragut;Hamburg;Imogene;Percival;Randolph;Riverton;Sidney;Thurman
IA|36|Churdan;Dana;Grand Junction;Jefferson;Paton;Rippey;Scranton
IA|37|Beaman;Conrad;Dike;Grundy Center;Holland;Morrison;Reinbeck;Stout;Wellsburg
IA|38|Bagley;Bayard;Diamondhead Lake;Guthrie Center;Jamaica;Lake Panorama;Menlo;Panora;Yale
IA|39+93|Stratford
IA|39|Blairsburg;Ellsworth;Jewell Junction;Kamrar;Randall;Stanhope;Webster City;Williams
IA|40+94|Forest City
IA|40|Britt;Corwith;Crystal Lake;Duncan;Garner;Goodell;Hayfield;Hutchins;Kanawha;Klemme;Miller;Woden
IA|41|Alden;Buckeye;Eldora;Garden City;Hubbard;Iowa Falls;New Providence;Owasa;Radcliffe;Steamboat Rock;Union;Whitten
IA|42|California Junction;Little Sioux;Logan;Magnolia;Missouri Valley;Modale;Mondamin;Persia;Pisgah;River Sioux;Woodbine
IA|43+50+91|Coppock
IA|43|Hillsboro;Lowell;Mount Pleasant;Mount Union;New London;Olds;Rome;Salem;Swedesburg;Trenton;Wayland;Westwood;Winfield
IA|44+65|Riceville
IA|44|Chester;Cresco;Elma;Lime Springs
IA|45+54|Lu Verne
IA|45+75|Gilmore City
IA|45|Bode;Bradgate;Dakota City;Hardy;Humboldt;Livermore;Ottosen;Pioneer;Renwick;Rutland;Thor
IA|46|Arthur;Battle Creek;Galva;Holstein;Ida Grove
IA|47+53|North English
IA|47+78|Victor
IA|47|Amana;Conroy;East Amana;High Amana;Homestead;Ladora;Marengo;Middle Amana;Millersburg;Parnell;South Amana;West Amana;Williamsburg
IA|48|Andrew;Baldwin;Bellevue;La Motte;Miles;Monmouth;Preston;Sabula;Spragueville;Springbrook;St. Donatus
IA|49+76|Mitchellville
IA|49|Baxter;Colfax;Kellogg;Lambs Grove;Lynnville;Mingo;Monroe;Newton;Oakland Acres;Prairie City;Reasnor;Sully;Valeria
IA|50|Batavia;Fairfield;Libertyville;Lockridge;Maharishi Vedic City;Packwood;Pleasant Plain
IA|51|Coralville;Frytown;Hills;Iowa City;Lone Tree;North Liberty;Oxford;Shueyville;Solon;Swisher;Tiffin;University Heights
IA|52|Anamosa;Center Junction;Martelle;Monticello;Morley;Olin;Onslow;Oxford Junction;Stone City;Wyoming
IA|53+91|Keota
IA|53|Delta;Gibson;Harper;Hayesville;Hedrick;Keswick;Kinross;Martinsburg;Ollie;Richland;Sigourney;South English;Thornburg;Webster;What Cheer
IA|54+73|West Bend
IA|54|Algona;Bancroft;Burt;Fenton;Irvington;Lakota;Ledyard;Lone Rock;Sexton;St. Benedict;St. Joseph;Swea City;Titonka;Wesley;Whittemore
IA|55|Argyle;Denmark;Donnellson;Fort Madison;Franklin;Houghton;Keokuk;Montrose;Mooar;Sandusky;St. Paul;West Point;Wever
IA|56|Alburnett;Bertram;Cedar Rapids;Center Point;Central City;Coggon;Ely;Fairfax;Hiawatha;Lisbon;Marion;Mount Vernon;Palo;Prairieburg;Robins;Springville;Walker
IA|57|Columbus City;Columbus Junction;Cotter;Fredonia;Grandview;Letts;Morning Sun;Oakville;Wapello
IA|58|Chariton;Derby;Lucas;Russell;Williamson
IA|59|Alvord;Doon;George;Inwood;Larchwood;Lester;Little Rock;Rock Rapids
IA|60+90|Bevington
IA|60|Earlham;East Peru;Macksburg;Patterson;St. Charles;Truro;Winterset
IA|61+62|Pella
IA|61+67+89|Eddyville
IA|61+78|Barnes City
IA|61|Beacon;Fremont;Keomah Village;Leighton;New Sharon;Oskaloosa;Rose Hill;University Park
IA|62|Bussey;Hamilton;Harvey;Knoxville;Marysville;Melcher-Dallas;Pleasantville;Swan
IA|63+85|Le Grand
IA|63|Albion;Clemons;Ferguson;Gilman;Green Mountain;Haverhill;Laurel;Liscomb;Marshalltown;Melbourne;Rhodes;St. Anthony;State Center
IA|64|Emerson;Glenwood;Hastings;Henderson;Malvern;Mineola;Pacific Junction;Silver City
IA|65|Carpenter;Little Cedar;McIntire;Meyer;Mitchell;Mona;New Haven;Orchard;Osage;Otranto;St. Ansgar;Stacyville;Toeterville
IA|66|Blencoe;Castana;Mapleton;Moorhead;Onawa;Rodney;Soldier;Turin;Ute;Whiting
IA|67|Albia;Lovilia;Melrose
IA|68|Coburg;Elliott;Grant;Red Oak;Stanton;Villisca
IA|69+81|Blue Grass;Walcott
IA|69|Atalissa;Conesville;Fairport;Fruitland;Kent Estates;Montpelier;Moscow;Muscatine;Nichols;Stockton;West Liberty
IA|70+83|Sheldon
IA|70|Archer;Calumet;Hartley;Paullina;Primghar;Sanborn;Sutherland
IA|71|Ashton;Harris;Melvin;Ocheyedan;Sibley
IA|72|Blanchard;Braddyville;Clarinda;Coin;College Springs;Essex;Hepburn;Northboro;Shambaugh;Yorktown
IA|73|Ayrshire;Curlew;Cylinder;Emmetsburg;Graettinger;Mallard;Rodman;Ruthven
IA|74+96|Sioux City
IA|74|Akron;Brunsville;Craig;Hinton;Kingsley;Le Mars;Merrill;Oyens;Remsen;Struble;Westfield
IA|75|Fonda;Havelock;Laurens;Palmer;Plover;Pocahontas;Rolfe;Varina
IA|76+90|Carlisle;Des Moines;Norwalk
IA|76|Alleman;Altoona;Ankeny;Bondurant;Elkhart;Johnston;Pleasant Hill;Polk City;Runnells;Saylorville;Windsor Heights
IA|77+82|Shelby
IA|77|Avoca;Bentley;Carson;Carter Lake;Council Bluffs;Crescent;Hancock;Loveland;Macedonia;McClelland;Minden;Neola;Oakland;Treynor;Underwood;Walnut;Weston
IA|78|Brooklyn;Deep River;Grinnell;Guernsey;Hartwick;Holiday Lake;Malcom;Montezuma;Searsboro
IA|79+86|Clearfield
IA|79+87|Shannon City
IA|79|Beaconsfield;Benton;Delphos;Diagonal;Ellston;Kellerton;Maloy;Mount Ayr;Redding;Sun Valley Lake;Tingley
IA|80|Auburn;Early;Lake View;Nemaha;Odebolt;Sac City;Schaller;Wall Lake
IA|81|Argo;Bettendorf;Buffalo;Davenport;Dixon;Donahue;Eldridge;Le Claire;Long Grove;Maysville;McCausland;New Liberty;Panorama Park;Park View;Plainview;Princeton;Riverdale
IA|82|Corley;Defiance;Earling;Elk Horn;Harlan;Irwin;Jacksonville;Kirkman;Panama;Portsmouth;Tennant;Westphalia
IA|83|Alton;Boyden;Chatsworth;Granville;Hawarden;Hospers;Hull;Ireton;Matlock;Maurice;Orange City;Rock Valley;Sioux Center
IA|84|Ames;Cambridge;Collins;Colo;Gilbert;Huxley;Kelley;Maxwell;McCallsburg;Nevada;Roland;Story City;Zearing
IA|85|Chelsea;Clutier;Dysart;Elberon;Garwin;Gladbrook;Lincoln;Montour;Tama;Toledo;Traer;Vining
IA|86|Athelstan;Bedford;Blockton;Conway;Gravity;New Market;Sharpsburg
IA|87|Afton;Arispe;Creston;Cromwell;Kent;Lorimor;Thayer
IA|88|Birmingham;Bonaparte;Cantril;Douds;Farmington;Keosauqua;Leando;Milton;Mount Sterling;Stockport
IA|89|Agency;Blakesburg;Chillicothe;Eldon;Kirkville;Ottumwa
IA|90|Ackworth;Cumming;Hartford;Indianola;Lacona;Martensdale;Milo;New Virginia;Sandyville;Spring Hill;St. Marys
IA|91|Ainsworth;Brighton;Crawfordsville;Kalona;Riverside;Washington;Wellman;West Chester
IA|92|Allerton;Clio;Corydon;Humeston;Lineville;Millerton;Promise City;Seymour
IA|93|Badger;Barnum;Callender;Clare;Coalville;Dayton;Duncombe;Fort Dodge;Gowrie;Harcourt;Lehigh;Moorland;Otho;Vincent
IA|94|Buffalo Center;Lake Mills;Leland;Rake;Scarville;Thompson
IA|95|Burr Oak;Calmar;Castalia;Decorah;Fort Atkinson;Jackson Junction;Ossian;Ridgeway;Spillville
IA|96|Anthon;Bronson;Climbing Hill;Correctionville;Cushing;Danbury;Hornick;Lawton;Moville;Oto;Pierson;Salix;Sergeant Bluff;Sloan;Smithland
IA|97|Bolan;Fertile;Grafton;Hanlontown;Joice;Kensett;Manly;Northwood
IA|98|Belmond;Clarion;Eagle Grove;Galt;Goldfield;Rowan;Woolstock
ID|0+13|Star
ID|0|Avimor;Boise City;Eagle;Garden City;Hidden Springs;Kuna;Meridian
ID|1|Council;New Meadows
ID|2+38|Pocatello
ID|2+5|Fort Hall
ID|2|Arimo;Chubbuck;Downey;Inkom;Lava Hot Springs;McCammon;Tyhee
ID|3|Bennington;Bloomington;Georgetown;Montpelier;Paris;St. Charles
ID|4|De Smet;Fernwood;Parkline;Plummer;St. Maries;Tensed
ID|5|Aberdeen;Atomic City;Basalt;Blackfoot;Firth;Groveland;Moreland;Riverside;Rockford;Shelley
ID|6|Bellevue;Carey;Gannett;Hailey;Ketchum;Sun Valley
ID|7|Banks;Crouch;Garden Valley;Horseshoe Bend;Idaho City;Lowman;Placerville;Robie Creek
ID|8|Blanchard;Clark Fork;Coolin;Dover;East Hope;Hope;Kootenai;Laclede;Oldtown;Ponderay;Priest River;Sandpoint
ID|9+25|Ririe
ID|9|Ammon;Idaho Falls;Iona;Irwin;Lincoln;Swan Valley;Ucon
ID|10|Bonners Ferry;Moyie Springs
ID|11|Arco;Butte City;Moore
ID|12|Fairfield
ID|13|Caldwell;Greenleaf;Melba;Middleton;Nampa;Notus;Parma;Wilder
ID|14|Bancroft;Grace;Soda Springs
ID|15+33|Burley
ID|15|Albion;Declo;Malta;Oakley
ID|16|Dubois;Spencer
ID|17|Elk River;Orofino;Pierce;Weippe
ID|18|Challis;Clayton;Lost River;Mackay;Stanley
ID|19|Glenns Ferry;Hammett;Mountain Home;Mountain Home AFB
ID|20|Clifton;Dayton;Franklin;Oxford;Preston;Weston
ID|21|Ashton;Drummond;Island Park;Newdale;Parker;St. Anthony;Teton;Warm River
ID|22|Emmett;Letha
ID|23|Bliss;Gooding;Hagerman;Wendell
ID|24+30|Kamiah
ID|24|Cottonwood;Elk City;Ferdinand;Grangeville;Kooskia;Riggins;Stites;White Bird
ID|25|Hamer;Lewisville;Menan;Mud Lake;Rigby;Roberts
ID|26|Eden;Hazelton;Jerome
ID|27|Athol;Coeur d'Alene;Conkling Park;Dalton Gardens;Fernan Lake Village;Harrison;Hauser;Hayden;Hayden Lake;Huetter;Post Falls;Rathdrum;Rockford Bay;Spirit Lake;State Line;Worley
ID|28|Bovill;Deary;Genesee;Juliaetta;Kendrick;Moscow;Onaway;Potlatch;Princeton;Troy;Viola
ID|29|Leadore;Salmon
ID|30|Craigmont;Nezperce;Reubens;Winchester
ID|31|Dietrich;Richfield;Shoshone
ID|32|Rexburg;Sugar City
ID|33|Acequia;Heyburn;Minidoka;Paul;Rupert
ID|34|Culdesac;Lapwai;Lewiston;Peck;Sweetwater
ID|35|Malad City
ID|36|Bruneau;Grand View;Homedale;Marsing;Murphy
ID|37|Fruitland;New Plymouth;Payette
ID|38|American Falls;Arbon Valley;Rockland
ID|39|Kellogg;Mullan;Osburn;Pinehurst;Silverton;Smelterville;Wallace;Wardner
ID|40|Driggs;Tetonia;Victor
ID|41|Buhl;Castleford;Filer;Hansen;Hollister;Kimberly;Murtaugh;Twin Falls
ID|42|Cascade;Donnelly;McCall;Smiths Ferry;Yellow Pine
ID|43|Cambridge;Midvale;Weiser
IL|0|Adams;Beverly;Bloomfield;Burton;Camp Point;Clayton;Coatsburg;Columbus;Fall Creek;Fowler;Golden;La Prairie;Liberty;Lima;Loraine;Marcelline;Mendon;Meyer;Paloma;Payson;Plainville;Quincy;Richfield;Ursa
IL|1|Cairo;East Cape Girardeau;McClure;Olive Branch;Tamms;Thebes;Unity
IL|2+13|Keyesport
IL|2+56|Pierron
IL|2+67|Donnellson;Panama
IL|2|Greenville;Mulberry Grove;Old Ripley;Pocahontas;Smithboro;Sorento
IL|3+100|Argyle;Cherry Valley;Loves Park
IL|3|Belvidere;Caledonia;Candlewick Lake;Capron;Garden Prairie;Poplar Grove;Timberlane
IL|4|Mound Station;Mount Sterling;Ripley;Versailles
IL|5+36|Annawan
IL|5+48|Dalzell;Peru
IL|5|Arlington;Buda;Bureau Junction;Cherry;De Pue;Dover;Hollowayville;La Moille;Ladd;Malden;Manlius;Mineral;Neponset;New Bedford;Ohio;Princeton;Seatonville;Sheffield;Spring Valley;Tiskilwa;Walnut;Wyanet
IL|6|Batchtown;Brussels;Hamburg;Hardin;Kampsville
IL|7|Chadwick;Lake Carroll;Lanark;Milledgeville;Mount Carroll;Savanna;Shannon;Thomson
IL|8|Arenzville;Ashland;Beardstown;Chandlerville;Virginia
IL|9+73|Ivesdale
IL|9+91|Allerton
IL|9|Bondville;Broadlands;Champaign;Dewey;Fisher;Foosland;Gifford;Homer;Lake of the Woods;Longview;Ludlow;Mahomet;Ogden;Penfield;Pesotum;Philo;Rantoul;Royal;Sadorus;Savoy;Seymour;Sidney;St. Joseph;Thomasboro;Tolono;Urbana
IL|10+67|Harvel
IL|10+85|Moweaqua;Pana
IL|10|Assumption;Bulpitt;Edinburg;Jeisyville;Kincaid;Langleyville;Morrisonville;Mount Auburn;Owaneco;Palmer;Stonington;Taylorville;Tovey
IL|11+17|Casey
IL|11|Marshall;Martinsville;West Union;Westfield
IL|12|Clay City;Flora;Iola;Louisville;Sailor Springs;Xenia
IL|13+40+57+94|Centralia
IL|13+57+94|Wamac
IL|13+86|New Baden
IL|13|Albers;Aviston;Bartelso;Beckemeyer;Breese;Carlyle;Damiansville;Germantown;Hoffman;Huey;St. Rose;Trenton
IL|14+17|Janesville;Trilla
IL|14|Ashmore;Charleston;Humboldt;Lerna;Mattoon;Oakland
IL|15+21+44|Bartlett
IL|15+21+98|Lemont;Woodridge
IL|15+21|Bensenville;Burr Ridge;Chicago;Elk Grove Village;Elmhurst;Hanover Park;Hinsdale;Roselle;Schaumburg
IL|15+44+49+62|Barrington Hills
IL|15+44|East Dundee;Elgin;Hoffman Estates
IL|15+49|Barrington;Buffalo Grove;Deer Park;Deerfield;Wheeling
IL|15+98|Crete;Frankfort;Homer Glen;Orland Park;Park Forest;Steger;Tinley Park;University Park
IL|15|Alsip;Arlington Heights;Bedford Park;Bellwood;Berkeley;Berwyn;Blue Island;Bridgeview;Broadview;Brookfield;Burbank;Burnham;Calumet City;Calumet Park;Chicago Heights;Chicago Ridge;Cicero;Country Club Hills;Countryside;Crestwood;Des Plaines;Dixmoor;Dolton;East Hazel Crest;Elmwood Park;Evanston;Evergreen Park;Flossmoor;Ford Heights;Forest Park;Forest View;Franklin Park;Glencoe;Glenview;Glenwood;Golf;Harvey;Harwood Heights;Hazel Crest;Hickory Hills;Hillside;Hodgkins;Hometown;Homewood;Indian Head Park;Inverness;Justice;Kenilworth;La Grange;La Grange Park;Lansing;Lincolnwood;Lynwood;Lyons;Markham;Matteson;Maywood;McCook;Melrose Park;Merrionette Park;Midlothian;Morton Grove;Mount Prospect;Niles;Norridge;North Riverside;Northbrook;Northfield;Northlake;Oak Forest;Oak Lawn;Oak Park;Olympia Fields;Orland Hills;Palatine;Palos Heights;Palos Hills;Palos Park;Park Ridge;Phoenix;Posen;Prospect Heights;Richton Park;River Forest;River Grove;Riverdale;Riverside;Robbins;Rolling Meadows;Rosemont;Sauk Village;Schiller Park;Skokie;South Barrington;South Chicago Heights;South Holland;Stickney;Stone Park;Streamwood;Summit;Thornton;Westchester;Western Springs;Willow Springs;Wilmette;Winnetka;Worth
IL|16|Annapolis;Flat Rock;Hutsonville;Oblong;Palestine;Robinson;Stoy;West York
IL|17+24|Montrose
IL|17|Greenup;Jewett;Neoga;Toledo
IL|18+44|Maple Park
IL|18+46|Sandwich
IL|18+48|Somonauk
IL|18+51|Lee
IL|18|Cortland;DeKalb;Genoa;Hinckley;Kingston;Kirkland;Malta;Shabbona;Sycamore;Waterman
IL|19|Clinton;De Witt;Farmer City;Kenney;Lane;Wapella;Waynesville;Weldon
IL|20+69|Arthur
IL|20+73|Atwood
IL|20|Arcola;Camargo;Garrett;Hindsboro;Newman;Tuscola;Villa Grove
IL|21+44+46+98|Aurora
IL|21+44|Batavia;St. Charles;Wayne
IL|21+98|Bolingbrook;Naperville
IL|21|Addison;Bloomingdale;Carol Stream;Clarendon Hills;Darien;Downers Grove;Glen Ellyn;Glendale Heights;Itasca;Lisle;Lombard;Oak Brook;Oakbrook Terrace;Villa Park;Warrenville;West Chicago;Westmont;Wheaton;Willowbrook;Winfield;Wood Dale
IL|22|Brocton;Chrisman;Hume;Kansas;Metcalf;Paris;Redmon;Vermilion
IL|23+96|Grayville
IL|23|Albion;Bone Gap;Browns;West Salem
IL|24|Altamont;Beecher City;Dieterich;Edgewood;Effingham;Mason;Shumway;Teutopolis;Watson
IL|25+57|Farina
IL|25|Bingham;Brownstown;La Clede;Ramsey;St. Elmo;St. Peter;Vandalia
IL|26+45|Cabery
IL|26|Elliott;Gibson City;Kempton;Melvin;Paxton;Piper City;Roberts;Sibley
IL|27+32|Macedonia
IL|27+99|Freeman Spur
IL|27|Benton;Buckner;Christopher;Ewing;Hanaford;Mulkeytown;North City;Orient;Royalton;Sesser;Thompsonville;Valier;West City;West Frankfort;Zeigler
IL|28+47|London Mills
IL|28+71|Farmington
IL|28+93|Avon
IL|28|Astoria;Banner;Bryant;Canton;Cuba;Dunfermline;Ellisville;Fairview;Ipava;Lewistown;Liverpool;Marietta;Norris;Smithfield;St. David;Table Grove;Vermont
IL|29+96|New Haven
IL|29|Equality;Junction;Old Shawneetown;Omaha;Ridgway;Shawneetown
IL|30|Carrollton;Eldred;Greenfield;Hillview;Kane;Rockbridge;Roodhouse;White Hall;Wilmington
IL|31+46+98|Minooka
IL|31+48|Seneca
IL|31+52|Dwight
IL|31+98|Braceville;Braidwood;Channahon;Coal City;Diamond;Godley
IL|31|Carbon Hill;East Brooklyn;Gardner;Kinsman;Mazon;Morris;South Wilmington;Verona
IL|32|Belle Prairie City;Broughton;Dahlgren;McLeansboro
IL|33+35|Dallas City
IL|33+61|Plymouth
IL|33|Augusta;Basco;Bentley;Bowen;Carthage;Elvaston;Ferris;Hamilton;La Harpe;Nauvoo;Niota;Pontoosuc;Warsaw;West Point
IL|34|Cave-In-Rock;Elizabethtown;Rosiclare
IL|35|Biggsville;Carman;Gladstone;Gulfport;Lomax;Media;Oquawka;Raritan;Stronghurst
IL|36+80|Coal Valley
IL|36|Alpha;Andover;Atkinson;Bishop Hill;Cambridge;Cleveland;Colona;Galva;Geneseo;Hooppole;Kewanee;Lynn Center;Nekoma;Ophiem;Orion;Osco;Woodhull
IL|37+45|Chebanse
IL|37|Ashkum;Beaverville;Buckley;Cissna Park;Clifton;Crescent City;Danforth;Donovan;Gilman;Iroquois;Loda;Martinton;Milford;Onarga;Papineau;Sheldon;Thawville;Watseka;Wellington;Woodland
IL|38+99|Carbondale
IL|38|Ava;Campbell Hill;De Soto;Dowell;Elkville;Gorham;Grand Tower;Harrison;Makanda;Murphysboro;Vergennes
IL|39|Hidalgo;Newton;Rose Hill;Ste. Marie;West Liberty;Wheeler;Willow Hill;Yale
IL|40|Belle Rive;Bluford;Bonnie;Dix;Ina;Mount Vernon;Nason;Opdyke;Waltonville;Woodlawn
IL|41+55|Brighton;Medora
IL|41|Elsah;Fidelity;Fieldon;Grafton;Jerseyville;Otterville
IL|42|Apple Canyon Lake;Apple River;East Dubuque;Elizabeth;Galena;Hanover;Menominee;Nora;Scales Mound;Stockton;The Galena Territory;Warren
IL|43|Belknap;Buncombe;Cypress;Goreville;New Burnside;Simpson;Vienna
IL|44+46|Montgomery
IL|44+62|Algonquin;Huntley
IL|44|Big Rock;Burlington;Campton Hills;Carpentersville;Elburn;Geneva;Gilberts;Hampshire;Kaneville;Lily Lake;North Aurora;Pingree Grove;Prestbury;Sleepy Hollow;South Elgin;Sugar Grove;Virgil;West Dundee
IL|45+52|Reddick
IL|45|Aroma Park;Bonfield;Bourbonnais;Bradley;Buckingham;Essex;Grant Park;Herscher;Hopkins Park;Irwin;Kankakee;Limestone;Manteno;Momence;Sammons Point;St. Anne;Sun River Terrace;Union Hill
IL|46+48|Millington
IL|46+98|Joliet;Oswego;Plainfield
IL|46|Boulder Hill;Lisbon;Millbrook;Newark;Plano;Plattville;Yorkville
IL|47|Abingdon;Altona;East Galesburg;Galesburg;Gilson;Henderson;Knoxville;Maquon;Oak Run;Oneida;Rio;St. Augustine;Victoria;Wataga;Williamsfield;Yates City
IL|48+52|Streator
IL|48+58|Wenona
IL|48|Cedar Point;Dana;Dayton;Earlville;Grand Ridge;Harding;Kangley;LaSalle;Lake Holiday;Leland;Leonore;Lostant;Marseilles;Mendota;Naplate;North Utica;Oglesby;Ottawa;Ransom;Rutland;Serena;Sheridan;Tonica;Triumph;Troy Grove;Wedron
IL|49+62|Fox Lake;Fox River Grove;Island Lake;Lakemoor;Port Barrington
IL|49|Antioch;Bannockburn;Beach Park;Channel Lake;Forest Lake;Fox Lake Hills;Gages Lake;Grandwood Park;Grayslake;Green Oaks;Gurnee;Hainesville;Hawthorn Woods;Highland Park;Highwood;Indian Creek;Kildeer;Knollwood;Lake Barrington;Lake Bluff;Lake Catherine;Lake Forest;Lake Villa;Lake Zurich;Libertyville;Lincolnshire;Lindenhurst;Long Grove;Long Lake;Mettawa;Mundelein;North Barrington;North Chicago;Old Mill Creek;Park City;Riverwoods;Round Lake;Round Lake Beach;Round Lake Heights;Round Lake Park;Third Lake;Tower Lakes;Venetian Village;Vernon Hills;Volo;Wadsworth;Wauconda;Waukegan;Winthrop Harbor;Zion
IL|50|Bridgeport;Lawrenceville;Russellville;St. Francisville;Sumner
IL|51+70|Rochelle
IL|51|Amboy;Ashton;Compton;Dixon;Franklin Grove;Harmon;Lee Center;Nachusa;Nelson;Paw Paw;Steward;Sublette;West Brooklyn
IL|52|Campus;Chatsworth;Cornell;Cullom;Emington;Fairbury;Flanagan;Forrest;Long Point;Odell;Pontiac;Saunemin;Strawn
IL|53+59|San Jose
IL|53|Atlanta;Beason;Broadwell;Chestnut;Cornland;Elkhart;Emden;Hartsburg;Latham;Lincoln;Middletown;Mount Pulaski;New Holland
IL|54|Argenta;Blue Mound;Boody;Decatur;Elwin;Forsyth;Harristown;Long Creek;Macon;Maroa;Mount Zion;Niantic;Oreana;Warrensburg
IL|55+82|Virden
IL|55|Benld;Bunker Hill;Carlinville;Chesterfield;Dorchester;Eagarville;East Gillespie;Gillespie;Girard;Hettick;Lake Ka-Ho;Modesto;Mount Clare;Mount Olive;Nilwood;Palmyra;Royal Lakes;Sawyerville;Scottville;Shipman;Standard City;Staunton;White City;Wilsonville
IL|56+86|Collinsville;Fairmont City;Madison
IL|56|Alhambra;Alton;Bethalto;East Alton;Edwardsville;Glen Carbon;Godfrey;Granite City;Grantfork;Hamel;Hartford;Highland;Holiday Shores;Livingston;Marine;Maryville;Mitchell;Moro;New Douglas;Pontoon Beach;Prairietown;Rosewood Heights;Roxana;South Roxana;St. Jacob;Troy;Venice;Williamson;Wood River;Worden
IL|57|Alma;Central City;Iuka;Junction City;Kell;Kinmundy;Odin;Patoka;Salem;Sandoval;Vernon;Walnut Hill
IL|58+101|Washburn
IL|58|Henry;Hopewell;La Rose;Lacon;Sparland;Toluca;Varna
IL|59|Bath;Easton;Forest City;Goofy Ridge;Havana;Kilbourne;Manito;Mason City;Topeka
IL|60|Brookport;Joppa;Metropolis
IL|61|Adair;Bardolph;Blandinsville;Bushnell;Colchester;Good Hope;Industry;Macomb;Prairie City;Sciota;Tennessee
IL|62|Alden;Big Foot Prairie;Bull Valley;Burtons Bridge;Cary;Chemung;Coral;Crystal Lake;Franklinville;Greenwood;Harmony;Hartland;Harvard;Hebron;Holiday Hills;Johnsburg;Lake in the Hills;Lakewood;Lawrence;Marengo;McCullom Lake;McHenry;Oakwood Hills;Pistakee Highlands;Prairie Grove;Richmond;Ridgefield;Riley;Ringwood;Solon Mills;Spring Grove;Trout Valley;Union;Wonder Lake;Woodstock
IL|63+101|El Paso
IL|63|Anchor;Arrowsmith;Bellflower;Bloomington;Carlock;Chenoa;Colfax;Cooksville;Danvers;Downs;Ellsworth;Gridley;Heyworth;Hudson;Le Roy;Lexington;McLean;Normal;Saybrook;Shirley;Stanford;Towanda;Twin Grove
IL|64|Athens;Greenview;Lake Petersburg;Oakford;Petersburg;Tallula
IL|65+80|Reynolds
IL|65+93|Alexis
IL|65|Aledo;Cable;Eliza;Hamlet;Joy;Keithsburg;Matherville;Millersburg;New Boston;North Henderson;Preemption;Seaton;Sherrard;Swedona;Viola;Windsor
IL|66+86|Columbia;Dupo;Hecker
IL|66|Fults;Maeystown;Valmeyer;Waterloo
IL|67|Butler;Coalton;Coffeen;Farmersville;Fillmore;Hillsboro;Irving;Litchfield;Nokomis;Ohlman;Raymond;Schram City;Taylor Springs;Waggoner;Walshville;Wenonah;Witt
IL|68|Alexander;Chapin;Concord;Franklin;Jacksonville;Literberry;Lynnville;Meredosia;Murrayville;South Jacksonville;Waverly;Woodson
IL|69|Allenville;Bethany;Dalton City;Gays;Lake City;Lovington;Sullivan
IL|70+100|Rockford
IL|70+88|Baileyville
IL|70|Adeline;Byron;Creston;Davis Junction;Forreston;Grand Detour;Hillcrest;Holcomb;Kings;Leaf River;Lost Nation;Monroe Center;Mount Morris;Oregon;Polo;Stillman Valley
IL|71+89|Pekin;Peoria Heights
IL|71|Bartonville;Bellevue;Brimfield;Chillicothe;Dunlap;Elmwood;Glasford;Hanna City;Kingston Mines;Lake Camelot;Mapleton;Mossville;Norwood;Peoria;Princeville;Rome;Smithville;Trivoli;West Peoria
IL|72|Cutler;Du Quoin;Pinckneyville;St. Johns;Tamaroa;Willisville
IL|73|Bement;Cerro Gordo;Cisco;De Land;Hammond;LaPlace;Mansfield;Monticello;White Heath
IL|74|Barry;Baylis;Detroit;El Dara;Florence;Griggsville;Hull;Kinderhook;Milton;Nebo;New Canton;New Salem;Pearl;Perry;Pittsfield;Pleasant Hill;Rockport;Time;Valley City
IL|75|Eddyville;Golconda
IL|76|Karnak;Mound City;Mounds;New Grand Chain;Olmsted;Pulaski;Ullin
IL|77|Granville;Hennepin;Magnolia;Mark;McNabb;Standard
IL|78|Baldwin;Chester;Coulterville;Ellis Grove;Evansville;Kaskaskia;Percy;Prairie du Rocher;Red Bud;Rockwood;Ruma;Sparta;Steeleville;Tilden
IL|79|Calhoun;Claremont;Dundas;Noble;Olney;Parkersburg
IL|80|Andalusia;Barstow;Buffalo Prairie;Campbell's Island;Carbon Cliff;Cordova;Coyne Center;East Moline;Edgington;Hampton;Hillsdale;Illinois City;Joslin;Milan;Moline;Oak Grove;Port Byron;Rapids City;Rock Island;Rock Island Arsenal;Silvis;Taylor Ridge
IL|81+99|Stonefort
IL|81|Carrier Mills;Eldorado;Galatia;Harrisburg;Muddy;Raleigh
IL|82|Auburn;Berlin;Buffalo;Cantrall;Chatham;Clear Lake;Curran;Dawson;Divernon;Grandview;Illiopolis;Jerome;Leland Grove;Loami;Mechanicsburg;New Berlin;Pawnee;Pleasant Plains;Riverton;Rochester;Sherman;Southern View;Spaulding;Springfield;Thayer;Williamsville
IL|83|Browning;Camden;Littleton;Rushville
IL|84|Alsey;Bluffs;Exeter;Glasgow;Manchester;Merritt;Naples;Oxville;Riggston;Winchester
IL|85|Cowden;Findlay;Herrick;Oconee;Shelbyville;Sigel;Stewardson;Strasburg;Tower Hill;Westervelt;Windsor
IL|86|Alorton;Belleville;Brooklyn;Cahokia;Caseyville;Centreville;Darmstadt;East Carondelet;East St. Louis;Fairview Heights;Fayetteville;Floraville;Freeburg;Lebanon;Lenzburg;Marissa;Mascoutah;Millstadt;New Athens;O'Fallon;Paderborn;Rentchler;Sauget;Scott AFB;Shiloh;Smithton;St. Libory;Summerfield;Swansea;Washington Park
IL|87|Bradford;La Fayette;Toulon;Wyoming
IL|88+100|Lake Summerset
IL|88|Cedarville;Dakota;Davis;Freeport;German Valley;Lena;Orangeville;Pearl City;Ridott;Rock City;Willow Lake;Winslow
IL|89+101|Deer Creek;Goodfield
IL|89|Armington;Creve Coeur;Delavan;East Peoria;Green Valley;Heritage Lake;Hopedale;Mackinaw;Marquette Heights;Minier;Morton;North Pekin;South Pekin;Tremont;Washington
IL|90|Alto Pass;Anna;Cobden;Dongola;Jonesboro;Mill Creek
IL|91|Alvin;Belgium;Bismarck;Catlin;Danville;East Lynn;Fairmount;Fithian;Georgetown;Henning;Hoopeston;Indianola;Muncie;Oakwood;Olivet;Potomac;Rankin;Ridge Farm;Rossville;Sidell;Tilton;Westville
IL|92|Allendale;Bellmont;Keensburg;Mount Carmel
IL|93|Cameron;Kirkwood;Little York;Monmouth;Roseville
IL|94|Addieville;Ashley;Du Bois;Hoyleton;Irvington;Nashville;New Minden;Oakdale;Okawville;Radom;Richview;Venedy
IL|95+96|Mill Shoals
IL|95|Cisne;Fairfield;Golden Gate;Jeffersonville;Johnsonville;Keenes;Mount Erie;Sims;Wayne City
IL|96|Burnt Prairie;Carmi;Crossville;Enfield;Maunie;Norris City;Phillipstown;Springerton
IL|97|Albany;Coleta;Como;Deer Grove;Erie;Fulton;Galt;Lyndon;Morrison;Prophetstown;Rock Falls;Sterling;Tampico
IL|98|Andres;Arbury Hills;Beecher;Bonnie Brae;Crest Hill;Crystal Lawns;Custer Park;Eagle Lake;Elwood;Fairmont;Frankfort Square;Goodenow;Ingalls Park;Lakewood Shores;Lockport;Lockport Heights;Lorenzo;Manhattan;Marley;Mokena;Monee;New Lenox;Peotone;Plum Valley;Preston Heights;Rest Haven;Ridgewood;Ritchie;Rockdale;Romeoville;Shorewood;Sunnyland;Symerton;Wilmington;Wilton Center
IL|99|Blairsville;Bush;Cambria;Carterville;Colp;Crab Orchard;Crainville;Creal Springs;Energy;Herrin;Hurst;Johnston City;Marion;Pittsburg;Spillertown;Whiteash
IL|100|Durand;Machesney Park;New Milford;Pecatonica;Rockton;Roscoe;South Beloit;Westlake Village;Winnebago
IL|101|Bay View Gardens;Benson;Congerville;Eureka;Germantown Hills;Kappa;Lowpoint;Metamora;Minonk;Panola;Roanoke;Secor;Spring Bay
IN|0|Berne;Decatur;Geneva;Monroe
IN|1+89|Zanesville
IN|1|Fort Wayne;Grabill;Harlan;Hoagland;Huntertown;Leo-Cedarville;Monroeville;New Haven;Woodburn
IN|2+40+71|Edinburgh
IN|2|Clifford;Columbus;Elizabethtown;Hartsville;Hope;Jonesville;Taylorsville
IN|3+78|Otterbein
IN|3|Ambia;Boswell;Earl Park;Fowler;Oxford;Raub;Templeton
IN|4+37|Dunkirk
IN|4|Hartford City;Montpelier;Shamrock Lakes
IN|5+31|Jamestown
IN|5|Advance;Lebanon;Thorntown;Ulen;Whitestown;Zionsville
IN|6|Cordry Sweetwater Lakes;Nashville
IN|7|Bringhurst;Burlington;Burrows;Camden;Deer Creek;Delphi;Flora;Rockfield;Yeoman
IN|8+51|Grissom AFB
IN|8|Galveston;Logansport;Onward;Royal Center;Walton
IN|9|Borden;Charlestown;Clarksville;Henryville;Jeffersonville;Memphis;New Washington;Sellersburg;Utica
IN|10|Brazil;Carbon;Center Point;Clay City;Coalmont;Harmony;Knightsville;Staunton
IN|11|Colfax;Frankfort;Kirklin;Michigantown;Mulberry;Rossville
IN|12+30|Milltown
IN|12|Alton;English;Leavenworth;Marengo
IN|13|Alfordsville;Cannelburg;Elnora;Montgomery;Odon;Plainville;Raglesville;Washington
IN|14+75|Ashley;Hamilton
IN|14|Altona;Auburn;Butler;Corunna;Garrett;St. Joe;Waterloo
IN|15|Aurora;Bright;Dillsboro;Greendale;Hidden Valley;Lawrenceburg;Moores Hill;St. Leon;West Harrison
IN|16+23|Lake Santee
IN|16+71|St. Paul
IN|16|Clarksburg;Greensburg;Millhousen;New Point;Westport
IN|17+47|Chesterfield
IN|17+67|Albany
IN|17|Daleville;Eaton;Gaston;Muncie;Selma;Yorktown
IN|18|Birdseye;Dubois;Ferdinand;Holland;Huntingburg;Jasper
IN|19+42|Nappanee;Syracuse
IN|19|Bristol;Dunlap;Elkhart;Goshen;Middlebury;Millersburg;New Paris;Simonton Lake;Wakarusa
IN|20+69|Glenwood
IN|20|Connersville
IN|21|Galena;Georgetown;Greenville;New Albany
IN|22|Attica;Covington;Hillsboro;Kingman;Mellott;Newtown;Veedersburg;Wallace
IN|23+68|Batesville
IN|23|Brookville;Cedar Grove;Laurel;Metamora;Mount Carmel;New Trenton;Oldenburg
IN|24|Akron;Fulton;Kewanna;Rochester
IN|25|Fort Branch;Francisco;Haubstadt;Hazleton;Mackey;Oakland City;Owensville;Patoka;Princeton;Somerville
IN|26+51|Converse
IN|26|Fairmount;Fowlerton;Gas City;Herbst;Jalapa;Jonesboro;Landess;Marion;Matthews;Mier;Point Isabel;Sims;Swayzee;Sweetser;Upland;Van Buren
IN|27|Bloomfield;Jasonville;Linton;Lyons;Newberry;Owensburg;Scotland;Switz City;Worthington
IN|28|Arcadia;Atlanta;Carmel;Cicero;Fishers;Noblesville;Sheridan;Westfield
IN|29+32|Shirley
IN|29+48|Cumberland
IN|29|Fortville;Greenfield;McCordsville;New Palestine;Spring Lake;Wilkinson
IN|30|Corydon;Crandall;Elizabeth;Laconia;Lanesville;Mauckport;New Amsterdam;New Middletown;New Salisbury;Palmyra
IN|31|Amo;Avon;Brownsburg;Clayton;Coatesville;Danville;Lizton;North Salem;Pittsboro;Plainfield;Stilesville
IN|32|Blountsville;Cadiz;Dunreith;Greensboro;Kennard;Knightstown;Lewisville;Middletown;Mooreland;Mount Summit;New Castle;Spiceland;Springport;Straughn;Sulphur Springs
IN|33|Greentown;Kokomo;Russiaville
IN|34+89|Markle
IN|34|Andrews;Huntington;Mount Etna;Roanoke;Warren
IN|35|Brownstown;Crothersville;Freetown;Medora;Seymour;Vallonia
IN|36+55|Roselawn
IN|36|Collegeville;De Motte;Remington;Rensselaer;Wheatfield
IN|37|Bryant;Pennville;Portland;Redkey;Salamonia
IN|38|Brooksburg;Canaan;Deputy;Dupont;Hanover;Kent;Madison
IN|39|Butlerville;Country Squire Lakes;Hayden;North Vernon;Scipio;Vernon
IN|40|Bargersville;Franklin;Greenwood;New Whiteland;Prince's Lakes;Trafalgar;Whiteland
IN|41|Bicknell;Bruceville;Decker;Edwardsport;Emison;Freelandville;Monroe City;Oaktown;Ragsdale;Sandborn;Vincennes;Westphalia;Wheatland
IN|42|Burket;Claypool;Etna Green;Leesburg;Mentone;Milford;North Webster;Pierceton;Sidney;Silver Lake;Warsaw;Winona Lake
IN|43|Fish Lake;Hanna;Hudson Lake;Kingsbury;Kingsford Heights;La Crosse;La Porte;Long Beach;Michiana Shores;Michigan City;Pottawattamie Park;Rolling Prairie;Trail Creek;Wanatah;Westville
IN|44+56|Wolcottville
IN|44|Howe;Lagrange;Shipshewana;Topeka
IN|45+63|Lakes of the Four Seasons
IN|45|Cedar Lake;Crown Point;Dyer;East Chicago;Gary;Griffith;Hammond;Highland;Hobart;Lake Dalecarlia;Lake Station;Lowell;Merrillville;Munster;New Chicago;Schererville;Schneider;Shelby;St. John;Whiting;Winfield
IN|46|Avoca;Bedford;Mitchell;Oolitic;Williams
IN|47+79|Elwood
IN|47|Alexandria;Anderson;Country Club Heights;Edgewood;Frankton;Ingalls;Lapel;Markleville;Orestes;Pendleton;River Forest;Summitville;Woodlawn Heights
IN|48|Beech Grove;Clermont;Crows Nest;Homecroft;Indianapolis;Lawrence;Meridian Hills;North Crows Nest;Rocky Ripple;Southport;Speedway;Spring Hill;Warren Park;Williams Creek;Wynnedale
IN|49+74|Koontz Lake
IN|49|Argos;Bourbon;Bremen;Culver;La Paz;Plymouth
IN|50|Burns City;Crane;Dover Hill;Loogootee;Shoals
IN|51|Amboy;Bunker Hill;Denver;Macy;Mexico;Peru
IN|52|Bloomington;Ellettsville;Harrodsburg;Smithville-Sanders;Stinesville
IN|53|Alamo;Crawfordsville;Darlington;Ladoga;Lake Holiday;Linden;New Market;New Richmond;New Ross;Waveland;Waynetown;Wingate
IN|54|Bethany;Brooklyn;Martinsville;Monrovia;Mooresville;Morgantown;Painted Hills;Paragon
IN|55|Brook;Goodland;Kentland;Lake Village;Morocco;Mount Ayr
IN|56|Albion;Avilla;Cromwell;Kendallville;Kimmell;Ligonier;Rome City
IN|57|Rising Sun
IN|58|French Lick;Orleans;Paoli;West Baden Springs
IN|59|Gosport;Spencer
IN|60|Bloomingdale;Marshall;Mecca;Montezuma;Rockville;Rosedale
IN|61|Cannelton;Tell City;Troy
IN|62|Otwell;Petersburg;Spurgeon;Winslow
IN|63|Aberdeen;Beverly Shores;Burns Harbor;Chesterton;Dune Acres;Hebron;Kouts;Ogden Dunes;Portage;Porter;Salt Creek Commons;Shorewood Forest;South Haven;Town of Pines;Valparaiso;Wheeler
IN|64|Cynthiana;Griffin;Mount Vernon;New Harmony;Parkers Settlement;Poseyville
IN|65|Francesville;Medaryville;Monterey;Star City;Winamac
IN|66|Bainbridge;Cloverdale;Fillmore;Greencastle;Heritage Lake;Roachdale;Russellville;Van Bibber Lake
IN|67|Farmland;Losantville;Lynn;Modoc;Parker City;Ridgeville;Saratoga;Union City;Winchester
IN|68|Holton;Milan;Napoleon;Osgood;Sunman;Versailles
IN|69|Arlington;Carthage;Manilla;Milroy;Rushville
IN|70|Austin;Scottsburg
IN|71|Fairland;Morristown;Shelbyville;Waldron
IN|72|Chrisney;Dale;Gentryville;Grandview;Hatfield;Richland;Rockport;Santa Claus;St. Meinrad
IN|73|Granger;Indian Village;Lakeville;Mishawaka;New Carlisle;North Liberty;Notre Dame;Osceola;Roseland;South Bend;Walkerton
IN|74|Bass Lake;Hamlet;Knox;North Judson;San Pierre
IN|75|Angola;Clear Lake;Fremont;Hudson;Orland
IN|76|Carlisle;Dugger;Farmersburg;Hymera;Merom;Shelburn;Sullivan
IN|77|East Enterprise;Florence;Patriot;Vevay
IN|78|Americus;Battle Ground;Buck Creek;Clarks Hill;Colburn;Dayton;Lafayette;Montmorenci;Romney;Shadeland;Stockwell;West Lafayette;West Point
IN|79|Kempton;Sharpsville;Tipton;Windfall City
IN|80|Liberty;West College Corner
IN|81|Darmstadt;Evansville;Melody Hill
IN|82|Blanford;Cayuga;Clinton;Dana;Fairview Park;Newport;Perrysville;St. Bernice;Universal
IN|83|Dresser;Fontanet;New Goshen;North Terre Haute;Riley;Seelyville;Shepardsville;St. Mary of the Woods;Tecumseh;Terre Haute;Toad Hop;West Terre Haute
IN|84|La Fontaine;Lagro;Laketon;North Manchester;Roann;Somerset;Wabash
IN|85|Foster;Green Hill;Hedrick;Independence;Judyville;Kramer;Marshfield;Pence;Pine Village;Rainsville;State Line City;Tab;West Lebanon;Williamsport
IN|86|Boonville;Chandler;Elberfeld;Lynnville;Newburgh;Tennyson
IN|87|Campbellsburg;Fredericksburg;Hardinsburg;Little York;Livonia;New Pekin;Salem;Saltillo
IN|88|Boston;Cambridge City;Centerville;Dublin;East Germantown;Economy;Fountain City;Greens Fork;Hagerstown;Milton;Mount Auburn;Richmond;Spring Grove;Whitewater
IN|89|Bluffton;Ossian;Poneto;Uniondale;Vera Cruz
IN|90|Brookston;Buffalo;Burnettsville;Chalmers;Idaville;Monon;Monticello;Norway;Reynolds;Wolcott
IN|91|Churubusco;Columbia City;Larwill;South Whitley;Tri-Lakes
KS|0|Bassett;Elsmore;Gas;Humboldt;Iola;La Harpe;Mildred;Moran;Savonburg
KS|1|Colony;Garnett;Greeley;Harris;Kincaid;Lone Elm;Mont Ida;Welda;Westphalia
KS|2|Atchison;Effingham;Huron;Lancaster;Muscotah
KS|3|Hardtner;Hazelton;Isabel;Kiowa;Lake City;Medicine Lodge;Sharon;Sun City
KS|4|Albert;Beaver;Claflin;Ellinwood;Galatia;Great Bend;Hoisington;Odin;Olmitz;Pawnee Rock;Susank
KS|5|Bronson;Devon;Fort Scott;Fulton;Garland;Mapleton;Redfield;Uniontown
KS|6+65|Sabetha
KS|6|Everest;Fairview;Hamlin;Hiawatha;Horton;Kickapoo Site 1;Kickapoo Site 2;Kickapoo Site 5;Kickapoo Site 6;Kickapoo Site 7;Kickapoo Tribal Center;Morrill;Powhattan;Reserve;Robinson;Willis
KS|7|Andover;Augusta;Beaumont;Benton;Cassoday;Douglass;El Dorado;Elbing;Latham;Leon;Potwin;Rosalia;Rose Hill;Towanda;Whitewater
KS|8|Cedar Point;Cottonwood Falls;Elmdale;Matfield Green;Strong City
KS|9|Cedar Vale;Chautauqua;Elgin;Niotaze;Peru;Sedan
KS|10+49|Oswego
KS|10|Baxter Springs;Columbus;Crestline;Galena;Hallowell;Lowell;Riverton;Roseland;Scammon;Weir;West Mineral
KS|11|Bird City;St. Francis
KS|12|Ashland;Englewood;Minneola
KS|13+100|Clifton;Vining
KS|13|Clay Center;Green;Idana;Longford;Morganville;Oak Hill;Wakefield
KS|14+61|Simpson
KS|14|Ames;Aurora;Clyde;Concordia;Glasco;Jamestown;Miltonvale
KS|15|Burlington;Gridley;LeRoy;Lebo;New Strawn;Waverly
KS|16|Coldwater;Protection;Wilmore
KS|17+95|Geuda Springs
KS|17|Arkansas City;Atlanta;Burden;Cambridge;Dexter;New Salem;Parkerfield;Rock;Silverdale;Udall;Winfield
KS|18|Arcadia;Arma;Cherokee;Chicopee;Croweburg;Farlington;Franklin;Frontenac;Girard;Hepler;McCune;Mulberry;Opolis;Pittsburg;Radley;Ringo;Walnut;Yale
KS|19+68|Clayton
KS|19|Dresden;Jennings;Norcatur;Oberlin
KS|20+63|Herington
KS|20+84|Solomon
KS|20|Abilene;Carlton;Chapman;Detroit;Enterprise;Hope;Manchester;Navarre;Talmage;Woodbine
KS|21|Bendena;Denton;Elwood;Highland;Leona;Severance;Troy;Wathena;White Cloud
KS|22|Baldwin City;Eudora;Lawrence;Lecompton
KS|23|Belpre;Kinsley;Lewis;Offerle
KS|24|Elk Falls;Grenola;Howard;Longton;Moline
KS|25|Catharine;Ellis;Hays;Munjor;Schoenchen;Victoria
KS|26|Ellsworth;Holyrood;Kanopolis;Lorraine;Wilson
KS|27|Garden City;Holcomb;Pierceville
KS|28|Bucklin;Dodge City;Ford;Fort Dodge;Spearville;Wilroads Gardens;Wright
KS|29|Centropolis;Lane;Ottawa;Pomona;Princeton;Rantoul;Richmond;Wellsville;Williamsburg
KS|30+80|Fort Riley
KS|30|Grandview Plaza;Junction City;Milford
KS|31+54+96|Oakley
KS|31|Gove City;Grainfield;Grinnell;Park;Quinter
KS|32|Bogue;Hill City;Morland;Nicodemus
KS|33|Ulysses
KS|34|Cimarron;Copeland;Ensign;Ingalls;Montezuma
KS|35|Greeley County unified government;Horace;Tribune
KS|36|Climax;Eureka;Fall River;Hamilton;Madison;Neal;Piedmont;Severy;Virgil
KS|37|Coolidge;Syracuse
KS|38|Anthony;Attica;Bluff City;Danville;Harper;Waldron
KS|39+86|Sedgwick
KS|39|Burrton;Halstead;Hesston;Newton;North Newton;Walton
KS|40|Satanta;Sublette
KS|41|Hanston;Jetmore
KS|42|Circleville;Delia;Denison;Holton;Hoyt;Mayetta;Netawaka;Soldier;Whiting
KS|43|Grantville;McLouth;Meriden;Nortonville;Oskaloosa;Ozawkie;Perry;Valley Falls;Williamstown;Winchester
KS|44|Burr Oak;Esbon;Formoso;Ionia;Jewell;Mankato;Randall;Webber
KS|45+104|Lake Quivira
KS|45+51+104|Bonner Springs
KS|45+51|De Soto
KS|45+60|Spring Hill
KS|45|Edgerton;Fairway;Gardner;Leawood;Lenexa;Merriam;Mission;Mission Hills;Mission Woods;Olathe;Overland Park;Prairie Village;Roeland Park;Shawnee;Westwood;Westwood Hills
KS|46|Deerfield;Lakin
KS|47|Cunningham;Kingman;Murdock;Nashville;Norwich;Penalosa;Spivey;Zenda
KS|48|Greensburg;Haviland;Mullinville
KS|49|Altamont;Bartlett;Chetopa;Dennis;Edna;Labette;Mound Valley;Parsons
KS|50|Dighton;Healy
KS|51|Basehor;Easton;Lansing;Leavenworth;Linwood;Tonganoxie
KS|52|Barnard;Beverly;Lincoln Center;Sylvan Grove
KS|53|Blue Mound;Centerville;La Cygne;Linn Valley;Mound City;Parker;Pleasanton;Prescott
KS|54|Monument;Russell Springs;Winona
KS|55|Admire;Allen;Americus;Bushong;Emporia;Hartford;Neosho Rapids;Olpe;Reading
KS|56|Burns;Durham;Eastshore;Florence;Goessel;Hillsboro;Lehigh;Lincolnville;Lost Springs;Marion;Peabody;Pilsen;Ramona;Tampa
KS|57|Axtell;Beattie;Blue Rapids;Bremen;Frankfort;Herkimer;Home;Marysville;Oketo;Summerfield;Vermillion;Waterville
KS|58|Canton;Elyria;Galva;Inman;Lindsborg;Marquette;McPherson;Moundridge;Roxbury;Windom
KS|59|Fowler;Meade;Plains
KS|60|Bucyrus;Fontana;Hillsdale;Louisburg;Osawatomie;Paola;Somerset
KS|61|Asherville;Beloit;Cawker City;Glen Elder;Hunter;Scottsville;Tipton
KS|62|Caney;Cherryvale;Coffeyville;Dearing;Elk City;Havana;Independence;Liberty;Sycamore;Tyro;Wayside
KS|63|Burdick;Council Grove;Dunlap;Dwight;Latimer;Parkerville;White City;Wilsey
KS|64|Elkhart;Richfield;Rolla
KS|65|Baileyville;Bern;Centralia;Corning;Goff;Kelly;Oneida;Seneca;St. Benedict;Wetmore
KS|66|Chanute;Earlton;Erie;Galesburg;South Mound;St. Paul;Stark;Thayer;Urbana
KS|67|Bazine;Brownell;Ness City;Ransom;Utica
KS|68|Almena;Edmond;Lenora;Norton
KS|69|Burlingame;Carbondale;Lyndon;Melvern;Olivet;Osage City;Overbrook;Quenemo;Scranton;Vassar
KS|70|Alton;Downs;Natoma;Osborne;Portis
KS|71|Ada;Bennington;Culver;Delphos;Minneapolis;Niles;Tescott;Wells
KS|72|Burdett;Garfield;Larned;Rozel
KS|73|Agra;Glade;Kirwin;Logan;Long Island;Phillipsburg;Prairie View;Speed;Stuttgart;Woodruff
KS|74+80|Manhattan
KS|74+98|St. Marys;Wamego
KS|74|Belvue;Emmett;Havensville;Louisville;Olsburg;Onaga;St. George;Westmoreland;Wheaton
KS|75|Byers;Coats;Cullison;Iuka;Pratt;Preston;Sawyer
KS|76|Atwood;Herndon;Ludell;McDonald
KS|77|Abbyville;Arlington;Buhler;Haven;Hutchinson;Langdon;Nickerson;Partridge;Plevna;Pretty Prairie;South Hutchinson;Sylvia;The Highlands;Turon;Willowbrook;Yoder
KS|78|Agenda;Belleville;Courtland;Cuba;Munden;Narka;Norway;Republic;Scandia
KS|79|Alden;Bushton;Chase;Frederick;Geneseo;Little River;Lyons;Raymond;Sterling
KS|80|Bala;Keats;Leonardville;Ogden;Randolph;Riley;Zeandale
KS|81|Codell;Damar;Palco;Plainville;Stockton;Woodston;Zurich
KS|82|Alexander;Bison;La Crosse;Liebenthal;McCracken;Otis;Rush Center;Timken
KS|83|Bunker Hill;Dorrance;Gorham;Lucas;Luray;Paradise;Russell;Waldo
KS|84|Assaria;Bavaria;Bridgeport;Brookville;Falun;Gypsum;Kipp;Mentor;New Cambria;Salina;Smolan
KS|85|Scott City;Shallow Water
KS|86+95|Mulvane;Peck
KS|86|Andale;Bel Aire;Bentley;Cheney;Clearwater;Colwich;Derby;Eastborough;Furley;Garden Plain;Goddard;Greenwich;Haysville;Kechi;Maize;McConnell AFB;Mount Hope;Oaklawn-Sunview;Park City;St. Marks;Valley Center;Viola;Wichita
KS|87|Kismet;Liberal
KS|88+98|Willard
KS|88|Auburn;Rossville;Silver Lake;Tecumseh;Topeka;Wakarusa
KS|89|Hoxie;Selden
KS|90|Edson;Goodland;Kanorado
KS|91|Athol;Cedar;Gaylord;Kensington;Lebanon;Smith Center
KS|92|Hudson;Macksville;Radium;Seward;St. John;Stafford
KS|93|Big Bow;Johnson City;Manter
KS|94|Hugoton;Moscow
KS|95|Argonia;Belle Plaine;Caldwell;Conway Springs;Hunnewell;Mayfield;Milan;Milton;Oxford;South Haven;Wellington
KS|96|Brewster;Colby;Gem;Levant;Menlo;Rexford
KS|97|Collyer;Ogallah;WaKeeney
KS|98|Alma;Alta Vista;Eskridge;Harveyville;Maple Hill;McFarland;Newbury;Paxico;Wabaunsee
KS|99|Sharon Springs;Wallace;Weskan
KS|100|Barnes;Greenleaf;Haddam;Hanover;Hollenberg;Linn;Mahaska;Morrowville;Palmer;Washington
KS|101|Leoti;Marienthal
KS|102|Altoona;Benedict;Buffalo;Coyville;Fredonia;Lafontaine;Neodesha;New Albany
KS|103|Neosho Falls;Piqua;Toronto;Yates Center
KS|104|Edwardsville;Kansas City
KY|0|Columbia
KY|1|Scottsville
KY|2|Lawrenceburg
KY|3+78|Kevil
KY|3|Bandana;Barlow;Blandville;La Center;Lovelaceville;Wickliffe
KY|4|Cave City;Glasgow;Hiseville;Park City
KY|5|Owingsville;Salt Lick;Sharpsburg
KY|6|Arjay;Middlesborough;Pineville
KY|7+58|Erlanger;Walton
KY|7|Belleview;Burlington;Florence;Francisville;Hebron;Oakbrook;Petersburg;Rabbit Hash;Union;Verona
KY|8+90|Millersburg
KY|8|North Middletown;Paris
KY|9|Ashland;Cannonsburg;Catlettsburg;Ironville
KY|10+68|Junction City
KY|10|Danville;Perryville
KY|11+77|Germantown
KY|11|Augusta;Brooksville
KY|12|Jackson
KY|13|Cloverport;Hardinsburg;Irvington
KY|14|Brooks;Fox Chase;Hebron Estates;Hillview;Hunters Hollow;Lebanon Junction;Mount Washington;Pioneer Village;Shepherdsville
KY|15|Morgantown;Rochester;Woodbury
KY|16+53|Dawson Springs
KY|16|Fredonia;Princeton
KY|17|Dexter;Hazel;Murray
KY|18|Alexandria;Bellevue;California;Claryville;Cold Spring;Crestview;Dayton;Fort Thomas;Highland Heights;Melbourne;Mentor;Newport;Silver Grove;Southgate;Wilder;Woodlawn
KY|19|Arlington;Bardwell;Cunningham
KY|20|Carrollton;Ghent;Prestonville;Sanders;Worthville
KY|21|Grayson;Olive Hill
KY|22|Liberty
KY|23|Crofton;Fort Campbell North;Gracey;Hopkinsville;LaFayette;Oak Grove;Pembroke
KY|24|Winchester
KY|25|Manchester;Oneida
KY|26|Albany
KY|27|Crayne;Marion;Tolu
KY|28|Burkesville;Marrowbone
KY|29+91|Pleasant Ridge
KY|29|Curdsville;Knottsville;Maceo;Masonville;Moseleyville;Owensboro;Panther;Philpot;Sorgho;St. Joseph;Stanley;Thruston;Utica;West Louisville;Whitesville;Yelvington
KY|30|Brownsville
KY|31|Sandy Hook
KY|32|Irvine;Ravenna
KY|33|Lexington
KY|34|Elizaville;Ewing;Flemingsburg
KY|35|Allen;Auxier;Betsy Layne;Dwale;Martin;Maytown;McDowell;Prestonsburg;Wayland;Wheelwright
KY|36|Frankfort
KY|37|Cayce;Fulton;Hickman
KY|38+93|Sparta
KY|38|Glencoe;Warsaw
KY|39|Lancaster
KY|40+104|Corinth
KY|40+58|Crittenden
KY|40+95|Williamstown
KY|40|Dry Ridge
KY|41|Fancy Farm;Farmington;Hickory;Lowes;Mayfield;Pryorsburg;Sedalia;Symsonia;Water Valley;Wingo
KY|42|Big Clifty;Caneyville;Clarkson;Leitchfield
KY|43|Greensburg;Summersville
KY|44|Bellefonte;Flatwoods;Greenup;Raceland;Russell;South Shore;Worthington;Wurtland
KY|45|Hawesville;Lewisport
KY|46+61|Upton
KY|46+81|Fort Knox;Muldraugh
KY|46|Cecilia;Elizabethtown;Radcliff;Rineyville;Sonora;Vine Grove;West Point
KY|47|Ages;Benham;Cawood;Coldiron;Coxton;Cumberland;Evarts;Harlan;Kenvir;Loyall;Lynch;Pathfork;South Wallins;Wallins Creek
KY|48|Berry;Cynthiana
KY|49|Bonnieville;Hardyville;Horse Cave;Munfordville
KY|50+116|Poole
KY|50|Anthoston;Corydon;Henderson;Robards;Spottsville
KY|51+105|Pleasureville
KY|51|Campbellsburg;Eminence;New Castle;Smithfield
KY|52|Clinton;Columbus
KY|53|Earlington;Hanson;Madisonville;Manitou;Mortons Gap;Nebo;Nortonville;St. Charles;White Plains
KY|54|Annville;McKee
KY|55+92|Prospect
KY|55|Anchorage;Audubon Park;Bancroft;Barbourmeade;Beechwood Village;Bellemeade;Bellewood;Blue Ridge Manor;Briarwood;Broeck Pointe;Brownsboro Farm;Brownsboro Village;Cambridge;Coldstream;Creekside;Crossgate;Douglass Hills;Druid Hills;Fincastle;Forest Hills;Glenview;Glenview Hills;Glenview Manor;Goose Creek;Graymoor-Devondale;Green Spring;Heritage Creek;Hickory Hill;Hills and Dales;Hollow Creek;Hollyvilla;Houston Acres;Hurstbourne;Hurstbourne Acres;Indian Hills;Jeffersontown;Kingsley;Langdon Place;Lincolnshire;Louisville;Lyndon;Lynnview;Manor Creek;Maryhill Estates;Meadow Vale;Meadowbrook Farm;Meadowview Estates;Middletown;Mockingbird Valley;Moorland;Murray Hill;Norbourne Estates;Northfield;Norwood;Old Brownsboro Place;Parkway Village;Plantation;Poplar Hills;Richlawn;Riverwood;Rolling Fields;Rolling Hills;Seneca Gardens;Shively;South Park View;Spring Mill;Spring Valley;St. Matthews;St. Regis Park;Strathmoor Manor;Strathmoor Village;Sycamore;Ten Broeck;Thornhill;Watterson Park;Wellington;West Buechel;Westwood;Wildwood;Windy Hills;Woodland Hills;Woodlawn Park;Worthington Hills
KY|56|High Bridge;Keene;Nicholasville;Wilmore
KY|57|Paintsville;Van Lear;West Van Lear
KY|58|Bromley;Covington;Crescent Springs;Crestview Hills;Edgewood;Elsmere;Fairview;Fort Mitchell;Fort Wright;Independence;Kenton Vale;Lakeside Park;Ludlow;Park Hills;Ryland Heights;Taylor Mill;Villa Hills
KY|59+96|Vicco
KY|59|Hindman;Pippa Passes
KY|60+62+117|Corbin
KY|60+62|North Corbin
KY|60|Artemus;Barbourville;Flat Lick
KY|61|Buffalo;Hodgenville;Magnolia
KY|62|East Bernstadt;London
KY|63|Blaine;Louisa
KY|64|Beattyville
KY|65|Hyden
KY|66|Blackey;Fleming-Neon;Jenkins;Mayking;McRoberts;Millstone;Payne Gap;Whitesburg
KY|67|Concord;Garrison;Vanceburg
KY|68+99|Eubank
KY|68|Crab Orchard;Hustonville;McKinney;Stanford
KY|69|Burna;Carrsville;Grand Rivers;Ledbetter;Salem;Smithland
KY|70+88|Dunmor
KY|70|Adairville;Auburn;Lewisburg;Russellville
KY|71|Eddyville;Kuttawa
KY|72|Berea;Richmond
KY|73|Salyersville
KY|74|Bradfordsville;Lebanon;Loretto;Raywick;St. Mary
KY|75|Benton;Calvert City;Gilbertsville;Hardin
KY|76|Inez;Warfield
KY|77+100|Sardis
KY|77|Dover;Mays Lick;Maysville
KY|78|Farley;Hendron;Massac;Paducah;Reidland
KY|79|Pine Knot;Stearns;Whitley City
KY|80|Beech Grove;Calhoun;Island;Livermore;Sacramento
KY|81|Brandenburg;Doe Valley;Ekron
KY|82|Frenchburg
KY|83|Burgin;Harrodsburg;Salvisa
KY|84|Edmonton;Summer Shade
KY|85|Fountain Run;Gamaliel;Tompkinsville
KY|86|Camargo;Jeffersonville;Mount Sterling
KY|87|Ezel;West Liberty
KY|88|Beechmont;Bremen;Central City;Cleaton;Drakesboro;Greenville;Powderly;South Carrollton
KY|89|Bardstown;Bloomfield;Boston;Chaplin;Fairfield;New Haven;New Hope
KY|90|Carlisle
KY|91|Beaver Dam;Centertown;Fordsville;Hartford;McHenry;Rockport;Rosine
KY|92|Buckner;Crestwood;Goshen;La Grange;Orchard Grass Hills;Pewee Valley;River Bluff;Westport
KY|93|Gratz;Monterey;Owenton
KY|94|Booneville
KY|95|Butler;Falmouth
KY|96|Buckhorn;Combs;Diablock;Hazard;Jeff
KY|97|Belfry;Coal Run Village;Elkhorn City;Freeburn;McCarr;Phelps;Pikeville;South Williamson;Virgie
KY|98|Clay City;Stanton
KY|99|Burnside;Ferguson;Science Hill;Somerset
KY|100|Mount Olivet
KY|101|Brodhead;Livingston;Mount Vernon
KY|102|Farmers;Lakeview Heights;Morehead
KY|103|Jamestown;Russell Springs
KY|104|Georgetown;Sadieville;Stamping Ground
KY|105|Shelbyville;Simpsonville
KY|106|Franklin
KY|107|Elk Creek;Taylorsville
KY|108|Campbellsville
KY|109|Allensville;Elkton;Guthrie;Trenton
KY|110|Cadiz;Cerulean
KY|111|Bedford;Milton
KY|112|Breckinridge Center;Morganfield;Sturgis;Uniontown;Waverly
KY|113|Bowling Green;Oakland;Plano;Plum Springs;Smiths Grove;Woodburn
KY|114|Mackville;Springfield;Willisburg
KY|115|Monticello
KY|116|Clay;Dixon;Onton;Providence;Sebree;Slaughters;Wheatcroft
KY|117|Emlyn;Pleasant View;Rockholds;Williamsburg
KY|118|Campton;Hazel Green
KY|119|Midway;Versailles
LA|0+19|Basile
LA|0+28|Duson
LA|0+48|Eunice
LA|0|Branch;Church Point;Crowley;Egan;Estherwood;Iota;Mermentau;Midland;Morse;Rayne
LA|1|Elizabeth;Kinder;Oakdale;Oberlin;Reeves
LA|2+46|Lemannville
LA|2|Darrow;Donaldsonville;Gonzales;Prairieville;Sorrento
LA|3|Bayou Corne;Bayou L'Ourse;Belle Rose;Labadieville;Napoleonville;Paincourtville;Pierre Part;Supreme
LA|4|Bordelonville;Bunkie;Center Point;Cottonport;Evergreen;Fifth Ward;Hessmer;Mansura;Marksville;Moreauville;Plaucheville;Simmesport
LA|5+57|DeRidder
LA|5|Longville;Merryville;Oretta;Singer;Sugartown
LA|6|Arcadia;Bienville;Bryceland;Castor;Gibsland;Jamestown;Lucky;Mount Lebanon;Ringgold;Saline
LA|7+8|Shreveport
LA|7|Benton;Bossier City;Eastwood;Haughton;Plain Dealing;Red Chute
LA|8|Belcher;Blanchard;Gilliam;Greenwood;Hosston;Ida;Lakeview;Mooringsport;Oil City;Rodessa;Vivian
LA|9|Carlyss;DeQuincy;Gillis;Hayes;Iowa;Lake Charles;Moss Bluff;Prien;Starks;Sulphur;Vinton;Westlake
LA|10|Banks Springs;Clarks;Columbia;Grayson
LA|11|Cameron;Hackberry
LA|12|Harrisonburg;Jonesville;Sicily Island;Wallace Ridge
LA|13+55|Junction City
LA|13|Athens;Haynesville;Homer;Lisbon
LA|14|Clayton;Ferriday;Minorca;Monterey;Ridgecrest;Spokane;Vidalia
LA|15|Frierson;Gloster;Grand Cane;Keachi;Logansport;Longstreet;Mansfield;South Mansfield;Stanley;Stonewall
LA|16|Baker;Baton Rouge;Brownfields;Central;Gardere;Inniswold;Merrydale;Monticello;Oak Hills Place;Old Jefferson;Shenandoah;Village St. George;Westminster;Zachary
LA|17|Lake Providence
LA|18|Clinton;Jackson;Norwood;Slaughter;Wilson
LA|19|Chataignier;Mamou;Pine Prairie;Reddell;Turkey Creek;Ville Platte
LA|20|Baskin;Gilbert;Winnsboro;Wisner
LA|21|Colfax;Creola;Dry Prong;Georgetown;Montgomery;Pollock;Prospect;Rock Hill
LA|22+56|Delcambre
LA|22|Jeanerette;Loreauville;Lydia;New Iberia
LA|23|Bayou Goula;Crescent;Dorseyville;Grosse Tete;Maringouin;Plaquemine;Rosedale;St. Gabriel;White Castle
LA|24|Chatham;East Hodge;Eros;Hodge;Jonesboro;North Hodge;Quitman
LA|25|Avondale;Barataria;Bridge City;Elmwood;Estelle;Grand Isle;Gretna;Harahan;Harvey;Jean Lafitte;Jefferson;Kenner;Lafitte;Marrero;Metairie;River Ridge;Terrytown;Timberlane;Waggaman;Westwego;Woodmere
LA|26|Elton;Fenton;Jennings;Lacassine;Lake Arthur;Roanoke;Welsh
LA|27+63|Tullos
LA|27|Good Pine;Jena;Midway;Olla;Trout;Urania
LA|28+49|Broussard
LA|28|Carencro;Lafayette;Milton;Ossun;Scott;Youngsville
LA|29+44|Des Allemands
LA|29+54|Bayou Blue
LA|29|Bayou Country Club;Chackbay;Choctaw;Cut Off;Galliano;Golden Meadow;Kraemer;Lafourche Crossing;Larose;Lockport;Lockport Heights;Mathews;Raceland;Thibodaux
LA|30+55|Downsville
LA|30|Choudrant;Dubach;Grambling;Ruston;Simsboro;Vienna
LA|31|Albany;Denham Springs;French Settlement;Killian;Livingston;Port Vincent;Springfield;Walker;Watson
LA|32|Delta;Mound;Richmond;Tallulah
LA|33|Bastrop;Bonita;Collinston;Mer Rouge;Oak Ridge
LA|34|Ashland;Campti;Clarence;Goldonna;Marthaville;Natchez;Natchitoches;Point Place;Powhatan;Provencal;Robeline;Vienna Bend
LA|35|New Orleans
LA|36|Bawcomville;Brownsville;Calhoun;Claiborne;Lakeshore;Monroe;Richwood;Sterlington;Swartz;West Monroe
LA|37|Belle Chasse;Boothville;Buras;Empire;New Orleans Station;Pointe a la Hache;Port Sulphur;Triumph;Venice
LA|38|Fordoche;Livonia;Morganza;New Roads;Ventress
LA|39|Alexandria;Ball;Boyce;Cheneyville;Deville;Echo;Forest Hill;Glenmora;Lecompte;McNary;Pineville;Woodworth
LA|40|Coushatta;Edgefield;Hall Summit;Martin
LA|41|Delhi;Mangham;Rayville;Start
LA|42|Belmont;Converse;Fisher;Florien;Fort Jesup;Many;Noble;Pleasant Hill;Zwolle
LA|43|Arabi;Chalmette;Delacroix;Meraux;Poydras;Violet
LA|44|Ama;Bayou Gauche;Boutte;Destrehan;Hahnville;Killona;Luling;Montz;New Sarpy;Norco;Paradis;St. Rose;Taft
LA|45|Greensburg;Montpelier
LA|46|Convent;Gramercy;Grand Point;Hester;Lutcher;Moonshine;North Vacherie;Paulina;Romeville;South Vacherie;St. James;Union;Welcome
LA|47|Edgard;Garyville;Laplace;Pleasure Bend;Reserve;Wallace
LA|48+49|Arnaudville
LA|48|Cankton;Grand Coteau;Krotz Springs;Lawtell;Leonville;Melville;Morrow;Opelousas;Palmetto;Port Barre;Sunset;Washington
LA|49+50|Morgan City
LA|49|Breaux Bridge;Cade;Catahoula;Cecilia;Henderson;Parks;St. Martinville
LA|50|Amelia;Baldwin;Bayou Vista;Berwick;Centerville;Charenton;Franklin;Glencoe;Patterson;Siracusaville;Sorrel
LA|51|Abita Springs;Covington;Eden Isle;Folsom;Lacombe;Lewisburg;Madisonville;Mandeville;Pearl River;Slidell;Sun
LA|52|Amite City;Hammond;Independence;Kentwood;Natalbany;Ponchatoula;Roseland;Tangipahoa;Tickfaw
LA|53|Newellton;St. Joseph;Waterproof
LA|54|Bayou Cane;Bourg;Chauvin;Dulac;Gray;Houma;Montegut;Presquille;Schriever
LA|55|Bernice;Farmerville;Lillie;Marion;Spearsville
LA|56|Abbeville;Erath;Gueydan;Kaplan;Maurice;Perry
LA|57|Anacoco;Fort Polk North;Fort Polk South;Hornbeck;Leesville;New Llano;Pitkin;Rosepine;Simpson
LA|58|Angie;Bogalusa;Franklinton;Rio;Varnado
LA|59|Cotton Valley;Cullen;Dixie Inn;Doyline;Dubberly;Heflin;Minden;Sarepta;Shongaloo;Sibley;Springhill
LA|60|Addis;Brusly;Erwinville;Port Allen
LA|61|Epps;Forest;Kilbourne;Oak Grove;Pioneer
LA|62|St. Francisville
LA|63|Atlanta;Calvin;Dodson;Jordan Hill;Joyce;Sikes;St. Maurice;Winnfield
MA|0|Barnstable;Bourne;Brewster;Buzzards Bay;Chatham;Dennis;Dennis Port;East Dennis;East Falmouth;East Harwich;East Sandwich;Eastham;Falmouth;Forestdale;Harwich;Harwich Center;Harwich Port;Mashpee;Mashpee Neck;Monomoscoy Island;Monument Beach;New Seabury;North Eastham;North Falmouth;Northwest Harwich;Orleans;Pocasset;Popponesset;Popponesset Island;Provincetown;Sagamore;Sandwich;Seabrook;Seconsett Island;South Dennis;South Yarmouth;Teaticket;Truro;Wellfleet;West Chatham;West Dennis;West Falmouth;West Yarmouth;Woods Hole;Yarmouth;Yarmouth Port
MA|1|Adams;Alford;Becket;Cheshire;Clarksburg;Dalton;Egremont;Florida;Great Barrington;Hancock;Hinsdale;Housatonic;Lanesborough;Lee;Lenox;Lenox Dale;Monterey;Mount Washington;New Ashford;New Marlborough;North Adams;Otis;Peru;Pittsfield;Richmond;Sandisfield;Savoy;Sheffield;Stockbridge;Tyringham;Washington;West Stockbridge;Williamstown;Windsor
MA|2|Acushnet;Acushnet Center;Attleboro;Berkley;Bliss Corner;Dartmouth;Dighton;Easton;Fairhaven;Fall River;Freetown;Mansfield;Mansfield Center;New Bedford;North Attleborough;North Seekonk;North Westport;Norton;Norton Center;Ocean Grove;Raynham;Raynham Center;Rehoboth;Seekonk;Smith Mills;Somerset;Swansea;Taunton;Westport
MA|3|Aquinnah;Chilmark;Edgartown;Gosnold;Oak Bluffs;Tisbury;Vineyard Haven;West Tisbury
MA|4|Amesbury;Andover;Beverly;Boxford;Danvers;Essex;Georgetown;Gloucester;Groveland;Hamilton;Haverhill;Ipswich;Lawrence;Lynn;Lynnfield;Manchester-by-the-Sea;Marblehead;Merrimac;Methuen;Middleton;Nahant;Newbury;Newburyport;North Andover;Peabody;Rockport;Rowley;Salem;Salisbury;Saugus;Swampscott;Topsfield;Wenham;West Newbury
MA|5|Ashfield;Bernardston;Buckland;Charlemont;Colrain;Conway;Deerfield;Erving;Gill;Greenfield;Hawley;Heath;Leverett;Leyden;Millers Falls;Monroe;Montague;New Salem;Northfield;Orange;Rowe;Shelburne;Shelburne Falls;Shutesbury;South Deerfield;Sunderland;Turners Falls;Warwick;Wendell;Whately
MA|6|Agawam;Blandford;Brimfield;Chester;Chicopee;East Longmeadow;Granville;Hampden;Holland;Holyoke;Longmeadow;Ludlow;Monson;Monson Center;Montgomery;Palmer;Russell;Southwick;Springfield;Tolland;Wales;West Springfield;Westfield;Wilbraham
MA|7|Amherst;Belchertown;Chesterfield;Cummington;Easthampton;Goshen;Granby;Hadley;Hatfield;Huntington;Middlefield;Northampton;Pelham;Plainfield;South Hadley;Southampton;Ware;Westhampton;Williamsburg;Worthington
MA|8+13|Devens
MA|8|Acton;Arlington;Ashby;Ashland;Ayer;Bedford;Belmont;Billerica;Boxborough;Burlington;Cambridge;Carlisle;Chelmsford;Cochituate;Concord;Dracut;Dunstable;East Pepperell;Everett;Framingham;Groton;Hanscom AFB;Holliston;Hopkinton;Hudson;Lexington;Lincoln;Littleton;Littleton Common;Lowell;Malden;Marlborough;Maynard;Medford;Melrose;Natick;Newton;North Reading;Pepperell;Pinehurst;Reading;Sherborn;Shirley;Somerville;Stoneham;Stow;Sudbury;Tewksbury;Townsend;Tyngsborough;Wakefield;Waltham;Watertown;Wayland;West Concord;Westford;Weston;Wilmington;Winchester;Woburn
MA|9|Madaket;Nantucket;Siasconset
MA|10|Avon;Bellingham;Braintree;Brookline;Canton;Cohasset;Dedham;Dover;Foxborough;Franklin;Holbrook;Medfield;Medway;Millis;Millis-Clicquot;Milton;Needham;Norfolk;Norwood;Plainville;Quincy;Randolph;Sharon;Stoughton;Walpole;Wellesley;Westwood;Weymouth;Wrentham
MA|11|Abington;Bridgewater;Brockton;Carver;Cedar Crest;Duxbury;East Bridgewater;Green Harbor;Halifax;Hanover;Hanson;Hingham;Hull;Kingston;Lakeville;Marion;Marion Center;Marshfield;Marshfield Hills;Mattapoisett;Mattapoisett Center;Middleborough;Middleborough Center;North Lakeville;North Pembroke;North Plymouth;North Scituate;Norwell;Ocean Bluff-Brant Rock;Onset;Pembroke;Plymouth;Plympton;Rochester;Rockland;Scituate;South Duxbury;The Pinehills;Wareham;Wareham Center;West Bridgewater;West Wareham;Weweantic;White Island Shores;Whitman
MA|12|Boston;Chelsea;Revere;Winthrop
MA|13|Ashburnham;Athol;Auburn;Baldwinville;Barre;Berlin;Blackstone;Bolton;Boylston;Brookfield;Charlton;Clinton;Cordaville;Douglas;Dudley;East Brookfield;East Douglas;Fiskdale;Fitchburg;Gardner;Grafton;Hardwick;Harvard;Holden;Hopedale;Hubbardston;Lancaster;Leicester;Leominster;Lunenburg;Mendon;Milford;Millbury;Millville;New Braintree;North Brookfield;Northborough;Northbridge;Oakham;Oxford;Paxton;Petersham;Phillipston;Princeton;Royalston;Rutland;Shrewsbury;South Ashburnham;South Lancaster;Southborough;Southbridge;Spencer;Sterling;Sturbridge;Sutton;Templeton;Upton;Uxbridge;Warren;Webster;West Boylston;West Brookfield;West Warren;Westborough;Westminster;Whitinsville;Winchendon;Worcester
MD|0|Barrelville;Barton;Bier;Bowling Green;Bowmans Addition;Carlos;Clarysville;Corriganville;Cresaptown;Cumberland;Danville;Dawson;Detmold;Eckhart Mines;Ellerslie;Flintstone;Franklin;Frostburg;Gilmore;Grahamtown;Klondike;La Vale;Little Orleans;Lonaconing;Luke;McCoole;Midland;Midlothian;Moscow;Mount Savage;National;Nikep;Ocean;Oldtown;Pleasant Grove;Potomac Park;Rawlings;Shaft;Spring Gap;Vale Summit;Westernport;Woodland;Zihlman
MD|1+13|Jessup
MD|1|Annapolis;Annapolis Neck;Arden on the Severn;Arnold;Brooklyn Park;Cape St. Claire;Crofton;Crownsville;Deale;Edgewater;Ferndale;Fort Meade;Friendship;Galesville;Gambrills;Glen Burnie;Herald Harbor;Highland Beach;Lake Shore;Linthicum;Maryland City;Mayo;Naval Academy;Odenton;Parole;Pasadena;Riva;Riviera Beach;Severn;Severna Park;Shady Side
MD|2|Arbutus;Baltimore Highlands;Bowleys Quarters;Carney;Catonsville;Cockeysville;Dundalk;Edgemere;Essex;Garrison;Hampton;Honeygo;Kingsville;Lansdowne;Lochearn;Lutherville;Mays Chapel;Middle River;Milford Mill;Overlea;Owings Mills;Parkville;Perry Hall;Pikesville;Randallstown;Reisterstown;Rosedale;Rossville;Timonium;Towson;White Marsh;Woodlawn
MD|3|Baltimore
MD|4|Broomes Island;Calvert Beach;Chesapeake Beach;Chesapeake Ranch Estates;Drum Point;Dunkirk;Huntingtown;Long Beach;Lusby;North Beach;Owings;Prince Frederick;Solomons;St. Leonard
MD|5+17|Templeville
MD|5|Choptank;Denton;Federalsburg;Goldsboro;Greensboro;Henderson;Hillsboro;Marydel;Preston;Ridgely;West Denton;Williston
MD|6+10|Mount Airy
MD|6|Eldersburg;Hampstead;Manchester;New Windsor;Sykesville;Taneytown;Union Bridge;Westminster
MD|7|Cecilton;Charlestown;Chesapeake City;Elkton;North East;Perryville;Port Deposit;Rising Sun
MD|8|Benedict;Bensville;Bryans Road;Bryantown;Cobb Island;Hughesville;Indian Head;La Plata;Pomfret;Port Tobacco Village;Potomac Heights;Rock Point;Waldorf
MD|9|Algonquin;Brookview;Cambridge;Church Creek;East New Market;Eldorado;Elliott;Fishing Creek;Galestown;Hurlock;Madison;Secretary;Taylors Island;Vienna
MD|10|Adamstown;Ballenger Creek;Bartonsville;Braddock Heights;Brunswick;Buckeystown;Burkittsville;Emmitsburg;Frederick;Graceham;Green Valley;Jefferson;Lewistown;Libertytown;Linganore;Middletown;Monrovia;Myersville;New Market;Point of Rocks;Rosemont;Sabillasville;Spring Ridge;Thurmont;Urbana;Walkersville;Woodsboro
MD|11|Accident;Bloomington;Crellin;Deer Park;Finzel;Friendsville;Gorman;Grantsville;Hutton;Jennings;Kitzmiller;Loch Lynn Heights;Mountain Lake Park;Oakland;Swanton
MD|12|Aberdeen;Aberdeen Proving Ground;Abingdon;Bel Air;Bel Air North;Bel Air South;Darlington;Edgewood;Fallston;Havre de Grace;Jarrettsville;Joppatowne;Perryman;Pleasant Hills;Pylesville;Riverside
MD|13|Columbia;Elkridge;Ellicott City;Fulton;Highland;Ilchester;Lisbon;North Laurel;Savage;Scaggsville
MD|14+17|Millington
MD|14|Betterton;Butlertown;Chesapeake Landing;Chestertown;Edesville;Fairlee;Galena;Georgetown;Kennedyville;Rock Hall;Still Pond;Tolchester;Worton
MD|15+16|Calverton;Hillandale
MD|15|Ashton-Sandy Spring;Aspen Hill;Barnesville;Bethesda;Brookeville;Brookmont;Burnt Mills;Burtonsville;Cabin John;Chevy Chase;Chevy Chase Section Five;Chevy Chase Section Three;Chevy Chase View;Chevy Chase Village;Clarksburg;Cloverly;Colesville;Damascus;Darnestown;Derwood;Fairland;Flower Hill;Forest Glen;Four Corners;Friendship Heights Village;Gaithersburg;Garrett Park;Germantown;Glen Echo;Glenmont;Kemp Mill;Kensington;Layhill;Laytonsville;Leisure World;Martin's Additions;Montgomery Village;North Bethesda;North Chevy Chase;North Kensington;North Potomac;Olney;Poolesville;Potomac;Redland;Rockville;Silver Spring;Somerset;South Kensington;Spencerville;Takoma Park;Ten Mile Creek;Travilah;Washington Grove;Wheaton;White Oak
MD|16|Accokeek;Adelphi;Andrews AFB;Aquasco;Baden;Beltsville;Berwyn Heights;Bladensburg;Bowie;Brandywine;Brentwood;Brock Hall;Brown Station;Camp Springs;Capitol Heights;Cedar Heights;Cedarville;Cheverly;Chillum;Clinton;College Park;Colmar Manor;Coral Hills;Cottage City;Croom;District Heights;Eagle Harbor;East Riverdale;Edmonston;Fairmount Heights;Fairwood;Forest Heights;Forestville;Fort Washington;Friendly;Glassmanor;Glenarden;Glenn Dale;Greenbelt;Hillcrest Heights;Hyattsville;Kettering;Konterra;Lake Arbor;Landover;Landover Hills;Langley Park;Lanham;Largo;Laurel;Marlboro Meadows;Marlboro Village;Marlow Heights;Marlton;Maryland Park;Melwood;Mitchellville;Morningside;Mount Rainier;National Harbor;New Carrollton;North Brentwood;Oxon Hill;Peppermill Village;Queensland;Riverdale Park;Rosaryville;Seabrook;Seat Pleasant;Silver Hill;South Laurel;Springdale;Suitland;Summerfield;Temple Hills;University Park;Upper Marlboro;Walker Mill;West Laurel;Westphalia;Woodlawn;Woodmore
MD|17+20|Queen Anne
MD|17|Barclay;Centreville;Chester;Church Hill;Crumpton;Grasonville;Kent Narrows;Kingstown;Queenstown;Romancoke;Stevensville;Sudlersville
MD|18|Chance;Crisfield;Dames Quarter;Deal Island;Eden;Fairmount;Frenchtown-Rumbly;Mount Vernon;Princess Anne;Smith Island;West Pocomoke
MD|19|California;Callaway;Charlotte Hall;Golden Beach;Leonardtown;Lexington Park;Mechanicsville;Piney Point;St. George Island;Tall Timbers;Wildewood
MD|20|Cordova;Easton;Oxford;St. Michaels;Tilghman Island;Trappe
MD|21|Antietam;Bagtown;Bakersville;Beaver Creek;Big Pool;Big Spring;Boonsboro;Breathedsville;Brownsville;Cavetown;Cearfoss;Charlton;Chewsville;Clear Spring;Dargan;Downsville;Eakles Mill;Edgemont;Ernstville;Fairplay;Fairview;Fort Ritchie;Fountainhead-Orchard Hills;Funkstown;Gapland;Garretts Mill;Greensburg;Hagerstown;Halfway;Hancock;Highfield-Cascade;Indian Springs;Jugtown;Keedysville;Kemps Mill;Leitersburg;Mapleville;Maugansville;Mercersville;Middleburg;Mount Aetna;Mount Briar;Mount Lena;Paramount-Long Meadow;Pecktonville;Pinesburg;Pondsville;Reid;Ringgold;Robinwood;Rohrersville;San Mar;Sandy Hook;Sharpsburg;Smithsburg;St. James;Tilghmanton;Trego-Rohrersville Station;Williamsport;Wilson-Conococheague;Yarrowsburg
MD|22|Allen;Bivalve;Delmar;Fruitland;Hebron;Jesterville;Mardela Springs;Nanticoke;Nanticoke Acres;Parsonsburg;Pittsville;Powellville;Quantico;Salisbury;Sharptown;Tyaskin;Waterview;Whitehaven;Willards
MD|23|Berlin;Bishopville;Girdletree;Newark;Ocean City;Ocean Pines;Pocomoke City;Snow Hill;Stockton;West Ocean City;Whaleyville
ME|0|Auburn;Durham;Greene;Leeds;Lewiston;Lisbon;Lisbon Falls;Livermore;Livermore Falls;Mechanic Falls;Minot;Poland;Sabattus;Turner;Wales
ME|1|Allagash;Amity;Ashland;Blaine;Bridgewater;Caribou;Castle Hill;Caswell;Chapman;Crystal;Cyr plantation;Dyer Brook;Eagle Lake;Easton;Fort Fairfield;Fort Kent;Frenchville;Garfield plantation;Glenwood plantation;Grand Isle;Hamlin;Hammond;Haynesville;Hersey;Hodgdon;Houlton;Island Falls;Limestone;Linneus;Littleton;Ludlow;Macwahoc plantation;Madawaska;Mapleton;Mars Hill;Masardis;Merrill;Monticello;Moro plantation;Nashville plantation;New Canada;New Limerick;New Sweden;Oakfield;Orient;Perham;Portage Lake;Presque Isle;Reed plantation;Sherman;Smyrna;St. Agatha;St. Francis;St. John plantation;Stockholm;Van Buren;Wade;Wallagrass;Washburn;Westfield;Westmanland;Weston;Winterville plantation
ME|2|Baldwin;Bridgton;Brunswick;Cape Elizabeth;Casco;Chebeague Island;Cousins Island;Cumberland;Cumberland Center;Dunstan;Falmouth;Falmouth Foreside;Freeport;Frye Island;Gorham;Gray;Harpswell;Harrison;Little Falls;Littlejohn Island;Long Island;Naples;New Gloucester;North Windham;North Yarmouth;Oak Hill;Portland;Pownal;Raymond;Scarborough;Sebago;South Portland;South Windham;Standish;Steep Falls;Westbrook;Windham;Yarmouth
ME|3|Avon;Carrabassett Valley;Carthage;Chesterville;Chisholm;Coplin plantation;Dallas plantation;Eustis;Farmington;Industry;Jay;Kingfield;New Sharon;New Vineyard;Phillips;Rangeley;Rangeley plantation;Sandy River plantation;Strong;Temple;Weld;Wilton
ME|4|Amherst;Aurora;Bar Harbor;Blue Hill;Brooklin;Brooksville;Bucksport;Castine;Cranberry Isles;Dedham;Deer Isle;Eastbrook;Ellsworth;Franklin;Frenchboro;Gouldsboro;Great Pond;Hancock;Lamoine;Mariaville;Mount Desert;Northeast Harbor;Orland;Osborn;Otis;Penobscot;Sedgwick;Sorrento;Southwest Harbor;Stonington;Sullivan;Surry;Swans Island;Tremont;Trenton;Verona Island;Waltham;Winter Harbor
ME|5|Albion;Augusta;Belgrade;Benton;Chelsea;China;Clinton;Farmingdale;Fayette;Gardiner;Hallowell;Litchfield;Manchester;Monmouth;Mount Vernon;Oakland;Pittston;Randolph;Readfield;Rome;Sidney;Vassalboro;Vienna;Waterville;Wayne;West Gardiner;Windsor;Winslow;Winthrop
ME|6|Appleton;Camden;Cushing;Friendship;Hope;Isle au Haut;Matinicus Isle plantation;North Haven;Owls Head;Rockland;Rockport;South Thomaston;St. George;Thomaston;Union;Vinalhaven;Warren;Washington
ME|7|Alna;Boothbay;Boothbay Harbor;Bremen;Bristol;Damariscotta;Dresden;Edgecomb;Jefferson;Monhegan plantation;Newcastle;Nobleboro;Somerville;South Bristol;Southport;Waldoboro;Westport Island;Whitefield;Wiscasset
ME|8+15|Kezar Falls
ME|8|Andover;Bethel;Brownfield;Buckfield;Byron;Canton;Denmark;Dixfield;Fryeburg;Gilead;Greenwood;Hanover;Hartford;Hebron;Hiram;Lincoln plantation;Lovell;Magalloway plantation;Mexico;Newry;Norway;Otisfield;Oxford;Paris;Peru;Porter;Roxbury;Rumford;South Paris;Stoneham;Stow;Sumner;Sweden;Upton;Waterford;West Paris;Woodstock
ME|9|Alton;Bangor;Bradford;Bradley;Brewer;Burlington;Carmel;Carroll plantation;Charleston;Chester;Clifton;Corinna;Corinth;Dexter;Dixmont;Drew plantation;East Millinocket;Eddington;Edinburg;Enfield;Etna;Exeter;Garland;Glenburn;Greenbush;Hampden;Hermon;Holden;Howland;Hudson;Kenduskeag;Lagrange;Lakeville;Lee;Levant;Lincoln;Lowell;Mattawamkeag;Maxfield;Medway;Milford;Millinocket;Mount Chase;Newburgh;Newport;Old Town;Orono;Orrington;Passadumkeag;Patten;Plymouth;Seboeis plantation;Springfield;Stacyville;Stetson;Veazie;Webster plantation;Winn;Woodville
ME|10|Abbot;Beaver Cove;Bowerbank;Brownville;Brownville Junction;Dover-Foxcroft;Greenville;Guilford;Kingsbury plantation;Lake View plantation;Medford;Milo;Monson;Parkman;Sangerville;Sebec;Shirley;Wellington;Willimantic
ME|11|Arrowsic;Bath;Bowdoin;Bowdoinham;Georgetown;Phippsburg;Richmond;Topsham;West Bath;Woolwich
ME|12|Anson;Athens;Bingham;Brighton plantation;Cambridge;Canaan;Caratunk;Cornville;Dennistown plantation;Detroit;Embden;Fairfield;Harmony;Hartland;Highland plantation;Jackman;Madison;Mercer;Moose River;Moscow;New Portland;Norridgewock;North Anson;Palmyra;Pittsfield;Pleasant Ridge plantation;Ripley;Skowhegan;Smithfield;Solon;St. Albans;Starks;The Forks plantation;West Forks plantation
ME|13|Belfast;Belmont;Brooks;Burnham;Frankfort;Freedom;Islesboro;Jackson;Knox;Liberty;Lincolnville;Monroe;Montville;Morrill;Northport;Palermo;Prospect;Searsmont;Searsport;Stockton Springs;Swanville;Thorndike;Troy;Unity;Waldo;Winterport
ME|14|Addison;Alexander;Baileyville;Baring plantation;Beals;Beddington;Calais;Charlotte;Cherryfield;Codyville plantation;Columbia;Columbia Falls;Cooper;Crawford;Cutler;Danforth;Deblois;Dennysville;East Machias;Eastport;Grand Lake Stream plantation;Harrington;Jonesboro;Jonesport;Lubec;Machias;Machiasport;Marshfield;Meddybemps;Milbridge;Northfield;Pembroke;Perry;Princeton;Robbinston;Roque Bluffs;Steuben;Talmadge;Topsfield;Vanceboro;Waite;Wesley;Whiting;Whitneyville;Woodland
ME|15|Acton;Alfred;Arundel;Berwick;Biddeford;Buxton;Cape Neddick;Cornish;Dayton;Eliot;Hollis;Kennebunk;Kennebunkport;Kittery;Kittery Point;Lake Arrowhead;Lebanon;Limerick;Limington;Lyman;Newfield;North Berwick;Ogunquit;Old Orchard Beach;Parsonsfield;Saco;Sanford;Shapleigh;South Berwick;South Eliot;Waterboro;Wells;West Kennebunk;York;York Harbor
MI|0|Alcona;Caledonia Township;Curtis;Greenbush;Gustin;Harrisville;Hawes;Haynes;Hubbard Lake;Lincoln;Lost Lake Woods;Mikado;Millen;Mitchell
MI|1|Au Train;Burt Township;Chatham;Grand Island;Grand Marais;Limestone;Mathias;Munising;Onota;Rock River
MI|2+69|Holland
MI|2+79|South Haven
MI|2|Allegan;Casco;Cheshire;Clyde;Dorr;Douglas;Fennville;Fillmore;Ganges;Gun Plain;Heath;Hopkins;Laketown;Lee;Leighton;Manlius;Martin;Monterey;Otsego;Overisel;Plainwell;Salem;Saugatuck;Trowbridge;Valley;Watson;Wayland
MI|3+59|Hillman
MI|3|Alpena;Green;Long Rapids;Maple Ridge;Ossineke;Sanborn;Wellington;Wilson
MI|4|Alba;Alden;Banks;Bellaire;Central Lake;Chestonia;Custer Township;Eastport;Echo;Elk Rapids;Ellsworth;Forest Home;Helena;Jordan;Kearney;Lakes of the North;Mancelona;Milton;Star;Torch Lake;Warner
MI|5|Adams;Arenac;Au Gres;Clayton Township;Deep River;Lincoln Township;Mason Township;Moffatt;Omer;Sims;Standish;Sterling;Turner;Twining;Whitney
MI|6|Arvon;Baraga;Covington;L'Anse;Pelkie;Skanee;Spurr;Three Lakes;Zeba
MI|7|Assyria;Baltimore;Barry;Carlton;Castleton;Delton;Dowling;Freeport;Hastings;Hickory Corners;Hope;Irving;Johnstown;Maple Grove Township;Middleville;Nashville;Orangeville;Prairieville;Rutland;Thornapple;Woodland;Yankee Springs
MI|8+55|Midland
MI|8|Auburn;Bangor Township;Bay City;Beaver;Essexville;Frankenlust;Fraser Township;Garfield;Gibson;Hampton;Kawkawlin;Merritt;Monitor;Mount Forest;Pinconning;Portsmouth;Williams
MI|9|Almira;Bendon;Benzonia;Beulah;Blaine;Colfax;Crystal Downs Country Club;Crystal Lake;Crystal Mountain;Elberta;Frankfort;Gilmore;Hardwood Acres;Homestead;Honor;Inland;Joyfield;Lake;Lake Ann;Maple Grove;Nessen City;Pilgrim;Platte;Thompsonville;Weldon
MI|10+13|Niles
MI|10|Bainbridge;Baroda;Benton;Benton Harbor;Benton Heights;Berrien;Berrien Springs;Bertrand;Bridgman;Buchanan;Chikaming;Coloma;Eau Claire;Fair Plain;Galien;Grand Beach;Hagar;Lake;Lake Michigan Beach;Lincoln Township;Michiana;Millburg;New Buffalo;New Troy;Oronoko;Paw Paw Lake;Pipestone;Royalton;Shoreham;Shorewood-Tower Hills-Harbert;Sodus;St. Joseph;Stevensville;Three Oaks;Watervliet;Weesaw
MI|11+12|Union City
MI|11|Algansee;Batavia;Bethel;Bronson;Butler;California;Coldwater;Coldwater Township;Gilead;Girard;Kinderhook;Matteson;Noble;Ovid Township;Quincy;Quincy Township;Sherwood;Union
MI|12|Albion;Athens;Battle Creek;Bedford;Brownlee Park;Burlington;Burlington Township;Clarence;Clarendon;Convis;Eckford;Emmett Township;Fredonia;Homer;Homer Township;Lee;Leroy Township;Level Park-Oak Park;Marengo;Marshall;Newton;Pennfield;Sheridan Township;Springfield;Tekonsha
MI|13|Calvin;Cassopolis;Dowagiac;Edwardsburg;Howard;Jefferson;LaGrange;Marcellus;Mason Township;Milton;Newberg;Ontwa;Penn;Pokagon;Porter;Silver Creek;Vandalia;Volinia;Wayne Township
MI|14+23|Bay Shore
MI|14|Advance;Bay;Boyne City;Boyne Falls;Boyne Valley;Chandler;Charlevoix;East Jordan;Evangeline;Eveline;Hayes;Horton Bay;Hudson Township;Ironton;Marion Township;Melrose;Norwood;Peaine;South Arm;St. James;Walloon Lake;Wilson
MI|15+23|Mackinaw City
MI|15|Aloha;Beaugrand;Benton;Burt Township;Cheboygan;Ellis;Forest;Grant Township;Hebron;Indian River;Inverness;Koehler;Mackinaw;Mentor;Mullett;Munro;Nunda;Tower;Tuscarora;Walker Township;Waverly Township;Wilmot;Wolverine
MI|16|Bay Mills;Brimley;Bruce;Chippewa;Dafter;De Tour Village;Detour;Drummond;Hulbert;Kincheloe;Kinross;Pickford;Raber;Rudyard;Sault Ste. Marie;Soo;Sugar Island;Superior;Trout Lake;Whitefish
MI|17+36|Clare
MI|17|Arthur;Farwell;Franklin Township;Freeman;Frost;Garfield;Grant Township;Greenwood;Hamilton;Harrison;Hatton;Hayes;Lincoln Township;Redding;Sheridan Township;Summerfield;Surrey;Winterfield
MI|18+22+32|Lansing
MI|18+22|Grand Ledge
MI|18+32|East Lansing
MI|18+33|Hubbardston
MI|18|Bath;Bengal;Bingham;Dallas;DeWitt;Duplain;Eagle;Elsie;Essex;Eureka;Fowler;Greenbush;Lake Victoria;Lebanon;Maple Rapids;Olive;Ovid;Ovid Township;Riley;St. Johns;Victor;Wacousta;Watertown;Westphalia
MI|19|Beaver Creek;Frederic;Grayling;Lovells;Maple Forest;South Branch
MI|20|Baldwin Township;Bark River;Bay de Noc;Brampton;Cornell;Ensign;Escanaba;Fairbanks;Ford River;Garden;Gladstone;Maple Ridge;Masonville;Nahma;Rapid River;Rock;Wells
MI|21|Breen;Breitung;Felch;Iron Mountain;Kingsford;Norway;Quinnesec;Sagola;Waucedah;West Branch Township
MI|22|Bellevue;Benton;Brookfield;Carmel;Charlotte;Chester;Delta;Dimondale;Eaton;Eaton Rapids;Hamlin;Kalamo;Mulliken;Olivet;Oneida;Potterville;Roxand;Sunfield;Vermontville;Walton;Waverly;Windsor
MI|23|Alanson;Bay View;Bear Creek;Bliss;Brutus;Carp Lake;Carp Lake Township;Center;Conway;Cross Village;Friendship;Harbor Springs;Levering;Little Traverse;Littlefield;Maple River;McKinley;Oden;Pellston;Petoskey;Pleasantview;Ponshewaing;Readmond;Resort;Springvale;Wawatam;West Traverse
MI|24+43|Otter Lake
MI|24+46+62|Fenton
MI|24+75|Lennon
MI|24|Argentine;Atlas;Beecher;Burton;Clayton Township;Clio;Davison;Flint;Flushing;Forest;Gaines;Gaines Township;Genesee;Goodrich;Grand Blanc;Lake Fenton;Linden;Montrose;Mount Morris;Mundy;Otisville;Richfield;Swartz Creek;Thetford;Vienna
MI|25|Beaverton;Bentley;Billings;Bourret;Buckeye;Butman;Clement;Gladwin;Grim;Grout;Hay;Sage;Secord;Sherman;Tobacco
MI|26|Bessemer;Erwin;Ironwood;Marenisco;Ramsay;Wakefield;Watersmeet
MI|27+44|Traverse City
MI|27|Acme;Blair;Chums Corner;East Bay;Fife Lake;Garfield;Grant Township;Grawn;Green Lake;Interlochen;Kingsley;Long Lake;Mayfield;Paradise;Peninsula;Union;Whitewater
MI|28|Alma;Arcada;Ashley;Bethany;Breckenridge;Elba;Elm Hall;Emerson;Fulton Township;Hamilton;Ithaca;Lafayette;New Haven Township;Newark;North Shade;North Star;Perrinton;Pine River;Riverdale;Seville;St. Louis;Sumner;Washington;Wheeler
MI|29|Adams;Allen;Amboy;Cambria;Camden;Fayette;Hillsdale;Jefferson;Jonesville;Lake LeAnn;Litchfield;Montgomery;Moscow;North Adams;Pittsford;Ransom;Reading;Scipio;Somerset;Waldron;Wheatland;Woodbridge;Wright
MI|30|Adams;Atlantic Mine;Calumet;Chassell;Copper City;Dodgeville;Dollar Bay;Duncan;Elm River;Franklin Township;Hancock;Houghton;Hubbell;Hurontown;Laird;Lake Linden;Laurium;Osceola;Painesdale;Portage Township;Quincy Township;Schoolcraft Township;South Range;Stanton Township;Torch Lake;Trimountain
MI|31|Bad Axe;Bay Port;Bingham;Bloomfield;Brookfield;Caseville;Chandler;Colfax;Dwight;Elkton;Fairhaven;Gore;Grant Township;Harbor Beach;Hume;Huron;Kinde;Lake;Lincoln Township;McKinley;Meade;Oliver;Owendale;Paris Township;Pigeon;Pointe Aux Barques;Port Austin;Port Hope;Rubicon;Sand Beach;Sebewaing;Sheridan Township;Sherman;Sigel;Ubly;Verona;Winsor
MI|32|Alaiedon;Aurelius;Bunker Hill;Dansville;Delhi;Edgemont Park;Haslett;Holt;Ingham;Leroy Township;Leslie;Locke;Mason;Meridian;Okemos;Onondaga;Stockbridge;Vevay;Webberville;Wheatfield;White Oak;Williamston;Williamstown
MI|33|Belding;Berlin;Boston;Campbell;Clarksville;Danby;Easton;Ionia;Keene;Lake Odessa;Lyons;Muir;North Plains;Odessa;Orange;Orleans;Otisco;Palo;Pewamo;Portland;Ronald;Saranac;Sebewa
MI|34|Alabaster;Au Sable;Au Sable Township;Baldwin Township;Burleigh;East Tawas;Grant Township;Oscoda;Plainfield;Reno;Sherman;Tawas;Tawas City;Whittemore;Wilber
MI|35|Alpha;Amasa;Bates;Caspian;Crystal Falls;Gaastra;Hematite;Iron River;Mansfield;Mastodon;Stambaugh
MI|36|Beal City;Broomfield;Chippewa;Coe;Coldwater Township;Deerfield Township;Denver;Fremont Township;Gilmore;Isabella;Lake Isabella;Lincoln Township;Loomis;Mount Pleasant;Nottawa;Rolland;Rosebush;Shepherd;Sherman;Union;Vernon Township;Weidman;Winn;Wise
MI|37+45|Cement City
MI|37|Blackman;Brooklyn;Columbia;Concord;Grass Lake;Hanover;Hanover Township;Henrietta;Jackson;Leoni;Liberty;Michigan Center;Napoleon;Norvell;Parma;Pulaski;Rives;Sandstone;Spring Arbor;Springport;Summit;Tompkins;Vandercook Lake;Vineyard Lake;Waterloo
MI|38|Alamo;Augusta;Brady;Charleston;Climax;Comstock;Comstock Northwest;Cooper;Eastwood;Galesburg;Kalamazoo;Oshtemo;Parchment;Pavilion;Portage;Prairie Ronde;Richland;Richland Township;Ross;Schoolcraft;Schoolcraft Township;Scotts;South Gull Lake;Texas;Vicksburg;Wakeshma;Westwood
MI|39|Bear Lake Township;Blue Lake;Boardman;Clearwater;Coldsprings;Excelsior;Garfield;Kalkaska;Manistee Lake;Oliver;Orange;Rapid City;Rapid River Township;South Boardman;Springfield Township
MI|40+60|Casnovia
MI|40|Ada;Algoma;Alpine;Bowne;Byron Center;Byron Township;Caledonia;Caledonia Township;Cannon;Cannonsburg;Cascade;Cedar Springs;Comstock Park;Courtland;Cutlerville;East Grand Rapids;Forest Hills;Gaines Township;Grand Rapids;Grandville;Grattan;Kent City;Kentwood;Lowell;Nelson;Northview;Oakfield;Plainfield;Rockford;Sand Lake;Solon;Sparta;Spencer;Tyrone;Vergennes;Walker;Wyoming
MI|41|Ahmeek;Allouez;Copper Harbor;Eagle Harbor;Eagle River;Fulton;Grant Township;Houghton Township;Mohawk;Sherman
MI|42|Baldwin;Chase;Cherry Valley;Dover;Eden;Elk;Ellsworth Township;Lake;Luther;Newkirk;Peacock;Pinora;Pleasant Plains;Sauble;Sweetwater;Webber;Yates
MI|43+73|Brown City
MI|43|Almont;Arcadia Township;Attica;Barnes Lake;Burlington Township;Burnside;Clifford;Columbiaville;Deerfield Township;Dryden;Elba;Goodland;Hadley;Imlay;Imlay City;Lapeer;Marathon;Mayfield;Metamora;Millers Lake;North Branch;Oregon;Rich
MI|44|Bingham;Cedar;Centerville;Cleveland;Elmwood;Empire;Glen Arbor;Greilickville;Kasson;Lake Leelanau;Leelanau;Leland;Maple City;Northport;Omena;Solon;Suttons Bay
MI|45|Addison;Adrian;Blissfield;Britton;Cambridge;Clayton;Clinton;Clinton Township;Deerfield;Deerfield Township;Dover;Fairfield;Franklin Township;Hudson;Hudson Township;Jasper;Macon;Madison;Manitou Beach-Devils Lake;Medina;Morenci;Ogden;Onsted;Palmyra;Raisin;Ridgeway;Riga;Rollin;Rome;Seneca;Tecumseh;Woodstock
MI|46+80|Whitmore Lake
MI|46|Brighton;Cohoctah;Conway Township;Deerfield Township;Fowlerville;Genoa;Green Oak;Hamburg;Handy;Hartland;Howell;Iosco;Marion Township;Oceola;Pinckney;Putnam;Tyrone;Unadilla
MI|47|Columbus;Lakefield;McMillan;Newberry;Pentland
MI|48|Bois Blanc;Brevort;Clark;Garfield;Hendricks;Hudson Township;Mackinac Island;Marquette Township;Moran;Naubinway;Newton;Portage Township;St. Ignace
MI|49+76|Memphis;Richmond
MI|49+81|Village of Grosse Pointe Shores
MI|49|Armada;Bruce;Center Line;Chesterfield;Clinton Township;Eastpointe;Fraser;Harrison Township;Lenox;Macomb;Mount Clemens;New Baltimore;New Haven;Ray;Richmond Township;Romeo;Roseville;Shelby Township;St. Clair Shores;Sterling Heights;Utica;Warren;Washington
MI|50|Arcadia;Arcadia Township;Bear Lake;Bear Lake Township;Brethren;Brown;Cleon;Copemish;Dickson;Eastlake;Filer;Filer City;Kaleva;Manistee;Maple Grove Township;Marilla;Norman;Oak Hill;Onekama;Parkdale;Pleasanton;Springdale;Stronach;Wellston
MI|51|Big Bay;Champion;Chocolay;Ely;Ewing;Forsyth;Gwinn;Harvey;Humboldt;Ishpeming;K. I. Sawyer;Marquette;Marquette Township;Michigamme;Negaunee;Palmer;Powell;Republic;Richmond Township;Sands;Skandia;Tilden;Trowbridge Park;Turin;Wells;West Branch Township;West Ishpeming
MI|52|Amber;Branch;Custer;Custer Township;Eden;Fountain;Free Soil;Grant Township;Hamlin;Logan;Ludington;Meade;Pere Marquette;Riverton;Scottville;Sheridan Township;Sherman;Summit;Victory
MI|53|Aetna;Austin;Barryton;Big Rapids;Canadian Lakes;Chippewa;Colfax;Deerfield Township;Fork;Grant Township;Green;Hinton;Martiny;Mecosta;Millbrook;Morley;Morton;Paris;Sheridan Township;Stanwood;Wheatland
MI|54|Carney;Cedarville;Daggett;Faithorn;Gourley;Harris;Hermansville;Holmes;Ingallston;Lake;Mellen;Menominee;Meyer;Nadeau;Powers;Spalding;Stephenson
MI|55|Coleman;Edenville;Geneva;Greendale;Homer Township;Hope;Ingersoll;Jasper Township;Jerome;Larkin;Lee;Lincoln Township;Mills;Mount Haley;Porter;Sanford;Warren Township
MI|56|Aetna;Bloomfield;Butterfield;Caldwell;Clam Union;Enterprise;Falmouth;Forest;Holland Township;Jennings;Lake;Lake City;McBain;Norwich;Pioneer;Reeder;Richland Township;Riverside;West Branch Township
MI|57+80|Milan
MI|57+81|Flat Rock
MI|57|Ash;Bedford;Berlin;Carleton;Detroit Beach;Dundee;Erie;Estral Beach;Exeter;Frenchtown;Ida;La Salle;Lambertville;London;Luna Pier;Maybee;Monroe;Monroe Township;Petersburg;Raisinville;South Monroe;South Rockwood;Stony Point;Summerfield;Temperance;West Monroe;Whiteford;Woodland Beach
MI|58|Belvidere;Bloomer;Bushnell;Carson City;Cato;Crystal;Crystal Township;Day;Douglass;Edmore;Eureka Township;Evergreen;Fairplain Township;Ferris;Greenville;Home;Howard City;Lakeview;Maple Valley;McBride;Montcalm;Pierson;Pine;Reynolds;Richland Township;Sheridan;Sidney;Stanton;Trufant;Winfield
MI|59|Albert;Atlanta;Avery;Briley;Canada Creek Ranch;Lewiston;Loud;Montmorency;Rust;Vienna
MI|60|Blue Lake;Cedar Creek;Dalton;Egelston;Fruitland;Fruitport;Holton;Laketon;Lakewood Club;Montague;Moorland;Muskegon;Muskegon Heights;North Muskegon;Norton Shores;Ravenna;Roosevelt Park;Sullivan;Twin Lake;White River;Whitehall;Wolf Lake
MI|61+63|Hesperia
MI|61|Ashland;Barton;Beaver;Big Prairie;Bridgeton;Brooks;Croton;Dayton;Denver;Ensley;Everett;Fremont;Garfield;Goodwell;Grant;Grant Township;Home;Lilley;Lincoln Township;Merrill Township;Monroe Township;Newaygo;Norwich;Sheridan Township;Sherman;Troy Township;White Cloud;Wilcox
MI|62+81|Northville
MI|62|Addison Township;Auburn Hills;Berkley;Beverly Hills;Bingham Farms;Birmingham;Bloomfield;Bloomfield Hills;Brandon;Clawson;Commerce;Farmington;Farmington Hills;Ferndale;Franklin;Groveland;Hazel Park;Highland;Holly;Huntington Woods;Independence;Keego Harbor;Lake Angelus;Lake Orion;Lathrup Village;Leonard;Lyon;Madison Heights;Milford;Novi;Oak Park;Oakland;Orchard Lake Village;Orion;Ortonville;Oxford;Pleasant Ridge;Pontiac;Rochester;Rochester Hills;Rose;Royal Oak;South Lyon;Southfield;Springfield Township;Sylvan Lake;Troy;Village of Clarkston;Walled Lake;Waterford;West Bloomfield;White Lake;Wixom;Wolverine Lake
MI|63|Benona;Claybanks;Colfax;Crystal Township;Elbridge;Ferry;Golden;Grant Township;Greenwood;Hart;Leavitt;Mears;New Era;Newfield;Otto;Pentwater;Rothbury;Shelby;Shelby Township;Walkerville;Weare
MI|64|Churchill;Cumming;Edwards;Foster;Goodar;Hill;Horton;Klacking;Logan;Lupton;Mills;Ogemaw;Prescott;Richland Township;Rose;Rose City;Skidway Lake;West Branch;West Branch Township
MI|65|Bergland;Bohemia;Bruce Crossing;Carp Lake Township;Ewen;Greenland;Haight;Interior;Lake Gogebic;Mass City;Matchwood;McMillan;Ontonagon;Rockland;Stannard;White Pine
MI|66|Burdell;Cedar Township;Evart;Hartwick;Hersey;Highland;Le Roy;Le Roy Township;Lincoln Township;Marion;Marion Township;Middle Branch;Orient;Osceola;Reed City;Richmond Township;Rose Lake;Sherman;Sylvan;Tustin
MI|67|Big Creek;Clinton Township;Comins;Elmer;Greenwood;Mentor;Mio
MI|68|Bagley;Charlton;Chester;Corwith;Dover;Elmira;Gaylord;Hayes;Livingston;Otsego Lake;Vanderbilt
MI|69|Allendale;Beechwood;Blendon;Chester;Coopersville;Crockery;Ferrysburg;Georgetown;Grand Haven;Holland Township;Hudsonville;Jamestown;Jenison;Lamont;Nunica;Olive;Park;Polkton;Port Sheldon;Robinson;Spring Lake;Tallmadge;Wright;Zeeland
MI|70|Allis;Bearinger;Belknap;Bismarck;Case;Krakow;Metz;Millersburg;Moltke;North Allis;Ocqueoc;Onaway;Posen;Presque Isle;Presque Isle Harbor;Pulawski;Rogers;Rogers City
MI|71|Au Sable Township;Backus;Denton;Gerrish;Higgins;Houghton Lake;Lake;Lyon;Markey;Nester;Prudenville;Richfield;Roscommon;St. Helen
MI|72+78|Reese
MI|72|Albee;Birch Run;Blumfield;Brady;Brant;Bridgeport;Buena Vista;Burt;Carrollton;Chapin;Chesaning;Frankenmuth;Freeland;Fremont Township;Hemlock;James;Jonesfield;Kochville;Lakefield;Maple Grove Township;Marion Township;Merrill;Oakley;Richland Township;Robin Glen-Indiantown;Saginaw;Shields;Spaulding;St. Charles;Swan Creek;Taymouth;Thomas;Tittabawassee;Zilwaukee
MI|73|Applegate;Argyle;Austin;Bridgehampton;Buel;Carsonville;Croswell;Custer Township;Deckerville;Delaware;Elk;Elmer;Evergreen;Flynn;Forester;Forestville;Fremont Township;Greenleaf;Lamotte;Lexington;Maple Valley;Marion Township;Marlette;Melvin;Minden;Minden City;Moore;Peck;Port Sanilac;Sandusky;Sanilac;Snover;Speaker;Washington;Watertown;Wheatland;Worth
MI|74|Doyle;Germfask;Hiawatha;Inwood;Manistique;Mueller;Seney;Thompson
MI|75|Antrim;Bancroft;Bennington;Burns;Byron;Caledonia Township;Corunna;Durand;Fairfield;Hazelton;Henderson;Laingsburg;Middlebury;Middletown;Morrice;New Haven Township;New Lothrop;Owosso;Perry;Rush;Sciota;Shaftsburg;Shiawassee;Venice;Vernon;Vernon Township;Woodhull
MI|76|Algonac;Berlin;Brockway;Burtchville;Capac;Casco;China;Clay;Clyde;Columbus;Cottrellville;East China;Emmett;Emmett Township;Fort Gratiot;Grant Township;Greenwood;Ira;Kenockee;Kimball;Lakeport;Lynn;Marine City;Marysville;Mussey;Pearl Beach;Port Huron;Riley;Ruby;St. Clair;Wales;Yale
MI|77|Burr Oak;Centreville;Colon;Constantine;Fabius;Fawn River;Florence;Flowerfield;Leonidas;Lockport;Mendon;Mottville;Nottawa;Park;Sherman;Sturgis;Three Rivers;White Pigeon
MI|78|Akron;Almer;Arbela;Caro;Cass City;Columbia;Dayton;Denmark;Elkland;Ellington;Elmwood;Fairgrove;Fostoria;Fremont Township;Gagetown;Gilford;Indianfields;Juniata;Kingston;Koylton;Mayville;Millington;Novesta;Tuscola;Unionville;Vassar;Watertown;Wells;Wisner
MI|79|Almena;Antwerp;Arlington;Bangor;Bangor Township;Bloomingdale;Breedsville;Columbia;Covert;Decatur;Geneva;Gobles;Hamilton;Hartford;Keeler;Lawrence;Lawton;Mattawan;Paw Paw;Pine Grove;Porter;Waverly Township
MI|80|Ann Arbor;Augusta Township;Barton Hills;Bridgewater;Chelsea;Dexter;Freedom;Lima;Lodi;Lyndon;Manchester;Northfield;Pittsfield;Salem;Saline;Scio;Sharon;Superior;Sylvan;Webster;York;Ypsilanti
MI|81|Allen Park;Belleville;Brownstown;Canton;Dearborn;Dearborn Heights;Detroit;Ecorse;Garden City;Gibraltar;Grosse Ile;Grosse Pointe;Grosse Pointe Farms;Grosse Pointe Park;Grosse Pointe Woods;Hamtramck;Harper Woods;Highland Park;Huron;Inkster;Lincoln Park;Livonia;Melvindale;Plymouth;Redford;River Rouge;Riverview;Rockwood;Romulus;Southgate;Sumpter;Taylor;Trenton;Van Buren;Wayne;Westland;Woodhaven;Wyandotte
MI|82|Antioch;Boon;Buckley;Caberfae;Cadillac;Cedar Creek;Cherry Grove;Clam Lake;Colfax;Greenwood;Hanover Township;Haring;Harrietta;Henderson Township;Liberty;Manton;Mesick;Selma;Slagle;South Branch;Springville;Wedgewood;Wexford
MN|0|Aitkin;Hill City;McGrath;McGregor;Palisade;Tamarack
MN|1+29|St. Francis
MN|1+61|Blaine;Spring Lake Park
MN|1|Andover;Anoka;Bethel;Centerville;Circle Pines;Columbia Heights;Columbus;Coon Rapids;East Bethel;Fridley;Ham Lake;Hilltop;Lexington;Lino Lakes;Martin Lake;Nowthen;Oak Grove;Ramsey
MN|2|Audubon;Callaway;Detroit Lakes;Frazee;Lake Park;Ogema;Osage;Pine Point;White Earth;Wolf Lake
MN|3|Bemidji;Blackduck;Funkley;Kelliher;Little Rock;Ponemah;Red Lake;Redby;Solway;Tenstrike;Turtle River;Wilton
MN|4+48|Royalton
MN|4+69+72|St. Cloud
MN|4+72|Sartell
MN|4|Foley;Gilman;Rice;Ronneby;Sauk Rapids
MN|5|Barry;Beardsley;Clinton;Correll;Graceville;Johnson;Odessa;Ortonville
MN|6+21|Minnesota Lake
MN|6+39+51|Mankato
MN|6+51|North Mankato
MN|6|Amboy;Eagle Lake;Garden City;Good Thunder;Lake Crystal;Madison Lake;Mapleton;Pemberton;Skyline;St. Clair;Vernon Center
MN|7+16|Comfrey
MN|7|Cobden;Essig;Evan;Hanska;New Ulm;Searles;Sleepy Eye;Springfield
MN|8|Barnum;Carlton;Cloquet;Cromwell;Esko;Kettle River;Mahtowa;Moose Lake;Scanlon;Wrenshall;Wright
MN|9+26|Chanhassen;Shorewood
MN|9|Carver;Chaska;Cologne;Crown College;Hamburg;Mayer;New Germany;Norwood Young America;Victoria;Waconia;Watertown
MN|10+48|Motley
MN|10|Backus;Bena;Boy River;Cass Lake;Chickamaw Beach;East Gull Lake;Federal Dam;Hackensack;Lake Shore;Longville;Pillager;Pine River;Remer;Walker;Whipholt
MN|11+33|Raymond
MN|11+86|Granite Falls
MN|11|Clara City;Maynard;Milan;Montevideo;Watson
MN|12|Center City;Chisago City;Harris;Lindstrom;North Branch;Rush City;Shafer;Stacy;Taylors Falls;Wyoming
MN|13|Baker;Barnesville;Comstock;Dilworth;Felton;Georgetown;Glyndon;Hawley;Hitterdal;Moorhead;Sabin;Ulen
MN|14+42|Roy Lake
MN|14|Bagley;Clearbrook;Ebro;Gonvick;Leonard;Shevlin;South End
MN|15|Grand Marais;Lutsen
MN|16|Bingham Lake;Jeffers;Mountain Lake;Storden;Westbrook;Windom
MN|17|Baxter;Brainerd;Breezy Point;Crosby;Crosslake;Cuyuna;Deerwood;Emily;Fifty Lakes;Fort Ripley;Garrison;Ironton;Jenkins;Manhattan Beach;Merrifield;Nisswa;Pequot Lakes;Riverton;Trommald
MN|18+65|Northfield
MN|18+81|Hastings
MN|18|Apple Valley;Burnsville;Coates;Eagan;Farmington;Hampton;Inver Grove Heights;Lakeville;Lilydale;Mendota;Mendota Heights;Miesville;New Trier;Randolph;Rosemount;South St. Paul;Sunfish Lake;Vermillion;West St. Paul
MN|19+73|Blooming Prairie
MN|19|Claremont;Dodge Center;Hayfield;Kasson;Mantorville;West Concord
MN|20+76|Osakis
MN|20|Alexandria;Brandon;Carlos;Evansville;Forada;Garfield;Kensington;Millerville;Miltona;Nelson
MN|21|Blue Earth;Bricelyn;Delavan;Easton;Elmore;Frost;Kiester;Walters;Wells;Winnebago
MN|22+54|Chatfield
MN|22|Canton;Fountain;Harmony;Lanesboro;Mabel;Ostrander;Peterson;Preston;Rushford;Rushford Village;Spring Valley;Whalan;Wykoff
MN|23|Albert Lea;Alden;Clarks Grove;Conger;Emmons;Freeborn;Geneva;Glenville;Hartland;Hayward;Hollandale;Manchester;Myrtle;Twin Lakes
MN|24+54|Pine Island
MN|24+65|Dennison
MN|24+78|Bellechester;Lake City
MN|24|Cannon Falls;Frontenac;Goodhue;Kenyon;Red Wing;Wanamingo;Zumbrota
MN|25|Ashby;Barrett;Elbow Lake;Herman;Hoffman;Norcross;Wendell
MN|26+61|St. Anthony
MN|26+85|Dayton;Hanover;Rockford
MN|26|Bloomington;Brooklyn Center;Brooklyn Park;Champlin;Corcoran;Crystal;Deephaven;Eden Prairie;Edina;Excelsior;Golden Valley;Greenfield;Greenwood;Hopkins;Independence;Long Lake;Loretto;Maple Grove;Maple Plain;Medicine Lake;Medina;Minneapolis;Minnetonka;Minnetonka Beach;Minnetrista;Mound;New Hope;Orono;Osseo;Plymouth;Richfield;Robbinsdale;Rogers;Spring Park;St. Bonifacius;St. Louis Park;Tonka Bay;Wayzata;Woodland
MN|27+84|La Crescent
MN|27|Brownsville;Caledonia;Eitzen;Hokah;Houston;Spring Grove
MN|28|Akeley;Hubbard;Lake George;Laporte;Nevis;Park Rapids
MN|29+32|Braham
MN|29|Cambridge;Isanti;Stanchfield
MN|30|Ball Club;Bigfork;Bovey;Calumet;Cohasset;Coleraine;Deer River;Effie;Goodland;Grand Rapids;Inger;Keewatin;La Prairie;Marble;Nashwauk;Squaw Lake;Taconite;Warba;Zemple
MN|31|Alpha;Fish Lake;Heron Lake;Jackson;Lakefield;Okabena;Wilder
MN|32|Grasston;Mora;Ogilvie;Quamba
MN|33|Atwater;Blomkest;Kandiyohi;Lake Lillian;New London;Pennock;Prinsburg;Regal;Spicer;Sunburg;Willmar
MN|34|Donaldson;Hallock;Halma;Humboldt;Karlstad;Kennedy;Lake Bronson;Lancaster;St. Vincent
MN|35+71|Nett Lake
MN|35|Big Falls;International Falls;Littlefork;Mizpah;Northome;Ranier
MN|36|Bellingham;Boyd;Dawson;Louisburg;Madison;Marietta;Nassau
MN|37|Beaver Bay;Finland;Knife River;Silver Bay;Two Harbors
MN|38+67|Roosevelt
MN|38|Angle Inlet;Baudette;Williams
MN|39+68|New Prague
MN|39+70|Le Sueur
MN|39+80|Elysian
MN|39|Cleveland;Heidelberg;Kasota;Kilkenny;Le Center;Montgomery;Waterville
MN|40|Arco;Hendricks;Ivanhoe;Lake Benton;Tyler
MN|41|Balaton;Cottonwood;Florence;Garvin;Ghent;Lynd;Marshall;Minneota;Russell;Taunton;Tracy
MN|42|Beaulieu;Bejou;Mahnomen;Midway;Naytahwaush;Pine Bend;Riverland;The Ranch;Waubun;West Roy Lake
MN|43|Alvarado;Argyle;Grygla;Holt;Middle River;Newfolden;Oslo;Stephen;Strandquist;Viking;Warren
MN|44+82|Ormsby
MN|44|Ceylon;Dunnell;Fairmont;Granada;Northrop;Sherburn;Trimont;Truman;Welcome
MN|45|Biscay;Brownton;Glencoe;Hutchinson;Lester Prairie;Plato;Silver Lake;Stewart;Winsted
MN|46+72|Eden Valley
MN|46|Cedar Mills;Cosmos;Darwin;Dassel;Grove City;Kingston;Litchfield;Watkins
MN|47+69|Princeton
MN|47|Bock;Foreston;Isle;Milaca;Onamia;Pease;Vineland;Wahkon
MN|48+76|Swanville
MN|48|Bowlus;Buckman;Elmdale;Flensburg;Genola;Harding;Hillman;Lastrup;Little Falls;Pierz;Randall;Sobieski;Upsala
MN|49|Adams;Austin;Brownsdale;Dexter;Elkton;Grand Meadow;Lansing;Le Roy;Lyle;Mapleview;Racine;Rose Creek;Sargeant;Taopi;Waltham
MN|50|Avoca;Chandler;Currie;Dovray;Fulda;Hadley;Iona;Lake Wilson;Slayton;The Lakes
MN|51|Courtland;Lafayette;Nicollet;St. Peter
MN|52|Adrian;Bigelow;Brewster;Dundee;Ellsworth;Kinbrae;Leota;Lismore;Round Lake;Rushmore;Wilmont;Worthington
MN|53|Ada;Borup;Gary;Halstad;Hendrum;Perley;Shelly;Twin Valley
MN|54|Byron;Dover;Eyota;High Forest;Marion;Oronoco;Rochester;Stewartville
MN|55+79|Wadena
MN|55+83|Rothsay
MN|55|Battle Lake;Bluffton;Clitherall;Dalton;Deer Creek;Dent;Elizabeth;Erhard;Fergus Falls;Henning;New York Mills;Ottertail;Parkers Prairie;Pelican Rapids;Perham;Richville;Underwood;Urbank;Vergas;Vining
MN|56|Goodridge;St. Hilaire;Thief River Falls
MN|57|Askov;Brook Park;Bruno;Denham;Finlayson;Henriette;Hinckley;Kerrick;Pine City;Rock Creek;Rutledge;Sandstone;Sturgeon Lake;Willow River
MN|58+66|Jasper
MN|58|Edgerton;Hatfield;Holland;Ihlen;Pipestone;Ruthton;Trosky;Woodstock
MN|59|Beltrami;Climax;Crookston;East Grand Forks;Erskine;Fertile;Fisher;Fosston;Gully;Lengby;McIntosh;Mentor;Nielsville;Trail;Winger
MN|60+72|Brooten
MN|60|Cyrus;Farwell;Glenwood;Long Beach;Lowry;Sedan;Starbuck;Villard;Westport
MN|61+81|White Bear Lake
MN|61|Arden Hills;Falcon Heights;Gem Lake;Lauderdale;Little Canada;Maplewood;Mounds View;New Brighton;North Oaks;North St. Paul;Roseville;Shoreview;St. Paul;Vadnais Heights
MN|62|Brooks;Oklee;Plummer;Red Lake Falls
MN|63|Belview;Clements;Delhi;Lamberton;Lucan;Milroy;Morgan;Redwood Falls;Revere;Sanborn;Seaforth;Vesta;Wabasso;Walnut Grove;Wanda
MN|64|Bird Island;Buffalo Lake;Danube;Fairfax;Franklin;Hector;Morton;Olivia;Renville;Sacred Heart
MN|65|Dundas;Faribault;Lonsdale;Morristown;Nerstrand;Warsaw
MN|66|Beaver Creek;Hardwick;Hills;Kenneth;Luverne;Magnolia;Steen
MN|67|Badger;Greenbush;Roseau;Strathcona;Warroad
MN|68|Belle Plaine;Elko New Market;Jordan;Prior Lake;Savage;Shakopee
MN|69|Becker;Big Lake;Clear Lake;Elk River;Zimmerman
MN|70|Arlington;Gaylord;Gibbon;Green Isle;Henderson;New Auburn;Winthrop
MN|71|Aurora;Babbitt;Biwabik;Brookston;Buhl;Chisholm;Cook;Duluth;Ely;Eveleth;Floodwood;Gilbert;Hermantown;Hibbing;Hoyt Lakes;Iron Junction;Kinney;Leonidas;McKinley;Meadowlands;Mountain Iron;Orr;Proctor;Rice Lake;Soudan;Tower;Virginia;Winton
MN|72+85|Clearwater
MN|72|Albany;Avon;Belgrade;Cold Spring;Elrosa;Fairhaven;Freeport;Greenwald;Holdingford;Kimball;Lake Henry;Meire Grove;Melrose;New Munich;Paynesville;Richmond;Rockville;Roscoe;Sauk Centre;Spring Hill;St. Anthony;St. Augusta;St. John's University;St. Joseph;St. Martin;St. Rosa;St. Stephen;Waite Park
MN|73|Ellendale;Medford;Owatonna
MN|74|Alberta;Chokio;Donnelly;Hancock;Morris
MN|75|Appleton;Benson;Clontarf;Danvers;De Graff;Holloway;Kerkhoven;Murdock
MN|76+79|Staples
MN|76|Bertha;Browerville;Burtrum;Clarissa;Eagle Bend;Grey Eagle;Hewitt;Long Prairie;West Union
MN|77|Browns Valley;Dumont;Tintah;Wheaton
MN|78+84|Minneiska
MN|78|Elgin;Hammond;Kellogg;Mazeppa;Millville;Plainview;Wabasha;Zumbro Falls
MN|79|Aldrich;Menahga;Nimrod;Sebeka;Verndale
MN|80|Janesville;New Richland;Waldorf;Waseca
MN|81|Afton;Bayport;Birchwood Village;Cottage Grove;Dellwood;Forest Lake;Grant;Hugo;Lake Elmo;Lake St. Croix Beach;Lakeland;Lakeland Shores;Landfall;Mahtomedi;Marine on St. Croix;Newport;Oak Park Heights;Oakdale;Pine Springs;Scandia;St. Marys Point;St. Paul Park;Stillwater;Willernie;Woodbury
MN|82|Butterfield;Darfur;La Salle;Lewisville;Madelia;Odin;St. James
MN|83|Breckenridge;Campbell;Doran;Foxhome;Kent;Nashua;Wolverton
MN|84|Altura;Dakota;Dresbach;Elba;Goodview;Homer;Lewiston;Minnesota City;Pickwick;Rollingstone;St. Charles;Stockton;Utica;Winona
MN|85|Albertville;Annandale;Buffalo;Cokato;Delano;Howard Lake;Maple Lake;Monticello;Montrose;Otsego;Silver Creek;South Haven;St. Michael;Waverly
MN|86|Canby;Clarkfield;Echo;Hanley Falls;Hazel Run;Porter;St. Leo;Wood Lake
MO|0+92|Greentop
MO|0|Brashear;Connelsville;Gibbs;Kirksville;Millard;Novinger
MO|1|Amazonia;Bolckow;Cosby;Country Club;Fillmore;Rea;Rosendale;Savannah
MO|2|Blanchard;Fairfax;Phelps City;Rock Port;Tarkio;Watson;Westboro
MO|3+86|Vandalia
MO|3+9|Centralia
MO|3|Benton City;Farber;Laddonia;Martinsburg;Mexico;Rush Hill;Vandiver
MO|4+104|Shell Knob
MO|4+54|Monett;Pierce City
MO|4|Arrow Point;Butterfield;Cassville;Chain-O-Lakes;Eagle Rock;Emerald Beach;Exeter;Golden;Purdy;Seligman;Washburn;Wheaton
MO|5|Burgess;Golden City;Iantha;Irwin;Lamar;Lamar Heights;Liberal;Milford;Mindenmines
MO|6+18|Drexel
MO|6|Adrian;Amoret;Amsterdam;Butler;Foster;Hume;Merwin;Passaic;Rich Hill;Rockville
MO|7+79|Ionia
MO|7|Bent Tree Harbor;Cole Camp;Lincoln;Warsaw;White Branch
MO|8|Glen Allen;Marble Hill;Sedgewickville;Zalma
MO|9+87|Clark
MO|9|Ashland;Columbia;Hallsville;Harrisburg;Hartsburg;Huntsdale;McBaine;Pierpont;Rocheport;Sturgeon
MO|10+24|Gower
MO|10+82|Dearborn
MO|10|Agency;De Kalb;Easton;Faucett;Lewis and Clark Village;Rushville;St. Joseph
MO|11+90|Fairdealing
MO|11|Broseley;Fisk;Harviell;Neelyville;Poplar Bluff;Qulin
MO|12+24+31|Cameron
MO|12|Braymer;Breckenridge;Cowgill;Hamilton;Kidder;Kingston;Polo
MO|13+25|Jefferson City
MO|13|Auxvasse;Fulton;Holts Summit;Kingdom City;Mokane;New Bloomfield;Tebbetts
MO|14+52+84|Richland
MO|14+52|Stoutland
MO|14+65|Lake Ozark;Osage Beach
MO|14+70|Laurie;Sunrise Beach
MO|14|Camdenton;Climax Springs;Friedenswald;Linn Creek;Macks Creek;Montreal;Village of Four Seasons
MO|15+94|Cape Girardeau;Scott City
MO|15|Allenville;Burfordville;Delta;Dutchtown;Gordonville;Jackson;Millersville;New Wells;Oak Ridge;Old Appleton;Pocahontas;Shawneetown;Whitewater
MO|16|Bogard;Bosworth;Carrollton;De Witt;Hale;Norborne;Tina
MO|17|Ellsinore;Fremont;Grandin;Hunter;Van Buren
MO|18+23+47+82|Kansas City
MO|18+47|Greenwood;Lee's Summit;Pleasant Hill
MO|18|Archie;Baldwin Park;Belton;Cleveland;Creighton;East Lynne;Freeman;Garden City;Gunn City;Harrisonville;Lake Annette;Lake Winnebago;Loch Lloyd;Peculiar;Raymore;Riverview Estates;Strasburg;West Line
MO|19|El Dorado Springs;Jerico Springs;Stockton;Umber View Heights
MO|20+44|Glasgow
MO|20+57|Marceline
MO|20|Brunswick;Dalton;Keytesville;Mendon;Prairie Hill;Rothville;Salisbury;Sumner;Triplett
MO|21+106|Saddlebrooke
MO|21+38|Republic;Springfield
MO|21|Billings;Clever;Fremont Hills;Highlandville;Nixa;Ozark;Sparta;Spokane
MO|22|Alexandria;Kahoka;Luray;Medill;Revere;St. Francisville;Wayland;Wyaconda
MO|23+24|Holt
MO|23+47|Independence;Sugar Creek
MO|23+82|Smithville
MO|23+88|Excelsior Estates;Excelsior Springs;Lawson
MO|23|Avondale;Birmingham;Claycomo;Gladstone;Glenaire;Kearney;Liberty;Missouri City;Mosby;North Kansas City;Oaks;Oakview;Oakwood;Oakwood Park;Paradise;Pleasant Valley;Prathersville;Randolph
MO|24+31|Osborn
MO|24|Grayson;Lake Arrowhead;Lathrop;Plattsburg;Trimble;Turney
MO|25|Centertown;Eugene;Lohman;Russellville;St. Martins;St. Thomas;Taos;Wardsville
MO|26|Blackwater;Boonville;Bunceton;Otterville;Pilot Grove;Prairie Home;Windsor Place;Wooldridge
MO|27+35|Sullivan
MO|27|Bourbon;Cuba;Indian Lake;Leasburg;St. Cloud;Steelville;West Sullivan
MO|28|Arcola;Dadeville;Everton;Greenfield;Lockwood;South Greenfield
MO|29+52|Bennett Springs
MO|29|Buffalo;Louisburg;Urbana
MO|30+40|Gilman City
MO|30|Altamont;Coffey;Gallatin;Jameson;Jamesport;Lake Viking;Lock Springs;Pattonsburg;Winston
MO|31|Amity;Clarksdale;Maysville;Stewartsville;Union Star;Weatherby
MO|32+89|Bunker
MO|32|Salem
MO|33|Ava
MO|34|Arbyrd;Campbell;Cardwell;Clarkton;Frisbee;Holcomb;Hollywood;Hornersville;Kennett;Malden;Rives;Senath;White Oak
MO|35+100|Pacific
MO|35|Berger;Charmwood;Gerald;Gray Summit;Lake St. Clair;Leslie;Miramiguoa Park;New Haven;Oak Grove Village;Parkway;St. Clair;Stanton;Union;Villa Ridge;Washington
MO|36+75|Bland
MO|36|Gasconade;Hermann;Morrison;Owensville;Rosebud
MO|37|Albany;Darlington;Gentry;King City;McFall;Stanberry
MO|38+112|Rogersville;Strafford
MO|38|Ash Grove;Battlefield;Fair Grove;Walnut Grove;Willard
MO|39|Brimson;Edinburg;Galt;Laredo;Leisure Lake;Spickard;Tindall;Trenton
MO|40|Bethany;Blythedale;Cainsville;Eagleville;Mount Moriah;New Hampton;Ridgeway
MO|41+79|Windsor
MO|41|Blairstown;Brownington;Calhoun;Clinton;Deepwater;Hartwell;La Due;Montrose;Tightwad;Urich
MO|42|Cross Timbers;Hermitage;Preston;Weaubleau;Wheatland
MO|43|Big Lake;Bigelow;Corning;Craig;Forest City;Fortescue;Maitland;Mound City;Oregon
MO|44|Armstrong;Fayette;Franklin;New Franklin
MO|45|Brandsville;Mountain View;Pomona;South Fork;West Plains;Willow Springs
MO|46|Annapolis;Arcadia;Des Arc;Ironton;Pilot Knob;Viburnum
MO|47+53|Oak Grove
MO|47|Blue Springs;Blue Summit;Buckner;Grain Valley;Grandview;Lake Lotawana;Lake Tapawingo;Levasy;Lone Jack;Raytown;River Bend;Sibley;Tarsney Lakes;Unity Village
MO|48+72|Joplin
MO|48|Airport Drive;Alba;Asbury;Avilla;Brooklyn Heights;Carl Junction;Carterville;Carthage;Carytown;Duenweg;Duquesne;Fidelity;Jasper;La Russell;Neck City;Oronogo;Purcell;Reeds;Sarcoxie;Waco;Webb City
MO|49+100|Eureka
MO|49|Arnold;Barnhart;Briarwood Estates;Byrnes Mill;Cedar Hill;Cedar Hill Lakes;Crystal City;De Soto;Festus;Herculaneum;High Ridge;Hillsboro;Horine;Imperial;Kimmswick;LaBarque Creek;Lake Tekakwitha;Murphy;Olympian Village;Parkdale;Peaceful Village;Pevely;Raintree Plantation;Scotsdale;Summer Set
MO|50|Centerview;Chilhowee;Holden;Kingsville;Knob Noster;La Tour;Leeton;Warrensburg;Whiteman AFB
MO|51|Baring;Edina;Hurdland;Knox City;Newark;Novelty;Plevna
MO|52|Conway;Evergreen;Lebanon;Phillipsburg
MO|53+91|Blackburn;Emma
MO|53|Alma;Aullville;Bates City;Concordia;Corder;Dover;Higginsville;Lake Lafayette;Lexington;Mayview;Napoleon;Odessa;Waverly;Wellington
MO|54|Aurora;Chesapeake;Freistatt;Halltown;Hoberg;Marionville;Miller;Mount Vernon;Stotts City;Verona
MO|55|Canton;Ewing;La Belle;La Grange;Lewistown;Monticello;Williamstown
MO|56|Cave;Chain of Rocks;Elsberry;Foley;Fountain N' Lakes;Hawk Point;Moscow Mills;Old Monroe;Silex;Troy;Truxton;Whiteside;Winfield
MO|57+105|Browning
MO|57|Brookfield;Bucklin;Laclede;Linneus;Meadville;Purdin;St. Catharine
MO|58|Avalon;Chillicothe;Chula;Dawn;Ludlow;Mooresville;Utica;Wheeling
MO|59|Atlanta;Bevier;Callao;Elmer;Ethel;Excello;La Plata;Macon;New Cambria;South Gifford
MO|60|Cherokee Pass;Cobalt;Fredericktown;Junction City;Marquand;Mine La Motte
MO|61+75|Argyle;Belle
MO|61|Vienna
MO|62+68+86|Monroe City
MO|62+86|Hannibal
MO|62|Palmyra;Philadelphia
MO|63|Anderson;Ginger Blue;Goodman;Jane;Lanagan;Noel;Pineville;Rocky Comfort;Southwest City
MO|64|Mercer;Princeton;Ravanna;South Lineville
MO|65|Aurora Springs;Bagnell;Brumley;Eldon;Iberia;Lakeside;Olean;St. Elizabeth;Tuscumbia
MO|66+94|Miner
MO|66|Anniston;Bertrand;Charleston;East Prairie;Pinhook;Whiting;Wilson City;Wyatt
MO|67|California;Clarksburg;Fortuna;Jamestown;Latham;Lupus;Tipton
MO|68|Florida;Goss;Holliday;Madison;Middle Grove;Paris;Stoutsville
MO|69|Bellflower;Big Spring;Buell;Danville;High Hill;Jonesburg;McKittrick;Middletown;Montgomery City;New Florence;Rhineland;Wellsville
MO|70|Barnett;Gravois Mills;Stover;Syracuse;Versailles
MO|71+77|Portageville
MO|71+94|Sikeston
MO|71|Canalou;Catron;Gideon;Howardville;Lilbourn;Marston;Matthews;Morehouse;New Madrid;North Lilbourn;Parma;Risco;Tallapoosa
MO|72|Cliff Village;Dennis Acres;Diamond;Fairview;Granby;Grand Falls Plaza;Leawood;Loma Linda;Neosho;Newtonia;Redings Mill;Ritchey;Saginaw;Seneca;Shoal Creek Drive;Shoal Creek Estates;Stark City;Stella;Wentworth
MO|73|Arkoe;Barnard;Burlington Junction;Clearmont;Clyde;Conception;Conception Junction;Elmo;Graham;Guilford;Hopkins;Maryville;Parnell;Pickering;Quitman;Ravenwood;Skidmore
MO|74|Alton;Koshkonong;Thayer;Thomasville
MO|75|Chamois;Freeburg;Linn;Meta;Westphalia
MO|76|Bakersfield;Gainesville;Pontiac;Sundown;Theodosia;Wasola
MO|77|Bragg City;Caruthersville;Cooter;Deering;Denton;Hayti;Hayti Heights;Hayward;Holland;Homestown;Pascola;Steele;Wardell
MO|78|Altenburg;Biehle;Brewer;Frohna;Lithium;Longtown;Perryville;Shakertowne
MO|79|Green Ridge;Houstonia;Hughesville;La Monte;Sedalia;Smithton
MO|80|Doolittle;Edgar Springs;Newburg;Rolla;St. James
MO|81|Annada;Ashburn;Ashley;Bowling Green;Clarksville;Curryville;Eolia;Frankford;Louisiana;Paynesville;St. Clement;Tarrants
MO|82|Camden Point;Edgerton;Farley;Ferrelview;Houston Lake;Iatan;Lake Waukomis;New Market;Northmoor;Parkville;Platte City;Platte Woods;Ridgely;Riverside;Tracy;Weatherby Lake;Weston
MO|83|Aldrich;Bolivar;Fair Play;Flemington;Halfway;Humansville;Morrisville;Pleasant Hope
MO|84|Crocker;Dixon;Fort Leonard Wood;St. Robert;Waynesville
MO|85|Livonia;Lucerne;Powersville;Unionville;Worthington
MO|86|Center;New London;Perry;Rensselaer;Saverton
MO|87|Cairo;Clifton Hill;Higbee;Huntsville;Jacksonville;Moberly;Renick
MO|88|Camden;Crystal Lakes;Elmira;Fleming;Hardin;Henrietta;Homestead;Orrick;Rayville;Richmond;Vibbard;Wood Heights
MO|89|Centerville;Ellington
MO|90|Doniphan;Naylor;Oxly
MO|91|Arrow Rock;Gilliam;Grand Pass;Malta Bend;Marshall;Miami;Mount Leonard;Nelson;Slater;Sweet Springs
MO|92|Downing;Glenwood;Lancaster;Queen City
MO|93|Arbela;Granger;Memphis;Rutledge;South Gorin
MO|94|Benton;Blodgett;Chaffee;Commerce;Diehlstadt;Haywood City;Kelso;Lambert;Morley;New Hamburg;Oran;Perkins;Vanduser
MO|95+107|Summersville
MO|95|Birch Tree;Eminence;Montier;Winona
MO|96|Bethel;Clarence;Hunnewell;Leonard;Shelbina;Shelbyville
MO|97+109|Foristell
MO|97|Augusta;Cottleville;Dardenne Prairie;Defiance;Flint Hill;Josephville;Lake St. Louis;New Melle;O'Fallon;Portage Des Sioux;St. Charles;St. Paul;St. Peters;Weldon Spring;Weldon Spring Heights;Wentzville;West Alton
MO|98|Appleton City;Collins;Gerster;Lowry City;Osceola;Roscoe;Vista
MO|99+102|Goose Creek Lake
MO|99+110|Terre du Lac
MO|99|Bismarck;Bonne Terre;Desloge;Doe Run;Farmington;Frankclay;Iron Mountain Lake;Knob Lick;Lake Timberline;Leadington;Leadwood;Park Hills;Wortham
MO|100|Affton;Ballwin;Bel-Nor;Bel-Ridge;Bella Villa;Bellefontaine Neighbors;Bellerive Acres;Berkeley;Beverly Hills;Black Jack;Breckenridge Hills;Brentwood;Bridgeton;Calverton Park;Castle Point;Champ;Charlack;Chesterfield;Clarkson Valley;Clayton;Concord;Cool Valley;Country Club Hills;Country Life Acres;Crestwood;Creve Coeur;Crystal Lake Park;Dellwood;Des Peres;Edmundson;Ellisville;Fenton;Ferguson;Flordell Hills;Florissant;Frontenac;Glasgow Village;Glen Echo Park;Glendale;Grantwood Village;Green Park;Greendale;Hanley Hills;Hazelwood;Hillsdale;Huntleigh;Jennings;Kinloch;Kirkwood;Ladue;Lakeshire;Lemay;Manchester;Maplewood;Marlborough;Maryland Heights;Mehlville;Moline Acres;Normandy;Northwoods;Norwood Court;Oakland;Oakville;Old Jamestown;Olivette;Overland;Pagedale;Pasadena Hills;Pasadena Park;Pine Lawn;Richmond Heights;Riverview;Rock Hill;Sappington;Shrewsbury;Spanish Lake;St. Ann;St. George;St. John;Sunset Hills;Sycamore Hills;Town and Country;Twin Oaks;University City;Uplands Park;Valley Park;Velda City;Velda Village Hills;Vinita Park;Warson Woods;Webster Groves;Wellston;Westwood;Wilbur Park;Wildwood;Winchester;Woodson Terrace
MO|101|St. Louis
MO|102|Bloomsdale;Grayhawk;Ozora;St. Mary;Ste. Genevieve;Weingarten
MO|103|Advance;Baker;Bell City;Bernie;Bloomfield;Dexter;Dudley;Essex;Grayridge;Penermon;Puxico
MO|104+106|Branson
MO|104|Blue Eye;Branson West;Coney Island;Crane;Galena;Hurley;Indian Point;Kimberling City;McCord Bend;Reeds Spring
MO|105|Green City;Greencastle;Harris;Humphreys;Milan;Newtown;Osgood;Pollock;Winigan
MO|106|Bull Creek;Forsyth;Hollister;Kirbyville;Kissee Mills;Merriam Woods;Rockaway Beach;Taneyville
MO|107+114|Mountain Grove
MO|107|Cabool;Houston;Licking;Plato;Raymondville
MO|108|Bronaugh;Deerfield;Harwood;Metz;Milo;Moundville;Nevada;Richards;Schell City;Sheldon;Stotesbury;Walker
MO|109|Innsbrook;Marthasville;Pendleton;Three Creeks;Truesdale;Warrenton;Wright City
MO|110|Caledonia;Irondale;Mineral Point;Potosi
MO|111|Greenville;Mill Spring;Piedmont;Williamsville
MO|112|Diggins;Fordland;Marshfield;Niangua;Seymour
MO|113|Allendale;Denver;Grant City;Irena;Sheridan;Worth
MO|114|Grovespring;Hartville;Mansfield;Norwood
MS|0|Cloverdale;Morgantown;Natchez
MS|1|Biggersville;Corinth;Farmington;Glen;Jacinto;Kossuth;Rienzi
MS|2+78|Centreville;Crosby
MS|2|Gloster;Liberty
MS|3|Ethel;Kosciusko;McCool;Sallis
MS|4|Ashland;Hickory Flat;Lamar;Snow Lake Shores
MS|5+66|Shaw
MS|5|Alligator;Benoit;Beulah;Bolivar;Boyle;Cleveland;Duncan;Gunnison;Merigold;Mound Bayou;Pace;Renova;Rosedale;Scott;Shelby;Skene;Symonds;Winstonville
MS|6|Big Creek;Bruce;Calhoun City;Derma;Pittsboro;Slate Springs;Vardaman
MS|7|Carrollton;North Carrollton;Vaiden
MS|8|Houston;New Houlka;Okolona;Van Vleet;Woodland
MS|9+77|Mathiston
MS|9|Ackerman;French Camp;Weir
MS|10|Alcorn State University;Hermanville;Pattison;Port Gibson
MS|11|De Soto;Enterprise;Pachuta;Quitman;Shubuta;Stonewall
MS|12|Pheba;West Point
MS|13|Bobo;Clarksdale;Coahoma;Dublin;Farrell;Friars Point;Jonestown;Lula;Lyon;Rena Lara
MS|14+42|Wesson
MS|14|Beauregard;Crystal Springs;Georgetown;Hazlehurst
MS|15|Collins;Mount Olive;Seminary
MS|16|Bridgetown;Eudora;Hernando;Horn Lake;Lakeview;Lynchburg;Olive Branch;Pleasant Hill;Southaven;Walls
MS|17+33|Eastabuchie
MS|17+36|Hattiesburg
MS|17|Glendale;Petal;Rawls Springs
MS|18|Bude;Meadville;Roxie
MS|19|Agricola;Benndale;Lucedale
MS|20+76|State Line
MS|20|Leaf;Leakesville;McLain
MS|21|Elliott;Grenada;Holcomb
MS|22|Bay St. Louis;Diamondhead;Kiln;Pearlington;Waveland
MS|23|Biloxi;D'Iberville;DeLisle;Gulfport;Henderson Point;Long Beach;Lyman;Pass Christian;Saucier
MS|24+44+60|Jackson
MS|24|Bolton;Byram;Clinton;Edwards;Learned;Raymond;Terry;Utica
MS|25|Cruger;Durant;Goodman;Lexington;Pickens;Tchula;West
MS|26|Belzoni;Isola;Louise;Silver City
MS|27|Grace;Mayersville;Valley Park
MS|28|Fulton;Kirkville;Mantachie;Tremont
MS|29|Big Point;Escatawpa;Gautier;Gulf Hills;Gulf Park Estates;Helena;Hurley;Latimer;Moss Point;Ocean Springs;Pascagoula;St. Martin;Vancleave;Wade
MS|30|Bay Springs;Heidelberg;Louin;Montrose
MS|31|Fayette
MS|32|Bassfield;Prentiss
MS|33|Ellisville;Laurel;Moselle;Ovett;Sandersville;Sharon;Soso
MS|34+49|Bogue Chitto
MS|34|De Kalb;Porterville;Scooba
MS|35|Abbeville;Oxford;Paris;Taylor;Tula;University
MS|36+54|Lumberton
MS|36|Arnold Line;Baxterville;Oak Grove;Purvis;Sumrall;West Hattiesburg
MS|37|Collinsville;Lauderdale;Marion;Meridian;Meridian Station;Nellieburg;Toomsuba
MS|38|Monticello;New Hebron;Silver Creek
MS|39+61|Sebastopol
MS|39|Carthage;Lena;Redwater;Standing Pine;Walnut Grove
MS|40+47|Nettleton
MS|40+57+72|Sherman
MS|40+58|Baldwyn
MS|40|Guntown;Mooreville;Plantersville;Saltillo;Shannon;Tupelo;Verona
MS|41|Greenwood;Itta Bena;Mississippi Valley State University;Morgan City;Schlater;Sidon
MS|42|Bogue Chitto;Brookhaven
MS|43|Artesia;Caledonia;Columbus;Columbus AFB;Crawford;New Hope
MS|44|Canton;Flora;Gluckstadt;Kearney Park;Madison;Ridgeland
MS|45|Columbia;Foxworth;Kokomo
MS|46|Bethlehem;Byhalia;Holly Springs;Mount Pleasant;Potts Camp;Red Banks;Victoria;Waterford
MS|47|Aberdeen;Amory;Gattman;Hamilton;Hatley;New Hamilton;Smithville
MS|48|Duck Hill;Kilmichael;Stewart;Winona
MS|49+50|Union
MS|49|Pearl River;Philadelphia;Tucker
MS|50+61|Lake
MS|50|Chunky;Conehatta;Decatur;Hickory;Newton
MS|51|Brooksville;Macon;Shuqualak
MS|52+77|Maben
MS|52|Longview;Mississippi State;Starkville;Sturgis
MS|53+59|Crenshaw;Crowder
MS|53|Batesville;Como;Courtland;Pope;Sardis
MS|54|Hide-A-Way Lake;Nicholson;Picayune;Poplarville
MS|55|Beaumont;New Augusta;Richton;Runnelstown
MS|56|Fernwood;Magnolia;McComb;Osyka;Summit
MS|57|Algoma;Ecru;Pontotoc;Randolph;Thaxton;Toccopola
MS|58|Booneville;Jumpertown;Marietta;New Site;Wheeler
MS|59|Darling;Falcon;Lambert;Marks;Sledge
MS|60|Brandon;Cleary;Florence;Flowood;Pearl;Pelahatchie;Puckett;Richland;Robinhood
MS|61|Forest;Harperville;Hillsboro;Morton
MS|62|Anguilla;Cary;Delta City;Nitta Yuma;Panther Burn;Rolling Fork
MS|63|Braxton;D'Lo;Magee;Mendenhall
MS|64|Mize;Polkville;Raleigh;Sylvarena;Taylorsville
MS|65|Bond;Wiggins
MS|66|Doddsville;Drew;Indianola;Inverness;Moorhead;Ruleville;Sunflower
MS|67|Charleston;Glendora;Sumner;Tutwiler;Webb
MS|68|Arkabutla;Coldwater;Independence;Senatobia;Strayhorn
MS|69|Blue Mountain;Chalybeate;Dumas;Falkner;Ripley;Walnut
MS|70|Belmont;Burnsville;Dennis;Golden;Iuka;Paden;Tishomingo
MS|71|Austin;Dundee;North Tunica;Tunica;Tunica Resorts;White Oak
MS|72|Blue Springs;Myrtle;New Albany
MS|73|Tylertown
MS|74|Beechwood;Bovina;Eagle Bend;Redwood;Vicksburg
MS|75|Arcola;Elizabeth;Glen Allan;Greenville;Hollandale;Leland;Metcalfe;Stoneville;Winterville
MS|76|Buckatunna;Clara;Waynesboro
MS|77|Eupora;Mantee;Walthall
MS|78|Woodville
MS|79|Louisville;Noxapater
MS|80|Coffeeville;Oakland;Tillatoba;Water Valley
MS|81|Benton;Bentonia;Eden;Satartia;Yazoo City
MT|0|Argenta;Dell;Dewey;Dillon;Glen;Grant;Jackson;Lakeview;Lima;Maverick Mountain;Wisdom;Wise River
MT|1|Busby;Crow Agency;Fort Smith;Forty Mile Colony;Hardin;Lodge Grass;Muddy;Pryor;St. Xavier;Wyola
MT|2|Chinook;Fort Belknap Agency;Harlem;Hartland Colony;Hays;Hogeland;Lodge Pole;North Harlem Colony;Turner;Turner Colony;Zurich
MT|3|Radersburg;Spokane Creek;The Silos;Toston;Townsend;Wheatland;Winston
MT|4|Bearcreek;Belfry;Boyd;Bridger;Edgar;Fox;Fromberg;Joliet;Luther;Montaqua;Red Lodge;Roberts;Rockvale;Roscoe;Silesia
MT|5|Alzada;Ekalaka
MT|6|Belt;Big Stone Colony;Black Eagle;Cascade;Cascade Colony;Centerville;Fair Haven Colony;Fort Shaw;Gibson Flats;Great Falls;Hardy;Malmstrom AFB;Monarch;Neihart;Pleasant Valley Colony;Riceville;Sand Coulee;Simms;Stockett;Sun Prairie;Sun River;Tracy;Ulm;Vaughn
MT|7+20|Parker School;Rocky Boy West
MT|7|Big Sandy;Boneau;Carter;Floweree;Fort Benton;Geraldine;Highwood;Loma;Square Butte;Sunnybrook Colony;Twin Hills Colony
MT|8|Ismay;Miles City
MT|9|Flaxville;Peerless;Scobey;Whitetail
MT|10|Bloomfield;Glendive;Lindsay;Richey;West Glendive
MT|11|Anaconda
MT|12|Baker;Plevna
MT|13|Ayers Ranch Colony;Brooks;Coffee Creek;Danvers;Deerfield Colony;Denton;Fords Creek Colony;Grass Range;Hilger;King Ranch Colony;Lewistown;Lewistown Heights;Moore;Roy;Spring Creek Colony;Warm Spring Creek;Winifred
MT|14+23+44|Niarada
MT|14|Batavia;Bigfork;Columbia Falls;Coram;Essex;Evergreen;Forest Hill Village;Helena Flats;Hungry Horse;Kalispell;Kila;Lakeside;Little Bitterroot Lake;Marion;Martin City;Olney;Pinnacle;Polebridge;Rhodes;Snowslip;Somers;West Glacier;Whitefish
MT|15+27|Big Sky
MT|15|Amsterdam;Belgrade;Bozeman;Churchill;Four Corners;Gallatin Gateway;Gallatin River Ranch;Hebgen Lake Estates;King Arthur Park;Logan;Manhattan;Ponderosa Pines;Sedan;Springhill;Three Forks;West Yellowstone;Willow Creek
MT|16|Jordan
MT|17|Babb;Big Sky Colony;Blackfoot;Browning;Cut Bank;East Glacier Park Village;Glacier Colony;Glendale Colony;Hidden Lake Colony;Horizon Colony;Little Browning;North Browning;Santa Rita;Seville Colony;South Browning;St. Mary;Starr School;Zenith Colony
MT|18|Golden Valley Colony;Lavina;Ryegate
MT|19|Drummond;Hall;Maxville;Philipsburg
MT|20|Azure;Beaver Creek;Box Elder;East End Colony;Gildford;Gildford Colony;Havre;Havre North;Herron;Hilldale Colony;Hingham;Inverness;Kremlin;Laredo;Rocky Boy's Agency;Rudyard;Saddle Butte;Sangrey;St. Pierre;West Havre
MT|21|Basin;Boulder;Cardwell;Clancy;Elkhorn;Jefferson City;Montana City;Rader Creek;South Hills;Whitehall
MT|22|Geyser;Hobson;Moccasin;Raynesford;Sapphire Ridge;Stanford;Surprise Creek Colony;Utica;Windham
MT|23|Arlee;Bear Dance;Big Arm;Charlo;Dayton;Elmo;Finley Point;Jette;Kerr;Kicking Horse;Kings Point;Lake Mary Ronan;Lindisfarne;Pablo;Polson;Ravalli;Rocky Point;Rollins;Ronan;St. Ignatius;Swan Lake;Turtle Lake;Woods Bay
MT|24|Augusta;Canyon Creek;Craig;East Helena;Gilman;Helena;Helena Valley Northeast;Helena Valley Northwest;Helena Valley Southeast;Helena Valley West Central;Helena West Side;Lincoln;Marysville;Milford Colony;Rimini;Unionville;Wolf Creek;York
MT|25|Chester;Eagle Creek Colony;Joplin;Riverview Colony;Sage Creek Colony;Whitlash
MT|26|Bull Lake;Eureka;Fortine;Happys Inn;Indian Springs;Libby;Pioneer Junction;Rexford;Stryker;Sylvanite;Trego;Troy;West Kootenai;White Haven;Yaak
MT|27|Alder;Brandon;Ennis;Harrison;Jeffers;Mammoth;McAllister;Norris;Pony;Sheridan;Silver Star;Twin Bridges;Virginia City
MT|28|Brockway;Circle;Prairie Elk Colony;Vida
MT|29|Martinsdale;Springdale Colony;White Sulphur Springs
MT|30|Alberton;Cyr;De Borgia;Haugan;Riverbend;Saltese;St. Regis;Superior
MT|31|Bonner-West Riverside;Carlton;Clinton;Condon;East Missoula;Evaro;Frenchtown;Huson;Lolo;Missoula;Orchard Homes;Piltzville;Potomac;Seeley Lake;Turah;Twin Creeks;Wye
MT|32|Camp Three;Flat Willow Colony;Kilby Butte Colony;Klein;Melstone;Musselshell;Roundup
MT|33|Clyde Park;Cooke City;Corwin Springs;Emigrant;Gardiner;Jardine;Livingston;Pine Creek;Pray;Silver Gate;South Glastonbury;Springdale;Wilsall;Wineglass
MT|34|Winnett
MT|35|Dodson;East Malta Colony;Landusky;Loring Colony;Malta;Saco;Sleeping Buffalo;Whitewater;Zortman
MT|36|Birch Creek Colony;Brady;Conrad;Dupuyer;Heart Butte;Kingsbury Colony;Midway Colony;New Miami Colony;Pondera Colony;Valier
MT|37|Biddle;Broadus
MT|38|Avon;Deer Lodge;Elliston;Garrison;Goldcreek;Helmville;Ovando;Racetrack
MT|39|Fallon;Terry
MT|40|Charlos Heights;Conner;Corvallis;Darby;Florence;Hamilton;Pinesdale;Stevensville;Sula;Victor
MT|41|Crane;Fairview;Fox Lake;Savage;Sidney
MT|42|Bainville;Brockton;Culbertson;Froid;Poplar;Wolf Point
MT|43|Ashland;Birney;Colstrip;Forsyth;Lame Deer;Rosebud
MT|44|Belknap;Camas;Dixon;Heron;Hot Springs;Lonepine;Noxon;Old Agency;Paradise;Plains;Thompson Falls;Trout Creek;Weeksville
MT|45|Antelope;Homestead;Medicine Lake;Outlook;Plentywood;Redstone;Reserve;Westby
MT|46|Butte-Silver Bow;Walkerville
MT|47|Absarokee;Columbus;Fishtail;Nye;Park City;Rapelje;Reed Point
MT|48|Big Timber;Greycliff
MT|49|Bynum;Choteau;Dutton;Fairfield;Miller Colony;New Rockport Colony;Pendroy;Power;Rockport Colony
MT|50|Camrose Colony;Hillside Colony;Kevin;Rimrock Colony;Shelby;Sunburst;Sweet Grass
MT|51|Hysham
MT|52|Fort Peck;Frazer;Glasgow;Hinsdale;Nashua;Opheim;St. Marie
MT|53|Duncan Ranch Colony;Harlowton;Judith Gap;Martinsdale Colony;Shawmut;Springwater Colony;Twodot
MT|54|Wibaux
MT|55|Acton;Ballantine;Billings;Broadview;Custer;Huntley;Laurel;Lockwood;Mountain View Colony;Nibbe;Pompeys Pillar;Shepherd;Worden
NC|0+40|Burlington;Gibsonville
NC|0+67|Mebane
NC|0|Alamance;Altamahaw;Elon;Glen Raven;Graham;Green Level;Haw River;Ossipee;Saxapahaw;Swepsonville;Woodlawn
NC|1+48|Stony Point
NC|1|Bethlehem;Hiddenite;Taylorsville
NC|2|Sparta
NC|3|Ansonville;Lilesville;McFarlan;Morven;Peachland;Polkton;Wadesboro
NC|4|Jefferson;Lansing;West Jefferson
NC|5+94|Beech Mountain;Seven Devils
NC|5|Banner Elk;Crossnore;Elk Park;Grandfather Village;Linville;Newland;Sugar Mountain
NC|6|Aurora;Bath;Bayview;Belhaven;Chocowinity;Cypress Landing;Pantego;Pinetown;River Road;Washington;Washington Park
NC|7|Askewville;Aulander;Colerain;Kelford;Lewiston Woodville;Powellsville;Roxobel;Windsor
NC|8|Bladenboro;Butters;Clarkton;Dublin;East Arcadia;Elizabethtown;Kelly;Tar Heel;White Lake;White Oak
NC|9|Bald Head Island;Belville;Boiling Spring Lakes;Bolivia;Calabash;Carolina Shores;Caswell Beach;Holden Beach;Leland;Navassa;Northwest;Oak Island;Ocean Isle Beach;Sandy Creek;Shallotte;Southport;St. James;Sunset Beach;Varnamtown
NC|10|Asheville;Avery Creek;Barnardsville;Bent Creek;Biltmore Forest;Black Mountain;Emma;Montreat;Royal Pines;Swannanoa;Weaverville;Woodfin
NC|11+13+17|Hickory
NC|11+13|Rhodhiss;Rutherford College
NC|11+17|Long View
NC|11|Connelly Springs;Drexel;Glen Alpine;Hildebran;Icard;Morganton;Salem;Valdese
NC|12+59|Midland
NC|12+79|Kannapolis
NC|12+83|Locust
NC|12|Concord;Harrisburg;Mount Pleasant
NC|13+94|Blowing Rock
NC|13|Cajah's Mountain;Cedar Rock;Gamewell;Granite Falls;Hudson;Lenoir;Northlakes;Sawmills
NC|14+69|Elizabeth City
NC|14|Camden;South Mills
NC|15|Atlantic;Atlantic Beach;Beaufort;Bogue;Brandywine Bay;Broad Creek;Cape Carteret;Cedar Point;Davis;Emerald Isle;Gloucester;Harkers Island;Indian Beach;Marshallberg;Morehead City;Newport;Peletier;Pine Knoll Shores
NC|16|Milton;Yanceyville
NC|17+54|Maiden
NC|17|Brookford;Catawba;Claremont;Conover;Lake Norman of Catawba;Mountain View;Newton;St. Stephens
NC|18+91|Cary
NC|18|Bennett;Briar Chapel;Carolina Meadows;Fearrington Village;Goldston;Governors Club;Governors Village;Gulf;Moncure;Pittsboro;Siler City
NC|19|Andrews;Marble;Murphy
NC|20|Arrowhead Beach;Cape Colony;Chowan Beach;Edenton
NC|21|Hayesville
NC|22+35|Kings Mountain
NC|22|Belwood;Boiling Springs;Casar;Earl;Fallston;Grover;Kingstown;Lattimore;Lawndale;Light Oak;Mooresboro;Patterson Springs;Polkville;Shelby;Waco
NC|23|Boardman;Bolton;Brunswick;Cerro Gordo;Chadbourn;Delco;Evergreen;Fair Bluff;Hallsboro;Lake Waccamaw;Riegelwood;Sandyfield;Tabor City;Whiteville
NC|24|Brices Creek;Bridgeton;Cherry Branch;Cove City;Dover;Fairfield Harbour;Havelock;James City;Neuse Forest;New Bern;River Bend;Trent Woods;Vanceboro
NC|25+81|Falcon
NC|25|Eastover;Fayetteville;Godwin;Hope Mills;Linden;Spring Lake;Stedman;Vander;Wade
NC|26|Coinjock;Grandy;Moyock
NC|27|Avon;Buxton;Duck;Frisco;Hatteras;Kill Devil Hills;Kitty Hawk;Manns Harbor;Manteo;Nags Head;Rodanthe;Salvo;Southern Shores;Wanchese;Waves
NC|28+33+40+75|High Point
NC|28+75|Thomasville
NC|28|Denton;Lexington;Midway;Southmont;Tyro;Wallburg;Welcome;Yadkin College
NC|29|Advance;Bermuda Run;Cooleemee;Farmington;Mocksville
NC|30+70|Wallace
NC|30+81|Faison;Harrells
NC|30+95|Mount Olive
NC|30|Beulaville;Bowdens;Calypso;Chinquapin;Greenevers;Kenansville;Magnolia;Potters Hill;Rose Hill;Teachey;Warsaw
NC|31+67+91|Durham
NC|31+67|Chapel Hill
NC|31+72|Rougemont
NC|31+91|Morrisville;Raleigh
NC|31|Gorman
NC|32+63+97|Sharpsburg
NC|32+63|Rocky Mount;Whitakers
NC|32|Conetoe;Leggett;Macclesfield;Pinetops;Princeville;Speed;Tarboro
NC|33+40|Kernersville
NC|33+84|Germanton;King;Tobaccoville
NC|33|Bethania;Clemmons;Lewisville;Rural Hall;Walkertown;Winston-Salem
NC|34+91|Wake Forest
NC|34|Bunn;Centerville;Franklinton;Lake Royale;Louisburg;Youngsville
NC|35|Alexis;Belmont;Bessemer City;Cherryville;Cramerton;Dallas;Dellview;Gastonia;High Shoals;Lowell;McAdenville;Mount Holly;Ranlo;Spencer Mountain;Springdale;Stanley
NC|36|Gatesville;Sunbury
NC|37|Fontana Dam;Lake Santeetlah;Robbinsville
NC|38|Butner;Creedmoor;Oxford;Stem;Stovall
NC|39|Hookerton;Maury;Snow Hill;Walstonburg
NC|40+75|Archdale
NC|40|Forest Oaks;Greensboro;Jamestown;McLeansville;Oak Ridge;Pleasant Garden;Sedalia;Stokesdale;Summerfield;Whitsett
NC|41|Enfield;Halifax;Hobgood;Hollister;Littleton;Roanoke Rapids;Scotland Neck;South Rosemary;South Weldon;Weldon
NC|42+50|Benson
NC|42+52|Broadway
NC|42+91|Angier;Fuquay-Varina
NC|42|Anderson Creek;Buies Creek;Bunnlevel;Coats;Dunn;Erwin;Lillington;Mamers;Spout Springs
NC|43|Canton;Clyde;Lake Junaluska;Maggie Valley;Waynesville;West Canton
NC|44+74|Saluda
NC|44|Balfour;Barker Heights;Dana;East Flat Rock;Edneyville;Etowah;Flat Rock;Fletcher;Fruitland;Gerton;Hendersonville;Hoopers Creek;Horse Shoe;Laurel Park;Mills River;Mountain Home;Valley Hill
NC|45|Ahoskie;Cofield;Como;Harrellsville;Murfreesboro;Winton
NC|46+77|Red Springs
NC|46|Ashley Heights;Bowmore;Dundarrach;Five Points;Raeford;Rockfish;Silver City
NC|47|Engelhard;Fairfield;Ocracoke;Swan Quarter
NC|48+59|Davidson
NC|48|Harmony;Lake Norman of Iredell;Love Valley;Mooresville;Statesville;Troutman
NC|49+55|Highlands
NC|49+86|Cherokee
NC|49|Cashiers;Cullowhee;Dillsboro;Forest Hills;Glenville;Sylva;Webster;Whittier
NC|50+91|Clayton;Zebulon
NC|50+97|Kenly
NC|50|Archer Lodge;Four Oaks;Micro;Pine Level;Princeton;Selma;Smithfield;Wilson's Mills
NC|51|Maysville;Pollocksville;Trenton
NC|52|Sanford
NC|53+73|Grifton
NC|53|Deep Run;Graingers;Jackson Heights;Kinston;La Grange;Pink Hill
NC|54|Crouse;Denver;Iron Station;Lincolnton;Lowesville;Westport
NC|55|Franklin
NC|56|Hot Springs;Mars Hill;Marshall
NC|57|Bear Grass;Everetts;Hamilton;Hassell;Jamesville;Oak City;Parmele;Robersonville;Williamston
NC|58|Glenwood;Marion;Nebo;Old Fort;West Marion
NC|59+89|Mint Hill;Stallings;Weddington
NC|59|Charlotte;Cornelius;Huntersville;Matthews;Pineville
NC|60|Bakersville;Spruce Pine
NC|61+62|Candor
NC|61|Biscoe;Mount Gilead;Star;Troy
NC|62|Aberdeen;Cameron;Carthage;Foxfire;Jackson Springs;Pinebluff;Pinehurst;Robbins;Seven Lakes;Southern Pines;Taylortown;Vass;Whispering Pines
NC|63+97|Elm City
NC|63|Bailey;Castalia;Dortches;Middlesex;Momeyer;Nashville;Red Oak;Spring Hope
NC|64|Bayshore;Blue Clay Farms;Carolina Beach;Castle Hayne;Hightsville;Kings Grant;Kure Beach;Murraysville;Myrtle Grove;Northchase;Ogden;Porters Neck;Sea Breeze;Silver Lake;Skippers Corner;Wilmington;Wrightsboro;Wrightsville Beach
NC|65|Conway;Garysburg;Gaston;Jackson;Lasker;Milwaukee;Rich Square;Seaboard;Severn;Woodland
NC|66+70|Surf City
NC|66|Half Moon;Holly Ridge;Jacksonville;North Topsail Beach;Piney Green;Pumpkin Center;Richlands;Sneads Ferry;Swansboro
NC|67|Carrboro;Efland;Hillsborough
NC|68|Alliance;Arapahoe;Bayboro;Grantsboro;Hobucken;Mesic;Minnesott Beach;Oriental;Stonewall;Vandemere
NC|70|Atkinson;Burgaw;Hampstead;Long Creek;Rocky Point;St. Helena;Topsail Beach;Watha
NC|71|Hertford;Winfall
NC|72|Roxboro
NC|73|Ayden;Bell Arthur;Belvoir;Bethel;Falkland;Farmville;Fountain;Greenville;Grimesland;Simpson;Stokes;Winterville
NC|74|Columbus;Tryon
NC|75|Asheboro;Franklinville;Liberty;Ramseur;Randleman;Seagrove;Staley;Trinity
NC|76|Cordova;Dobbins Heights;East Rockingham;Ellerbe;Hamlet;Hoffman;Norman;Roberdel;Rockingham
NC|77+82|Maxton
NC|77|Barker Ten Mile;Elrod;Fairmont;Lumber Bridge;Lumberton;Marietta;McDonald;Orrum;Parkton;Pembroke;Proctorville;Prospect;Raemon;Raynham;Rennert;Rex;Rowland;Shannon;St. Pauls;Wakulla
NC|78|Eden;Madison;Mayodan;Reidsville;Ruffin;Stoneville;Wentworth
NC|79|China Grove;Cleveland;East Spencer;Enochville;Faith;Gold Hill;Granite Quarry;Landis;Rockwell;Salisbury;Spencer
NC|80|Bostic;Caroleen;Chimney Rock Village;Cliffside;Ellenboro;Forest City;Henrietta;Lake Lure;Ruth;Rutherfordton;Spindale
NC|81|Autryville;Bonnetsville;Clinton;Delway;Garland;Ingold;Ivanhoe;Keener;Newton Grove;Plain View;Roseboro;Salemburg;Spivey's Corner;Turkey;Vann Crossroads
NC|82|Deercroft;East Laurinburg;Gibson;Laurel Hill;Laurinburg;Old Hundred;Scotch Meadows;Wagram
NC|83|Albemarle;Aquadale;Badin;Millingport;Misenheimer;New London;Norwood;Oakboro;Red Cross;Richfield;Stanfield
NC|84|Danbury;Pinnacle;Walnut Cove
NC|85+96|Elkin
NC|85|Dobson;Lowgap;Mount Airy;Pilot Mountain;Toast;White Plains
NC|86|Bryson City
NC|87|Brevard;Rosman
NC|88|Columbia
NC|89|Fairview;Hemby Bridge;Indian Trail;JAARS;Lake Park;Marshville;Marvin;Mineral Springs;Monroe;Unionville;Waxhaw;Wesley Chapel;Wingate
NC|90|Henderson;Kittrell;Middleburg;South Henderson
NC|91|Apex;Garner;Holly Springs;Knightdale;Rolesville;Wendell
NC|92|Macon;Norlina;Warrenton
NC|93|Creswell;Plymouth;Roper
NC|94|Boone;Cove Creek;Foscoe;Valle Crucis
NC|95|Brogden;Dudley;Elroy;Eureka;Fremont;Goldsboro;Mar-Mac;New Hope;Pikeville;Seven Springs;Walnut Creek
NC|96|Cricket;Fairplains;Hays;Millers Creek;Moravian Falls;Mulberry;North Wilkesboro;Pleasant Hill;Ronda;Wilkesboro
NC|97|Black Creek;Lucama;Saratoga;Sims;Stantonsburg;Wilson
NC|98|Boonville;East Bend;Jonesville;Smithtown;Yadkinville
NC|99|Burnsville
ND|0|Bucyrus;Haynes;Hettinger;Reeder
ND|1+8|Tower City
ND|1|Dazey;Fingal;Kathryn;Leal;Litchville;Nome;Oriska;Pillsbury;Rogers;Sanborn;Sibley;Valley City;Wimbledon
ND|2|Brinsmade;Esmond;Fort Totten;Knox;Leeds;Maddock;Minnewaukan;Oberon;Warwick;York
ND|3|Medora
ND|4|Antler;Bottineau;Gardena;Kramer;Landa;Lansford;Maxbass;Newburg;Overly;Souris;Westhope;Willow City
ND|5|Bowman;Gascoyne;Rhame;Scranton
ND|6|Bowbells;Columbus;Flaxton;Larson;Lignite;Portal;Powers Lake
ND|7+27|Wilton
ND|7|Apple Valley;Bismarck;Driscoll;Lincoln;Menoken;Regan;Wing
ND|8+36|Enderlin
ND|8+48|Grandin
ND|8|Alice;Amenia;Argusville;Arthur;Ayr;Briarwood;Brooktree Park;Buffalo;Casselton;Davenport;Embden;Erie;Fargo;Frontier;Gardner;Harwood;Horace;Hunter;Kindred;Leonard;Mapleton;North River;Oxbow;Page;Prairie Rose;Reile's Acres;West Fargo;Wheatland
ND|9+47|Sarles
ND|9|Alsen;Calio;Calvin;Hannah;Langdon;Loma;Milton;Munich;Nekoma;Osnabrock;Wales
ND|10|Ellendale;Forbes;Fullerton;Ludden;Monango;Oakes
ND|11|Ambrose;Crosby;Fortuna;Noonan
ND|12|Dodge;Dunn Center;Halliday;Killdeer;Manning
ND|13|New Rockford;Sheyenne
ND|14|Braddock;Hague;Hazelton;Linton;Strasburg
ND|15|Carrington;Glenfield;Grace City;McHenry
ND|16|Beach;Golva;Sentinel Butte
ND|17+48|Reynolds
ND|17|Emerado;Gilby;Grand Forks;Grand Forks AFB;Inkster;Larimore;Manvel;Niagara;Northwood;Thompson
ND|18|Carson;Elgin;Heil;Leith;New Leipzig;Raleigh
ND|19|Binford;Cooperstown;Hannaford;Jessie;Sutton
ND|20|Mott;New England;Regent
ND|21|Dawson;Pettibone;Robinson;Steele;Tappen;Tuttle
ND|22|Berlin;Dickey;Edgeley;Jud;Kulm;LaMoure;Marion;Verona
ND|23+25|Lehr
ND|23|Fredonia;Gackle;Napoleon
ND|24|Anamoose;Balfour;Bantry;Bergen;Deering;Drake;Granville;Karlsruhe;Kief;Towner;Upham;Velva;Voltaire
ND|25|Ashley;Venturia;Wishek;Zeeland
ND|26|Alexander;Arnegard;East Fairview;Four Bears Village;Mandaree;Watford City
ND|27|Benedict;Butte;Coleharbor;Garrison;Max;Mercer;Riverdale;Ruso;Turtle Lake;Underwood;Washburn;White Shield
ND|28|Beulah;Golden Valley;Hazen;Pick City;Stanton;Zap
ND|29|Almont;Flasher;Glen Ullin;Harmon;Hebron;Mandan;New Salem
ND|30|New Town;Palermo;Parshall;Plaza;Ross;Stanley;White Earth
ND|31|Aneta;Dahlen;Lakota;McVille;Michigan City;Pekin;Petersburg;Tolna
ND|32|Center
ND|33|Bathgate;Canton City;Cavalier;Crystal;Drayton;Hamilton;Hensel;Mountain;Neche;Pembina;St. Thomas;Walhalla
ND|34|Balta;Barton;Orrin;Rugby;Selz;Wolford
ND|35|Brocket;Churchs Ferry;Crary;Devils Lake;Edmore;Hampden;Lawton;Starkweather
ND|36|Elliott;Englevale;Fort Ransom;Lisbon;McLeod;Sheldon
ND|37|Glenburn;Grano;Loraine;Mohall;Sherwood;Tolley
ND|38|Abercrombie;Barney;Christine;Colfax;Dwight;Fairmount;Great Bend;Hankinson;Lidgerwood;Mantador;Mooreton;Wahpeton;Walcott;Wyndmere
ND|39|Belcourt;Dunseith;East Dunseith;Green Acres;Mylo;Rolette;Rolla;Shell Valley;St. John
ND|40|Cayuga;Cogswell;De Lamere;Forman;Gwinner;Havana;Milnor;Rutland
ND|41|Denhoff;Goodrich;Martin;McClusky
ND|42|Cannon Ball;Fort Yates;Porcupine;Selfridge;Solen
ND|43|Amidon;Marmarth
ND|44|Belfield;Dickinson;Gladstone;Richardton;South Heart;Taylor
ND|45|Finley;Hope;Luverne;Sharon
ND|46|Buchanan;Cleveland;Courtenay;Jamestown;Kensal;Medina;Montpelier;Pingree;Spiritwood;Spiritwood Lake;Streeter;Woodworth;Ypsilanti
ND|47|Bisbee;Cando;Egeland;Hansboro;Perth;Rocklake
ND|48|Blanchard;Buxton;Caledonia;Clifford;Galesburg;Hatton;Hillsboro;Mayville;Portland
ND|49|Adams;Ardoch;Auburn;Conway;Edinburg;Fairdale;Fordville;Forest River;Grafton;Hoople;Lankin;Minto;Nash;Park River;Pisek
ND|50|Berthold;Burlington;Carpio;Des Lacs;Donnybrook;Douglas;Foxholm;Kenmare;Logan;Makoti;Minot;Minot AFB;Ruthville;Ryder;Sawyer;Surrey
ND|51|Bowdon;Cathay;Fessenden;Hamberg;Harvey;Heimdal;Hurdsfield;Sykeston
ND|52|Alamo;Blacktail;Epping;Grenora;Long Creek;McGregor;Ray;Springbrook;Tioga;Trenton;Wildrose;Williston
NE|0+17|Trumbull
NE|0|Ayr;Hastings;Holstein;Juniata;Kenesaw;Prosser;Roseland
NE|1+58|Tilden
NE|1|Brunswick;Clearwater;Elgin;Neligh;Oakdale;Orchard;Royal
NE|2|Arthur
NE|3|Harrisburg
NE|4+85|Halsey
NE|4|Brewster;Dunning
NE|5|Albion;Cedar Rapids;Loretto;Petersburg;Primrose;Raeville;St. Edward
NE|6|Alliance;Berea;Hemingford
NE|7|Anoka;Bristow;Butte;Gross;Lynch;Monowi;Naper;Spencer
NE|8|Ainsworth;Johnstown;Long Pine
NE|9+39|Shelton
NE|9|Amherst;Elm Creek;Gibbon;Glenwood;Kearney;Miller;Odessa;Pleasanton;Poole;Ravenna;Riverdale
NE|10|Craig;Decatur;Lyons;Oakland;Tekamah
NE|11|Abie;Bellwood;Brainard;Bruno;David City;Dwight;Garrison;Linwood;Octavia;Rising City;Surprise;Ulysses
NE|12|Alvo;Avoca;Cedar Creek;Eagle;Elmwood;Greenwood;Louisville;Manley;Murdock;Murray;Nehawka;Plattsmouth;South Bend;Union;Weeping Water
NE|13+69|Randolph
NE|13|Aten;Belden;Bow Valley;Coleridge;Fordyce;Hartington;Laurel;Magnet;Obert;St. Helena;Wynot
NE|14|Champion;Enders;Imperial;Lamar;Wauneta
NE|15|Brownlee;Cody;Crookston;Kilgore;Merriman;Nenzel;Valentine;Wood Lake
NE|16|Dalton;Gurley;Lodgepole;Lorenzo;Potter;Sidney;Sunol
NE|17|Clay Center;Deweese;Edgar;Fairfield;Glenvil;Harvard;Inland;Ong;Saronville;Sutton
NE|18|Clarkson;Howells;Leigh;Richland;Rogers;Schuyler
NE|19|Bancroft;Beemer;West Point;Wisner
NE|20|Anselmo;Ansley;Arnold;Berwyn;Broken Bow;Callaway;Comstock;Mason City;Merna;Oconto;Sargent;Westerville
NE|21+25+86|Emerson
NE|21|Dakota City;Homer;Hubbard;Jackson;South Sioux City
NE|22|Chadron;Crawford;Whitney
NE|23|Cozad;Eddyville;Farnam;Gothenburg;Lexington;Overton;Sumner;Willow Island
NE|24|Big Springs;Chappell
NE|25+89|Wakefield
NE|25|Allen;Concord;Dixon;Martinsburg;Maskell;Newcastle;Ponca;Waterbury
NE|26|Ames;Dodge;Fremont;Hooper;Inglewood;Nickerson;North Bend;Scribner;Snyder;Uehling;Winslow
NE|27|Bennington;Boys Town;King Lake;Omaha;Ralston;Valley;Venice;Waterloo
NE|28|Benkelman;Haigler;Max;Parks
NE|29|Exeter;Fairmont;Geneva;Grafton;Milligan;Ohiowa;Shickley;Strang
NE|30|Bloomington;Campbell;Franklin;Hildreth;Naponee;Riverton;Upland
NE|31|Curtis;Eustis;Maywood;Moorefield;Stockville
NE|32+41|Oxford
NE|32|Arapahoe;Beaver City;Cambridge;Edison;Hendley;Holbrook;Wilsonville
NE|33|Adams;Barneston;Beatrice;Blue Springs;Clatonia;Cortland;Filley;Holmesville;Liberty;Odell;Pickrell;Virginia;Wymore
NE|34|Lewellen;Lisco;Oshkosh
NE|35|Burwell
NE|36|Elwood;Smithfield
NE|37|Hyannis
NE|38|Greeley Center;Scotia;Spalding;Wolbach
NE|39|Alda;Cairo;Doniphan;Grand Island;Wood River
NE|40|Aurora;Giltner;Hampton;Hordville;Marquette;Overland;Phillips;Stockham
NE|41|Alma;Huntley;Orleans;Ragan;Republican City;Stamford
NE|42+43|Palisade
NE|42|Hamlet;Hayes Center
NE|43|Culbertson;Stratton;Trenton
NE|44|Atkinson;Chambers;Emmet;Ewing;Inman;O'Neill;Page;Stuart
NE|45|Mullen
NE|46|Boelus;Cotesfield;Cushing;Dannebrog;Elba;Farwell;Howard City;St. Libory;St. Paul
NE|47|Daykin;Diller;Endicott;Fairbury;Harbine;Jansen;Plymouth;Reynolds;Steele City
NE|48|Cook;Crab Orchard;Elk Creek;Sterling;Tecumseh
NE|49|Axtell;Heartwell;Minden;Norman;Wilcox
NE|50|Belmar;Brule;Keystone;Lemoyne;Martin;Ogallala;Paxton;Roscoe;Sarben
NE|51|Burton;Springview
NE|52|Bushnell;Dix;Kimball
NE|53|Bazile Mills;Bloomfield;Center;Creighton;Crofton;Lindy;Niobrara;Santee;Verdel;Verdigre;Wausa;Winnetoon
NE|54|Agnew;Bennet;Cheney;Davey;Denton;Emerald;Firth;Hallam;Hickman;Kramer;Lincoln;Malcolm;Martell;Panama;Prairie Home;Princeton;Raymond;Roca;Sprague;Walton;Waverly;Yankee Hill
NE|55|Brady;Hershey;Maxwell;North Platte;Sutherland;Wallace;Wellfleet
NE|56|Gandy;Stapleton
NE|57|Taylor
NE|58+70|Newman Grove
NE|58|Battle Creek;Madison;Meadow Grove;Norfolk
NE|59|Tryon
NE|60|Archer;Central City;Chapman;Clarks;Palmer;Silver Creek
NE|61|Bayard;Bridgeport;Broadwater
NE|62|Belgrade;Fullerton;Genoa
NE|63|Auburn;Brock;Brownville;Johnson;Julian;Nemaha;Peru
NE|64|Hardy;Lawrence;Nelson;Nora;Oak;Ruskin;Superior
NE|65|Burr;Douglas;Dunbar;Lorton;Nebraska City;Otoe;Palmyra;Syracuse;Talmage;Unadilla;Woodland Hills
NE|66|Burchard;Du Bois;Lewiston;Pawnee City;Steinauer;Table Rock
NE|67|Elsie;Grant;Madrid;Venango
NE|68|Atlanta;Bertrand;Funk;Holdrege;Loomis
NE|69|Foster;Hadar;McLean;Osmond;Pierce;Plainview
NE|70|Columbus;Cornlea;Creston;Duncan;Humphrey;Lakeview;Lindsay;Monroe;Platte Center;Tarnov
NE|71|Osceola;Polk;Shelby;Stromsburg
NE|72|Bartley;Danbury;Indianola;Lebanon;McCook
NE|73|Barada;Dawson;Falls City;Humboldt;Preston;Rulo;Salem;Shubert;Stella;Verdon
NE|74|Bassett;Newport
NE|75|Crete;De Witt;Dorchester;Friend;Swanton;Tobias;Western;Wilber
NE|76|Beacon View;Bellevue;Chalco;Gretna;La Platte;La Vista;Linoma Beach;Melia;Offutt AFB;Papillion;Richfield;Springfield
NE|77|Ashland;Cedar Bluffs;Ceresco;Colon;Ithaca;Leshara;Malmo;Mead;Memphis;Morse Bluff;Prague;Valparaiso;Wahoo;Wann;Weston;Yutan
NE|78|Gering;Henry;Lyman;McGrew;Melbeta;Minatare;Mitchell;Morrill;Scottsbluff;Terrytown
NE|79|Beaver Crossing;Bee;Cordova;Garland;Goehner;Milford;Pleasant Dale;Seward;Staplehurst;Tamora;Utica
NE|80|Clinton;Gordon;Hay Springs;Rushville;White Clay
NE|81|Ashton;Hazard;Litchfield;Loup City;Rockville
NE|82|Harrison
NE|83|Pilger;Stanton;Woodland Park
NE|84|Alexandria;Belvidere;Bruning;Byron;Carleton;Chester;Davenport;Deshler;Gilead;Hebron;Hubbell
NE|85|Seneca;Thedford
NE|86|Macy;Pender;Rosalie;Thurston;Walthill;Winnebago
NE|87|Arcadia;Elyria;North Loup;Ord
NE|88|Arlington;Blair;Fontanelle;Fort Calhoun;Herman;Kennard;Washington
NE|89|Carroll;Hoskins;Sholes;Wayne;Winside
NE|90|Bladen;Blue Hill;Cowles;Guide Rock;Inavale;Red Cloud
NE|91|Bartlett;Ericson
NE|92|Benedict;Bradshaw;Gresham;Henderson;Lushton;McCool Junction;Thayer;Waco;York
NH|0+6|Tilton Northfield
NH|0|Alton;Barnstead;Belmont;Center Harbor;Gilford;Gilmanton;Laconia;Meredith;New Hampton;Sanbornton;Tilton
NH|1|Albany;Bartlett;Brookfield;Center Ossipee;Center Sandwich;Chatham;Conway;Eaton;Effingham;Freedom;Hart's Location;Jackson;Madison;Melvin Village;Moultonborough;North Conway;Ossipee;Sanbornville;Sandwich;Suissevale;Tamworth;Tuftonboro;Union;Wakefield;Wolfeboro
NH|2|Alstead;Chesterfield;Dublin;Fitzwilliam;Gilsum;Harrisville;Hinsdale;Jaffrey;Keene;Marlborough;Marlow;Nelson;North Walpole;Richmond;Rindge;Roxbury;Stoddard;Sullivan;Surry;Swanzey;Troy;Walpole;West Swanzey;Westmoreland;Winchester
NH|3|Berlin;Carroll;Clarksville;Colebrook;Columbia;Dalton;Dummer;Errol;Gorham;Groveton;Jefferson;Lancaster;Milan;Northumberland;Pittsburg;Randolph;Shelburne;Stark;Stewartstown;Stratford;West Stewartstown;Whitefield
NH|4|Alexandria;Ashland;Bath;Benton;Bethlehem;Bridgewater;Bristol;Campton;Canaan;Dorchester;Easton;Ellsworth;Enfield;Franconia;Grafton;Groton;Hanover;Haverhill;Hebron;Holderness;Landaff;Lebanon;Lincoln;Lisbon;Littleton;Livermore;Lyman;Lyme;Monroe;Mountain Lakes;North Haverhill;North Woodstock;Orange;Orford;Piermont;Plymouth;Rumney;Sugar Hill;Thornton;Warren;Waterville Valley;Wentworth;Woodstock;Woodsville
NH|5|Amherst;Antrim;Bedford;Bennington;Brookline;Deering;East Merrimack;Francestown;Goffstown;Greenfield;Greenville;Hancock;Hillsborough;Hollis;Hudson;Klondike Corner;Litchfield;Lyndeborough;Manchester;Mason;Merrimack;Milford;Mont Vernon;Nashua;New Boston;New Ipswich;Pelham;Peterborough;Pinardville;Sharon;Temple;Weare;Wilton;Windsor
NH|6|Allenstown;Andover;Blodgett Landing;Boscawen;Bow;Bradford;Canterbury;Chichester;Concord;Contoocook;Danbury;Dunbarton;Epsom;Franklin;Henniker;Hill;Hooksett;Hopkinton;Loudon;New London;Newbury;Northfield;Pembroke;Pittsfield;Salisbury;South Hooksett;Suncook;Sutton;Warner;Webster;Wilmot
NH|7|Atkinson;Auburn;Brentwood;Candia;Chester;Danville;Deerfield;Derry;East Kingston;Epping;Exeter;Fremont;Greenland;Hampstead;Hampton;Hampton Beach;Hampton Falls;Kensington;Kingston;Londonderry;New Castle;Newfields;Newington;Newmarket;Newton;North Hampton;Northwood;Nottingham;Plaistow;Portsmouth;Raymond;Rye;Salem;Sandown;Seabrook;Seabrook Beach;South Hampton;Stratham;Windham
NH|8|Barrington;Dover;Durham;Farmington;Lee;Madbury;Middleton;Milton;Milton Mills;New Durham;Rochester;Rollinsford;Somersworth;Strafford
NH|9|Acworth;Charlestown;Claremont;Cornish;Croydon;Goshen;Grantham;Langdon;Lempster;Newport;Plainfield;Springfield;Sunapee;Unity;Washington
NJ|0+5|Milmay
NJ|0|Absecon;Absecon Highlands;Atlantic City;Bargaintown;Brigantine;Buena;Buena Vista;Collings Lakes;Cologne;Corbin City;Dorothy;East Vineland;Egg Harbor;Egg Harbor City;Elwood;English Creek;Estell Manor;Folsom;Galloway;Germania;Hamilton;Hammonton;Leeds Point;Linwood;Longport;Margate City;Mays Landing;McKee City;Mizpah;Mullica;Nesco;Newtonville;Northfield;Oceanville;Pleasantville;Pomona;Port Republic;Richland;Smithville;Somers Point;Stockton University;Sweetwater;Ventnor City;Weymouth
NJ|1|Allendale;Alpine;Bergenfield;Bogota;Carlstadt;Cliffside Park;Closter;Cresskill;Demarest;Dumont;East Rutherford;Edgewater;Elmwood Park;Emerson;Englewood;Englewood Cliffs;Fair Lawn;Fairview;Fort Lee;Franklin Lakes;Garfield;Glen Rock;Hackensack;Harrington Park;Hasbrouck Heights;Haworth;Hillsdale;Ho-Ho-Kus;Leonia;Little Ferry;Lodi;Lyndhurst;Mahwah;Maywood;Midland Park;Montvale;Moonachie;New Milford;North Arlington;Northvale;Norwood;Oakland;Old Tappan;Oradell;Palisades Park;Paramus;Park Ridge;Ramapo College of New Jersey;Ramsey;Ridgefield;Ridgefield Park;Ridgewood;River Edge;River Vale;Rochelle Park;Rockleigh;Rutherford;Saddle Brook;Saddle River;South Hackensack;Teaneck;Tenafly;Teterboro;Upper Saddle River;Waldwick;Wallington;Washington Township;Westwood;Wood-Ridge;Woodcliff Lake;Wyckoff
NJ|2|Bass River;Beverly;Bordentown;Browns Mills;Burlington;Chesterfield;Cinnaminson;Cookstown;Country Lake Estates;Crosswicks;Delanco;Delran;Eastampton;Edgewater Park;Evesham;Fieldsboro;Florence;Fort Dix;Hainesport;Jobstown;Juliustown;Leisuretowne;Lumberton;Mansfield;Maple Shade;Marlton;McGuire AFB;Medford;Medford Lakes;Moorestown;Moorestown-Lenola;Mount Holly;Mount Laurel;New Gretna;New Hanover;North Hanover;Palmyra;Pemberton;Pemberton Heights;Presidential Lakes Estates;Ramblewood;Riverside;Riverton;Roebling;Shamong;Southampton;Springfield Township;Tabernacle;Vincentown;Washington Township;Westampton;Willingboro;Woodland;Wrightstown
NJ|3+7|Grenloch
NJ|3|Ashland;Atco;Audubon;Audubon Park;Barclay;Barrington;Bellmawr;Berlin;Blackwood;Brooklawn;Camden;Cherry Hill;Cherry Hill Mall;Chesilhurst;Clementon;Collingswood;Echelon;Ellisburg;Gibbsboro;Glendora;Gloucester;Gloucester City;Golden Triangle;Greentree;Haddon;Haddon Heights;Haddonfield;Hi-Nella;Kingston Estates;Laurel Springs;Lawnside;Lindenwold;Magnolia;Merchantville;Mount Ephraim;Oaklyn;Pennsauken;Pine Hill;Pine Valley;Runnemede;Sicklerville;Somerdale;Springdale;Stratford;Tavistock;Voorhees Township;Waterford;West Berlin;Westmont;Winslow;Woodlynne
NJ|4|Avalon;Beesleys Point;Belleplain;Burleigh;Cape May;Cape May Court House;Cape May Point;Dennis;Dennisville;Diamond Beach;Erma;Goshen;Lower;Marmora;Marshallville;Middle;North Cape May;North Wildwood;Ocean City;Ocean View;Palermo;Rio Grande;Sea Isle City;Seaville;South Dennis;South Seaville;Stone Harbor;Strathmere;Tuckahoe;Upper;Villas;West Cape May;West Wildwood;Whitesboro;Wildwood;Wildwood Crest;Woodbine
NJ|5|Arrowhead Lake;Bridgeton;Carlls Corner;Cedarville;Centre Grove;Commercial;Cumberland-Hesstown;Deerfield;Deerfield Street;Delmont;Dividing Creek;Dorchester;Downe;Dutch Neck;Fairfield;Fairton;Fortescue;Gandys Beach;Gouldtown;Greenwich;Greenwich Township;Heislerville;Hopewell Township;Lakeside-Beebe Run;Laurel Heights;Laurel Lake;Lawrence;Leesburg;Marlboro;Maurice River;Mauricetown;Millville;Money Island;Newport;Othello;Port Elizabeth;Port Norris;Roadstown;Rosenhayn;Seabrook Farms;Seeley;Sheppards Mill;Shiloh;Silver Lake;Stow Creek;Sunset Lake;Upper Deerfield;Vineland;West Park
NJ|6+15|Montclair State University
NJ|6+19|Vauxhall
NJ|6|Ampere North;Belleville;Bloomfield;Brookdale;Caldwell;Cedar Grove;City of Orange;East Orange;Essex Fells;Fairfield;Glen Ridge;Irvington;Livingston;Llewellyn Park;Maplewood;Millburn;Montclair;Newark;North Caldwell;Nutley;Pleasantdale;Roseland;Short Hills;Silver Lake;South Orange Village;Upper Montclair;Verona;Watsessing;West Caldwell;West Orange
NJ|7|Beckett;Bridgeport;Clayton;Deptford;East Greenwich;Elk;Franklin Township;Franklinville;Gibbstown;Glassboro;Greenwich Township;Harrison Township;Harrisonville;Logan;Malaga;Mantua;Mickleton;Monroe;Mount Royal;Mullica Hill;National Park;Newfield;Oak Valley;Paulsboro;Pitman;Richwood;Sewell;South Harrison;Swedesboro;Thorofare;Turnersville;Victory Lakes;Washington Township;Wenonah;West Deptford;Westville;Williamstown;Woodbury;Woodbury Heights;Woolwich
NJ|8|Bayonne;East Newark;Guttenberg;Harrison;Hoboken;Jersey City;Kearny;North Bergen;Secaucus;Union City;Weehawken;West New York
NJ|9+17|Neshanic Station;Pottersville
NJ|9|Alexandria;Annandale;Bethlehem;Bloomsbury;Califon;Clinton;Delaware Township;East Amwell;Flemington;Franklin Township;Frenchtown;Glen Gardner;Hampton;High Bridge;Holland;Kingwood;Lambertville;Lebanon;Milford;Oldwick;Raritan Township;Readington;Ringoes;Stockton;Tewksbury;Three Bridges;Union Township;West Amwell;White House Station
NJ|10|East Windsor;Ewing;Groveville;Hamilton;Hamilton Square;Hightstown;Hopewell;Hopewell Township;Lawrence;Lawrenceville;Mercerville;Pennington;Princeton;Princeton Junction;Robbinsville;Robbinsville Center;The College of New Jersey;Titusville;Trenton;Twin Rivers;Washington Crossing;West Windsor;White Horse;Windsor;Yardville
NJ|11+17|Kingston
NJ|11|Avenel;Brownville;Carteret;Clearbrook;Colonia;Concordia;Cranbury;Dayton;Deans;Dunellen;East Brunswick;Edison;Encore at Monroe;Fords;Forsgate;Heathcote;Helmetta;Highland Park;Hopelawn;Iselin;Jamesburg;Keasbey;Kendall Park;Laurence Harbor;Madison Park;Menlo Park Terrace;Metuchen;Middlesex;Milltown;Monmouth Junction;Monroe;Monroe Manor;New Brunswick;North Brunswick;Old Bridge;Perth Amboy;Piscataway;Plainsboro;Plainsboro Center;Port Reading;Princeton Meadows;Regency at Monroe;Renaissance at Monroe;Rossmoor;Rutgers University-Busch Campus;Rutgers University-Livingston Campus;Sayreville;Sewaren;South Amboy;South Brunswick;South Plainfield;South River;Spotswood;Stonebridge;The Ponds;Whittingham;Woodbridge
NJ|12|Aberdeen;Allenhurst;Allentown;Allenwood;Asbury Park;Atlantic Highlands;Avon-by-the-Sea;Belford;Belmar;Bradley Beach;Brielle;Cliffwood Beach;Colts Neck;Cream Ridge;Deal;East Freehold;Eatontown;Englishtown;Fair Haven;Farmingdale;Freehold;Hazlet;Highlands;Holmdel;Howell;Interlaken;Keansburg;Keyport;Lake Como;Leonardo;Lincroft;Little Silver;Loch Arbour;Long Branch;Manalapan;Manasquan;Marlboro Township;Matawan;Middletown;Millstone Township;Monmouth Beach;Morganville;Navesink;Neptune;Neptune City;North Middletown;Oakhurst;Ocean;Ocean Grove;Oceanport;Port Monmouth;Ramtown;Red Bank;Robertsville;Roosevelt;Rumson;Sea Bright;Sea Girt;Shark River Hills;Shrewsbury;Spring Lake;Spring Lake Heights;Strathmore;Tinton Falls;Union Beach;Upper Freehold;Wall;Wanamassa;West Belmar;West Freehold;West Long Branch;Yorketown
NJ|13+15|Oak Ridge
NJ|13|Boonton;Brookside;Budd Lake;Butler;Cedar Knolls;Chatham;Chester;Denville;Dover;East Hanover;Flanders;Florham Park;Gillette;Green Village;Hanover;Harding;Hibernia;Jefferson;Kenvil;Kinnelon;Lake Hiawatha;Lake Hopatcong;Lake Telemark;Landing;Ledgewood;Lincoln Park;Long Hill;Long Valley;Lower Berkshire Valley;Madison;Mendham;Millington;Mine Hill;Montville;Morris;Morris Plains;Morristown;Mount Arlington;Mount Hope;Mount Olive;Mount Tabor;Mountain Lakes;Netcong;New Vernon;Parsippany;Parsippany-Troy Hills;Pequannock;Pine Brook;Pompton Plains;Port Morris;Rainbow Lakes;Randolph;Riverdale;Rockaway;Roxbury;Stirling;Succasunna;Towaco;Troy Hills;Victory Gardens;Washington Township;Wharton;Whippany;White Meadow Lake
NJ|14|Barnegat;Barnegat Light;Bay Head;Beach Haven;Beach Haven West;Beachwood;Berkeley;Brick;Cedar Glen Lakes;Cedar Glen West;Crestwood Village;Dover Beaches North;Dover Beaches South;Eagleswood;Forked River;Harvey Cedars;Holiday City South;Holiday City-Berkeley;Holiday Heights;Island Heights;Jackson;Lacey;Lakehurst;Lakewood;Lavallette;Leisure Knoll;Leisure Village;Leisure Village East;Leisure Village West;Little Egg Harbor;Long Beach;Manahawkin;Manchester;Mantoloking;Mystic Island;New Egypt;North Beach Haven;Ocean;Ocean Acres;Ocean Gate;Pine Beach;Pine Lake Park;Pine Ridge at Crestwood;Plumsted;Point Pleasant;Point Pleasant Beach;Seaside Heights;Seaside Park;Ship Bottom;Silver Ridge;South Toms River;Stafford;Surf City;Toms River;Tuckerton;Vista Center;Waretown
NJ|15+18|Upper Greenwood Lake
NJ|15|Bloomingdale;Clifton;Great Notch;Haledon;Hawthorne;Hewitt;Little Falls;Macopin;Newfoundland;North Haledon;Packanack Lake;Passaic;Paterson;Pines Lake;Pompton Lakes;Preakness;Prospect Park;Ringwood;Singac;Totowa;Wanaque;Wayne;West Milford;William Paterson University of New Jersey;Woodland Park
NJ|16|Alloway;Auburn;Carneys Point;Elmer;Elsinboro;Hancocks Bridge;Lower Alloways Creek;Mannington;Oldmans;Olivet;Pedricktown;Penns Grove;Pennsville;Pilesgrove;Pittsgrove;Quinton;Salem;Upper Pittsgrove;Woodstown
NJ|17|Basking Ridge;Bedminster;Belle Mead;Bernards;Bernardsville;Blackwells Mills;Blawenburg;Bound Brook;Bradley Gardens;Branchburg;Bridgewater;Bridgewater Center;Clyde;East Franklin;East Millstone;East Rocky Hill;Far Hills;Finderne;Flagtown;Franklin Center;Franklin Park;Franklin Township;Green Brook;Green Knoll;Griggstown;Harlingen;Hillsborough;Lamington;Liberty Corner;Lyons;Manville;Martinsville;Middlebush;Millstone;Montgomery;Neshanic;North Plainfield;Peapack and Gladstone;Pleasant Plains;Pluckemin;Raritan;Rocky Hill;Six Mile Run;Skillman;Somerset;Somerville;South Bound Brook;Ten Mile Run;The Hills;Voorhees;Warren;Watchung;Weston;Zarephath
NJ|18|Andover;Branchville;Byram;Byram Center;Crandon Lakes;Frankford;Franklin;Fredon;Green;Hamburg;Hampton Township;Hardyston;Highland Lakes;Hopatcong;Lafayette;Lake Mohawk;Layton;Montague;Newton;Ogdensburg;Ross Corner;Sandyston;Sparta;Stanhope;Stillwater;Sussex;Vernon;Vernon Center;Vernon Valley;Walpack;Wantage
NJ|19|Berkeley Heights;Clark;Connecticut Farms;Cranford;Elizabeth;Fanwood;Garwood;Hillside;Kean University;Kenilworth;Linden;Mountainside;New Providence;Plainfield;Rahway;Roselle;Roselle Park;Scotch Plains;Springfield;Springfield Township;Summit;Union;Union Township;Westfield;Winfield
NJ|20|Allamuchy;Alpha;Anderson;Asbury;Beattystown;Belvidere;Blairstown;Brainards;Brass Castle;Bridgeville;Broadway;Brookfield;Buttzville;Columbia;Delaware;Delaware Park;Finesville;Franklin Township;Frelinghuysen;Great Meadows;Greenwich;Greenwich Township;Hackettstown;Hainesburg;Hardwick;Harmony;Hope;Hutchinson;Independence;Johnsonburg;Knowlton;Liberty;Lopatcong;Lopatcong Overlook;Mansfield;Marksboro;Mount Hermon;Mountain Lake;New Village;Oxford;Panther Valley;Phillipsburg;Pohatcong;Port Colden;Port Murray;Silver Lake;Stewartsville;Upper Pohatcong;Upper Stewartsville;Vienna;Washington;Washington Township;White
NM|0+25+26|Edgewood
NM|0+25|Rio Rancho
NM|0+26|Barton
NM|0+30|Manzano Springs
NM|0|Albuquerque;Carnuel;Cedar Crest;Cedro;Chilili;Edith Endave;Isleta;Kirtland AFB;Los Ranchos de Albuquerque;North Valley;Paa-Ko;Pajarito Mesa;Paradise Hills;Ponderosa Pine;San Antonito;Sandia Heights;Sandia Knolls;Sandia Park;Sedillo;South Valley;Tijeras
NM|1|Alma;Apache Creek;Aragon;Cruzville;Datil;Escudilla Bonita;Glenwood;Homestead;Lower Frisco;Luna;Middle Frisco;Mogollon;Pie Town;Pleasanton;Quemado;Rancho Grande;Reserve;Rivers
NM|2|Dexter;Hagerman;Lake Arthur;Midway;Roswell
NM|3+17|Timberlake
NM|3|Acomita Lake;Anzac Village;Bibo;Bluewater Village;Broadview;Candy Kitchen;Cubero;El Morro Valley;Encinal;Fence Lake;Golden Acres;Grants;Laguna;Las Tusas;Lobo Canyon;McCartys Village;Mesita;Milan;Moquino;Mount Taylor;Mountain View;North Acomita Village;Paguate;Paraje;Pinehill;San Fidel;San Mateo;San Rafael;Seama;Seboyeta;Skyline-Ganipa;South Acomita Village;Stoneridge
NM|4|Angel Fire;Cimarron;Eagle Nest;Maxwell;Raton;Springer;Ute Park
NM|5|Cannon AFB;Clovis;Grady;Melrose;Texico
NM|6|Fort Sumner;Lake Sumner
NM|7+19|Chaparral
NM|7|Anthony;Berino;Butterfield Park;Chamberino;Doña Ana;Fairacres;Garfield;Hatch;La Mesa;La Union;Las Cruces;Mesilla;Mesquite;Organ;Picacho Hills;Placitas;Radium Springs;Rincon;Rodey;Salem;San Miguel;San Pablo;Santa Teresa;Sunland Park;Tortugas;University Park;Vado;White Sands
NM|8|Artesia;Atoka;Carlsbad;Happy Valley;Hope;La Huerta;Livingston Wheeler;Loco Hills;Loving;Malaga;Morningside;Whites City
NM|9|Arenas Valley;Bayard;Buckhorn;Casas Adobes;Cliff;Cobre;Faywood;Gila;Gila Hot Springs;Hachita;Hanover;Hurley;Lake Roberts;Lake Roberts Heights;Little Walnut Village;Mimbres;North Hurley;Pinos Altos;Redrock;Rosedale;San Lorenzo;Santa Clara;Silver City;Trout Valley;Tyrone;White Signal
NM|10|Anton Chico;Llano del Medio;Newkirk;Pastura;Puerto de Luna;Santa Rosa;Vaughn
NM|11+24|Mosquero
NM|11|Roy
NM|12|Animas;Cotton City;Glen Acres;Lordsburg;Playas;Rodeo;Virden;Windmill
NM|13|Eunice;Hobbs;Jal;Lovington;Monument;Nadine;North Hobbs;Tatum
NM|14|Capitan;Carrizozo;Corona;Nogal;Ruidoso;Ruidoso Downs
NM|15|Los Alamos;White Rock
NM|16|City of the Sun;Columbus;Deming;Keeler Farm;La Hacienda;Mountain View;Old Town;Pecan Park;Pulpotio Bareas;Sunshine;Ventura
NM|17+23|Crystal
NM|17|Becenti;Black Hat;Black Rock;Bluewater;Borrego Pass;Brimhall Nizhoni;Catalpa Canyon;Church Rock;Continental Divide;Crestview;Crownpoint;Fort Wingate;Gallup;Gamerco;Haystack;Homer C Jones;Iyanbito;Jamestown;Manuelito;McGaffey;Nakaibito;Navajo;Ojo Encino;Pinedale;Pinehaven;Prewitt;Pueblo Pintado;Purty Rock;Ramah;Red Rock Ranch;Rock Springs;Sagar;Sundance;Thoreau;Tohatchi;Tse Bonito;Twin Lakes;Vanderwagen;White Cliffs;Williams Acres;Yah-ta-hey;Zuni Pueblo
NM|18|Mora;Wagon Mound;Watrous
NM|19|Alamogordo;Bent;Boles Acres;Cloudcroft;High Rolls;Holloman AFB;La Luz;Mayhill;Mescalero;Orogrande;Pinon;Sacramento;Timberon;Tularosa;Twin Forks;Weed
NM|20|House;Logan;Nara Visa;San Jon;Tucumcari
NM|21+26|Chimayo;Española;Rio Chiquito
NM|21+29|Ojo Caliente
NM|21|Abiquiu;Alcalde;Brazos;Canjilon;Canova;Cañones;Chama;Chamita;Chili;Cordova;Coyote;Dixon;Dulce;El Duende;El Rito;Ensenada;Gallina;Hernandez;La Madera;La Mesilla;La Villita;Lindrith;Los Luceros;Los Ojos;Lumberton;Lybrook;Lyden;Medanales;Ohkay Owingeh;Ojo Sarco;Pueblito;San Jose;Santa Clara Pueblo;Tierra Amarilla;Truchas;Velarde;Youngsville
NM|22|Causey;Dora;Elida;Floyd;Portales
NM|23|Angustura;Aztec;Beclabito;Blanco;Bloomfield;Cedar Hill;Center Point;Crouch Mesa;Farmington;Flora Vista;Fruitland;Kirtland;La Boca;La Plata;Lake Valley;Lee Acres;Middle Mesa;Nageezi;Napi Headquarters;Naschitti;Navajo Dam;Nenahnezad;Newcomb;North Light Plant;Ojo Amarillo;Sanostee;Sheep Springs;Shiprock;South River;Spencerville;Totah Vista;Turley;Upper Fruitland;Waterflow;West Hammond
NM|24|Conchas Dam;East Pecos;Las Vegas;North San Ysidro;Pecos;Pueblo;Ribera;Rowe;San Jose;Sena;Soham;Tecolote;Tecolotito;Villanueva
NM|25|Algodones;Bernalillo;Cañon;Cochiti;Cochiti Lake;Corrales;Cuba;Jemez Pueblo;Jemez Springs;La Cueva;La Jara;La Madera;Peña Blanca;Placitas;Ponderosa;Pueblo of Sandia Village;Regina;Rio Rancho Estates;San Felipe Pueblo;San Luis;San Ysidro;Santa Ana Pueblo;Santo Domingo Pueblo;Torreon;Zia Pueblo
NM|26|Agua Fria;Arroyo Hondo;Cañada de los Alamos;Cañoncito;Cedar Grove;Chupadero;Conejo;Cuartelez;Cundiyo;Cuyamungue;Cuyamungue Grant;El Rancho;El Valle de Arroyo Seco;Eldorado at Santa Fe;Encantado;Galisteo;Glorieta;Golden;Hyde Park;Jacona;Jaconita;La Bajada;La Cienega;La Cueva;La Puebla;La Tierra;Lamy;Las Campanas;Los Cerrillos;Madrid;Nambe;Peak Place;Pojoaque;Rio en Medio;San Ildefonso Pueblo;San Pedro;Santa Cruz;Santa Fe;Santa Fe Foothills;Seton Village;Sombrillo;Stanley;Sunlit Hills;Tano Road;Tesuque;Tesuque Pueblo;Thunder Mountain;Tres Arroyos;Valencia;Valle Vista
NM|27|Arrey;Caballo;Elephant Butte;Hillsboro;Hot Springs Landing;Kingston;Las Palomas;Oasis;Truth or Consequences;Williamsburg;Winston
NM|28|Abeytas;Alamillo;Alamo;Chamizal;Escondida;La Joya;Las Nutrias;Lemitar;Luis Lopez;Magdalena;Polvadera;San Acacia;San Antonio;San Antonito;Socorro;Veguita
NM|29|Arroyo Hondo;Arroyo Seco;Chamisal;Costilla;Peñasco;Picuris Pueblo;Questa;Ranchos de Taos;Red River;Rio Lucio;San Cristobal;Talpa;Taos;Taos Pueblo;Taos Ski Valley;Vadito
NM|30|Deer Canyon;Duran;Encino;Estancia;Indian Hills;Manzano;McIntosh;Moriarty;Mountainair;Punta de Agua;Tajique;Torreon;Willard
NM|31|Capulin;Clayton;Des Moines;Folsom;Grenville
NM|32|Adelino;Belen;Bosque Farms;Casa Colorada;Chical;El Cerro;El Cerro Mission;Highland Meadows;Jarales;Las Maravillas;Los Chaves;Los Lunas;Madrone;Meadow Lake;Monterey Park;Peralta;Pueblitos;Rio Communities;Sausal;Tome;Valencia
NV|0|Carson City
NV|1|Fallon;Fallon Station
NV|2|Blue Diamond;Boulder City;Bunkerville;Cal-Nev-Ari;Enterprise;Goodsprings;Henderson;Indian Springs;Las Vegas;Laughlin;Mesquite;Moapa Town;Moapa Valley;Mount Charleston;Nellis AFB;Nelson;North Las Vegas;Paradise;Sandy Valley;Searchlight;Spring Valley;Summerlin South;Sunrise Manor;Whitney;Winchester
NV|3|Carter Springs;Double Spring;East Valley;Fish Springs;Gardnerville;Gardnerville Ranchos;Genoa;Glenbrook;Indian Hills;Johnson Lane;Kingsbury;Lakeridge;Logan Creek;Minden;Round Hill Village;Ruhenstroth;Skyland;Stateline;Topaz Lake;Topaz Ranch Estates;Zephyr Cove
NV|4|Carlin;Elko;Jackpot;Lamoille;Montello;Mountain City;Oasis;Osino;Owyhee;Spring Creek;Wells;West Wendover
NV|5|Dyer;Goldfield;Silver Peak
NV|6|Crescent Valley;Eureka
NV|7|Denio;Fort McDermitt;Golconda;McDermitt;Orovada;Paradise Valley;Valmy;Winnemucca
NV|8|Austin;Battle Mountain;Kingston
NV|9|Alamo;Beaverdam;Bennett Springs;Caliente;Dry Valley;Hiko;Mount Wilson;Panaca;Pioche;Rachel;Ursine
NV|10|Dayton;Fernley;Silver City;Silver Springs;Smith Valley;Stagecoach;Yerington
NV|11|Hawthorne;Mina;Schurz;Walker Lake
NV|12|Amargosa Valley;Beatty;Gabbs;Pahrump;Tonopah
NV|13|Grass Valley;Humboldt River Ranch;Imlay;Lovelock;Unionville
NV|14|Virginia City
NV|15|Cold Springs;Crystal Bay;Empire;Gerlach;Golden Valley;Incline Village;Lemmon Valley;Mogul;Nixon;Reno;Spanish Springs;Sparks;Sun Valley;Sutcliffe;Verdi;Wadsworth;Washoe Valley
NV|16|Baker;Ely;Lund;McGill;Preston;Ruth
NY|0|Albany;Altamont;Berne;Bethlehem;Coeymans;Cohoes;Colonie;Green Island;Guilderland;Knox;Latham;Loudonville;Menands;New Scotland;Preston-Potter Hollow;Ravena;Rensselaerville;Roessleville;Siena College;Voorheesville;Watervliet;Westerlo;Westmere
NY|1+50|Almond
NY|1|Alfred;Allen;Alma;Amity;Andover;Angelica;Belfast;Belmont;Birdsall;Bolivar;Burns;Canaseraga;Caneadea;Centerville;Clarksville;Cuba;Fillmore;Friendship;Genesee;Granger;Grove;Houghton;Hume;Independence;New Hudson;Richburg;Rushford;Scio;Stannards;Ward;Wellsville;West Almond;Willing;Wirt
NY|2+23+30+40+42|New York
NY|3+12|Deposit
NY|3|Binghamton;Binghamton University;Chenango;Chenango Bridge;Colesville;Conklin;Dickinson;Endicott;Endwell;Fenton;Glen Aubrey;Johnson City;Kirkwood;Lisle;Maine;Nanticoke;Port Dickinson;Sanford;Triangle;Union;Vestal;Whitney Point;Windsor
NY|4+14|Gowanda
NY|4|Allegany;Ashford;Carrollton;Cattaraugus;Conewango;Dayton;Delevan;East Otto;East Randolph;Ellicottville;Farmersville;Franklinville;Freedom;Great Valley;Hinsdale;Humphrey;Ischua;Leon;Lime Lake;Limestone;Little Valley;Lyndon;Machias;Mansfield;Napoli;New Albion;Olean;Otto;Perrysburg;Persia;Portville;Randolph;Red House;Salamanca;South Dayton;South Valley;St. Bonaventure;West Valley;Weston Mills;Yorkshire
NY|5|Auburn;Aurelius;Aurora;Brutus;Cato;Cayuga;Conquest;Fair Haven;Fleming;Genoa;Ira;Ledyard;Locke;Melrose Park;Mentz;Meridian;Montezuma;Moravia;Niles;Owasco;Port Byron;Scipio;Sempronius;Sennett;Springport;Sterling;Summerhill;Throop;Union Springs;Venice;Weedsport
NY|6|Arkwright;Bemus Point;Brocton;Busti;Carroll;Cassadaga;Celoron;Charlotte;Chautauqua;Cherry Creek;Clymer;Dunkirk;Ellery;Ellicott;Ellington;Falconer;Forestville;Fredonia;French Creek;Frewsburg;Gerry;Hanover;Harmony;Jamestown;Jamestown West;Kennedy;Kiantone;Lakewood;Mayville;Mina;North Harmony;Panama;Pomfret;Portland;Ripley;Sheridan;Sherman;Silver Creek;Sinclairville;Stockton;Sunset Bay;Villenova;Westfield
NY|7|Ashland;Big Flats;Breesport;Catlin;Chemung;Elmira;Elmira Heights;Erin;Horseheads;Horseheads North;Millport;Pine Valley;Southport;Van Etten;Veteran;Wellsburg;West Elmira
NY|8+26|Earlville
NY|8|Afton;Bainbridge;Columbus;Coventry;German;Greene;Guilford;Lincklaen;McDonough;New Berlin;North Norwich;Norwich;Otselic;Oxford;Pharsalia;Pitcher;Plymouth;Preston;Sherburne;Smithville;Smithville Flats;Smyrna
NY|9+15|Keeseville
NY|9|Altona;Au Sable;Au Sable Forks;Beekmantown;Black Brook;Cadyville;Champlain;Chazy;Cumberland Head;Dannemora;Ellenburg;Lyon Mountain;Mooers;Morrisonville;Parc;Peru;Plattsburgh;Plattsburgh West;Redford;Rouses Point;Saranac;Schuyler Falls;West Chazy
NY|10|Ancram;Austerlitz;Canaan;Chatham;Claverack;Claverack-Red Mills;Clermont;Copake;Copake Falls;Copake Lake;Gallatin;Germantown;Ghent;Hillsdale;Hudson;Kinderhook;Livingston;Lorenz Park;New Lebanon;Niverville;Philmont;Stockport;Stottville;Stuyvesant;Taconic Shores;Taghkanic;Valatie
NY|11|Blodgett Mills;Cincinnatus;Cortland;Cortland West;Cortlandville;Cuyler;Freetown;Harford;Homer;Lapeer;Marathon;McGraw;Munsons Corners;Preble;Scott;Solon;Taylor;Truxton;Virgil;Willet
NY|12|Andes;Bloomville;Bovina;Colchester;Davenport;Davenport Center;Delhi;Downsville;Fleischmanns;Franklin;Hamden;Hancock;Harpersfield;Hobart;Kortright;Margaretville;Masonville;Meredith;Roxbury;Sidney;Stamford;Tompkins;Walton
NY|13|Amenia;Arlington;Bard College;Barrytown;Beacon;Beekman;Brinckerhoff;Chelsea Cove;Crown Heights;Dover;Dover Plains;East Fishkill;Fairview;Fishkill;Freedom Plains;Haviland;Hillside Lake;Hopewell Junction;Hyde Park;LaGrange;MacDonnell Heights;Marist College;Merritt Park;Milan;Millbrook;Millerton;Myers Corner;New Hackensack;New Hamburg;North East;Pawling;Pine Plains;Pleasant Valley;Poughkeepsie;Red Hook;Red Oaks Mill;Rhinebeck;Rhinecliff;Salt Point;Shorehaven;Spackenkill;Staatsburg;Stanford;Titusville;Tivoli;Union Vale;Upper Red Hook;Vassar College;Wappinger;Wappingers Falls;Washington;Wassaic;Wingdale
NY|14|Akron;Alden;Amherst;Angola;Angola on the Lake;Billington Heights;Blasdell;Boston;Brant;Buffalo;Cheektowaga;Clarence;Clarence Center;Colden;Collins;Concord;Depew;East Aurora;Eden;Eggertsville;Elma;Elma Center;Evans;Farnham;Grand Island;Grandyle Village;Hamburg;Harris Hill;Highland-on-the-Lake;Holland;Kenmore;Lackawanna;Lake Erie Beach;Lancaster;Marilla;Newstead;North Boston;North Collins;Orchard Park;Sardinia;Sloan;Springville;Tonawanda;Tonawanda Town;Town Line;University at Buffalo;Wales;Wanakah;West Seneca;Williamsville
NY|15+16|Saranac Lake
NY|15|Chesterfield;Crown Point;Elizabethtown;Essex;Jay;Keene;Lake Placid;Lewis;Minerva;Mineville;Moriah;Newcomb;North Elba;North Hudson;Port Henry;Schroon;Schroon Lake;St. Armand;Ticonderoga;Westport;Willsboro;Willsboro Point;Wilmington;Witherbee
NY|16+49|Akwesasne
NY|16|Bangor;Bellmont;Bombay;Brandon;Brushton;Burke;Chateaugay;Constable;Dickinson;Duane;Fort Covington;Harrietstown;Malone;Moira;Paul Smiths;Santa Clara;St. Regis Falls;Tupper Lake;Westville
NY|17+21|Dolgeville
NY|17|Bleecker;Broadalbin;Caroga;Caroga Lake;Ephratah;Gloversville;Johnstown;Mayfield;Northville;Oppenheim;Perth;Stratford
NY|18+60|Attica
NY|18|Alabama;Alexander;Batavia;Bergen;Bethany;Byron;Corfu;Darien;Elba;Le Roy;Oakfield;Pavilion;Pembroke;Stafford
NY|19|Ashland;Athens;Cairo;Catskill;Cementon;Coxsackie;Durham;East Durham;Greenville;Haines Falls;Halcott;Hunter;Jefferson Heights;Jewett;Leeds;Lexington;New Baltimore;Palenville;Prattsville;Round Top;Sleepy Hollow Lake;South Cairo;Tannersville;West Kill;Windham
NY|20|Arietta;Benson;Hope;Indian Lake;Inlet;Lake Pleasant;Long Lake;Morehouse;Speculator;Wells
NY|21|Cold Brook;Columbia;Danube;Eagle Bay;East Frankfort;East Herkimer;Fairfield;Frankfort;German Flatts;Herkimer;Ilion;Litchfield;Little Falls;Manheim;Middleville;Mohawk;Newport;Norway;Ohio;Old Forge;Poland;Russia;Salisbury Center;Schuyler;South Ilion;Stark;Thendara;Warren;Webb;West Winfield;Winfield
NY|22|Adams;Adams Center;Alexandria;Alexandria Bay;Antwerp;Belleville;Black River;Brownville;Calcium;Cape Vincent;Carthage;Champion;Chaumont;Clayton;Deferiet;Depauville;Dexter;Ellisburg;Evans Mills;Felts Mills;Fishers Landing;Fort Drum;Glen Park;Great Bend;Henderson;Herrings;Hounsfield;La Fargeville;Le Ray;Lorraine;Lyme;Mannsville;Natural Bridge;Orleans;Oxbow;Pamelia;Pamelia Center;Philadelphia;Pierrepont Manor;Plessis;Redwood;Rodman;Rutland;Sackets Harbor;Theresa;Thousand Island Park;Three Mile Bay;Watertown;West Carthage;Wilna;Worth
NY|24|Castorland;Constableville;Copenhagen;Croghan;Denmark;Diana;Greig;Harrisburg;Lewis;Leyden;Lowville;Lyons Falls;Lyonsdale;Martinsburg;Montague;New Bremen;Osceola;Pinckney;Port Leyden;Turin;Watson;West Turin
NY|25|Avon;Byersville;Caledonia;Conesus;Conesus Lake;Cumminsville;Cuylerville;Dalton;Dansville;East Avon;Fowlerville;Geneseo;Greigsville;Groveland;Groveland Station;Hemlock;Hunt;Kysorville;Lakeville;Leicester;Lima;Linwood;Livonia;Livonia Center;Mount Morris;North Dansville;Nunda;Ossian;Piffard;Portage;Retsof;Scottsburg;South Lima;Sparta;Springwater;Tuscarora;Wadsworth;Websters Crossing;West Sparta;Woodsville;York
NY|26+32|Bridgewater
NY|26+33|Bridgeport
NY|26|Brookfield;Canastota;Cazenovia;Chittenango;DeRuyter;Eaton;Fenner;Georgetown;Hamilton;Lebanon;Lenox;Lincoln;Madison;Morrisville;Munnsville;Nelson;Oneida;Smithfield;Stockbridge;Sullivan;Wampsville
NY|27|Brighton;Brockport;Chili;Churchville;Clarkson;East Rochester;Fairport;Gates;Greece;Hamlin;Henrietta;Hilton;Honeoye Falls;Irondequoit;Mendon;Nazareth College;North Gates;Ogden;Parma;Penfield;Perinton;Pittsford;Riga;Rochester;Rochester Institute of Technology;Rush;Scottsville;Spencerport;St. John Fisher College;Sweden;Webster;Wheatland
NY|28|Ames;Amsterdam;Canajoharie;Charleston;Fonda;Fort Johnson;Fort Plain;Fultonville;Glen;Hagaman;Minden;Nelliston;Palatine;Palatine Bridge;Root;St. Johnsville;Tribes Hill
NY|29|Albertson;Atlantic Beach;Baldwin;Barnum Island;Baxter Estates;Bay Park;Bayville;Bellerose;Bellerose Terrace;Bellmore;Bethpage;Brookville;Carle Place;Cedarhurst;Centre Island;Cove Neck;East Atlantic Beach;East Hills;East Massapequa;East Meadow;East Norwich;East Rockaway;East Williston;Elmont;Farmingdale;Floral Park;Flower Hill;Franklin Square;Freeport;Garden City;Garden City Park;Garden City South;Glen Cove;Glen Head;Glenwood Landing;Great Neck;Great Neck Estates;Great Neck Gardens;Great Neck Plaza;Greenvale;Harbor Hills;Harbor Isle;Hempstead;Herricks;Hewlett;Hewlett Bay Park;Hewlett Harbor;Hewlett Neck;Hicksville;Inwood;Island Park;Jericho;Kensington;Kings Point;Lake Success;Lakeview;Lattingtown;Laurel Hollow;Lawrence;Levittown;Lido Beach;Locust Valley;Long Beach;Lynbrook;Malverne;Malverne Park Oaks;Manhasset;Manhasset Hills;Manorhaven;Massapequa;Massapequa Park;Matinecock;Merrick;Mill Neck;Mineola;Munsey Park;Muttontown;New Cassel;New Hyde Park;North Bellmore;North Hempstead;North Hills;North Lynbrook;North Massapequa;North Merrick;North New Hyde Park;North Valley Stream;North Wantagh;Oceanside;Old Bethpage;Old Brookville;Old Westbury;Oyster Bay;Oyster Bay Cove;Plainedge;Plainview;Plandome;Plandome Heights;Plandome Manor;Point Lookout;Port Washington;Port Washington North;Rockville Centre;Roosevelt;Roslyn;Roslyn Estates;Roslyn Harbor;Roslyn Heights;Russell Gardens;Saddle Rock;Saddle Rock Estates;Salisbury;Sands Point;Sea Cliff;Seaford;Searingtown;South Farmingdale;South Floral Park;South Hempstead;South Valley Stream;Stewart Manor;Syosset;Thomaston;Uniondale;University Gardens;Upper Brookville;Valley Stream;Wantagh;West Hempstead;Westbury;Williston Park;Woodmere;Woodsburgh
NY|31|Barker;Cambria;Gasport;Hartland;Lewiston;Lockport;Middleport;Newfane;Niagara;Niagara Falls;Niagara University;North Tonawanda;Olcott;Pendleton;Porter;Ransomville;Rapids;Royalton;Sanborn;Somerset;South Lockport;Wheatfield;Wilson;Youngstown
NY|32|Annsville;Augusta;Ava;Barneveld;Boonville;Camden;Chadwicks;Clark Mills;Clayville;Clinton;Deerfield;Durhamville;Florence;Floyd;Forestport;Hamilton College;Holland Patent;Kirkland;Lake Delta;Lee;Marcy;Marshall;New Hartford;New York Mills;North Bay;Oneida Castle;Oriskany;Oriskany Falls;Otter Lake;Paris;Prospect;Remsen;Rome;Sangerfield;Sherrill;Steuben;Stittville;Sylvan Beach;Trenton;Utica;Vernon;Verona;Vienna;Washington Mills;Waterville;Western;Westernville;Westmoreland;White Lake;Whitesboro;Whitestown;Yorkville
NY|33+37|Brewerton
NY|33|Baldwinsville;Camillus;Cicero;Clay;De Witt;East Syracuse;Elbridge;Fabius;Fairmount;Fayetteville;Galeville;Geddes;Jordan;LaFayette;Lakeland;Liverpool;Lyncourt;Lysander;Manlius;Marcellus;Mattydale;Minoa;Nedrow;North Syracuse;Onondaga;Otisco;Pompey;Radisson;Salina;Seneca Knolls;Skaneateles;Solvay;Spafford;Syracuse;Tully;Van Buren;Village Green;Westvale
NY|34+48|Geneva
NY|34+61|Rushville
NY|34|Bloomfield;Bristol;Canadice;Canandaigua;Clifton Springs;Crystal Beach;East Bloomfield;Farmington;Gorham;Hall;Honeoye;Hopewell;Manchester;Naples;Phelps;Port Gibson;Richmond;Seneca;Shortsville;South Bristol;Victor;West Bloomfield
NY|35|Balmville;Beaver Dam Lake;Blooming Grove;Chester;Cornwall;Cornwall-on-Hudson;Crawford;Firthcliffe;Florida;Fort Montgomery;Gardnertown;Goshen;Greenwood Lake;Hamptonburgh;Harriman;Highland Falls;Highlands;Kiryas Joel;Maybrook;Mechanicstown;Middletown;Minisink;Monroe;Montgomery;Mount Hope;Mountain Lodge Park;New Windsor;Newburgh;Orange Lake;Otisville;Palm Tree;Pine Bush;Port Jervis;Salisbury Mills;Scotchtown;South Blooming Grove;Sparrow Bush;Tuxedo;Tuxedo Park;Unionville;Vails Gate;Walden;Walton Park;Warwick;Washington Heights;Washingtonville;Wawayanda;West Point;Woodbury
NY|36|Albion;Barre;Carlton;Clarendon;Gaines;Holley;Kendall;Lyndonville;Medina;Murray;Ridgeway;Shelby;Yates
NY|37|Altmar;Amboy;Boylston;Central Square;Cleveland;Constantia;Fulton;Granby;Hannibal;Hastings;Lacona;Mexico;Minetto;New Haven;Orwell;Oswego;Palermo;Parish;Phoenix;Pulaski;Redfield;Richland;SUNY Oswego;Sand Ridge;Sandy Creek;Schroeppel;Scriba;Volney;West Monroe;Williamstown
NY|38|Burlington;Burlington Flats;Butternuts;Cherry Valley;Cooperstown;Decatur;East Worcester;Edmeston;Exeter;Fly Creek;Garrattsville;Gilbertsville;Hartwick;Hartwick Seminary;Laurens;Maryland;Middlefield;Milford;Morris;Mount Vision;New Lisbon;Oneonta;Otego;Otsego;Pittsfield;Plainfield;Portlandville;Richfield;Richfield Springs;Roseboom;Schenevus;Schuyler Lake;South Edmeston;Springfield;Springfield Center;Unadilla;Unadilla Forks;Wells Bridge;West End;Westford;Worcester
NY|39+59|Peach Lake
NY|39|Brewster;Brewster Heights;Brewster Hill;Carmel;Cold Spring;Kent;Lake Carmel;Mahopac;Nelsonville;Patterson;Philipstown;Putnam Lake;Putnam Valley;Southeast
NY|41|Averill Park;Berlin;Brunswick;Castleton-on-Hudson;East Greenbush;East Nassau;Grafton;Hampton Manor;Hoosick;Hoosick Falls;Nassau;Nassau Lake;North Greenbush;Petersburgh;Pittstown;Poestenkill;Rensselaer;Sand Lake;Schaghticoke;Schodack;Stephentown;Troy;Valley Falls;West Sand Lake;Wynantskill
NY|43|Airmont;Bardonia;Blauvelt;Chestnut Ridge;Clarkstown;Congers;Grand View-on-Hudson;Haverstraw;Hillburn;Hillcrest;Kaser;Monsey;Montebello;Mount Ivy;Nanuet;New City;New Hempstead;New Square;Nyack;Orangeburg;Orangetown;Pearl River;Piermont;Pomona;Ramapo;Sloatsburg;South Nyack;Sparkill;Spring Valley;Stony Point;Suffern;Tappan;Thiells;Upper Nyack;Valley Cottage;Viola;Wesley Hills;West Haverstraw;West Nyack
NY|44|Ballston;Ballston Spa;Charlton;Clifton Gardens;Clifton Knolls-Mill Creek;Clifton Park;Corinth;Country Knolls;Day;Edinburg;Galway;Greenfield;Hadley;Halfmoon;Malta;Mechanicville;Milton;Moreau;North Ballston Spa;Northumberland;Providence;Round Lake;Saratoga;Saratoga Springs;Schuylerville;South Glens Falls;Stillwater;Victory;Waterford;Wilton
NY|45|Delanson;Duane Lake;Duanesburg;East Glenville;Glenville;Mariaville Lake;Niskayuna;Princetown;Rotterdam;Schenectady;Scotia
NY|46|Blenheim;Broome;Carlisle;Central Bridge;Cobleskill;Conesville;Esperance;Gilboa;Jefferson;Middleburgh;North Blenheim;Richmondville;Schoharie;Seward;Sharon;Sharon Springs;Summit;Wright
NY|47|Burdett;Catharine;Cayuta;Dix;Hector;Montour;Montour Falls;Odessa;Orange;Reading;Tyrone;Watkins Glen
NY|48|Covert;Fayette;Interlaken;Junius;Lodi;Ovid;Romulus;Seneca Falls;Tyre;Varick;Waterloo
NY|49|Brasher;Brasher Falls;Canton;Clare;Clifton;Colton;Cranberry Lake;De Kalb;De Peyster;DeKalb Junction;Edwards;Fine;Fowler;Gouverneur;Hailesboro;Hammond;Hannawa Falls;Hermon;Heuvelton;Hopkinton;Lisbon;Louisville;Macomb;Madrid;Massena;Morristown;Norfolk;Norwood;Ogdensburg;Oswegatchie;Parishville;Piercefield;Pierrepont;Pitcairn;Potsdam;Rensselaer Falls;Richville;Rossie;Russell;Star Lake;Stockholm;Waddington;Winthrop
NY|50|Addison;Arkport;Avoca;Bath;Bradford;Cameron;Campbell;Canisteo;Caton;Cohocton;Coopers Plains;Corning;Erwin;Fremont;Gang Mills;Greenwood;Hammondsport;Hartsville;Hornby;Hornell;Hornellsville;Howard;Jasper;Lindley;North Hornell;Painted Post;Prattsburgh;Pulteney;Rathbone;Riverside;Savona;South Corning;Thurston;Troupsburg;Urbana;Wayland;Wayne;West Union;Wheeler;Woodhull
NY|51|Amagansett;Amityville;Aquebogue;Asharoken;Babylon;Baiting Hollow;Bay Shore;Bayport;Baywood;Belle Terre;Bellport;Blue Point;Bohemia;Brentwood;Bridgehampton;Brightwaters;Brookhaven;Calverton;Captree;Center Moriches;Centereach;Centerport;Central Islip;Cold Spring Harbor;Commack;Copiague;Coram;Cutchogue;Deer Park;Dering Harbor;Dix Hills;East Farmingdale;East Hampton;East Hampton North;East Islip;East Marion;East Moriches;East Northport;East Patchogue;East Quogue;East Setauket;East Shoreham;Eastport;Eatons Neck;Elwood;Farmingville;Fire Island;Fishers Island;Flanders;Fort Salonga;Gilgo;Gordon Heights;Great River;Greenlawn;Greenport;Greenport West;Halesite;Hampton Bays;Hauppauge;Head of the Harbor;Holbrook;Holtsville;Huntington;Huntington Bay;Huntington Station;Islandia;Islip;Islip Terrace;Jamesport;Kings Park;Lake Grove;Lake Ronkonkoma;Laurel;Lindenhurst;Lloyd Harbor;Manorville;Mastic;Mastic Beach;Mattituck;Medford;Melville;Middle Island;Miller Place;Montauk;Moriches;Mount Sinai;Napeague;Nesconset;New Suffolk;Nissequogue;North Amityville;North Babylon;North Bay Shore;North Bellport;North Great River;North Haven;North Lindenhurst;North Patchogue;North Sea;Northampton;Northport;Northwest Harbor;Noyack;Oak Beach;Oakdale;Ocean Beach;Old Field;Orient;Patchogue;Peconic;Poquott;Port Jefferson;Port Jefferson Station;Quiogue;Quogue;Remsenburg-Speonk;Ridge;Riverhead;Rocky Point;Ronkonkoma;Sag Harbor;Sagaponack;Saltaire;Sayville;Selden;Setauket;Shelter Island;Shelter Island Heights;Shinnecock Hills;Shirley;Shoreham;Smithtown;Sound Beach;South Huntington;Southampton;Southold;Springs;St. James;Stony Brook;Stony Brook University;Terryville;Village of the Branch;Wading River;Wainscott;Water Mill;West Babylon;West Bay Shore;West Hampton Dunes;West Hills;West Islip;West Sayville;Westhampton;Westhampton Beach;Wheatley Heights;Wyandanch;Yaphank
NY|52|Barryville;Bethel;Bloomingburg;Bridgeville;Callicoon;Cochecton;Delaware;Eldred;Fallsburg;Forestburgh;Fremont;Grahamsville;Hankins;Hortonville;Hurleyville;Jeffersonville;Kauneonga Lake;Kiamesha Lake;Lake Huntington;Liberty;Livingston Manor;Loch Sheldrake;Lumberland;Mamakating;Mongaup Valley;Monticello;Mountain Dale;Narrowsburg;Neversink;Rock Hill;Rockland;Roscoe;Smallwood;South Fallsburg;Swan Lake;Thompson;Tusten;White Lake;Woodbourne;Woodridge;Wurtsboro;Wurtsboro Hills
NY|53|Apalachin;Barton;Berkshire;Candor;Crest View Heights;Newark Valley;Nichols;Owego;Richford;Spencer;Tioga;Tioga Terrace;Waverly
NY|54|Brooktondale;Caroline;Cayuga Heights;Danby;Dryden;East Ithaca;Enfield;Forest Home;Freeville;Groton;Ithaca;Jacksonville;Lansing;McLean;Newfield;Northeast Ithaca;Northwest Ithaca;Slaterville Springs;South Hill;South Lansing;Trumansburg;Ulysses;Varna;West Danby
NY|55|Accord;Clintondale;Cragsmoor;Denning;East Kingston;Ellenville;Esopus;Gardiner;Glasco;Hardenburgh;High Falls;Highland;Hillside;Hurley;Kerhonkson;Kingston;Lake Katrine;Lincoln Park;Lloyd;Malden-on-Hudson;Marbletown;Marlboro;Marlborough;Milton;Napanoch;New Paltz;Olive;Phoenicia;Pine Hill;Plattekill;Port Ewen;Rifton;Rosendale;Ruby;Saugerties;Saugerties South;Shandaken;Shawangunk;Shokan;Stone Ridge;Tillson;Ulster;Walker Valley;Wallkill;Watchtower;Wawarsing;West Hurley;Woodstock;Zena
NY|56|Bolton;Bolton Landing;Chestertown;Glens Falls;Glens Falls North;Hague;Horicon;Johnsburg;Lake George;Lake Luzerne;North Creek;Pottersville;Queensbury;Stony Creek;Thurman;Warrensburg;West Glens Falls
NY|57|Argyle;Cambridge;Easton;Fort Ann;Fort Edward;Granville;Greenwich;Hampton;Hartford;Hebron;Hudson Falls;Jackson;Kingsbury;North Granville;Putnam;Salem;White Creek;Whitehall
NY|58|Arcadia;Butler;Clyde;Galen;Gananda;Huron;Lyons;Macedon;Marion;Newark;North Rose;Ontario;Palmyra;Pultneyville;Red Creek;Rose;Savannah;Sodus;Sodus Point;Walworth;Williamson;Wolcott
NY|59|Ardsley;Armonk;Bedford;Bedford Hills;Briarcliff Manor;Bronxville;Buchanan;Chappaqua;Cortlandt;Crompond;Croton-on-Hudson;Crugers;Dobbs Ferry;Eastchester;Elmsford;Fairview;Golden's Bridge;Greenburgh;Greenville;Harrison;Hartsdale;Hastings-on-Hudson;Hawthorne;Heritage Hills;Irvington;Jefferson Valley-Yorktown;Katonah;Lake Mohegan;Larchmont;Lewisboro;Lincolndale;Mamaroneck;Millwood;Montrose;Mount Kisco;Mount Pleasant;Mount Vernon;New Castle;New Rochelle;North Castle;North Salem;Ossining;Peekskill;Pelham;Pelham Manor;Pleasantville;Port Chester;Pound Ridge;Rye;Rye Brook;Scarsdale;Scotts Corners;Shenorock;Shrub Oak;Sleepy Hollow;Somers;Tarrytown;Thornwood;Tuckahoe;Valhalla;Verplanck;White Plains;Yonkers;Yorktown;Yorktown Heights
NY|60|Arcade;Bennington;Bliss;Castile;Covington;Eagle;Gainesville;Genesee Falls;Java;Middlebury;Orangeville;Perry;Pike;Sheldon;Silver Springs;Strykersville;Warsaw;Wethersfield;Wyoming
NY|61|Barrington;Benton;Dresden;Dundee;Italy;Jerusalem;Keuka Park;Middlesex;Milo;Penn Yan;Potter;Starkey;Torrey
OH|0|Bentonville;Bratton;Brush Creek;Cherry Fork;Franklin Township;Green Township;Jefferson Township;Liberty;Manchester;Manchester Township;Meigs;Monroe Township;Oliver;Peebles;Rome;Scott Township;Seaman;Sprigg;Stout;Tiffin Township;Wayne Township;West Union;Winchester
OH|1+31|Bluffton
OH|1+80|Delphos
OH|1|Amanda Township;American;Auglaize;Bath;Beaverdam;Cairo;Elida;Fort Shawnee;Gomer;Harrod;Jackson Township;Lafayette;Lima;Marion Township;Monroe Township;Perry Township;Richland;Shawnee Township;Spencer Township;Spencerville;Sugar Creek Township;Westminster
OH|2+37|Loudonville
OH|2|Ashland;Bailey Lakes;Cinnamon Lake;Clear Creek;Green Township;Hanover Township;Hayesville;Jackson Township;Jeromesville;Lake;Mifflin;Mifflin Township;Milton;Mohican;Montgomery Township;Nankin;Orange Township;Perry Township;Perrysville;Polk;Ruggles;Savannah;Sullivan;Troy Township;Vermillion
OH|3|Andover;Ashtabula;Austinburg;Cherry Valley;Colebrook;Conneaut;Denmark;Dorset;Edgewood;Geneva;Geneva-on-the-Lake;Harpersfield;Hartsgrove;Jefferson;Jefferson Township;Kingsville;Lenox;Monroe Township;Morgan;New Lyme;North Kingsville;Orwell;Pierpont;Plymouth Township;Richmond Township;Roaming Shores;Rock Creek;Rome Township;Saybrook;Saybrook-on-the-Lake;Sheffield Township;Trumbull;Wayne Township;Williamsfield;Windsor
OH|4+36|Buchtel
OH|4|Albany;Alexander;Ames;Amesville;Athens;Athens Township;Bern;Canaan;Carthage;Chauncey;Coolville;Dover Township;Glouster;Hockingport;Jacksonville;Lee;Lodi Township;Millfield;Nelsonville;New Marshfield;Rome Township;Stewart;The Plains;Trimble;Troy Township;Waterloo;York
OH|5+74|Minster
OH|5|Buckland;Clay;Cridersville;Duchouquet;German;Goshen Township;Jackson Township;Logan Township;Moulton;New Bremen;New Hampshire;New Knoxville;Noble;Pusheta;Salem Township;St. Johns;St. Marys;Union Township;Uniopolis;Wapakoneta;Washington;Wayne Township;Waynesfield
OH|6+29|Fairview
OH|6+40|Yorkville
OH|6+55|Wilson
OH|6|Bannock;Barnesville;Bellaire;Belmont;Bethesda;Blaine;Bridgeport;Brookside;Colerain;Flushing;Glencoe;Goshen Township;Holloway;Kirkwood;Lafferty;Lansing;Lloydsville;Martins Ferry;Mead;Morristown;Neffs;Pease;Powhatan Point;Pultney;Richland;Shadyside;Smith;Somerset Township;St. Clairsville;Union Township;Warren Township;Washington;Wayne Township;Wheeling;Wolfhurst;York
OH|7+35|Sardinia
OH|7|Aberdeen;Byrd;Clark;Eagle;Fayetteville;Franklin Township;Georgetown;Green Township;Hamersville;Higginsport;Huntington;Jackson Township;Jefferson Township;Lake Lorelei;Lake Waynoka;Lewis;Mount Orab;Perry Township;Pike;Pleasant;Ripley;Russellville;Scott Township;St. Martin;Sterling Township;Union Township;Washington
OH|8+30|Fairfield;Sharonville
OH|8+67|College Corner
OH|8+82|Middletown;Monroe
OH|8|Beckett Ridge;Darrtown;Fairfield Township;Four Bridges;Hamilton;Hanover Township;Jacksonburg;Lemon;Liberty;Madison Township;Milford Township;Millville;Morgan;New Miami;Olde West Chester;Oxford;Oxford Township;Reily;Ross;Ross Township;Seven Mile;Somerville;St. Clair;Trenton;Wayne Township;West Chester;Wetherington;Williamsdale;Woodsdale
OH|9+14+75|Minerva
OH|9+75|Magnolia
OH|9|Augusta;Brown;Carrollton;Center;Dellroy;East;Fox;Harrison Township;Lake Mohawk;Lee;Leesville;Loudon;Malvern;Monroe Township;Orange Township;Pekin;Perry Township;Rose;Sherrodsville;Union Township;Washington
OH|10|Adams;Christiansburg;Concord;Goshen Township;Harrison Township;Jackson Township;Johnson;Mad River;Mechanicsburg;Mutual;North Lewisburg;Rosewood;Rush;Salem Township;St. Paris;Union Township;Urbana;Wayne Township;Woodstock
OH|11+28|Clifton
OH|11|Bethel Township;Catawba;Crystal Lakes;Donnelsville;Enon;German;Green Meadows;Green Township;Harmony;Holiday Valley;Lawrenceville;Mad River;Madison Township;Medway;Moorefield;New Carlisle;North Hampton;Northridge;Park Layne;Pike;Pleasant;South Charleston;South Vienna;Springfield;Springfield Township;Tremont City
OH|12+30+82|Loveland
OH|12+30|Milford
OH|12|Amelia;Batavia;Bethel;Chilo;Day Heights;Felicity;Franklin Township;Goshen;Goshen Township;Jackson Township;Marathon;Miami;Miamiville;Monroe Township;Moscow;Mount Carmel;Mount Repose;Mulberry;Neville;New Richmond;Ohio;Owensville;Pierce;Stonelick;Summerside;Tate;Union Township;Washington;Wayne Township;Williamsburg;Withamsville
OH|13+35|Lynchburg
OH|13+82|Blanchester
OH|13|Adams;Chester;Clark;Clarksville;Green Township;Jefferson Township;Liberty;Marion Township;Martinsville;Midland;New Vienna;Port William;Richland;Sabina;Union Township;Vernon;Washington;Wayne Township;Wilmington;Wilson Township
OH|14+49|Columbiana;Damascus;Fairfield Township;Perry Township;Salem;Washingtonville
OH|14|Butler Township;Calcutta;Center;East Liverpool;East Palestine;East Rochester;Elkrun;Franklin Township;Glenmoor;Guilford Lake;Hanover Township;Hanoverton;Homeworth;Knox;La Croft;Lake Tomahawk;Leetonia;Lisbon;Liverpool;Madison Township;Middleton;Negley;New Waterford;Rogers;Salem Heights;Salem Township;Salineville;St. Clair;Summitville;Unity;Washington;Wayne Township;Wellsville;West;Yellow Creek
OH|15+37+78|Baltic
OH|15|Adams;Bedford Township;Bethlehem;Canal Lewisville;Clark;Conesville;Coshocton;Crawford;Franklin Township;Fresno;Jackson Township;Jefferson Township;Keene;Lafayette Township;Linton;Mill Creek;Monroe Township;Nellie;Newcastle;Oxford Township;Perry Township;Pike;Plainfield;Tiverton;Tuscarawas Township;Virginia;Warsaw;Washington;West Lafayette;White Eyes
OH|16+58+69|Galion
OH|16+69|Crestline
OH|16|Auburn;Bucyrus;Chatfield;Cranberry;Dallas;Holmes;Jackson Township;Jefferson Township;Liberty;Lykens;New Washington;North Robinson;Oceola;Polk Township;Sandusky Township;Sulphur Springs;Texas;Tiro;Tod;Vernon;Whetstone
OH|17+27|Hunting Valley
OH|17|Bay Village;Beachwood;Bedford;Bedford Heights;Bentleyville;Berea;Bratenahl;Brecksville;Broadview Heights;Brook Park;Brooklyn;Brooklyn Heights;Chagrin Falls;Cleveland;Cleveland Heights;Cuyahoga Heights;East Cleveland;Euclid;Fairview Park;Garfield Heights;Gates Mills;Glenwillow;Highland Heights;Highland Hills;Independence;Lakewood;Linndale;Lyndhurst;Maple Heights;Mayfield;Mayfield Heights;Middleburg Heights;Moreland Hills;Newburgh Heights;North Olmsted;North Randall;North Royalton;Oakwood;Olmsted;Olmsted Falls;Orange;Parma;Parma Heights;Pepper Pike;Richmond Heights;Rocky River;Seven Hills;Shaker Heights;Solon;South Euclid;Strongsville;University Heights;Valley View;Walton Hills;Warrensville Heights;Westlake;Woodmere
OH|18+53|Burkettsville
OH|18+54|Bradford
OH|18|Adams;Allen;Ansonia;Arcanum;Brown;Butler Township;Castine;Franklin Township;Gettysburg;Gordon;Greenville;Harrison Township;Hollansburg;Ithaca;Jackson Township;Liberty;Mississinawa;Monroe Township;Neave;New Madison;New Weston;North Star;Osgood;Palestine;Patterson Township;Pitsburg;Richland;Rossburg;Twin;Union City;Van Buren Township;Versailles;Wabash;Washington;Wayne Lakes;Wayne Township;York;Yorkshire
OH|19|Adams;Brunersburg;Defiance;Delaware Township;Farmer;Hicksville;Highland Township;Mark;Milford Township;Ney;Noble;Richland;Sherwood;Tiffin Township;Washington
OH|20+22+24|Columbus
OH|20+24+79|Dublin;Washington
OH|20+24|Westerville
OH|20|Ashley;Berkshire;Berlin Township;Brown;Concord;Delaware;Delaware Township;Galena;Genoa Township;Harlem;Kilbourne;Kingston Township;Liberty;Marlboro Township;Orange Township;Ostrander;Oxford Township;Porter;Powell;Radnor;Scioto;Shawnee Hills;Sunbury;Thompson;Trenton Township;Troy Township
OH|21+38+71|Bellevue
OH|21+38|Milan
OH|21+46|Vermilion
OH|21+71|Whites Landing
OH|21|Bay View;Berlin Heights;Berlin Township;Beulah Beach;Birmingham;Bloomingville;Castalia;Crystal Rock;Florence;Groton;Huron;Kelleys Island;Margaretta;Mitiwanga;Oxford Township;Perkins;Sandusky
OH|22+24+44|Reynoldsburg
OH|22+24|Canal Winchester;Lithopolis;Pickerington
OH|22+36|Hide-A-Way Hills
OH|22+44|Buckeye Lake
OH|22+64|Tarlton
OH|22|Amanda;Amanda Township;Baltimore;Berne;Bloom;Bremen;Carroll;Clearcreek;Fairfield Beach;Greenfield Township;Hamburg;Hocking;Lancaster;Liberty;Madison Township;Millersport;Pleasant;Pleasantville;Richland;Rush Creek;Rushville;Stoutsville;Sugar Grove;Thurston;Violet;Walnut;West Rushville
OH|23+64|New Holland
OH|23|Bloomingburg;Concord;Good Hope;Green Township;Jasper;Jefferson Township;Jeffersonville;Madison Township;Marion Township;Milledgeville;Octa;Paint;Pancoastburg;Perry Township;Union Township;Washington Court House;Wayne Township
OH|24+44|New Albany
OH|24+64|Harrisburg;Lockbourne
OH|24|Bexley;Blacklick Estates;Blendon;Brice;Brown;Clinton Township;Darbydale;Franklin Township;Gahanna;Grandview Heights;Grove City;Groveport;Hamilton Township;Hilliard;Huber Ridge;Jackson Township;Jefferson Township;Lake Darby;Lincoln Village;Madison Township;Marble Cliff;Mifflin Township;Minerva Park;Norwich Township;Obetz;Perry Township;Plain;Pleasant;Prairie;Riverlea;Sharon;Truro;Upper Arlington;Urbancrest;Valleyview;Whitehall;Worthington
OH|25+47|Swanton
OH|25|Ai;Amboy;Archbold;Chesterfield;Clinton Township;Delta;Dover Township;Fayette;Franklin Township;Fulton Township;German;Gorham;Lyons;Metamora;Pettisville;Pike;Royalton;Swan Creek;Tedrow;Wauseon;York
OH|26|Addison;Bidwell;Centerville;Cheshire;Clay;Crown City;Gallipolis;Green Township;Greenfield Township;Guyan;Harrison Township;Huntington;Kanauga;Morgan;Ohio;Perry Township;Raccoon;Rio Grande;Springfield Township;Thurman;Vinton;Walnut
OH|27|Aquilla;Auburn;Bainbridge Township;Bass Lake;Burton;Chardon;Chester;Chesterland;Claridon;Hambden;Huntsburg;Middlefield;Montville;Munson;Newbury;Parkman;Russell;South Russell;Thompson;Troy Township
OH|28+56|Centerville;Dayton;Kettering
OH|28|Bath;Beavercreek;Bellbrook;Bowersville;Caesarscreek;Cedarville;Fairborn;Jamestown;Jefferson Township;Miami;New Jasper;Ross Township;Silvercreek;Spring Valley;Sugarcreek Township;Wilberforce;Wright-Patterson AFB;Xenia;Yellow Springs
OH|29|Adams;Buffalo;Byesville;Cambridge;Center;Cumberland;Jackson Township;Jefferson Township;Kimbolton;Knox;Liberty;Londonderry;Lore City;Madison Township;Millwood;Monroe Township;Old Washington;Oxford Township;Pleasant City;Quaker City;Richland;Salesville;Senecaville;Spencer Township;Valley;Washington;Westland;Wheeling;Wills
OH|30+82|Loveland Park
OH|30|Addyston;Amberley;Anderson;Arlington Heights;Blue Ash;Blue Jay;Brecon;Bridgetown;Camp Dennison;Cherry Grove;Cheviot;Cincinnati;Cleves;Coldstream;Colerain;Columbia;Concorde Hills;Covedale;Crosby;Deer Park;Delhi;Delhi Hills;Delshire;Dent;Dry Ridge;Dry Run;Dunlap;Elizabethtown;Elmwood Place;Evendale;Fairfax;Finneytown;Forest Park;Forestville;Fruit Hill;Glendale;Golf Manor;Grandview;Green Township;Greenhills;Groesbeck;Harrison;Harrison Township;Highpoint;Hooven;Kenwood;Lincoln Heights;Lockland;Mack;Madeira;Madison Place;Mariemont;Miami;Miami Heights;Miamitown;Monfort Heights;Montgomery;Mount Healthy;Mount Healthy Heights;New Baltimore;New Burlington;New Haven;Newtown;North Bend;North College Hill;Northbrook;Northgate;Norwood;Plainville;Pleasant Hills;Pleasant Run;Pleasant Run Farm;Reading;Remington;Ridgewood;Rossmoyne;Salem Heights;Silverton;Sixteen Mile Stand;Skyline Acres;Springdale;Springfield Township;St. Bernard;Sycamore Township;Symmes;Taylor Creek;Terrace Park;The Village of Indian Hill;Turpin Hills;White Oak;Whitewater;Woodlawn;Wyoming
OH|31+73+86|Fostoria
OH|31|Allen;Amanda Township;Arcadia;Arlington;Benton Ridge;Biglick;Blanchard;Cass;Delaware Township;Eagle;Findlay;Jackson Township;Jenera;Liberty;Madison Township;Marion Township;McComb;Mount Blanchard;Mount Cory;Orange Township;Pleasant;Portage Township;Rawson;Union Township;Van Buren;Van Buren Township;Vanlue;Washington
OH|32+45|Ridgeway
OH|32|Ada;Alger;Blanchard;Buck;Cessna;Dola;Dudley;Dunkirk;Forest;Goshen Township;Hale;Jackson Township;Kenton;Liberty;Lynn;Marion Township;McDonald Township;McGuffey;Mount Victory;Patterson;Pleasant;Roundhead;Taylor Creek Township;Washington
OH|33+40|Adena
OH|33|Archer;Athens Township;Bowerston;Cadiz;Deersville;Franklin Township;Freeport;German;Green Township;Harrisville;Hopedale;Jewett;Monroe Township;Moorefield;New Athens;North;Nottingham;Rumley;Scio;Short Creek;Stock;Tippecanoe;Washington
OH|34|Bartlow;Damascus Township;Deshler;Flatrock Township;Florida;Freedom;Hamler;Harrison Township;Holgate;Liberty;Liberty Center;Malinta;Marion Township;McClure;Monroe Township;Napoleon;New Bavaria;Pleasant;Richfield Township;Ridgeville;Ridgeville Corners;Washington
OH|35+70|Greenfield
OH|35|Brushcreek;Buford;Clay;Concord;Dodson;Fairfield Township;Hamer;Highland;Highland Holiday;Hillsboro;Jackson Township;Leesburg;Liberty;Madison Township;Marshall;Mowrystown;New Market;Paint;Penn;Rocky Fork Point;Salem Township;Sinking Spring;Union Township;Washington;Whiteoak Township
OH|36|Benton;Carbon Hill;Falls;Good Hope Township;Green Township;Haydenville;Laurel;Laurelville;Logan;Marion Township;Murray City;Perry Township;Rockbridge;Salt Creek;Starr;Ward;Washington;West Logan
OH|37|Berlin;Berlin Township;Clark;Glenmont;Hardy;Holmesville;Killbuck;Knox;Lake Buckhorn;Mechanic;Millersburg;Monroe Township;Mount Hope;Nashville;Paint;Prairie;Richland;Ripley Township;Salt Creek;Walnut Creek;Washington;Winesburg
OH|38+69|Plymouth
OH|38|Bronson;Celeryville;Clarksfield;Collins;Fairfield Township;Fitchville;Greenfield Township;Greenwich;Hartland;Holiday Lakes;Lyme;Monroeville;New Haven;New London;North Fairfield;Norwalk;Norwich Township;Peru;Richmond Township;Ridgefield;Ripley Township;Sherman;Townsend;Wakeman;Willard
OH|39|Bloomfield;Coal;Coalton;Franklin Township;Hamilton Township;Jackson;Jackson Township;Jefferson Township;Liberty;Lick;Madison Township;Milton;Oak Hill;Scioto;Washington;Wellston
OH|40|Amsterdam;Bergholz;Bloomingdale;Brilliant;Brush Creek;Connorville;Cross Creek;Dillonvale;East Springfield;Empire;Irondale;Island Creek;Knox;Mingo Junction;Mount Pleasant;New Alexandria;Pottery Addition;Rayland;Richmond;Ross Township;Salem Township;Saline;Smithfield;Springfield Township;Steubenville;Stratton;Tiltonsville;Toronto;Warren Township;Wayne Township;Wells;Wintersville
OH|41+44|Utica
OH|41|Apple Valley;Berlin Township;Bladensburg;Brinkhaven;Brown;Butler Township;Centerburg;Clay;Clinton Township;College;Danville;Fredericktown;Gambier;Gann;Harrison Township;Hilliar;Howard;Jackson Township;Jefferson Township;Liberty;Martinsburg;Middlebury;Milford Township;Miller Township;Monroe Township;Morgan;Morris;Mount Vernon;Pike;Pleasant;South Mount Vernon;Union Township;Wayne Township
OH|42|Concord;Eastlake;Fairport Harbor;Grand River;Kirtland;Kirtland Hills;Lakeline;Leroy;Madison;Madison Township;Mentor;Mentor-on-the-Lake;North Madison;North Perry;Painesville;Perry;Perry Township;Timberlake;Waite Hill;Wickliffe;Willoughby;Willoughby Hills;Willowick
OH|43|Aid;Athalia;Burlington;Chesapeake;Coal Grove;Decatur;Elizabeth;Fayette Township;Hamilton Township;Hanging Rock;Ironton;Lawrence;Mason Township;Miller;Perry Township;Proctorville;Rome Township;South Point;Symmes;Union Township;Upper;Washington;Windsor
OH|44+59|Gratiot
OH|44|Alexandria;Beechwood Trails;Bennington;Bowling Green Township;Brownsville;Burlington Township;Croton;Eden;Etna;Fallsbury;Franklin Township;Granville;Granville South;Granville Township;Hanover;Hanover Township;Harbor Hills;Harrison Township;Hartford;Hartford Township;Heath;Hebron;Hopewell;Jacksontown;Jersey;Johnstown;Kirkersville;Liberty;Licking;Madison Township;Marne;Mary Ann;McKean;Monroe Township;Newark;Newton;Pataskala;Perry Township;St. Albans;St. Louisville;Union Township;Washington
OH|45|Belle Center;Bellefontaine;Bloomfield;Bokescreek;Chippewa Park;De Graff;East Liberty;Harrison Township;Huntsville;Jefferson Township;Lake;Lakeview;Lewistown;Liberty;McArthur Township;Miami;Monroe Township;Perry Township;Pleasant;Quincy;Richland;Rushcreek;Rushsylvania;Russells Point;Stokes;Union Township;Valley Hi;Washington;West Liberty;West Mansfield;Zane;Zanesfield
OH|46|Amherst;Avon;Avon Lake;Brighton;Brownhelm;Camden Township;Carlisle Township;Columbia;Eaton Estates;Eaton Township;Elyria;Grafton;Henrietta;Huntington;Kipton;LaGrange;Lorain;New Russia;North Ridgeville;Oberlin;Penfield;Pheasant Run;Pittsfield;Rochester;Sheffield;Sheffield Lake;Sheffield Township;South Amherst;Wellington
OH|47+61|Curtice
OH|47|Berkey;Harbor View;Harding;Holland;Jerusalem Township;Maumee;Monclova;Neapolis;Oregon;Ottawa Hills;Providence;Reno Beach;Richfield Township;Spencer Township;Springfield Township;Sylvania;Toledo;Washington;Waterville;Whitehouse
OH|48+79|Plain City
OH|48|Canaan;Choctaw Lake;Darby;Deer Creek;Fairfield Township;Jefferson Township;London;Midway;Monroe Township;Mount Sterling;Oak Run;Paint;Pike;Pleasant;Plumwood;Range;Somerford;South Solon;Stokes;Union Township;West Jefferson
OH|49+75|Alliance
OH|49+77|Mineral Ridge;Youngstown
OH|49|Austintown;Beaver Township;Beloit;Berlin Township;Boardman;Campbell;Canfield;Coitsville;Craig Beach;East Alliance;Ellsworth;Goshen Township;Green Township;Jackson Township;Lake Milton;Lowellville;Maple Ridge;Milton;New Middletown;New Springfield;North Lima;Petersburg;Poland;Sebring;Smith;Springfield Township;Struthers;Woodworth
OH|50|Big Island;Bowling Green Township;Caledonia;Claridon;Grand;Grand Prairie;Green Camp;La Rue;Marion;Marion Township;Montgomery Township;Morral;New Bloomington;Pleasant;Prospect;Richland;Salt Rock;Scott Township;Tully;Waldo
OH|51+84|Canaan;Creston;Rittman
OH|51|Brunswick;Brunswick Hills;Chatham;Chippewa Lake;Gloria Glens Park;Granger;Guilford;Harrisville Township;Hinckley;Homer;Lafayette Township;Litchfield;Liverpool;Lodi;Medina;Montville;Seville;Sharon;Sharon Center;Spencer;Spencer Township;Valley City;Wadsworth;Westfield;Westfield Center;York
OH|52|Bedford Township;Chester;Columbia;Lebanon Township;Letart;Middleport;Olive;Orange Township;Pomeroy;Racine;Rutland;Salem Township;Salisbury;Scipio;Sutton;Syracuse;Tuppers Plains
OH|53|Black Creek;Butler Township;Celina;Center;Chickasaw;Coldwater;Dublin Township;Fort Recovery;Franklin Township;Gibson;Granville Township;Hopewell;Jefferson Township;Liberty;Maria Stein;Marion Township;Mendon;Montezuma;Recovery;Rockford;St. Henry;Union Township;Washington
OH|54+56|Huber Heights;Union
OH|54|Bethel Township;Brandt;Brown;Casstown;Concord;Covington;Elizabeth;Fletcher;Laura;Lostcreek;Ludlow Falls;Monroe Township;Newberry;Newton;Piqua;Pleasant Hill;Potsdam;Springcreek;Staunton;Tipp City;Troy;Union Township;Washington;West Milton
OH|55|Adams;Antioch;Beallsville;Benton;Bethel Township;Center;Clarington;Franklin Township;Graysville;Green Township;Hannibal;Jackson Township;Jerusalem;Lee;Lewisville;Malaga;Miltonsburg;Ohio;Perry Township;Salem Township;Sardis;Seneca;Stafford;Summit;Sunsbury;Switzerland;Washington;Wayne Township;Woodsfield
OH|56+67|Verona
OH|56+82|Carlisle;Springboro
OH|56|Brookville;Butler Township;Clay;Clayton;Drexel;Englewood;Farmersville;Fort McKinley;German;Germantown;Harrison Township;Jackson Township;Jefferson Township;Miami;Miamisburg;Moraine;New Lebanon;Oakwood;Perry Township;Phillipsburg;Riverside;Trotwood;Vandalia;Washington;Wayne Township;West Carrollton
OH|57+63|Rose Farm
OH|57|Bloom;Bristol;Center;Chesterhill;Deerfield;Homer;Malta;Manchester Township;Marion Township;McConnelsville;Meigsville;Morgan;Penn;Stockport;Union Township;Windsor;York
OH|58|Bennington;Canaan;Candlewood Lake;Cardington;Chester;Chesterville;Congress Township;Edison;Franklin Township;Fulton;Gilead;Harmony;Hidden Lakes;Iberia;Lincoln;Marengo;Mount Gilead;North Bloomfield;Perry Township;Peru;South Bloomfield Township;Sparta;Troy Township;Washington;Westfield
OH|59+63|Roseville
OH|59|Adams;Adamsville;Blue Rock;Brush Creek;Cass;Clay;Dresden;Duncan Falls;East Fultonham;Falls;Frazeysburg;Fultonham;Harrison Township;Highland Township;Hopewell;Jackson Township;Jefferson Township;Licking;Madison Township;Meigs;Monroe Township;Muskingum;Nashport;New Concord;Newton;North Zanesville;Norwich;Perry Township;Philo;Pleasant Grove;Rich Hill;Salem Township;Salt Creek;South Zanesville;Springfield Township;Trinway;Union Township;Washington;Wayne Township;Zanesville
OH|60|Batesville;Beaver Township;Belle Valley;Brookfield;Buffalo Township;Caldwell;Center;Dexter City;Elk;Enoch;Jackson Township;Jefferson Township;Marion Township;Noble;Olive;Sarahsville;Seneca;Sharon;Stock;Summerfield;Wayne Township
OH|61+71|Elmore
OH|61|Allen;Bay;Benton;Carroll Township;Catawba Island;Clay;Clay Center;Danbury;Erie;Genoa;Harris;Lakeside;Marblehead;Oak Harbor;Port Clinton;Portage Township;Put-in-Bay;Rocky Ridge;Salem Township;Williston
OH|62+80|Scott
OH|62|Antwerp;Auglaize;Benton;Blue Creek;Broughton;Brown;Carryall;Cecil;Crane;Emerald;Grover Hill;Harrison Township;Haviland;Jackson Township;Latty;Melrose;Oakwood;Paulding;Payne;Washington
OH|63|Bearfield;Clayton Township;Coal;Corning;Crooksville;Glenford;Harrison Township;Hemlock;Hopewell;Jackson Township;Junction City;Madison Township;Monday Creek;Monroe Township;New Lexington;New Straitsville;Pike;Pleasant;Reading Township;Rendville;Salt Lick;Shawnee;Somerset;Thorn;Thornport;Thornville
OH|64|Ashville;Circleville;Commercial Point;Darby;Darbyville;Deercreek;Derby;Harrison Township;Jackson Township;Logan Elm Village;Madison Township;Monroe Township;Muhlenberg;Orient;Perry Township;Pickaway;Saltcreek;Scioto;South Bloomfield;Walnut;Washington;Wayne Township;Williamsport
OH|65|Beaver;Beaver Township;Benton;Camp Creek;Cynthiana;Jackson Township;Marion Township;Mifflin Township;Newton;Pebble;Pee Pee;Perry Township;Piketon;Scioto;Seal;Stockdale;Sunfish;Union Township;Waverly
OH|66+76|Mogadore;Tallmadge
OH|66|Atwater;Aurora;Brady Lake;Brimfield;Charlestown;Deerfield;Edinburg;Franklin Township;Freedom;Garrettsville;Hiram;Kent;Mantua;Nelson;Palmyra;Paris;Randolph;Ravenna;Rootstown;Shalersville;Streetsboro;Suffield;Sugar Bush Knolls;Windham
OH|67|Camden;Dixon;Eaton;Eldorado;Gasper;Gratis;Harrison Township;Israel;Jackson Township;Jefferson Township;Lake Lakengren;Lanier;Lewisburg;Monroe Township;New Paris;Somers;Twin;Washington;West Alexandria;West Elkton;West Manchester
OH|68|Belmore;Blanchard;Cloverdale;Columbus Grove;Continental;Dupont;Fort Jennings;Gilboa;Glandorf;Greensburg;Jackson Township;Jennings;Kalida;Leipsic;Liberty;Miller City;Monroe Township;Monterey;Ottawa;Ottoville;Palmer;Pandora;Perry Township;Pleasant;Riley;Sugar Creek Township;Union Township;Van Buren Township;Vaughnsville;West Leipsic
OH|69|Bellville;Bloominggrove;Butler;Butler Township;Cass;Franklin Township;Jackson Township;Jefferson Township;Lexington;Lucas;Madison Township;Mansfield;Mifflin Township;Monroe Township;Ontario;Perry Township;Plymouth Township;Roseland;Sandusky Township;Sharon;Shelby;Shiloh;Springfield Township;Troy Township;Washington;Weller;Worthington Township
OH|70|Adelphi;Andersonville;Bainbridge;Bourneville;Buckskin;Chillicothe;Clarksburg;Colerain;Concord;Deerfield;Frankfort;Franklin Township;Green Township;Harrison Township;Huntington;Jefferson Township;Kingston;Liberty;Massieville;Paint;Paxton;Richmond Dale;Scioto;South Salem;Springfield Township;Twin;Union Township
OH|71+73|Green Springs
OH|71|Ballville;Burgoon;Clyde;Fremont;Gibsonburg;Green Creek;Helena;Hessville;Jackson Township;Lindsey;Madison Township;Rice;Riley;Sandusky Township;Scott Township;Stony Prairie;Townsend;Vickery;Washington;Wightmans Grove;Woodville;York
OH|72|Bloom;Brush Creek;Clarktown;Clay;Franklin Furnace;Friendship;Green Township;Harrison Township;Jefferson Township;Lucasville;Madison Township;McDermott;Minford;Morgan;New Boston;Nile;Otway;Porter;Portsmouth;Rarden;Rosemount;Rush;Sciotodale;South Webster;Union Township;Valley;Vernon;Washington;West Portsmouth;Wheelersburg
OH|73+87|McCutchenville
OH|73|Adams;Attica;Bascom;Bettsville;Big Spring;Bloom;Bloomville;Clinton Township;Eden;Flat Rock;Fort Seneca;Hopewell;Jackson Township;Kansas;Liberty;Loudon;Melmore;New Riegel;Old Fort;Pleasant;Reed;Republic;Scipio;Seneca;Thompson;Tiffin;Venice
OH|74|Anna;Botkins;Clinton Township;Cynthian;Dinsmore;Fort Loramie;Franklin Township;Green Township;Jackson Center;Jackson Township;Kettlersville;Lockington;Loramie;McLean;Newport;Orange Township;Perry Township;Port Jefferson;Russia;Salem Township;Sidney;Turtle Creek;Van Buren Township;Washington
OH|75|Beach City;Bethlehem;Bolton;Brewster;Canal Fulton;Canton;East Canton;East Sparta;Greentown;Hartville;Hills and Dales;Jackson Township;Lake;Lawrence;Lexington Township;Limaville;Louisville;Marlboro;Marlboro Township;Massillon;Meyers Lake;Middlebranch;Navarre;Nimishillen;North Canton;North Industry;North Lawrence;Osnaburg;Paris;Perry Heights;Perry Township;Pike;Plain;Reedurban;Richville;Robertsville;Sandy;Sugar Creek Township;Tuscarawas Township;Uniontown;Washington;Waynesburg;Wilmot
OH|76+84|Norton
OH|76|Akron;Barberton;Bath;Boston;Boston Heights;Clinton;Copley;Coventry;Cuyahoga Falls;Fairlawn;Green;Hudson;Lakemore;Macedonia;Montrose-Ghent;Munroe Falls;New Franklin;Northfield;Northfield Center;Peninsula;Pigeon Creek;Portage Lakes;Reminderville;Richfield;Richfield Township;Sagamore Hills;Sawyerwood;Silver Lake;Springfield Township;Stow;Twinsburg;Twinsburg Heights
OH|77|Bazetta;Bloomfield;Bolindale;Braceville;Bristol;Brookfield;Brookfield Center;Champion;Champion Heights;Churchill;Cortland;Farmington;Fowler;Girard;Greene;Gustavus;Hartford Township;Hilltop;Howland;Howland Center;Hubbard;Johnston;Kinsman;Kinsman Center;Leavittsburg;Liberty;Lordstown;Maplewood Park;Masury;McDonald;McKinley Heights;Mecca;Mesopotamia;Morgandale;Newton;Newton Falls;Niles;Orangeville;South Canal;Southington;Vernon;Vienna;Vienna Center;Warren;Warren Township;Weathersfield;West Farmington;West Hill;Yankee Lake
OH|78|Auburn;Barnhill;Bolivar;Bucks;Clay;Dennison;Dover;Dover Township;Dundee;Fairfield Township;Franklin Township;Gnadenhutten;Goshen Township;Jefferson Township;Lawrence;Midvale;Mill;Mineral City;New Philadelphia;Newcomerstown;Oxford Township;Parral;Perry Township;Port Washington;Roswell;Rush;Salem Township;Sandy;Sandyville;Stone Creek;Strasburg;Sugar Creek Township;Sugarcreek;Tuscarawas;Uhrichsville;Union Township;Warren Township;Warwick;Washington;Wayne Township;Wilkshire Hills;York;Zoar
OH|79|Allen;Claibourne;Darby;Dover Township;Jackson Township;Jerome;Leesburg Township;Liberty;Magnetic Springs;Marysville;Milford Center;Millcreek;New California;Paris;Raymond;Richwood;Taylor;Union Township;Unionville Center;Washington;York
OH|80|Convoy;Elgin;Harrison Township;Hoaglin;Jackson Township;Jennings;Liberty;Middle Point;Ohio City;Pleasant;Ridge;Tully;Union Township;Van Wert;Venedocia;Washington;Willshire;Wren;York
OH|81|Brown;Clinton Township;Eagle;Elk;Hamden;Harrison Township;Jackson Township;Knox;Madison Township;McArthur;Richland;Swan;Vinton Township;Wilkesville;Zaleski
OH|82|Butlerville;Clear Creek;Corwin;Deerfield;Five Points;Franklin;Franklin Township;Hamilton Township;Harlan;Harveysburg;Hunter;Kings Mills;Landen;Lebanon;Maineville;Mason;Massie;Morrow;Pleasant Plain;Roachester;Salem Township;South Lebanon;Turtlecreek;Union Township;Washington;Wayne Township;Waynesville
OH|83|Adams;Aurelius;Barlow;Belpre;Beverly;Decatur;Devola;Dunham;Fairfield Township;Fearing;Grandview Township;Independence Township;Lawrence;Liberty;Little Hocking;Lowell;Lower Salem;Ludlow;Macksburg;Marietta;Matamoras;Muskingum;Newport;Palmer;Reno;Salem Township;Vincent;Warren Township;Waterford;Watertown;Wesley
OH|84|Apple Creek;Baughman;Burbank;Chester;Chippewa;Clinton Township;Congress;Congress Township;Dalton;Doylestown;East Union;Franklin Township;Fredericksburg;Green Township;Kidron;Marshallville;Milton;Mount Eaton;New Pittsburg;Orrville;Paint;Plain;Salt Creek;Shreve;Smithville;Sterling;Sugar Creek Township;Wayne Township;West Salem;Wooster
OH|85|Alvordton;Blakeslee;Brady;Bridgewater;Bryan;Center;Edgerton;Edon;Florence;Holiday City;Jefferson Township;Kunkle;Lake Seneca;Madison Township;Mill Creek;Montpelier;Nettle Lake;Northwest;Pioneer;Pulaski;Springfield Township;St. Joseph;Stryker;Superior;West Unity
OH|86|Bairdstown;Bloom;Bloomdale;Bowling Green;Bradner;Center;Custar;Cygnet;Freedom;Grand Rapids;Haskins;Henry;Hoytville;Jackson Township;Jerry City;Lake;Liberty;Luckey;Middleton;Millbury;Milton;Milton Center;Montgomery Township;North Baltimore;Northwood;Pemberville;Perry Township;Perrysburg;Plain;Portage;Portage Township;Risingsun;Rossford;Rudolph;Stony Ridge;Tontogany;Troy Township;Walbridge;Washington;Wayne;Webster;West Millgrove;Weston
OH|87|Antrim;Carey;Crane;Crawford;Eden;Harpster;Jackson Township;Kirby;Marseilles;Mifflin Township;Nevada;Pitt;Richland;Ridge;Salem Township;Sycamore;Sycamore Township;Tymochtee;Upper Sandusky;Wharton
OK|0|Baron;Bell;Bunch;Cave Spring;Chance;Cherry Tree;Chewey;Christie;Elm Grove;Elohim City;Fairfield;Greasy;Honey Hill;Lyons Switch;Mulberry;Old Green;Peavine;Piney;Proctor;Rocky Mountain;Stilwell;Titanic;Watts;Wauhillau;West Peavine;Westville;Zion
OK|1|Aline;Amorita;Burlington;Byron;Carmen;Cherokee;Goltry;Helena;Jet;Lambert;Nescatunga
OK|2|Atoka;Bentley;Caney;Lane;Stringtown;Tushka;Wardville
OK|3|Beaver;Forgan;Gate;Knowles;Little Ponderosa;Turpin
OK|4+64|Sweetwater
OK|4|Carter;Elk City;Erick;Sayre;Texola
OK|5+7|Hydro
OK|5+8|Geary
OK|5|Canton;Eagle City;Greenfield;Hitchcock;Homestead;Longdale;Okeene;Watonga
OK|6|Achille;Albany;Armstrong;Bennington;Blue;Bokchito;Caddo;Calera;Cartwright;Colbert;Durant;Hendrix;Kemp;Kenefic;Mead;Platter;Sand Point;Silo;Utica
OK|7|Anadarko;Apache;Binger;Bridgeport;Carnegie;Cement;Cyril;Eakly;Fort Cobb;Gracemont;Hinton;Lookeba;Washita
OK|8+13+54+62|Oklahoma City
OK|8+36|Okarche;Piedmont
OK|8|Calumet;Cedar Lake;El Reno;Mustang;Union City;Yukon
OK|9|Ardmore;Dickson;Fox;Gene Autry;Healdton;Lone Grove;Ratliff City;Springer;Tatums;Wilson
OK|10+20|Oaks;Rocky Ford
OK|10+50|Fort Gibson;Norwood
OK|10|Barber;Briggs;Caney Ridge;Cookson;Dry Creek;Eldon;Etta;Gideon;Grandview;Hulbert;Johnson Prairie;Keys;Lost City;Lowrey;Moodys;Park Hill;Peggs;Pettit;Pumpkin Hollow;Shady Grove;Sparrowhawk;Steely Hollow;Tahlequah;Tenkiller;Teresita;Welling;Woodall;Zeb
OK|11|Boswell;Fort Towson;Grant;Hugo;Sawyer;Soper;Swink
OK|12|Boise City;Felt;Kenton;Keyes
OK|13+46|Purcell
OK|13|Etowah;Lexington;Moore;Noble;Norman;Slaughterville
OK|14+34|Bromide
OK|14|Centrahoma;Clarita;Coalgate;Cottonwood;Lehigh;Phillips;Tupelo
OK|15+70|Chattanooga
OK|15|Cache;Edgewater Park;Elgin;Faxon;Fletcher;Geronimo;Indiahoma;Lake Ellsworth Addition;Lakeside Village;Lawton;Lawtonka Acres;Medicine Park;Sterling
OK|16|Devol;Randlett;Temple;Walters
OK|17+20+45|Ketchum
OK|17+45|Langley
OK|17|Big Cabin;Bluejacket;Vinita;Welch;White Oak
OK|18+40|Stroud
OK|18+55|Mounds
OK|18+58+71|Mannford
OK|18+59|Drumright
OK|18+71|Oakhurst;Sapulpa
OK|18|Bristow;Depew;Kellyville;Kiefer;Lawrence Creek;Milfay;Oilton;Olive;Shamrock;Slick
OK|19+64|Hammon
OK|19+74|Clinton
OK|19|Arapaho;Butler;Custer City;Thomas;Weatherford
OK|20+45|Kenwood
OK|20|Bernice;Brush Creek;Bull Hollow;Cayuga;Cleora;Cloud Creek;Colcord;Copeland;Deer Lick;Dennis;Dodge;Dripping Springs;Drowning Creek;Flint Creek;Grove;Jay;Kansas;Leach;New Eucha;Oak Hill-Piney;Old Eucha;Sycamore;Tagg Flats;Twin Oaks;West Siloam Springs;White Water;Zena
OK|21+43|Seiling
OK|21|Camargo;Fay;Leedey;Oakwood;Putnam;Taloga;Vici
OK|22|Arnett;Fargo;Gage;Shattuck
OK|23|Bison;Breckenridge;Carrier;Covington;Douglas;Drummond;Enid;Fairmont;Garber;Hillsdale;Hunter;Kremlin;Lahoma;North Enid;Waukomis
OK|24+46|Maysville
OK|24+49|Davis
OK|24|Elmore City;Erin Springs;Foster;Hennepin;Katie;Lindsay;Paoli;Pauls Valley;Stratford;Wynnewood
OK|25+46|Blanchard
OK|25|Alex;Amber;Bradley;Bridge Creek;Chickasha;Middleberg;Minco;Ninnekah;Norge;Pocasset;Rush Springs;Tuttle;Verden
OK|26|Deer Creek;Jefferson;Lamont;Manchester;Medford;Nash;Pond Creek;Renfrow;Wakita
OK|27|Granite;Mangum;Willow
OK|28|Gould;Hollis
OK|29|Buffalo;Laverne;May;Rosston;Selman
OK|30|Enterprise;Hoyt;Keota;Kinta;Lequire;McCurtain;Stigler;Tamaha;Whitefield
OK|31+61|Allen
OK|31|Atwood;Calvin;Dustin;Gerty;Holdenville;Horntown;Lamar;Spaulding;Stuart;Wetumka;Yeager
OK|32|Altus;Blair;East Duke;Eldorado;Elmer;Friendship;Headrick;Martha;Olustee
OK|33|Addington;Cornish;Hastings;Ringling;Ryan;Sugden;Terral;Waurika
OK|34|Bee;Coleman;Connerville;Earl;Emet;Mannsville;Milburn;Mill Creek;Pontotoc;Ravia;Reagan;Tishomingo;Wapanucka
OK|35|Blackwell;Braman;Kaw City;Kildare;Nardin;Newkirk;Peckham;Ponca City;Tonkawa;Tonkawa Tribal Housing;White Eagle
OK|36+41|Cashion
OK|36|Dover;Hennessey;Kingfisher;Loyal
OK|37|Cooperton;Gotebo;Hobart;Lone Wolf;Mountain Park;Mountain View;Roosevelt;Snyder
OK|38+39|Fanshawe
OK|38|Gowen;Panola;Red Oak;Wilburton
OK|39|Arkoma;Bokoshe;Cameron;Cowlington;Fort Coffee;Heavener;Hodgen;Howe;Le Flore;Monroe;Panama;Pocola;Poteau;Rock Island;Shady Point;Spiro;Talihina;Whitesboro;Wister
OK|40+62|Prague
OK|40|Agra;Carney;Chandler;Davenport;Fallis;Kendrick;Meeker;Sparks;Tryon;Warwick;Wellston
OK|41+59|Mulhall;Orlando
OK|41|Cedar Valley;Cimarron City;Coyle;Crescent;Crescent Springs;Guthrie;Langston;Lovell;Marshall;Meridian;Seward;Twin Lakes
OK|42|Burneyville;Greenville;Leon;Marietta;Thackerville
OK|43|Ames;Chester;Cleo Springs;Fairview;Isabella;Meno;Ringwood
OK|44|Cumberland;Kingston;Lebanon;Little City;Madill;McBride;New Woodville;Oakland
OK|45|Adair;Ballou;Cedar Crest;Chouteau;Disney;Grand Lake Towne;Hoot Owl;Iron Post;Little Rock;Locust Grove;Mazie;Murphy;Pensacola;Pin Oak Acres;Pryor Creek;Pump Back;Rose;Salina;Sams Corner;Snake Creek;Spavinaw;Sportmans Shores;Sportsmen Acres;Strang;Wickliffe
OK|46|Byars;Cole;Dibble;Goldsby;Newcastle;Rosedale;Washington;Wayne
OK|47|Broken Bow;Eagletown;Garvin;Golden;Haworth;Hochatown;Idabel;Millerton;Smithville;Valliant;Wright City
OK|48|Checotah;Duchess Landing;Eufaula;Hanna;Hitchita;Rentiesville;Shady Grove;Stidham;Texanna
OK|49|Dougherty;Hickory;Sulphur
OK|50|Boynton;Braggs;Briartown;Council Hill;Haskell;Keefton;Muskogee;Oktaha;Porum;River Bottom;Sand Hill;Simms;Sour John;Summit;Taft;Wainwright;Warner;Webbers Falls
OK|51|Billings;Lucien;Marland;Morrison;Perry;Red Rock;Sumner
OK|52|Delaware;Lenapah;New Alluwe;Nowata;South Coffeyville;Wann;Watova
OK|53+55|Okmulgee
OK|53|Bearden;Boley;Castle;Clearview;IXL;Okemah;Paden;Weleetka;Welty
OK|54|Arcadia;Bethany;Choctaw;Del City;Edmond;Forest Park;Harrah;Jones;Lake Aluma;Luther;Midwest City;Nichols Hills;Nicoma Park;Smith Village;Spencer;The Village;Valley Brook;Warr Acres;Woodlawn Park
OK|55+71|Liberty
OK|55|Beggs;Bryant;Dewar;Grayson;Henryetta;Hoffman;Morris;Preston;Schulter;Winchester
OK|56+65+71+72|Tulsa
OK|56+71|Sand Springs;Skiatook;Sperry
OK|56+73|Bartlesville
OK|56|Avant;Barnsdall;Bowring;Burbank;Fairfax;Foraker;Grainola;Hominy;McCord;Nelagoney;Osage;Pawhuska;Pershing;Prue;Shidler;Webb City;Whippoorwill;Wynona
OK|57|Afton;Commerce;Dotyville;Fairland;Miami;Narcissa;North Miami;Peoria;Quapaw;Wyandotte
OK|58+59|Quay
OK|58|Blackburn;Cleveland;Hallett;Jennings;Maramec;Oak Grove;Pawnee;Ralston;Skedee;Terlton;Westport
OK|59|Cushing;Glencoe;Ingalls;Mehan;Perkins;Ripley;Stillwater;Yale
OK|60|Adamson;Alderson;Arpelar;Ashland;Bache;Blanco;Bug Tussle;Canadian;Canadian Shores;Carlton Landing;Crowder;Haileyville;Hartshorne;Haywood;Indianola;Kiowa;Krebs;Longtown;McAlester;Pittsburg;Quinton;Savanna;Scipio
OK|61|Ada;Byng;Fittstown;Fitzhugh;Francis;Latta;Pickett;Roff;Stonewall;Vanoss
OK|62+66|Maud
OK|62|Asher;Bethel Acres;Brooksville;Dale;Earlsboro;Johnson;Macomb;McLoud;Pink;Shawnee;St. Louis;Tecumseh;Tribbey;Wanette
OK|63|Albion;Antlers;Clayton;Finley;Moyers;Nashoba;Rattan;Tuskahoma
OK|64|Cheyenne;Durham;Reydon;Strong City
OK|65+71|Collinsville;Owasso
OK|65+72|Catoosa;Fair Oaks
OK|65|Bushyhead;Chelsea;Claremore;Foyil;Gregory;Inola;Justice;Limestone;Oologah;Sequoyah;Talala;Tiawah;Valley Park;Verdigris
OK|66|Bowlegs;Cromwell;Dixon;Konawa;Lima;Sasakwa;Seminole;Wewoka
OK|67|Akins;Badger Lee;Belfonte;Blackgum;Box;Brent;Brushy;Carlisle;Dwight Mission;Evening Shade;Flute Springs;Gans;Gore;Hanson;Long;Marble City;Moffett;Muldrow;Nicut;Notchietown;Paradise Hill;Pinhook Corner;Redbird Smith;Remy;Roland;Sallisaw;Short;Stoney Point;Vian
OK|68|Bray;Central High;Comanche;Duncan;Empire City;Loco;Marlow;Sunray;Velma
OK|69|Adams;Baker;Goodwell;Guymon;Hardesty;Hooker;Hough;Optima;Texhoma;Tyrone
OK|70|Davidson;Frederick;Grandfield;Hollister;Loveland;Manitou;Tipton
OK|71+72|Bixby;Broken Arrow
OK|71|Glenpool;Jenks;Leonard;Lotsee;Turley
OK|72|Clarksville;Coweta;Mallard Bay;Okay;Porter;Redbird;Rocky Point;Taylor Ferry;Toppers;Tullahassee;Wagoner;Whitehorn Cove
OK|73|Copan;Dewey;Ochelata;Ramona;Vera
OK|74|Bessie;Burns Flat;Canute;Colony;Corn;Dill City;Foss;New Cordell;Rocky;Sentinel
OK|75|Alva;Avard;Capron;Dacoma;Freedom;Hopeton;Waynoka
OK|76|Fort Supply;Mooreland;Mutual;Quinlan;Sharon;Woodward
OR|0+11|Greenhorn
OR|0|Baker City;Haines;Halfway;Huntington;Richland;Sumpter;Unity
OR|1+21|Albany
OR|1|Adair Village;Alpine;Alsea;Bellfountain;Blodgett;Corvallis;Kings Valley;Monroe;Philomath;Summit
OR|2+25+33|Lake Oswego;Portland
OR|2+25|Milwaukie
OR|2+33|Rivergrove;Tualatin;Wilsonville
OR|2|Barlow;Beavercreek;Boring;Canby;Damascus;Estacada;Gladstone;Government Camp;Happy Valley;Jennings Lodge;Johnson City;Molalla;Mount Hood Villages;Mulino;Oak Grove;Oatfield;Oregon City;Rhododendron;Sandy;Stafford;West Linn
OR|3|Astoria;Cannon Beach;Gearhart;Jeffers Gardens;Knappa;River Point;Seaside;Svensen;Warrenton;Westport
OR|4|Clatskanie;Columbia City;Deer Island;Prescott;Rainier;Scappoose;St. Helens;Vernonia;Warren
OR|5|Bandon;Barview;Bunker Hill;Coos Bay;Coquille;Glasgow;Lakeside;Myrtle Point;North Bend;Powers;Saunders Lake
OR|6|Juniper Canyon;Ochoco West;Prineville;Prineville Lake Acres
OR|7|Brookings;Gold Beach;Harbor;Langlois;Nesika Beach;Pistol River;Port Orford;Wedderburn
OR|8+15|Crooked River Ranch
OR|8|Bend;Black Butte Ranch;Deschutes River Woods;Eagle Crest;La Pine;Pronghorn;Redmond;Seventh Mountain;Sisters;Sunriver;Terrebonne;Tetherow;Three Rivers;Tumalo
OR|9|Canyonville;Days Creek;Dillard;Drain;Elkton;Fair Oaks;Gardiner;Glendale;Glide;Green;Lookingglass;Melrose;Myrtle Creek;Oakland;Reedsport;Riddle;Roseburg;Roseburg North;Sutherlin;Tri-City;Winchester Bay;Winston;Yoncalla
OR|10|Arlington;Condon;Lonerock
OR|11|Canyon City;Dayville;Granite;John Day;Long Creek;Monument;Mount Vernon;Prairie City;Seneca
OR|12|Burns;Crane;Hines
OR|13|Cascade Locks;Hood River;Mount Hood;Odell;Parkdale
OR|14|Ashland;Butte Falls;Central Point;Eagle Point;Foots Creek;Gold Hill;Jacksonville;Medford;Phoenix;Prospect;Rogue River;Ruch;Shady Cove;Talent;Trail;White City;Wimer
OR|15|Camp Sherman;Culver;Madras;Metolius;Warm Springs
OR|16|Cave Junction;Grants Pass;Kerby;Merlin;New Hope;O'Brien;Redwood;Selma;Takilma;Williams
OR|17|Altamont;Beatty;Beaver Marsh;Bly;Bonanza;Chemult;Chiloquin;Crescent;Crescent Lake;Falcon Heights;Fort Klamath;Gilchrist;Keno;Klamath Falls;Malin;Merrill;Oregon Shores;Rocky Point;Running Y Ranch;Sprague River
OR|18|Lakeview;New Pine Creek;Paisley;Plush;Silver Lake
OR|19|Cheshire;Coburg;Cottage Grove;Creswell;Dexter;Dunes City;Elmira;Eugene;Florence;Heceta Beach;Jasper;Junction City;Lowell;Mapleton;Marcola;Oakridge;River Road;Santa Clara;Springfield;Trent;Veneta;Westfir
OR|20|Bayshore;Depoe Bay;Lincoln Beach;Lincoln City;Neotsu;Newport;Rose Lodge;San Marine;Siletz;Toledo;Waldport;Yachats
OR|21+23|Gates;Idanha;Mill City
OR|21|Brownsville;Cascadia;Crabtree;Crawfordsville;Halsey;Harrisburg;Holley;Lacomb;Lebanon;Lyons;Millersburg;Peoria;Scio;Shedd;Sodaville;South Lebanon;Sweet Home;Tangent;Waterloo;West Scio
OR|22|Adrian;Annex;Brogan;Harper;Jordan Valley;Juntura;Nyssa;Ontario;Vale
OR|23+26|Salem
OR|23|Aumsville;Aurora;Brooks;Butteville;Detroit;Donald;Four Corners;Gervais;Hayesville;Hubbard;Jefferson;Keizer;Labish Village;Marion;Mehama;Mount Angel;Scotts Mills;Silverton;St. Paul;Stayton;Sublimity;Turner;Woodburn
OR|24|Boardman;Heppner;Ione;Irrigon;Lexington
OR|25+33|Cedar Mill;West Haven-Sylvan
OR|25|Dunthorpe;Fairview;Gresham;Maywood Park;Orient;Troutdale;Wood Village
OR|26+35|Fort Hill;Grand Ronde;Willamina
OR|26|Dallas;Eola;Falls City;Independence;Monmouth;Rickreall
OR|27|Biggs Junction;Grass Valley;Moro;Rufus;Wasco
OR|28|Barnesdale;Bay City;Bayside Gardens;Beaver;Cape Meares;Cloverdale;Garibaldi;Hebo;Idaville;Manzanita;Neahkahnie;Nehalem;Neskowin;Netarts;Oceanside;Pacific City;Pleasant Valley;Rockaway Beach;Tillamook;Wheeler
OR|29|Adams;Athena;Cayuse;Echo;Gopher Flats;Green Meadows;Helix;Hermiston;Kirkpatrick;McKay;Meacham;Milton-Freewater;Mission;Pendleton;Pilot Rock;Riverside;Stanfield;Tutuilla;Ukiah;Umapine;Umatilla;Weston
OR|30|Cove;Elgin;Imbler;Island City;La Grande;North Powder;Summerville;Union
OR|31|Enterprise;Joseph;Lostine;Wallowa;Wallowa Lake
OR|32|Antelope;Chenoweth;Dufur;Maupin;Mosier;Pine Grove;Pine Hollow;Rowena;Shaniko;Sportsmans Park;The Dalles;Tygh Valley;Wamic
OR|33+35|Gaston
OR|33|Aloha;Banks;Beaverton;Bethany;Bull Mountain;Cedar Hills;Cherry Grove;Cornelius;Dilley;Durham;Forest Grove;Garden Home-Whitford;Hillsboro;King City;Marlene Village;Metzger;North Plains;Oak Hills;Raleigh Hills;Rockcreek;Sherwood;Tigard;West Slope
OR|34|Fossil;Mitchell;Spray
OR|35|Amity;Carlton;Dayton;Dundee;Lafayette;McMinnville;Newberg;Sheridan;Yamhill
PA|0|Abbottstown;Arendtsville;Aspers;Bendersville;Berwick Township;Biglerville;Bonneauville;Butler Township;Carroll Valley;Cashtown;Conewago;Cumberland;East Berlin;Fairfield;Franklin Township;Freedom Township;Gardners;Germany;Gettysburg;Hamilton;Hamiltonban;Hampton;Heidlersburg;Highland;Hunterstown;Huntington;Idaville;Lake Heritage;Lake Meade;Latimore;Liberty Township;Littlestown;McKnightstown;McSherrystown;Menallen;Mount Joy Township;Mount Pleasant Township;New Oxford;Orrtanna;Oxford Township;Reading Township;Straban;Table Rock;Tyrone Township;Union;York Springs
PA|1+62|McDonald
PA|1+64|Trafford
PA|1|Aleppo;Allison Park;Aspinwall;Avalon;Bairdford;Bakerstown;Baldwin;Bell Acres;Bellevue;Ben Avon;Ben Avon Heights;Bethel Park;Blawnox;Boston;Brackenridge;Braddock;Braddock Hills;Bradford Woods;Brentwood;Bridgeville;Carnegie;Carnot-Moon;Castle Shannon;Chalfant;Cheswick;Churchill;Clairton;Clinton;Collier;Coraopolis;Crafton;Crescent;Curtisville;Dormont;Dravosburg;Duquesne;East Deer;East McKeesport;East Pittsburgh;Edgewood;Edgeworth;Elizabeth;Elizabeth Township;Emsworth;Enlow;Etna;Fawn;Findlay;Forest Hills;Forward;Fox Chapel;Franklin Park;Frazer Township;Gibsonia;Glassport;Glen Osborne;Glenfield;Glenshaw;Green Tree;Greenock;Hampton Township;Harmar;Harrison;Harwick;Haysville;Heidelberg;Homestead;Imperial;Indiana Township;Ingram;Jefferson Hills;Kennedy;Kilbuck;Leet;Leetsdale;Liberty;Lincoln;Marshall;McCandless;McKees Rocks;McKeesport;Millvale;Monroeville;Moon;Mount Lebanon;Mount Oliver;Munhall;Neville;Noblestown;North Braddock;North Fayette;North Versailles;O'Hara;Oakdale;Oakmont;Ohio;Penn Hills;Pennsbury Village;Pine;Pitcairn;Pittsburgh;Pleasant Hills;Plum;Port Vue;Rankin;Rennerdale;Reserve;Richland Township;Robinson Township;Ross;Rosslyn Farms;Russellton;Scott;Sewickley;Sewickley Heights;Sewickley Hills;Shaler;Sharpsburg;South Fayette;South Park;South Versailles;Springdale;Stowe Township;Sturgeon;Swissvale;Tarentum;Thornburg;Turtle Creek;Upper St. Clair;Verona;Versailles;Wall;West Deer;West Elizabeth;West Homestead;West Mifflin;West View;Whitaker;White Oak;Whitehall;Wilkins;Wilkinsburg;Wilmerding
PA|2|Apollo;Applewold;Atwood;Bethel Township;Boggs;Bradys Bend;Burrell;Cadogan;Cowanshannock;Dayton;East Franklin;Elderton;Ford City;Ford Cliff;Freeport;Gilpin;Hovey;Kiskimere;Kiskiminetas;Kittanning;Leechburg;Lenape Heights;Madison Township;Mahoning;Manor Township;Manorville;North Apollo;North Buffalo;North Vandergrift;Orchard Hills;Parker;Parks;Perry;Pine;Pleasant View;Plumcreek;Rayburn;Redbank;Rural Valley;South Bend;South Bethlehem;South Buffalo;Sugarcreek Township;Templeton;Valley;Washington Township;Wayne Township;West Franklin;West Hills;West Kittanning;Worthington
PA|3+36|Ellwood City;Frisco
PA|3|Aliquippa;Ambridge;Baden;Beaver;Beaver Falls;Big Beaver;Bridgewater;Brighton;Center;Chippewa;Conway;Darlington;Daugherty;East Rochester;Eastvale;Economy;Fallston;Frankfort Springs;Franklin Township;Freedom;Georgetown;Glasgow;Greene;Hanover Township;Harmony Township;Hazen;Homewood;Hookstown;Hopewell Township;Independence;Industry;Koppel;Marion Township;Midland;Monaca;New Brighton;New Galilee;New Sewickley;North Sewickley;Ohioville;Patterson;Patterson Heights;Potter;Pulaski;Raccoon;Rochester;Shippingport;South Beaver;South Heights;Vanport;West Mayfield;White
PA|4|Bedford;Bloomfield Township;Broad Top;Coaldale;Colerain;Cumberland Valley;Defiance;Earlston;East Providence;East St. Clair;Everett;Harrison;Hopewell;Hopewell Township;Hyndman;Juniata;Kimmel;King;Liberty Township;Lincoln Township;Londonderry;Mann;Manns Choice;Monroe Township;Napier;New Paris;Pavia;Pleasantville;Rainsburg;Saxton;Schellsburg;Snake Spring;South Woodbury;Southampton;St. Clairsville;Stonerstown;West Providence;West St. Clair;Woodbury;Woodbury Township
PA|5+35|Adamstown;Morgantown
PA|5|Albany;Alleghenyville;Alsace;Alsace Manor;Amity;Amity Gardens;Bally;Baumstown;Bechtelsville;Bern;Bernville;Bethel;Bethel Township;Birdsboro;Blandon;Bowers;Boyertown;Brecknock;Caernarvon;Centerport;Centre;Colebrookdale;Colony Park;Cumru;Dauberville;District;Douglass;Douglassville;Dryville;Earl;Edenburg;Exeter Township;Fleetwood;Flying Hills;Fox Chase;Frystown;Gibraltar;Gouglersville;Greenfields;Greenwich;Grill;Hamburg;Heidelberg Township;Hereford;Jacksonwald;Jefferson Township;Kempton;Kenhorst;Kutztown;Kutztown University;Laureldale;Leesport;Lenhartsville;Lincoln Park;Longswamp;Lorane;Lower Alsace;Lower Heidelberg;Lyons;Maidencreek;Marion Township;Maxatawny;Mertztown;Mohnton;Mohrsville;Montrose Manor;Mount Aetna;Mount Penn;Muhlenberg;Muhlenberg Park;New Berlinville;New Jerusalem;New Morgan;New Schaefferstown;North Heidelberg;Oley;Ontelaunee;Penn State Berks;Penn Township;Pennside;Pennwyn;Perry;Pike;Reading;Rehrersburg;Reiffton;Richmond;Riverview Park;Robeson;Robesonia;Rockland;Ruscombmanor;Schubert;Shartlesville;Shillington;Shoemakersville;Sinking Spring;South Heidelberg;South Temple;Spring;Spring Ridge;Springmont;St. Lawrence;Stony Creek Mills;Stouchsburg;Strausstown;Temple;Tilden;Topton;Tulpehocken;Union;Upper Bern;Upper Tulpehocken;Virginville;Walnuttown;Washington Township;Wernersville;West Hamburg;West Lawn;West Reading;West Wyomissing;Whitfield;Windsor Township;Womelsdorf;Wyomissing
PA|6+10|Tunnelhill
PA|6|Allegheny;Altoona;Antis;Bald Eagle;Bellwood;Blair;Blue Knob;Brooks Mill;Canan Station;Canoe Creek;Carson Valley;Catharine;Charlottsville;Clappertown;Claysburg;Cotton Town;Cove Forge;Cross Keys;Culp;Curryville;Dumb Hundred;Duncansville;East Altoona;East Freedom;East Sharpsburg;Elberta;Eldorado;Fisherville;Foot of Ten;Fort Fetter;Fostoria;Franklin Forge;Frankstown;Fredericksburg;Freedom Township;Friesville;Ganister;Geeseytown;Gray;Grazierville;Greenfield;Greenwood;Henrietta;Hollidaysburg;Homewood at Martinsburg;Huston;Ironville;Jugtown;Juniata;Juniata Gap;Klahr;Lakemont;Larke;Leamersville;Linds Crossing;Logan;Loop;Martinsburg;Martinsburg Junction;McKee;Mill Run;Moores Mill;Nealmont;Newry;North Woodbury;Northwood;Olivia;Ore Hill;Oreminea;Penn Farms;Pinecroft;Point View;Puzzletown;Reese;Reightown;Reservoir;Roaring Spring;Robeson Extension;Roots;Royer;Shelltown;Shellytown;Sickles Corner;Skelp;Ski Gap;Smith Corner;Snyder;Spring Drive Mobile Home Park;Sproul;Sunbrook;Sylvan Hills;Taylor Township;Tipton;Tyrone;Tyrone Forge;Tyrone Township;Vail;Vicksburg;Williamsburg;Woodbury Township;Wopsononock;Yellow Springs
PA|7|Alba;Albany;Armenia;Asylum;Athens;Athens Township;Burlington;Canton;Canton Township;Columbia Township;Franklin Township;Granville Township;Greens Landing;Herrick;LeRaysville;Leroy;Litchfield;Monroe;Monroe Township;New Albany;North Towanda;Orwell;Overton;Pike;Ridgebury;Rome;Rome Township;Sayre;Sheshequin;Smithfield Township;South Creek;South Waverly;Springfield;Standing Stone;Stevens Township;Sylvania;Terry;Towanda;Troy;Troy Township;Tuscarora Township;Ulster;Warren Township;Wells;West Burlington;Wilmot;Windham;Wyalusing;Wysox
PA|8+45|Telford
PA|8|Bedminster;Bensalem;Bridgeton;Bristol;Brittany Farms-The Highlands;Buckingham;Chalfont;Churchville;Cornwells Heights;Croydon;Doylestown;Dublin;Durham;East Rockhill;Eddington;Fairless Hills;Falls;Feasterville;Haycock;Hilltown;Hulmeville;Ivyland;Langhorne;Langhorne Manor;Levittown;Lower Makefield;Lower Southampton;Middletown Township;Milford Square;Milford Township;Morrisville;New Britain;New Hope;Newtown;Newtown Grant;Newtown Township;Nockamixon;Northampton Township;Penndel;Perkasie;Plumstead;Plumsteadville;Quakertown;Richboro;Richland Township;Richlandtown;Riegelsville;Sellersville;Silverdale;Solebury;Spinnerstown;Springfield;Tinicum;Trevose;Trumbauersville;Tullytown;Upper Makefield;Upper Southampton;Village Shires;Warminster;Warminster Heights;Warrington;Warwick;West Rockhill;Woodbourne;Woodside;Wrightstown;Yardley
PA|9|Adams;Allegheny;Brady;Bruin;Buffalo;Butler;Butler Township;Callery;Center;Cherry;Cherry Valley;Chicora;Clay Township;Clearfield Township;Clinton Township;Concord;Connoquenessing;Cranberry;Donegal Township;East Butler;Eau Claire;Evans City;Fairview;Fairview Township;Forward;Franklin Township;Harmony;Harrisville;Homeacre-Lyndora;Jackson;Jefferson Township;Karns City;Lake Arthur Estates;Lancaster Township;Marion Township;Mars;Meadowood;Mercer Township;Meridian;Middlesex;Muddy Creek;Nixon;Oak Hills;Oakland Township;Parker Township;Penn Township;Petrolia;Portersville;Prospect;Saxonburg;Seven Fields;Shanor-Northvue;Slippery Rock;Slippery Rock Township;Slippery Rock University;Summit;Valencia;Venango Township;Washington Township;West Liberty;West Sunbury;Winfield Township;Worth;Zelienople
PA|10|Adams;Allegheny;Ashville;Barr;Beaverdale;Belmont;Blacklick Township;Blandburg;Brownstown;Cambria;Carrolltown;Cassandra;Chest;Chest Springs;Clearfield Township;Colver;Conemaugh;Cresson;Croyle;Daisytown;Dale;Dean;Dunlo;East Carroll;East Conemaugh;East Taylor;Ebensburg;Ehrenfeld;Elder;Elim;Ferndale;Franklin;Gallitzin;Geistown;Hastings;Jackson;Johnstown;Lilly;Lorain;Loretto;Lower Yoder;Middle Taylor;Mundys Corner;Munster;Nanty-Glo;Northern Cambria;Patton;Portage;Portage Township;Reade;Revloc;Richland Township;Salix;Sankertown;Scalp Level;Sidman;South Fork;Southmont;Spring Hill;St. Michael;Stonycreek;Summerhill;Summerhill Township;Susquehanna;University of Pittsburgh Johnstown;Upper Yoder;Vinco;Vintondale;Washington Township;West Carroll;West Taylor;Westmont;Westwood;White;Wilmore
PA|11|Driftwood;Emporium;Gibson;Grove;Lumber;Portage Township;Shippen
PA|12+44|Indian Mountain Lake
PA|12|Albrightsville;Banks;Beaver Meadows;Bowmanstown;East Penn;East Side;Franklin Township;Holiday Pocono;Jim Thorpe;Kidder;Lansford;Lausanne;Lehigh;Lehighton;Lower Towamensing;Mahoning;Nesquehoning;Packer;Palmerton;Parryville;Penn Forest;Summit Hill;Towamensing;Towamensing Trails;Tresckow;Weatherly;Weissport;Weissport East
PA|13|Aaronsburg;Baileyville;Bellefonte;Benner;Blanchard;Boalsburg;Boggs;Burnside Township;Casanova;Centre Hall;Clarence;Coburn;College;Continental Courts;Curtin;Eagle Creek;Eagleville;Ferguson;Gregg;Haines;Halfmoon;Harris;Holters Crossing;Houserville;Howard;Hublersburg;Huston;Jacksonville;Julian;Lemont;Liberty Township;Madisonburg;Marion Township;Miles;Milesburg;Millheim;Mingoville;Monument;Moose Run;Moshannon;Mount Eagle;Nittany;North Philipsburg;Orviston;Park Forest Village;Patton Township;Penn Township;Peru;Philipsburg;Pine Glen;Pine Grove Mills;Pleasant Gap;Port Matilda;Potter;Potters Mills;Ramblewood;Rebersburg;Runville;Rush;Sandy Ridge;Snow Shoe;South Philipsburg;Spring;Spring Mills;State College;Stormstown;Taylor Township;Toftrees;Union;Unionville;Walker;Woodward;Worth;Yarnell;Zion
PA|14+22|Chadds Ford;Cheyney University;Dilworthtown
PA|14|Atglen;Avondale;Berwyn;Birmingham Township;Caln;Charlestown;Chesterbrook;Coatesville;Cochranville;Devon;Downingtown;Eagle;Eagleview;East Bradford;East Brandywine;East Caln;East Coventry;East Fallowfield;East Goshen;East Marlborough;East Nantmeal;East Nottingham;East Pikeland;East Vincent;East Whiteland;Easttown;Elk;Elverson;Exton;Franklin Township;Frazer;Glenmoore;Hamorton;Hayti;Highland;Honey Brook;Kenilworth;Kennett;Kennett Square;Kimberton;Lincoln University;Lionville;London Britain;London Grove;Londonderry;Lower Oxford;Malvern;Marshallton;Modena;New Garden;New London;Newlin;North Coventry;Nottingham;Oxford;Paoli;Parkesburg;Penn Township;Pennsbury;Phoenixville;Pocopson;Pomeroy;Pughtown;Sadsbury;Sadsburyville;Schuylkill;South Coatesville;South Coventry;South Pottstown;Spring City;Thornbury;Thorndale;Toughkenamon;Tredyffrin;Upper Oxford;Upper Uwchlan;Uwchlan;Valley;Wallace;Warwick;West Bradford;West Brandywine;West Caln;West Chester;West Fallowfield;West Goshen;West Grove;West Marlborough;West Nantmeal;West Nottingham;West Pikeland;West Sadsbury;West Vincent;West Whiteland;Westtown;Westwood;Willistown
PA|15+60|Emlenton
PA|15|Ashland Township;Beaver Township;Brady;Callensburg;Clarion;Crown;East Brady;Elk;Farmington Township;Foxburg;Hawthorn;Highland;Knox;Knox Township;Leeper;Licking;Limestone;Madison Township;Marianne;Millcreek Township;Monroe Township;New Bethlehem;Paint Township;Perry;Piney;Porter;Redbank;Richland Township;Rimersburg;Salem;Shippenville;Sligo;St. Petersburg;Strattanville;Toby;Tylersburg;Vowinckel;Washington Township
PA|16+32|Falls Creek
PA|16|Allport;Beccaria;Bell;Bigler;Bloom;Boggs;Bradford Township;Brady;Brisbin;Burnside;Burnside Township;Chest;Chester Hill;Clearfield;Coalport;Cooper;Covington;Curwensville;Decatur;DuBois;Ferguson;Girard Township;Glen Hope;Goshen;Graham;Grampian;Grassflat;Greenwood Township;Gulich;Hawk Run;Houtzdale;Huston;Hyde;Irvona;Jordan;Karthaus;Knox Township;Kylertown;Lawrence Township;Mahaffey;Morris;Morrisdale;New Washington;Newburg;Osceola Mills;Penn Township;Pike;Pine;Plymptonville;Ramey;Sandy;Treasure Lake;Troutville;Union;Wallaceton;West Decatur;Westover;Woodward Township
PA|17+40|Rauchtown
PA|17|Allison Township;Avis;Bald Eagle Township;Beech Creek;Castanea;Chapman Township;Clintondale;Colebrook;Crawford;Dunnstable;Dunnstown;East Keating;Farwell;Flemington;Gallagher;Greene;Grugan;Lamar;Leidy;Lock Haven;Logan;Loganton;McElhattan;Mill Hall;North Bend;Noyes;Pine Creek;Porter;Renovo;Rote;Salona;South Renovo;Tylersville;Wayne Township;West Keating;Woodward Township;Woolrich
PA|18+53|Ashland;Locustdale
PA|18|Almedia;Aristes;Beaver Township;Benton;Benton Township;Berwick;Bloomsburg;Briar Creek;Buckhorn;Catawissa;Centralia;Cleveland;Conyngham Township;Espy;Eyers Grove;Fernville;Fishing Creek;Foundryville;Franklin Township;Greenwood Township;Hemlock;Iola;Jackson;Jamison City;Jerseytown;Lightstreet;Lime Ridge;Locust;Madison Township;Main;Mainville;Mifflin Township;Mifflinville;Millville;Montour;Mount Pleasant Township;North Centre;Numidia;Orange;Orangeville;Pine;Roaring Creek;Rohrsburg;Rupert;Scott;Slabtown;South Centre;Stillwater;Sugarloaf;Waller;Wilburton Number One;Wilburton Number Two
PA|19|Adamsville;Athens Township;Atlantic;Beaver Township;Bloomfield Township;Blooming Valley;Cambridge;Cambridge Springs;Canadohta Lake;Centerville;Cochranton;Conneaut;Conneaut Lake;Conneaut Lakeshore;Conneautville;Cussewago;East Fairfield;East Fallowfield;East Mead;Fairfield Township;Fredericksburg;Geneva;Greenwood Township;Guys Mills;Harmonsburg;Hartstown;Hayfield;Hydetown;Kerrtown;Lincolnville;Linesville;Meadville;North Shenango;Oil Creek;Pine;Pymatuning Central;Pymatuning North;Pymatuning South;Randolph;Riceville;Richmond;Rockdale;Rome Township;Sadsbury;Saegertown;South Shenango;Sparta;Spartansburg;Spring;Springboro;Steuben;Summerhill Township;Summit;Titusville;Townville;Troy Township;Union;Venango;Venango Township;Vernon;Wayne Township;West Fallowfield;West Mead;West Shenango;Woodcock
PA|20+27|Shippensburg
PA|20|Boiling Springs;Camp Hill;Carlisle;Carlisle Barracks;Cooke;Dickinson;East Pennsboro;Enola;Hampden;Hopewell Township;Lemoyne;Lower Allen;Lower Frankford;Lower Mifflin;Mechanicsburg;Messiah College;Middlesex;Monroe Township;Mount Holly Springs;New Cumberland;New Kingstown;Newburg;Newville;North Middleton;North Newton;Penn Township;Plainfield;Schlusser;Shippensburg University;Shiremanstown;Silver Spring;South Middleton;South Newton;Southampton;Upper Allen;Upper Frankford;Upper Mifflin;West Fairview;West Pennsboro;Wormleysburg
PA|21|Berrysburg;Bressler;Colonial Park;Conewago;Dauphin;Derry Township;East Hanover;Elizabethville;Enhaut;Gratz;Halifax;Harrisburg;Hershey;Highspire;Hummelstown;Jackson;Jefferson Township;Lawnton;Lenkerville;Linglestown;Londonderry;Lower Paxton;Lower Swatara;Lykens;Middle Paxton;Middletown;Mifflin Township;Millersburg;Oberlin;Palmdale;Paxtang;Paxtonia;Penbrook;Pillow;Progress;Reed;Royalton;Rush;Rutherford;Skyline View;South Hanover;Steelton;Susquehanna;Swatara;Union Deposit;Upper Paxton;Washington Township;Wayne Township;West Hanover;Wiconisco;Wiconsico;Williams;Williamstown
PA|22+45|Ardmore;Bryn Mawr;Haverford College;Rosemont;Villanova
PA|22|Aldan;Aston;Bethel Township;Boothwyn;Brookhaven;Broomall;Chester;Chester Heights;Clifton Heights;Collingdale;Colwyn;Concord;Darby;Drexel Hill;East Lansdowne;Eddystone;Edgmont;Folcroft;Folsom;Glenolden;Haverford;Lansdowne;Lima;Linwood;Lower Chichester;Marcus Hook;Marple;Media;Middletown Township;Millbourne;Morton;Nether Providence;Newtown Township;Norwood;Parkside;Prospect Park;Radnor;Ridley;Ridley Park;Rose Valley;Rutledge;Sharon Hill;Springfield;St. Davids;Swarthmore;Thornbury;Tinicum;Trainer;Upland;Upper Chichester;Upper Darby;Upper Providence;Village Green-Green Ridge;Wayne;Woodlyn;Yeadon
PA|23|Benezette;Byrnedale;Force;Fox;Highland;Horton;James City;Jay;Johnsonburg;Jones;Kersey;Millstone;Ridgway;Spring Creek;St. Marys;Weedville;Wilcox
PA|24|Albion;Amity;Avonia;Behrend;Concord;Conneaut;Corry;Cranesville;Edinboro;Elgin;Elk Creek;Erie;Fairview Township;Franklin Township;Girard;Girard Township;Greene;Greenfield;Harborcreek;Lake City;Lawrence Park;LeBoeuf;McKean;Mill Village;Millcreek Township;North East;Northwest Harborcreek;Penn State Erie;Platea;Springfield;Summit;Union;Union City;Venango Township;Washington Township;Waterford;Wattsburg;Wayne Township;Wesleyville
PA|25+55|Seven Springs
PA|25+64|Lynnwood-Pricedale
PA|25|Allison;Arnold City;Bear Rocks;Belle Vernon;Brownsville;Buffington;Bullskin;Chalkhill;Connellsville;Dawson;Dunbar;East Uniontown;Edenborn;Everson;Fairchance;Fairhope;Farmington;Fayette City;Franklin Township;Georges;German;Grindstone;Henry Clay;Hiller;Hopwood;Jefferson Township;Leith-Hatfield;Lemont Furnace;Lower Tyrone;Luzerne Township;Markleysburg;Masontown;Menallen;Naomi;Newell;Nicholson Township;North Union;Ohiopyle;Oliver;Perry;Perryopolis;Point Marion;Redstone;Republic;Ronco;Rowes Run;Saltlick;Smithfield;Smock;South Connellsville;South Union;South Uniontown;Springfield;Springhill Township;Star Junction;Stewart;Uniontown;Upper Tyrone;Vanderbilt;Washington Township;Wharton
PA|26|Barnett;Green;Harmony Township;Hickory Township;Howe;Jenks;Kingsley;Marienville;Tionesta
PA|27|Antrim;Blue Ridge Summit;Chambersburg;Fannett;Fayetteville;Fort Loudon;Greencastle;Greene;Guilford;Hamilton;Letterkenny;Lurgan;Marion;Mercersburg;Metal;Mont Alto;Montgomery Township;Orrstown;Pen Mar;Peters;Quincy;Rouzerville;Scotland;Southampton;St. Thomas;State Line;Warren Township;Washington Township;Wayne Heights;Waynesboro
PA|28|Ayr;Belfast Township;Bethel Township;Brush Creek;Dublin Township;Licking Creek;McConnellsburg;Needmore;Taylor Township;Thompson Township;Todd;Union;Valley-Hi;Wells
PA|29|Aleppo;Bobtown;Brave;Carmichaels;Center;Clarksville;Crucible;Cumberland;Dry Tavern;Dunkard;Fairdale;Franklin Township;Freeport Township;Gilmore;Gray Township;Greene;Greensboro;Jackson;Jefferson;Jefferson Township;Mapletown;Mather;Monongahela Township;Morgan;Morris;Mount Morris;Nemacolin;New Freeport;Perry;Rices Landing;Richhill;Rogersville;Springhill Township;Washington Township;Wayne Township;Waynesburg;West Waynesburg;Whiteley;Wind Ridge
PA|30|Alexandria;Barree;Birmingham;Brady;Broad Top City;Carbon;Cass;Cassville;Clay Township;Coalmont;Cromwell;Dublin Township;Dudley;Franklin Township;Henderson;Hopewell Township;Huntingdon;Jackson;Juniata;Lincoln Township;Logan;Mapleton;Marklesburg;McConnellstown;Mill Creek;Miller;Morris;Mount Union;Oneida Township;Orbisonia;Penn Township;Petersburg;Porter;Rockhill;Saltillo;Shade Gap;Shirley;Shirleysburg;Smithfield Township;Springfield;Spruce Creek;Tell;Three Springs;Todd;Union;Walker;Warriors Mark;West;Wood
PA|31|Alverda;Armagh;Armstrong;Banks;Black Lick;Black Lick Township;Blairsville;Brush Valley;Buffington Township;Burrell;Canoe;Center;Cherry Tree;Cherryhill;Chevy Chase Heights;Clymer;Commodore;Conemaugh;Coral;Creekside;Dixonville;East Mahoning;East Wheatfield;Ernest;Glen Campbell;Graceton;Grant;Green;Heilwood;Homer City;Indiana;Jacksonville;Lucerne Mines;Marion Center;Montgomery Township;North Mahoning;Pine;Plumville;Rayne;Robinson;Rossiter;Saltsburg;Shelocta;Smicksburg;South Mahoning;Washington Township;West Mahoning;West Wheatfield;White;Young
PA|32|Barnett;Beaver Township;Bell;Big Run;Brockway;Brookville;Clover;Corsica;Crenshaw;Eldred Township;Gaskill;Heath;Henderson;Knox Township;McCalmont;Oliver Township;Perry;Pine Creek;Polk Township;Porter;Punxsutawney;Reynoldsville;Ringgold;Rose;Snyder;Summerville;Sykesville;Timblin;Union;Warsaw;Washington Township;Winslow;Worthville;Young
PA|33+54|Richfield
PA|33|Beale;Delaware;East Salem;East Waterford;Fayette;Fermanagh;Greenwood Township;Lack;McAlisterville;Mexico;Mifflin;Mifflintown;Milford Township;Monroe Township;Port Royal;Spruce Hill;Susquehanna;Thompsontown;Turbett;Tuscarora Township;Walker
PA|34+63|Big Bass Lake
PA|34|Archbald;Benton Township;Blakely;Carbondale;Chinchilla;Clarks Green;Clarks Summit;Clifton;Covington;Dalton;Dickson City;Dunmore;Eagle Lake;Elmhurst;Fell;Glenburn;Greenfield;Jefferson Township;Jermyn;Jessup;La Plume;Madison Township;Mayfield;Moosic;Moscow;Mount Cobb;Newton;North Abington;Old Forge;Olyphant;Ransom;Roaring Brook;Scott;Scranton;Simpson;South Abington;Spring Brook;Taylor;Thornhurst;Throop;Vandling;Waverly;West Abington
PA|35|Akron;Bainbridge;Bart;Bird-in-Hand;Blue Ball;Bowmansville;Brecknock;Brickerville;Caernarvon;Christiana;Churchtown;Clay;Clay Township;Colerain;Columbia;Conestoga;Conoy;Denver;Drumore;Earl;East Cocalico;East Donegal;East Drumore;East Earl;East Hempfield;East Lampeter;East Petersburg;Eden;Elizabeth Township;Elizabethtown;Ephrata;Falmouth;Farmersville;Fivepointville;Fulton;Gap;Goodville;Gordonville;Hopeland;Intercourse;Kirkwood;Lampeter;Lancaster;Lancaster Township;Landisville;Leacock;Leola;Lititz;Little Britain;Manheim;Manheim Township;Manor Township;Marietta;Martic;Maytown;Millersville;Mount Joy;Mount Joy Township;Mountville;New Holland;Paradise;Paradise Township;Penn Township;Penryn;Pequea;Providence;Quarryville;Rapho;Reamstown;Refton;Reinholds;Rheems;Ronks;Rothsville;Sadsbury;Salisbury Township;Salunga;Schoeneck;Smoketown;Soudersburg;Stevens;Strasburg;Swartzville;Terre Hill;Upper Leacock;Wakefield;Warwick;Washington Boro;West Cocalico;West Donegal;West Earl;West Hempfield;West Lampeter;Willow Street;Witmer
PA|36|Bessemer;Chewton;Ellport;Enon Valley;Frizzleburg;Hickory Township;Little Beaver;Mahoning;Neshannock;New Beaver;New Bedford;New Castle;New Castle Northwest;New Wilmington;North Beaver;Oakwood;Perry;Plain Grove;Pulaski;S.N.P.J.;Scott;Shenango;Slippery Rock Township;South New Castle;Taylor Township;Union;Volant;Wampum;Washington Township;Wayne Township;West Pittsburg;Wilmington
PA|37|Annville;Avon;Bethel Township;Campbelltown;Cleona;Cold Spring;Cornwall;East Hanover;Fort Indiantown Gap;Fredericksburg;Hebron;Heidelberg Township;Jackson;Jonestown;Lebanon;Lebanon South;Millcreek Township;Mount Gretna;Mount Gretna Heights;Myerstown;Newmanstown;North Annville;North Cornwall;North Lebanon;North Londonderry;Palmyra;Pleasant Hill;Quentin;Richland;Sand Hill;Schaefferstown;South Annville;South Lebanon;South Londonderry;Swatara;Timber Hills;Union;West Cornwall;West Lebanon
PA|38+47|Bethlehem
PA|38|Alburtis;Allentown;Ancient Oaks;Breinigsville;Catasauqua;Cementon;Cetronia;Coopersburg;Coplay;DeSales University;Dorneyville;Egypt;Emmaus;Fountain Hill;Fullerton;Hanover Township;Heidelberg Township;Hokendauqua;Laurys Station;Lower Macungie;Lower Milford;Lowhill;Lynn;Macungie;New Tripoli;North Whitehall;Salisbury Township;Schnecksville;Slatedale;Slatington;South Whitehall;Stiles;Trexlertown;Upper Macungie;Upper Milford;Upper Saucon;Washington Township;Weisenberg;Wescosville;Whitehall Township
PA|39+53|Nuremberg
PA|39|Ashley;Avoca;Bear Creek;Bear Creek Village;Beech Mountain Lakes;Black Creek;Browntown;Buck;Butler Township;Chase;Conyngham;Conyngham Township;Courtdale;Dallas;Dennison;Dorrance;Dupont;Duryea;East Berwick;Edwardsville;Exeter;Exeter Township;Fairmount;Fairview Township;Forty Fort;Foster;Franklin Township;Freeland;Glen Lyon;Hanover Township;Harleigh;Harveys Lake;Hazle;Hazleton;Hickory Hills;Hilldale;Hollenback;Hudson;Hughestown;Hunlock;Huntington;Inkerman;Jackson;Jeddo;Jenkins;Kingston;Laflin;Lake;Larksville;Lattimer;Laurel Run;Lehman;Luzerne;Misericordia University;Mocanaqua;Mountain Top;Nanticoke;Nescopeck;New Columbus;Newport Township;Nuangola;Pardeesville;Penn Lake Park;Pikes Creek;Pittston;Plains;Plymouth;Plymouth Township;Pringle;Rice;Ross;Salem;Shavertown;Sheatown;Shickshinny;Silkworth;Slocum;Sugar Notch;Sugarloaf;Swoyersville;Trucksville;Union;Upper Exeter;Wanamie;Warrior Run;West Hazleton;West Nanticoke;West Pittston;West Wyoming;Weston;White Haven;Wilkes-Barre;Wright;Wyoming;Yatesville
PA|40|Anthony;Armstrong;Bastress;Brady;Brown;Cascade;Clinton Township;Cogan House;Cummings;Duboistown;Eldred Township;Fairfield Township;Faxon;Franklin Township;Gamble;Garden View;Hepburn;Hughesville;Jackson;Jersey Shore;Jordan;Kenmar;Lewis;Limestone;Loyalsock;Lycoming;McHenry;McIntyre;McNett;Mifflin Township;Mill Creek Township;Montgomery;Montoursville;Moreland;Muncy;Muncy Creek;Nippenose;Old Lycoming;Oval;Penn Township;Piatt;Picture Rocks;Pine;Plunketts Creek;Porter;Salladasburg;Shrewsbury Township;South Williamsport;Susquehanna;Upper Fairfield;Washington Township;Watson;Williamsport;Wolf;Woodward Township
PA|41|Annin;Bradford;Bradford Township;Ceres;Corydon;Eldred;Eldred Township;Foster;Foster Brook;Hamilton;Hamlin;Kane;Keating;Lafayette;Lewis Run;Liberty Township;Mount Jewett;Norwich;Otto;Port Allegany;Rew;Sergeant;Smethport;University of Pittsburgh Bradford;Wetmore
PA|42|Clark;Coolspring;Deer Creek;Delaware;East Lackawannock;Fairview Township;Farrell;Findley;Fredonia;French Creek;Greene;Greenville;Grove City;Hempfield;Hermitage;Jackson;Jackson Center;Jamestown;Jefferson Township;Lackawannock;Lake;Lake Latonka;Liberty Township;Mercer;Mill Creek Township;New Lebanon;New Vernon;Otter Creek;Perry;Pine;Pymatuning;Reynolds Heights;Salem;Sandy Creek;Sandy Lake;Sharon;Sharpsville;Sheakleyville;Shenango;South Pymatuning;Springfield;Stoneboro;Sugar Grove Township;West Middlesex;West Salem;Wheatland;Wilmington;Wolf Creek;Worth
PA|43|Alfarata;Allensville;Armagh Township;Atkinson Mills;Barrville;Belleville;Bratton;Brown;Burnham;Cedar Crest;Church Hill;Decatur;Derry Township;Granville;Granville Township;Highland Park;Juniata Terrace;Kistler;Lewistown;Longfellow;Lumber City;Maitland;Mattawana;McVeytown;Menno;Milroy;Newton Hamilton;Oliver Township;Potlicker Flats;Reedsville;Siglerville;Strodes Mills;Union;Wagner;Wayne Township;Yeagertown
PA|44+51|Saw Creek
PA|44+63|Gouldsboro
PA|44|Arlington Heights;Barrett;Brodheadsville;Chestnuthill Township;Coolbaugh;Delaware Water Gap;East Stroudsburg;Effort;Eldred Township;Emerald Lakes;Hamilton;Jackson;Middle Smithfield;Mount Pocono;Mountainhome;Paradise Township;Penn Estates;Pocono;Pocono Pines;Polk Township;Price;Ross;Saylorsburg;Sierra View;Smithfield Township;Stroud;Stroudsburg;Sun Valley;Tobyhanna;Tunkhannock Township
PA|45|Abington;Ambler;Arcadia University;Audubon;Bala Cynwyd;Blue Bell;Bridgeport;Bryn Athyn;Cheltenham;Cheltenham Village;Collegeville;Conshohocken;Douglass;Eagleville;East Greenville;East Norriton;Elkins Park;Evansburg;Flourtown;Fort Washington;Franconia;Gilbertsville;Glenside;Green Lane;Halfway House;Harleysville;Hatboro;Hatfield;Horsham;Jenkintown;King of Prussia;Kulpsville;Lansdale;Limerick;Lower Frederick;Lower Gwynedd;Lower Merion;Lower Moreland;Lower Pottsgrove;Lower Providence;Lower Salford;Maple Glen;Marlborough;McKinley;Merion Station;Mont Clare;Montgomery Township;Montgomeryville;Narberth;New Hanover;Norristown;North Wales;Oreland;Penn Wynne;Pennsburg;Perkiomen;Plymouth Meeting;Plymouth Township;Pottsgrove;Pottstown;Red Hill;Rockledge;Roslyn;Royersford;Salford;Sanatoga;Schwenksville;Skippack;Souderton;Spring House;Spring Mount;Springfield;Stowe;Swedeland;Towamencin;Trappe;Trooper;Upper Dublin;Upper Frederick;Upper Gwynedd;Upper Hanover;Upper Merion;Upper Moreland;Upper Pottsgrove;Upper Providence;Upper Salford;West Conshohocken;West Norriton;West Pottsgrove;Whitemarsh;Whitpain;Willow Grove;Worcester;Woxall;Wyncote;Wyndmoor
PA|46|Anthony;Cooper;Danville;Derry Township;Liberty Township;Limestone;Mahoning;Mayberry;Valley;Washingtonville;West Hemlock
PA|47|Ackermanville;Allen;Bangor;Bath;Belfast;Bushkill;Chapman;Cherryville;Chestnut Hill;East Allen;East Bangor;Eastlawn Gardens;Easton;Forks;Freemansburg;Glendon;Hanover Township;Hellertown;Lehigh;Lower Mount Bethel;Lower Nazareth;Lower Saucon;Martins Creek;Moore;Morgan Hill;Nazareth;North Catasauqua;Northampton;Old Orchard;Palmer;Palmer Heights;Pen Argyl;Plainfield Township;Portland;Raubsville;Roseto;Stockertown;Tatamy;Upper Mount Bethel;Upper Nazareth;Walnutport;Washington Township;West Easton;Williams;Wilson;Wind Gap
PA|48|Atlas;Coal;Dalmatia;Delaware;Dewart;East Cameron;East Chillisquaque;Elysburg;Fairview-Ferndale;Herndon;Jackson;Jordan;Kapp Heights;Kulpmont;Lewis;Little Mahanoy;Lower Augusta;Lower Mahanoy;Marion Heights;Marshallton;McEwensville;Milton;Montandon;Mount Carmel;Northumberland;Point;Ralpho;Ranshaw;Riverside;Rockefeller;Rush;Shamokin;Snydertown;Strong;Sunbury;Tharptown;Trevorton;Turbot;Turbotville;Upper Augusta;Upper Mahanoy;Washington Township;Watsontown;West Cameron;West Chillisquaque;Zerbe
PA|49|Blain;Bloomfield;Buffalo;Carroll;Centre;Duncannon;Greenwood Township;Howe;Jackson;Juniata;Landisburg;Liverpool;Marysville;Miller;Millerstown;New Buffalo;Newport;Northeast Madison;Oliver Township;Penn Township;Rye;Saville;Southwest Madison;Spring;Toboyne;Tuscarora Township;Tyrone Township;Watts;Wheatfield
PA|50|Philadelphia
PA|51|Birchwood Lakes;Blooming Grove;Conashaugh Lakes;Delaware;Dingman;Fawn Lake Forest;Gold Key Lake;Greene;Hemlock Farms;Lackawaxen;Lehman;Masthope;Matamoras;Milford;Milford Township;Palmyra Township;Pine Ridge;Pocono Mountain Lake Estates;Pocono Ranch Lands;Pocono Woodland Lakes;Porter;Shohola;Sunrise Lake;Westfall
PA|52|Abbott;Allegany;Austin;Bingham;Clara;Coudersport;Eulalia;Galeton;Genesee;Harrison;Hebron Township;Hector;Homer;Keating;Oswayo;Pike;Pleasant Valley;Portage Township;Roulette;Sharon Township;Shinglehouse;Stewardson;Summit;Sweden;Sweden Valley;Sylvania Township;Ulysses;West Branch;Wharton
PA|53|Altamont;Auburn;Barry;Beurys Lake;Blythe;Branch;Branchdale;Brandonville;Buck Run;Butler Township;Cass;Coaldale;Cressona;Cumbola;Deer Lake;Delano;Donaldson;East Brunswick;East Norwegian;East Union;Eldred Township;Englewood;Forestville;Foster;Fountain Springs;Frackville;Frailey;Friedensburg;Gilberton;Girardville;Gordon;Grier City;Heckscherville;Hegins;Hometown;Hubley;Kelayres;Kline;Klingerstown;Lake Wynonah;Landingville;Lavelle;Mahanoy;Mahanoy City;Marlin;McAdoo;McKeansburg;Mechanicsville;Middleport;Minersville;Morea;Mount Carbon;Muir;New Boston;New Castle Township;New Philadelphia;New Ringgold;North Manheim;North Union;Norwegian;Oneida;Orwigsburg;Orwin;Palo Alto;Park Crest;Pine Grove;Pine Grove Township;Port Carbon;Port Clinton;Porter;Pottsville;Ravine;Reilly;Reinerton;Renningers;Ringtown;Rush;Ryan;Schuylkill;Schuylkill Haven;Seltzer;Shenandoah;Shenandoah Heights;Sheppton;South Manheim;St. Clair;Summit Station;Tamaqua;Tower City;Tremont;Tuscarora;Union;Upper Mahantongo;Valley View;Walker;Washington Township;Wayne Township;West Brunswick;West Mahanoy;West Penn
PA|54|Adams;Beaver Springs;Beaver Township;Beavertown;Center;Chapman Township;Franklin Township;Freeburg;Hummels Wharf;Jackson;Kratzerville;Kreamer;McClure;Middleburg;Middlecreek;Monroe Township;Mount Pleasant Mills;Paxtonville;Penn Township;Penns Creek;Perry;Port Trevorton;Selinsgrove;Shamokin Dam;Spring;Troxelville;Union;Washington Township;West Beaver;West Perry
PA|55|Addison;Allegheny;Benson;Berlin;Black;Boswell;Brothersvalley;Cairnbrook;Callimont;Casselman;Central City;Conemaugh;Confluence;Davidsville;Edie;Elk Lick;Fairhope Township;Friedens;Garrett;Greenville Township;Hooversville;Indian Lake;Jefferson Township;Jenner;Jennerstown;Jerome;Larimer;Lincoln Township;Lower Turkeyfoot;Meyersdale;Middlecreek;Milford Township;New Baltimore;New Centerville;Northampton Township;Ogle;Paint;Paint Township;Quemahoning;Rockwood;Salisbury;Shade;Shanksville;Somerset;Somerset Township;Southampton;Stonycreek;Stoystown;Summit;Upper Turkeyfoot;Ursina;Wellersburg;Windber
PA|56|Cherry;Colley;Davidson;Dushore;Eagles Mere;Elkland Township;Forks;Forksville;Fox;Hillsgrove;Laporte;Shrewsbury Township
PA|57|Apolacon;Ararat;Auburn Township;Bridgewater Township;Brooklyn;Choconut;Clifford;Dimock;Forest City;Forest Lake;Franklin Township;Friendsville;Gibson;Great Bend;Hallstead;Harford;Harmony Township;Herrick;Hop Bottom;Jackson;Jessup Township;Lanesboro;Lathrop;Lenox;Liberty Township;Little Meadows;Middletown Township;Montrose;New Milford;Oakland;Oakland Township;Rush;Silver Lake;Springville;Susquehanna Depot;Thompson;Thompson Township;Union Dale
PA|58|Arnot;Bloss;Blossburg;Brookfield;Charleston;Chatham;Clymer Township;Covington;Deerfield;Delmar;Duncan;Elk;Elkland;Farmington Township;Gaines;Hamilton;Jackson;Knoxville;Lawrence Township;Lawrenceville;Liberty;Liberty Township;Mansfield;Middlebury;Millerton;Morris;Nelson;Osceola;Putnam;Richmond;Roseville;Rutland;Shippen;Sullivan;Tioga;Union;Ward;Wellsboro;Westfield
PA|59|Allenwood;Buffalo;East Buffalo;Gregg;Hartleton;Hartley;Kelly;Laurelton;Lewis;Lewisburg;Limestone;Linntown;Mifflinburg;New Berlin;New Columbia;Union;Vicksburg;West Buffalo;West Milton;White Deer;Winfield
PA|60|Allegheny;Barkeyville;Canal;Cherrytree Township;Clinton Township;Clintonville;Cooperstown;Cornplanter;Cranberry;Franklin;Frenchcreek;Hannasville;Hasson Heights;Irwin Township;Jackson;Kennerdell;Mineral;Oakland Township;Oil City;Oil Creek;Pinegrove Township;Pleasantville;Plum Township;Polk;President;Richland Township;Rockland;Rouseville;Sandycreek;Scrubgrass;Seneca;Sugarcreek;Utica;Victory;Woodland Heights
PA|61|Bear Lake;Brokenstraw;Cherry Grove;Clarendon;Columbus;Conewango;Deerfield;Eldred Township;Elk;Farmington Township;Freehold;Glade;Limestone;Mead;North Warren;Pine Grove Township;Pittsfield;Pleasant;Russell;Sheffield;Southwest;Spring Creek;Starbrick;Sugar Grove;Sugar Grove Township;Tidioute;Triumph;Warren;Watson;Youngsville
PA|62|Aaronsburg;Allenport;Amwell;Atlasburg;Avella;Baidland;Beallsville;Bentleyville;Blaine;Buffalo;Bulger;Burgettstown;California;Canonsburg;Canton Township;Carroll;Cecil;Cecil-Bishop;Centerville;Charleroi;Chartiers;Claysville;Coal Center;Cokeburg;Cross Creek;Deemston;Donegal Township;Donora;Dunlevy;East Bethlehem;East Finley;East Washington;Eighty Four;Elco;Ellsworth;Elrama;Fallowfield;Finleyville;Fredericktown;Gastonville;Green Hills;Hanover Township;Hendersonville;Hickory;Hopewell Township;Houston;Independence;Jefferson Township;Joffre;Langeloth;Lawrence;Long Branch;Marianna;McGovern;McMurray;Meadowlands;Midway;Millsboro;Monongahela;Morris;Mount Pleasant Township;Muse;New Eagle;North Bethlehem;North Charleroi;North Franklin;North Strabane;Nottingham Township;Paris;Peters;Robinson Township;Roscoe;Slovan;Smith;Somerset Township;South Franklin;South Strabane;Southview;Speers;Stockdale;Taylorstown;Thompsonville;Twilight;Union;Van Voorhis;Washington;West Alexander;West Bethlehem;West Brownsville;West Finley;West Middletown;West Pike Run;Westland;Wickerham Manor-Fisher;Wolfdale;Wylandville
PA|63|Berlin Township;Bethany;Buckingham;Canaan;Cherry Ridge;Clinton Township;Damascus;Dreher;Dyberry;Hawley;Honesdale;Lake;Lebanon Township;Lehigh;Manchester Township;Mount Pleasant Township;Oregon;Palmyra Township;Paupack;Pocono Springs;Preston;Prompton;Salem;Scott;South Canaan;Starrucca;Sterling;Texas;The Hideout;Wallenpaupack Lake Estates;Waymart;White Mills
PA|64|Adamsburg;Allegheny;Arnold;Arona;Avonmore;Bell;Bolivar;Bradenville;Calumet;Collinsburg;Cook;Crabtree;Delmont;Derry;Derry Township;Donegal;Donegal Township;East Huntingdon;East Vandergrift;Export;Fairfield Township;Fellsburg;Grapeville;Greensburg;Harrison City;Hempfield;Herminie;Hostetter;Hunker;Hyde Park;Irwin;Jeannette;Latrobe;Laurel Mountain;Lawson Heights;Level Green;Ligonier;Lower Burrell;Loyalhanna;Madison;Mammoth;Manor;Millwood;Monessen;Mount Pleasant;Mount Pleasant Township;Murrysville;New Alexandria;New Florence;New Kensington;New Stanton;North Belle Vernon;North Huntingdon;North Irwin;Norvelt;Oklahoma;Penn;Penn Township;Rostraver;Salem;Scottdale;Seward;Sewickley Township;Slickville;Smithton;South Greensburg;South Huntingdon;Southwest Greensburg;St. Clair Township;St. Vincent College;Sutersville;Unity;Upper Burrell;Vandergrift;Washington Township;Webster;West Leechburg;West Newton;Wyano;Youngstown;Youngwood;Yukon
PA|65|Braintrim;Clinton Township;Eaton;Exeter Township;Factoryville;Falls;Forkston;Laceyville;Lake Winola;Lemon;Mehoopany;Meshoppen;Monroe Township;Nicholson;Nicholson Township;North Branch;Northmoreland;Noxen;Overfield;Tunkhannock;Tunkhannock Township;Washington Township;West Falls;Windham
PA|66|Carroll;Chanceford;Codorus;Conewago;Cross Roads;Dallastown;Delta;Dillsburg;Dover;East Hopewell;East Manchester;East Prospect;East York;Emigsville;Fairview Township;Fawn;Fawn Grove;Felton;Franklin Township;Franklintown;Glen Rock;Goldsboro;Grantley;Hallam;Hanover;Heidelberg Township;Hellam;Hopewell Township;Jackson;Jacobus;Jefferson;Lewisberry;Loganville;Lower Chanceford;Lower Windsor;Manchester;Manchester Township;Manheim Township;Monaghan;Mount Wolf;New Freedom;New Market;New Salem;Newberry;North Codorus;North Hopewell;North York;Paradise Township;Parkville;Peach Bottom;Penn Township;Pennville;Pleasureville;Queens Gate;Railroad;Red Lion;Seven Valleys;Shiloh;Shrewsbury;Shrewsbury Township;Spring Garden;Spring Grove;Springettsbury;Springfield;Spry;Stewartstown;Stonybrook;Susquehanna Trails;Tyler Run;Valley Green;Valley View;Warrington;Washington Township;Weigelstown;Wellsville;West Manchester;West Manheim;West York;Windsor;Windsor Township;Winterstown;Wrightsville;Yoe;York;York Haven;Yorkana;Yorklyn
RI|0|Barrington;Bristol;Warren
RI|1|Coventry;East Greenwich;Greene;Warwick;West Greenwich;West Warwick
RI|2|Jamestown;Little Compton;Melville;Middletown;Newport;Newport East;Portsmouth;Tiverton
RI|3|Burrillville;Central Falls;Chepachet;Clayville;Cranston;Cumberland;Cumberland Hill;East Providence;Foster;Foster Center;Glocester;Greenville;Harmony;Harrisville;Johnston;Lincoln;North Providence;North Smithfield;Pascoag;Pawtucket;Providence;Scituate;Smithfield;Valley Falls;Woonsocket
RI|4|Ashaway;Bradford;Carolina;Charlestown;Exeter;Hope Valley;Hopkinton;Kingston;Misquamicut;Narragansett;Narragansett Pier;New Shoreham;North Kingstown;Quonochontaug;Richmond;South Kingstown;Wakefield-Peace Dale;Watch Hill;Weekapaug;Westerly;Wyoming
SC|0+3|Honea Path
SC|0|Abbeville;Antreville;Calhoun Falls;Donalds;Due West;Lake Secession;Lowndesville
SC|1+18|North Augusta
SC|1+40|Monetta
SC|1|Aiken;Beech Island;Belvedere;Burnettown;Clearwater;Gloverville;Graniteville;Jackson;Langley;New Ellenton;Perry;Salley;Wagener;Warrenville;Windsor
SC|2|Allendale;Fairfax;Sycamore;Ulmer
SC|3+22|Piedmont
SC|3+36|Fair Play
SC|3+38|Clemson;Easley;Pendleton
SC|3|Anderson;Belton;Centerville;Homeland Park;Iva;La France;Northlake;Pelzer;Powdersville;Sandy Springs;Starr;West Pelzer;Williamston
SC|4|Bamberg;Denmark;Ehrhardt;Govan;Olar
SC|5|Barnwell;Blackville;Elko;Hilda;Kline;Snelling;Williston
SC|6+24|Yemassee
SC|6+26|Hardeeville;Ridgeland
SC|6|Beaufort;Bluffton;Burton;Dale;Daufuskie Island;Fripp Island;Harbor Island;Hilton Head Island;Laurel Bay;Lobeco;Port Royal;Seabrook;Sheldon;Shell Point
SC|7+9+17|North Charleston;Summerville
SC|7+9|Charleston;Ladson
SC|7|Bonneau;Bonneau Beach;Goose Creek;Hanahan;Jamestown;Moncks Corner;Pimlico;Pinopolis;Russellville;Sangaree;St. Stephen
SC|8|Cameron;St. Matthews
SC|9+17|Lincolnville
SC|9|Adams Run;Awendaw;Folly Beach;Hollywood;Isle of Palms;James Island;Kiawah Island;McClellanville;Meggett;Mount Pleasant;Ravenel;Rockville;Seabrook Island;Sullivan's Island
SC|10+41|Chesnee
SC|10+45|Smyrna
SC|10|Blacksburg;Cherokee Falls;East Gaffney;Gaffney
SC|11|Chester;Eureka Mill;Fort Lawn;Gayle Mill;Great Falls;Lowrys;Richburg
SC|12|Cash;Cheraw;Chesterfield;Jefferson;McBee;Mount Croghan;Pageland;Patrick;Ruby
SC|13|Alcolu;Foreston;Manning;North Santee;Paxville;Summerton;Turbeville;Wyboo
SC|14|Cottageville;Edisto Beach;Islandton;Jacksonboro;Lodge;Smoaks;Walterboro;Williams
SC|15|Darlington;Dovesville;Hartsville;Lamar;Lydia;North Hartsville;Society Hill
SC|16|Dillon;Floydale;Hamer;Lake View;Latta;Little Rock;Newtown
SC|17|Grover;Harleyville;Reevesville;Ridgeville;St. George
SC|18|Edgefield;Johnston;Murphys Estates;Trenton
SC|19+39|Blythewood
SC|19|Jenkinsville;Ridgeway;Winnsboro;Winnsboro Mills
SC|20|Coward;Danwood;Florence;Johnsonville;Lake City;Olanta;Pamplico;Quinby;Scranton;Timmonsville
SC|21+44|Andrews
SC|21|DeBordieu Colony;Dunbar;Georgetown;Litchfield Beach;Murrells Inlet;Pawleys Island
SC|22+29|Fountain Inn
SC|22+41|Greer
SC|22|Berea;Caesars Head;City View;Conestee;Dunean;Five Forks;Gantt;Golden Grove;Greenville;Judson;Mauldin;Parker;Sans Souci;Simpsonville;Slater-Marietta;Taylors;The Cliffs Valley;Tigerville;Travelers Rest;Wade Hampton;Ware Place;Welcome
SC|23+29|Ware Shoals
SC|23|Bradley;Cokesbury;Coronaca;Greenwood;Hodges;Ninety Six;Promised Land;Troy
SC|24|Brunson;Estill;Furman;Gifford;Hampton;Luray;Scotia;Varnville
SC|25|Atlantic Beach;Aynor;Briarcliffe Acres;Bucksport;Carolina Forest;Conway;Finklea;Forestbrook;Garden City;Green Sea;Homewood;Ketchuptown;Little River;Live Oak;Loris;Myrtle Beach;North Myrtle Beach;Red Hill;Socastee;Surfside Beach
SC|26|Coosawhatchie;Gillisonville
SC|27|Abney Crossroads;Bethune;Boykin;Camden;East Camden;Elgin;Lugoff
SC|28|Buford;Heath Springs;Irwin;Kershaw;Lancaster;Tradesville;Unity;Van Wyck
SC|29|Clinton;Cross Hill;Gray Court;Joanna;Laurens;Mountville;Princeton;Waterloo;Watts Mills
SC|30|Ashwood;Bishopville;Browntown;Elliott;Lynchburg;Manville;St. Charles;Wisacky
SC|31+39|Cayce;Columbia;Irmo
SC|31+40|Batesburg-Leesville
SC|31|Chapin;Edmund;Fairview Crossroads;Gaston;Gilbert;Lexington;Oak Grove;Pelion;Pine Ridge;Red Bank;Seven Oaks;South Congaree;Springdale;Summit;Swansea;West Columbia;White Knoll
SC|32|Centenary;Daviston;Marion;Mullins;Nichols;Rains;Sellers;Zion
SC|33|Bennettsville;Blenheim;Clio;McColl;Tatum;Wallace
SC|34|Clarks Hill;McCormick;Modoc;Mount Carmel;Parksville;Plum Branch;Willington
SC|35|Helena;Little Mountain;Newberry;Peak;Pomaria;Prosperity;Silverstreet;Whitmire
SC|36|Chickasaw Point;Keowee Key;Longcreek;Newry;Salem;Seneca;South Union;Tamassee;Utica;Walhalla;West Union;Westminster
SC|37|Bowman;Branchville;Brookdale;Cope;Cordova;Edisto;Elloree;Eutawville;Holly Hill;Livingston;Neeses;North;Norway;Orangeburg;Rowesville;Santee;Springfield;Vance;Wilkinson Heights;Woodford
SC|38|Arial;Cateechee;Central;Clemson University;Dacusville;Liberty;Norris;Pickens;Six Mile
SC|39|Arcadia Lakes;Arthurtown;Capitol View;Dentsville;Eastover;Forest Acres;Gadsden;Hopkins;Lake Murray of Richland;Olympia;St. Andrews;Woodfield
SC|40|Ridge Spring;Saluda;Ward
SC|41|Arcadia;Arkwright;Ben Avon;Boiling Springs;Camp Croft;Campobello;Central Pacolet;Clifton;Converse;Cowpens;Cross Anchor;Drayton;Duncan;Enoree;Fairforest;Fingerville;Glendale;Glenn Springs;Gramling;Hilltop;Inman;Inman Mills;Landrum;Lyman;Mayo;Pacolet;Pauline;Reidville;Roebuck;Saxon;Southern Shops;Spartanburg;Startex;Valley Falls;Wellford;Whitney;Woodruff
SC|42|Cane Savannah;Cherryvale;Dalzell;East Sumter;Lakewood;Mayesville;Mulberry;Oakland;Oswego;Pinewood;Privateer;Rembert;Shiloh;South Sumter;Stateburg;Sumter;Wedgefield
SC|43|Buffalo;Carlisle;Jonesville;Lockhart;Monarch Mill;Union
SC|44|Greeleyville;Hemingway;Kingstree;Lane;Stuckey
SC|45|Baxter Village;Catawba;Clover;Fort Mill;Hickory Grove;India Hook;Lake Wylie;Lesslie;McConnells;Newport;Riverview;Rock Hill;Sharon;Tega Cay;York
SD|0|Aurora Center;Plankinton;Stickney;Storla;White Lake
SD|1+28|Wessington
SD|1+37|Iroquois
SD|1|Broadland;Cavour;Hitchcock;Huron;Huron Colony;Morningside;Pearl Creek Colony;Riverside Colony;Shamrock Colony;Virgil;Wolsey;Yale
SD|2|Allen;Martin
SD|3|Avon;Bon Homme Colony;Running Water;Scotland;Springfield;Tabor;Tyndall
SD|4+27|Lake Poinsett
SD|4+37|Arlington
SD|4|Aurora;Brookings;Bruce;Bushnell;Elkton;Newdale Colony;Norfeld Colony;Rolland Colony;Sinai;Volga;White
SD|5+56|Mansfield
SD|5|Aberdeen;Bath;Bath Corner;Claremont;Columbia;Ferney;Frederick;Groton;Hecla;Hutterville Colony;Prairiewood Village;Stratford;Verdon;Warner;Westport
SD|6|Bijou Hills;Cedar Grove Colony;Chamberlain;Grass Ranch Colony;Kimball;Ola;Pukwana
SD|7|Fort Thompson;Gann Valley
SD|8|Belle Fourche;Fruitdale;Newell;Nisland;Vale
SD|9|Artas;Herreid;Mound City;Pollock
SD|10|Clearfield Colony;Dante;Geddes;Lake Andes;Lakeview Colony;Marty;Pickstown;Platte;Platte Colony;Ravinia;Wagner
SD|11|Bradley;Clark;Collins Colony;Crocker;Fordham Colony;Garden City;Hillcrest Colony;Mayfield Colony;Naples;Raymond;Silver Lake Colony;Vienna;Willow Lake
SD|12+61+64|Irene
SD|12|Burbank;Meckling;Vermillion;Wakonda
SD|13|Florence;Henry;Kranzburg;South Shore;Wallace;Watertown;Waverly
SD|14|Bullhead;Kenel;Little Eagle;McIntosh;McLaughlin;Morristown;Wakpala
SD|15|Buffalo Gap;Custer;Fairburn;Hermosa;Pringle
SD|16|Ethan;Loomis;Mitchell;Mount Vernon
SD|17|Andover;Bristol;Butler;Enemy Swim;Grenville;Pierpont;Roslyn;Waubay;Webster
SD|18|Altamont;Astoria;Brandt;Clear Lake;Gary;Goodwin;Toronto
SD|19+65|Eagle Butte
SD|19|Green Grass;Isabel;La Plant;Lantry;North Eagle Butte;Swift Bird;Timber Lake;Whitehorse
SD|20|Armour;Corsica;Delmont;Greenwood Colony;Harrison;New Holland
SD|21|Bowdle;Deerfield Colony;Hosmer;Ipswich;Mina;Pembrook Colony;Plainview Colony;Roscoe
SD|22|Angostura;Ardmore;Dudley;Edgemont;Hot Springs;Maverick Junction;Oelrichs;Oral;Provo;Smithwick
SD|23|Blumengard Colony;Brentwood Colony;Chelsea;Cresbard;Evergreen Colony;Faulkton;Onaka;Orient;Rockham;Seneca;Thunderbird Colony
SD|24|Albee;Big Stone City;La Bolt;Marvin;Milbank;Revillo;Stockholm;Strandburg;Twin Brooks
SD|25|Bonesteel;Burke;Dallas;Fairfax;Gregory;Herrick;St. Charles
SD|26|Midland;Philip
SD|27|Bryant;Castlewood;Claremont Colony;Estelline;Hayti;Hazel;Lake Norden;Poinsett Colony
SD|28|Miller;Millerdale Colony;Ree Heights;St. Lawrence
SD|29|Alexandria;Emery;Farmer;Fulton;Millbrook Colony;Oak Lane Colony;Rockport Colony;Rosedale Colony
SD|30|Buffalo;Camp Crook
SD|31|Blunt;Harrold;Oahe Acres;Pierre
SD|32|Dimock;Freeman;Kaylor;Maxwell Colony;Menno;Milltown;New Elm Spring Colony;Old Elm Spring Colony;Olivet;Parkston;Tripp;Tschetter Colony;Wolf Creek Colony
SD|33|Highmore;Stephan
SD|34|Belvidere;Cottonwood;Interior;Kadoka;Wanblee
SD|35|Alpena;Lane;Spring Valley Colony;Wessington Springs
SD|36|Draper;Murdo;Okaton
SD|37|Badger;Bancroft;De Smet;Erwin;Hetland;Lake Preston;Oldham;Spring Lake Colony
SD|38|Brant Lake;Brant Lake South;Chester;Graceville Colony;Lake Madison;Madison;Nunda;Ramona;Rustic Acres Colony;Wentworth;Winfred
SD|39|Boulder Canyon;Central City;Crook City;Deadwood;Lead;Mountain Plains;North Spearfish;Spearfish;St. Onge;Whitewood
SD|40+48|Sioux Falls
SD|40+62|Beresford
SD|40|Canton;Fairview;Harrisburg;Hudson;Lennox;Shindler;Tea;Worthing
SD|41|Kennebec;Lower Brule;Oacoma;Presho;Reliance;Vivian;West Brule
SD|42|Britton;Eden;Kidder;Lake City;Langford;Newport Colony;Sunset Colony;Veblen;Westwood Colony
SD|43|Bridgewater;Canistota;Golden View Colony;Montrose;Orland Colony;Salem;Spencer
SD|44|Eureka;Grassland Colony;Hillsview;Leola;Long Lake;Long Lake Colony;Spring Creek Colony;Wetonka
SD|45+51|Box Elder
SD|45|Blackhawk;Blucksberg Mountain;Buffalo Chip;Faith;Piedmont;Sturgis;Summerset;Wonderland Homes
SD|46|Corn Creek;Horse Creek;Norris;White River;Wood
SD|47|Canova;Carthage;Cloverleaf Colony;Fedora;Howard;Roswell;Shannon Colony;Vilas
SD|48|Anderson;Baltic;Brandon;Colton;Crooks;Dell Rapids;Garretson;Hartford;Humboldt;Lyons;Meadow View Addition;Pine Lakes Addition;Renner Corner;Rowena;Sherman;Valley Springs
SD|49|Colman;Egan;Flandreau;Pleasant Valley Colony;Trent;Ward
SD|50|Batesland;Kyle;Manderson-White Horse Creek;Oglala;Pine Ridge;Porcupine;Wounded Knee
SD|51|Ashland Heights;Caputa;Colonial Pine Hills;Green Valley;Hill City;Johnson Siding;Keystone;New Underwood;Quinn;Rapid City;Rapid Valley;Wall;Wasta
SD|52|Bison;Lemmon;Prairie City
SD|53|Gettysburg;Hoven;Lebanon;Tolstoy
SD|54|Agency Village;Claire City;Corona;Long Hollow;New Effington;Ortley;Peever;Peever Flats;Rosholt;Sisseton;Summit;White Rock;White Rock Colony;Wilmot
SD|55|Artesian;Forestburg;Letcher;Upland Colony;Woonsocket
SD|56|Ashton;Brentford;Camrose Colony;Clark Colony;Conde;Doland;Frankfort;Glendale Colony;Hillside Colony;Mellette;Northville;Redfield;Spink Colony;Tulare;Turton
SD|57|Fort Pierre
SD|58|Agar;Cow Creek;Onida
SD|59|Antelope;Mission;Okreek;Parmelee;Rosebud;Sicangu Village;Soldier Creek;Spring Creek;St. Francis;Two Strike;White Horse
SD|60|Colome;Hamill;Ideal;New Witten;Winner
SD|61|Cameron Colony;Centerville;Chancellor;Davis;Dolton;Hurley;Marion;Monroe;Parker;Viborg
SD|62|Alcester;Dakota Dunes;Elk Point;Jefferson;North Sioux City;Richland
SD|63|Akaska;Glenham;Java;Lowry;Mobridge;Selby
SD|64|Gayville;Jamesville Colony;Lesterville;Mission Hill;Utica;Volin;Yankton
SD|65|Bridger;Cherry Creek;Dupree
TN|0+64+72|Oliver Springs
TN|0+6|Rocky Top
TN|0+72|Oak Ridge
TN|0|Andersonville;Briceville;Clinton;Norris
TN|1|Bell Buckle;Normandy;Shelbyville;Unionville;Wartrace
TN|2|Big Sandy;Camden;Eva;Holladay
TN|3|Pikeville
TN|4+61|Vonore
TN|4+77|Seymour
TN|4|Alcoa;Eagleton Village;Friendsville;Louisville;Maryville;Rockford;Townsend;Walland;Wildwood
TN|5|Charleston;Cleveland;East Cleveland;Hopewell;McDonald;South Cleveland;Wildwood Lake
TN|6|Caryville;Fincastle;Jacksboro;Jellico;La Follette
TN|7|Auburntown;Woodbury
TN|8+39+91|McKenzie
TN|8|Atwood;Bruceton;Clarksburg;Hollow Rock;Huntingdon;Lavinia;McLemoresville;Trezevant;Yuma
TN|9+45|Butler
TN|9+81+89|Johnson City
TN|9+89|Watauga
TN|9|Biltmore;Central;Elizabethton;Hampton;Hunter;Pine Crest;Roan Mountain;Valley Forge
TN|10|Ashland City;Kingston Springs;Pegram;Pleasant View
TN|11+34|Silerton
TN|11+35+59|Milledgeville
TN|11+59|Enville
TN|11|Henderson;Jacks Creek
TN|12|Cumberland Gap;Harrogate;New Tazewell;Tazewell
TN|13|Celina
TN|14|Cosby;Newport;Parrottsville
TN|15+25|Tullahoma
TN|15|Hillsboro;Lakewood Park;Manchester;New Union
TN|16|Alamo;Bells;Friendship;Gadsden;Maury City
TN|17|Bowman;Crab Orchard;Crossville;Fairfield Glade;Lake Tansi;Mayland;Pleasant Hill
TN|18+73|Ridgetop
TN|18+82|Goodlettsville
TN|18|Belle Meade;Berry Hill;Forest Hills;Nashville;Oak Hill
TN|19|Alexandria;Dowelltown;Liberty;Smithville
TN|20+38|Scotts Hill
TN|20|Decaturville;Parsons
TN|21|Burns;Charlotte;Dickson;Slayden;Vanleer;White Bluff
TN|22+65|Trimble
TN|22|Bogota;Dyersburg;Finley;Fowlkes;Lenox;Miston;Newbern
TN|23+34|Grand Junction
TN|23|Braden;Gallaway;La Grange;Moscow;Oakland;Piperton;Rossville;Somerville;Williston
TN|24|Allardt;Clarkrange;Grimsley;Jamestown
TN|25+30+55|Monteagle
TN|25|Belvidere;Cowan;Decherd;Estill Springs;Huntland;Sewanee;Sherwood;Winchester
TN|26+54|Humboldt
TN|26+65|Kenton
TN|26|Bradford;Dyer;Gibson;Medina;Milan;Rutherford;Trenton;Yorkville
TN|27+51|Ardmore
TN|27|Elkton;Frankewing;Lynnville;Minor Hill;Prospect;Pulaski
TN|28+36|Bean Station
TN|28|Blaine;Rutledge
TN|29+89|Fall Branch
TN|29|Baileyton;Greeneville;Mosheim;Tusculum
TN|30|Altamont;Beersheba Springs;Coalmont;Gruetli-Laager;Palmer;Pelham;Tracy City
TN|31+44|Morristown;White Pine
TN|31|Russellville
TN|32|Apison;Chattanooga;Collegedale;East Ridge;Fairmount;Falling Water;Flat Top Mountain;Harrison;Lakesite;Lookout Mountain;Middle Valley;Mowbray Mountain;Ooltewah;Red Bank;Ridgeside;Sale Creek;Signal Mountain;Soddy-Daisy;Walden
TN|33|Sneedville
TN|34|Bolivar;Essary Springs;Hickory Valley;Hornsby;Middleton;Pocahontas;Saulsbury;Toone;Whiteville
TN|35+59|Adamsville
TN|35|Childers Hill;Counce;Crump;Morris Chapel;Nixon;Olivet;Saltillo;Savannah;Shiloh;Walnut Grove
TN|36+81|Kingsport
TN|36|Bulls Gap;Church Hill;Mooresburg;Mount Carmel;Rogersville;Surgoinsville
TN|37|Brownsville;Dancyville;Stanton
TN|38|Chesterfield;Darden;Huron;Lexington;Luray;Parker's Crossroads;Sardis;Wildersville
TN|39|Buchanan;Cottage Grove;Henry;Paris;Puryear;Whitlock
TN|40|Bon Aqua Junction;Centerville;Lyles;Wrigley
TN|41|Erin;Tennessee Ridge
TN|42|McEwen;New Johnsonville;Waverly
TN|43|Dodson Branch;Gainesboro
TN|44|Baneberry;Dandridge;Jefferson City;New Market;Strawberry Plains
TN|45|Mountain City
TN|46+52|Farragut
TN|46|John Sevier;Karns;Knoxville;Mascot;Powell
TN|47|Ridgely;Tiptonville;Wynnburg
TN|48|Gates;Halls;Henning;Ripley
TN|49|Ethridge;Iron City;Lawrenceburg;Leoma;Loretto;St. Joseph;Summertown;Westpoint
TN|50|Hohenwald
TN|51+56|Petersburg
TN|51|Blanche;Dellrose;Fayetteville;Flintville;Park City;Taft
TN|52+61|Rarity Bay
TN|52|Greenback;Lenoir City;Loudon;Philadelphia;Tellico Village
TN|53|Lafayette;Red Boiling Springs
TN|54|Beech Bluff;Jackson;Medon;Mercer;Pinson;Three Way
TN|55|Griffith Creek;Jasper;Kimball;New Hope;Orme;Powells Crossroads;Sequatchie;South Pittsburg;Whiteside;Whitwell
TN|56|Chapel Hill;Cornersville;Lewisburg
TN|57+93|Spring Hill
TN|57|Columbia;Mount Pleasant
TN|58+61|Sweetwater
TN|58+69|Delano
TN|58|Athens;Calhoun;Englewood;Etowah;Niota;Riceville
TN|59|Bethel Springs;Chewalla;Eastview;Finger;Guys;Michie;Ramer;Selmer;Stantonville
TN|60|Decatur
TN|61|Coker Creek;Kahite;Madisonville;Tellico Plains
TN|62|Clarksville
TN|63|Lynchburg, Moore County metropolitan government
TN|64+72|Harriman
TN|64|Coalfield;Oakdale;Petros;Sunbright;Wartburg
TN|65|Hornbeak;Obion;Rives;Samburg;South Fulton;Troy;Union City;Woodland Mills
TN|66|Hilham;Livingston
TN|67|Linden;Lobelville
TN|68|Byrdstown
TN|69|Benton;Conasauga;Copperhill;Ducktown;Farner;Ocoee
TN|70|Algood;Baxter;Cookeville;Monterey
TN|71|Dayton;Graysville;Spring City
TN|72|Kingston;Midtown;Rockwood
TN|73+82|Millersville;Portland;White House
TN|73|Adams;Cedar Hill;Coopertown;Cross Plains;Greenbrier;Orlinda;Springfield
TN|74+93|Eagleville;Smyrna
TN|74|Christiana;La Vergne;Murfreesboro;Rockvale;Walterhill
TN|75|Elgin;Helenwood;Huntsville;Oneida;Robbins;Winfield
TN|76|Dunlap;Lone Oak
TN|77|Fairgarden;Gatlinburg;Pigeon Forge;Pittman Center;Sevierville
TN|78|Arlington;Bartlett;Collierville;Germantown;Lakeland;Memphis;Millington
TN|79|Carthage;Gordonsville;Hickman;South Carthage
TN|80|Big Rock;Cumberland City;Dover
TN|81+89|Spurgeon
TN|81|Bloomingdale;Blountville;Bluff City;Bristol;Colonial Heights;Orebank;Sullivan Gardens;Walnut Hill
TN|82|Bethpage;Bransford;Castalian Springs;Cottontown;Fairfield;Gallatin;Graball;Hendersonville;Mitchellville;New Deal;Oak Grove;Shackle Island;Walnut Grove;Westmoreland
TN|83|Atoka;Brighton;Burlison;Covington;Garland;Gilt Edge;Mason;Munford;Randolph
TN|84|Hartsville
TN|85|Banner Hill;Erwin;Unicoi
TN|86|Luttrell;Maynardville;Plainview
TN|87|Spencer
TN|88|Centertown;McMinnville;Morrison;Viola
TN|89|Embreeville;Gray;Jonesborough;Oak Grove;Telford
TN|90|Clifton;Collinwood;Waynesboro
TN|91|Dresden;Dukedom;Gleason;Greenfield;Martin;Palmersville;Sharon
TN|92|Bon Air;Doyle;Sparta
TN|93|Brentwood;Fairview;Franklin;Nolensville;Thompson's Station
TN|94|Gladeville;Green Hill;Greenvale;Lebanon;Mount Juliet;Norene;Rural Hill;Statesville;Tuckers Crossroads;Watertown
TX|0+106|Frankston
TX|0|Elkhart;Neches;Palestine
TX|1|Andrews;McKinney Acres
TX|2|Burke;Diboll;Hudson;Huntington;Lufkin;Redland;Zavalla
TX|3+136+177+204|Corpus Christi
TX|3+177+204|Aransas Pass
TX|3|Fulton;Holiday Beach;Lamar;Rockport
TX|4+38|Windthorst
TX|4|Archer City;Holliday;Lakeside City;Megargel;Scotland
TX|5|Claude;Washburn
TX|6+14+162|Lytle
TX|6|Charlotte;Christine;Jourdanton;Leming;Pleasanton;Poteet
TX|7|Bellville;Brazos Country;Industry;New Ulm;San Felipe;Sealy;South Frydek;Wallis
TX|8|Muleshoe
TX|9+162|Lake Medina Shores
TX|9|Bandera;Lakehills
TX|10+104+226+245|Austin
TX|10+226|Elgin
TX|10+27+226|Mustang Ridge
TX|10|Bastrop;Camp Swift;Cedar Creek;Circle D-KC Estates;McDade;Paige;Red Rock;Rosanky;Smithville;Wyldwood
TX|11|Seymour
TX|12|Beeville;Blue Berry Hill;Normanna;Pawnee;Pettus;Skidmore;Tuleta;Tulsita;Tynan
TX|13+245|Bartlett
TX|13+49+141|Copperas Cove
TX|13+49|Fort Hood
TX|13|Belton;Harker Heights;Holland;Killeen;Little River-Academy;Morgan's Point Resort;Nolanville;Pendleton;Rogers;Salado;Temple;Troy
TX|14+246|Elmendorf
TX|14+45+129|Fair Oaks Ranch
TX|14+45+162|San Antonio
TX|14+45+93|Schertz;Selma
TX|14+93|Cibolo
TX|14|Alamo Heights;Balcones Heights;Castle Hills;China Grove;Converse;Cross Mountain;Grey Forest;Helotes;Hill Country Village;Hollywood Park;Kirby;Lackland AFB;Leon Valley;Live Oak;Macdona;Olmos Park;Randolph AFB;Sandy Oaks;Scenic Oaks;Shavano Park;Somerset;St. Hedwig;Terrell Hills;Timberwood Park;Universal City;Von Ormy;Windcrest
TX|15|Blanco;Johnson City;Round Mountain
TX|16|Gail
TX|17+160|Valley Mills
TX|17|Clifton;Cranfills Gap;Iredell;Kopperl;Laguna Park;Meridian;Morgan;Mosheim;Walnut Springs
TX|18|De Kalb;Hooks;Leary;Maud;Nash;New Boston;Red Lick;Redwater;Texarkana;Wake Village
TX|19+78+100|Pearland
TX|19|Alvin;Angleton;Bailey's Prairie;Bonney;Brazoria;Brookside Village;Clute;Damon;Danbury;East Columbia;Freeport;Hillcrest;Holiday Lakes;Iowa Colony;Jones Creek;Lake Jackson;Liverpool;Manvel;Oyster Creek;Quintana;Richwood;Rosharon;Sandy Point;Surfside Beach;Sweeny;West Columbia;Wild Peach Village
TX|20+92|Navasota
TX|20|Bryan;College Station;Kurten;Lake Bryan;Wixon Valley
TX|21|Alpine;Marathon;Study Butte;Terlingua
TX|22|Quitaque;Silverton
TX|23|Airport Road Addition;Cantu Addition;Encino;Falfurrias;Flowella
TX|24|Bangs;Blanket;Brownwood;Early;Lake Brownwood;May;Thunderbird Bay;Zephyr
TX|25|Beaver Creek;Cade Lakes;Caldwell;Clay;Deanville;Lyons;Snook;Somerville;Tunis
TX|26+149|Horseshoe Bay
TX|26|Bertram;Briggs;Burnet;Cottonwood Shores;Granite Shoals;Highland Haven;Marble Falls;Meadowlakes
TX|27+104|Niederwald;Uhland
TX|27+93+104|San Marcos
TX|27+93|Luling
TX|27|Lockhart;Martindale
TX|28|Alamo Beach;Magnolia Beach;Point Comfort;Port Lavaca;Port O'Connor;Seadrift
TX|29|Baird;Clyde;Cross Plains;Putnam
TX|30|Arroyo Colorado Estates;Arroyo Gardens;Bayview;Bixby;Bluetown;Brownsville;Cameron Park;Chula Vista;Combes;Del Mar Heights;El Camino Angosto;Encantada-Ranchito-El Calaboz;Green Valley Farms;Harlingen;Iglesia Antigua;Indian Lake;Juarez;La Feria;La Feria North;La Paloma;La Tina Ranch;Lago;Laguna Heights;Laguna Vista;Las Palmas II;Lasana;Laureles;Los Fresnos;Los Indios;Lozano;Olmito;Orason;Palm Valley;Port Isabel;Primera;Rancho Viejo;Rangerville;Ratamosa;Reid Hope King;Rice Tracts;Rio Hondo;San Benito;San Pedro;Santa Maria;Santa Rosa;Solis;South Padre Island;South Point;Tierra Bonita;Villa Pancho;Villa del Sol;Yznaga
TX|31|Pittsburg;Rocky Mound
TX|32|Groom;Panhandle;Skellytown;White Deer
TX|33+171|Hughes Springs
TX|33|Atlanta;Avinger;Bivins;Bloomburg;Domino;Douglassville;Linden;Marietta;McLeod;Queen City
TX|34|Dimmitt;Hart;Nazareth;Summerfield
TX|35+100|Baytown;Morgan's Point;Shoreacres
TX|35+145|Mont Belvieu;Old River-Winfree
TX|35+83+100|Seabrook
TX|35+83|Texas City
TX|35|Anahuac;Beach City;Cove;Oak Island;Stowell;Winnie
TX|36+200|Reklaw
TX|36+211|Bullard;Troup
TX|36|Alto;Cuney;Gallatin;Jacksonville;New Summerfield;Rusk;Shadybrook;Wells
TX|37|Childress
TX|38|Bellevue;Byers;Dean;Henrietta;Jolly;Petrolia
TX|39|Bledsoe;Morton;Whiteface
TX|40+176|Blackwell
TX|40|Bronte;Robert Lee
TX|41|Coleman;Novice;Santa Anna;Valera
TX|42+115+198|Royse City
TX|42+115|Josephine
TX|42+56+198|Garland;Wylie
TX|42+56+61+128+198|Dallas
TX|42+56+61|Carrollton
TX|42+56|Richardson;Sachse
TX|42+61|Celina;Frisco;Hebron;Plano;Prosper
TX|42+73+90|Trenton
TX|42+90|Van Alstyne
TX|42|Allen;Anna;Blue Ridge;Fairview;Farmersville;Lavon;Lowry Crossing;Lucas;McKinney;Melissa;Murphy;Nevada;New Hope;Parker;Princeton;Seis Lagos;St. Paul;Westminster;Weston
TX|43|Dodson;Quail;Samnorwood;Wellington
TX|44|Columbus;Eagle Lake;Garwood;Glidden;Nada;Rock Island;Sheridan;Weimar
TX|45+93|New Braunfels
TX|45|Bulverde;Canyon Lake;Garden Ridge;Spring Branch
TX|46|Comanche;De Leon;Gustine;Lamkin;Proctor
TX|47|Eden;Paint Rock
TX|48+61+90|Pilot Point
TX|48+61|Sanger
TX|48|Callisburg;Gainesville;Lake Kiowa;Lindsay;Muenster;Myra;Oak Ridge;Road Runner;Valley View
TX|49+160|McGregor
TX|49+96|Evant
TX|49|Flat;Gatesville;Mound;Oglesby;South Mountain
TX|50|Paducah
TX|51|Crane
TX|52|Ozona
TX|53|Crosbyton;Lorenzo;Ralls
TX|54|Van Horn
TX|55+102|Dalhart
TX|55|Texline
TX|56+128|Combine;Mesquite;Seagoville
TX|56+198|Rowlett
TX|56+61+219|Grapevine
TX|56+61|Coppell;Lewisville
TX|56+70+219|Grand Prairie
TX|56+70|Cedar Hill;Ferris;Glenn Heights;Ovilla
TX|56|Addison;Balch Springs;Bear Creek Ranch;Cockrell Hill;DeSoto;Duncanville;Farmers Branch;Highland Park;Hutchins;Irving;Lancaster;Sunnyvale;University Park;Wilmer
TX|57+152|O'Donnell
TX|57+155|Ackerly
TX|57|Lamesa;Los Ybanez;Welch
TX|58+142|Yoakum
TX|58|Cuero;Nordheim;Yorktown
TX|59|Hereford
TX|60+73|Pecan Gap
TX|60|Cooper
TX|61+125+183+219+248|Fort Worth
TX|61+219|Flower Mound;Haslet;Roanoke;Southlake;Trophy Club;Westlake
TX|61+248|New Fairview
TX|61|Argyle;Aubrey;Bartonville;Copper Canyon;Corinth;Cross Roads;DISH;Denton;Double Oak;Draper;Hackberry;Hickory Creek;Highland Village;Justin;Krugerville;Krum;Lake Dallas;Lakewood Village;Lantana;Little Elm;Northlake;Oak Point;Paloma Creek;Paloma Creek South;Ponder;Providence Village;Savannah;Shady Shores;The Colony
TX|62|Dickens;Spur
TX|63|Asherton;Big Wells;Brundage;Carrizo Hill;Carrizo Springs;Catarina
TX|64|Clarendon;Hedley;Howardwick;Lelia Lake
TX|65+124|San Diego
TX|65|Benavides;Concepcion;Freer;Realitos
TX|66|Carbon;Cisco;Eastland;Gorman;Ranger;Rising Star
TX|67+164|Odessa
TX|67|Gardendale;Goldsmith;West Odessa
TX|68|Barksdale;Rocksprings
TX|69|Anthony;Butterfield;Canutillo;Clint;El Paso;Fabens;Fort Bliss;Homestead Meadows North;Homestead Meadows South;Horizon City;Morning Glory;Prado Verde;San Elizario;Socorro;Sparks;Tornillo;Vinton;Westway
TX|70+125+219|Mansfield
TX|70+125|Venus
TX|70|Alma;Bardwell;Bristol;Ennis;Garrett;Italy;Maypearl;Midlothian;Milford;Oak Leaf;Palmer;Pecan Hill;Red Oak;Waxahachie
TX|71+96|Hico
TX|71|Bluff Dale;Dublin;Huckabay;Lingleville;Stephenville
TX|72+160|Bruceville-Eddy;Golinda
TX|72|Chilton;Lott;Marlin;Rosebud
TX|73+90|Whitewright
TX|73|Bailey;Bonham;Dodd City;Ector;Honey Grove;Ladonia;Leonard;Ravenna;Savoy;Windom
TX|74|Carmine;Fayetteville;Flatonia;La Grange;Plum;Round Top;Schulenburg
TX|75+126|Hamlin
TX|75|McCaulley;Roby;Rotan;Sylvester
TX|76|Floydada;Lockney
TX|77|Crowell
TX|78+100+169+236|Houston
TX|78+100+236|Katy
TX|78+100|Cinco Ranch;Mission Bend;Missouri City;Stafford
TX|78|Arcola;Beasley;Cumings;Fairchilds;Fifth Street;Four Corners;Fresno;Fulshear;Kendleton;Meadows Place;Needville;Orchard;Pecan Grove;Pleak;Richmond;Rosenberg;Sienna;Simonton;Sugar Land;Thompsons;Weston Lakes
TX|79+249|Winnsboro
TX|79|Mount Vernon
TX|80+144|Oakwood
TX|80+174|Streetman
TX|80|Fairfield;Kirvin;Teague;Wortham
TX|81|Bigfoot;Dilley;Hilltop;Moore;North Pearsall;Pearsall
TX|82+250|Denver City
TX|82|Loop;Seagraves;Seminole
TX|83+100|Friendswood;League City
TX|83|Bacliff;Bayou Vista;Bolivar Peninsula;Clear Lake Shores;Dickinson;Galveston;Hitchcock;Jamaica Beach;Kemah;La Marque;San Leon;Santa Fe;Tiki Island
TX|84|Post
TX|85|Fredericksburg;Harper;Stonewall
TX|86|Garden City
TX|87|Goliad
TX|88+246|Nixon
TX|88|Gonzales;Harwood;Smiley;Waelder
TX|89|Alanreed;Lefors;McLean;Pampa
TX|90|Bells;Collinsville;Denison;Dorchester;Gunter;Howe;Knollwood;Pottsboro;Preston;Sadler;Sherman;Sherwood Shores;Southmayd;Tioga;Tom Bean;Whitesboro
TX|91+101|Longview
TX|91+200|Easton;Kilgore;Lake Cherokee
TX|91+229|Clarksville City;East Mountain;Gladewater;Warren City
TX|91|Lakeport;Liberty City;White Oak
TX|92|Anderson;Bedias;Iola;Pinebrook;Plantersville;Richards;Shiro;Todd Mission
TX|93|Geronimo;Kingsbury;Lake Dunlap;Marion;McQueeney;New Berlin;Redwood;Santa Clara;Seguin;Staples;Zuehl
TX|94+151|Abernathy
TX|94|Edmonson;Hale Center;Petersburg;Plainview;Seth Ward
TX|95|Estelline;Lakeview;Memphis;Turkey
TX|96|Carlton;Hamilton
TX|97|Gruver;Morse;Spearman
TX|98|Chillicothe;Quanah
TX|99+228|Wildwood
TX|99|Kountze;Lumberton;Pinewood Estates;Rose Hill Acres;Silsbee;Sour Lake
TX|100+169|The Woodlands;Tomball
TX|100+236|Waller
TX|100|Aldine;Atascocita;Barrett;Bellaire;Bunker Hill Village;Channelview;Cloverleaf;Crosby;Deer Park;El Lago;Galena Park;Hedwig Village;Highlands;Hilshire Village;Humble;Hunters Creek Village;Jacinto City;Jersey Village;La Porte;Nassau Bay;Pasadena;Piney Point Village;Sheldon;South Houston;Southside Place;Spring;Spring Valley Village;Taylor Lake Village;Webster;West University Place
TX|101|Hallsville;Marshall;Nesbitt;Scottsville;Uncertain;Waskom
TX|102|Channing;Hartley
TX|103+126|Stamford
TX|103|Haskell;O'Brien;Rochester;Rule;Weinert
TX|104+226|Creedmoor
TX|104|Bear Creek;Belterra;Buda;Driftwood;Dripping Springs;Hays;Kyle;Mountain City;Wimberley;Woodcreek
TX|105|Canadian;Glazier
TX|106+128|Mabank;Seven Points
TX|106|Athens;Berryville;Brownsboro;Caney City;Chandler;Coffee City;Enchanted Oaks;Eustace;Gun Barrel City;Log Cabin;Malakoff;Moore Station;Murchison;Payne Springs;Poynor;Star Harbor;Sunrise Shores;Tool;Trinidad
TX|107|Abram;Alamo;Alton;Citrus City;Cuevitas;César Chávez;Doffing;Donna;Doolittle;Edcouch;Edinburg;Elsa;Granjeno;Harding Gill Tract;Hargill;Havana;Heidelberg;Hidalgo;Indian Hills;La Blanca;La Coma Heights;La Homa;La Joya;La Villa;Laguna Seca;Linn;Llano Grande;Lopezville;Los Ebanos;McAllen;Mercedes;Midway North;Midway South;Mila Doce;Mission;Monte Alto;Muniz;Murillo;North Alamo;Olivarez;Palmhurst;Palmview;Palmview South;Penitas;Perezville;Pharr;Progreso;Progreso Lakes;Relampago;Salida del Sol Estates;San Carlos;San Juan;Scissors;South Alamo;Sullivan City;Villa Verde;Weslaco;West Sharyland
TX|108|Abbott;Aquilla;Blum;Bynum;Carl's Corner;Covington;Hillsboro;Hubbard;Itasca;Malone;Mertens;Mount Calm;Penelope;Whitney
TX|109|Anton;Levelland;Opdyke West;Ropesville;Smyer;Sundown;Whitharral
TX|110+125+183|Cresson
TX|110+125|Pecan Plantation
TX|110|Canyon Creek;DeCordova;Granbury;Lipan;Oak Trail Shores;Stockton Bend;Tolar
TX|111|Como;Cumby;Sulphur Springs;Tira
TX|112|Crockett;Grapeland;Kennard;Latexo;Lovelady
TX|113|Big Spring;Coahoma;Forsan;Sand Springs
TX|114|Acala;Dell City;Fort Hancock;Sierra Blanca
TX|115|Caddo Mills;Campbell;Celeste;Commerce;Greenville;Hawk Cove;Lone Oak;Neylandville;Quinlan;Union Valley;West Tawakoni;Wolfe City
TX|116+170|Fritch
TX|116|Borger;Lake Meredith Estates;Sanford;Stinnett
TX|117|Mertzon
TX|118|Bryson;Jacksboro;Perrin
TX|119|Edna;Ganado;La Ward;Lolita;Vanderbilt
TX|120|Browndell;Buna;Evadale;Jasper;Kirbyville;Sam Rayburn
TX|121|Fort Davis;Valentine
TX|122+180|Port Arthur
TX|122|Beaumont;Beauxart Gardens;Bevil Oaks;Central Gardens;China;Fannett;Groves;Hamshire;Nederland;Nome;Port Neches;Taylor Landing
TX|123|Guerra;Hebbronville;Las Lomitas;South Fork Estates;Thompsonville
TX|124|Alfred;Alice;Alice Acres;Amargosa;Ben Bolt;Coyote Acres;K-Bar Ranch;Loma Linda East;Orange Grove;Owl Ranch;Premont;Rancho Alegre;Sandia;South La Paloma;Westdale
TX|125+219|Burleson;Crowley
TX|125|Alvarado;Briaroaks;Cleburne;Coyote Flats;Cross Timber;Godley;Grandview;Joshua;Keene;Rio Vista;The Homesteads
TX|126+208|Lueders
TX|126+220|Abilene
TX|126|Anson;Hawley
TX|127|Falls City;Karnes City;Kenedy;Runge
TX|128+198|Heath;McLendon-Chisholm
TX|128|Cottonwood;Crandall;Elmo;Forney;Grays Prairie;Heartland;Kaufman;Kemp;Oak Grove;Oak Ridge;Post Oak Bend City;Rosser;Scurry;Talty;Terrell;Travis Ranch
TX|129|Boerne;Comfort
TX|130|Sarita
TX|131|Girard;Jayton
TX|132|Center Point;Ingram;Kerrville
TX|133|Junction
TX|134|Guthrie
TX|135|Brackettville;Fort Clark Springs;Spofford
TX|136|Kingsville;Ricardo;Riviera
TX|137|Benjamin;Goree;Knox City;Munday
TX|138|Cotulla;Encinal;Fowlerton
TX|139+193|Deport
TX|139|Blossom;Brookston;Paris;Petty;Powderly;Reno;Roxton;Sun Valley;Toco
TX|140|Amherst;Earth;Littlefield;Olton;Spade;Springlake;Sudan
TX|141|Kempner;Lampasas;Lometa
TX|142|Hallettsville;Moulton;Shiner
TX|143|Dime Box;Giddings;Lexington
TX|144+153|Normangee
TX|144|Buffalo;Centerville;Hilltop Lakes;Jewett;Leona;Marquez
TX|145+169+203|Cleveland
TX|145+186|Big Thicket Lake Estates
TX|145|Ames;Daisetta;Dayton;Dayton Lakes;Devers;Hardin;Hull;Kenefick;Liberty;North Cleveland;Plum Grove
TX|146+160|Mart
TX|146|Coolidge;Groesbeck;Kosse;Mexia;Tehuacana;Thornton
TX|147+178|Booker
TX|147|Darrouzett;Follett;Higgins;Lipscomb
TX|148|George West;Three Rivers
TX|149|Buchanan Dam;Buchanan Lake Village;Kingsland;Llano;Sunrise Beach Village;Tow
TX|150|Mentone
TX|151|Buffalo Springs;Idalou;Lubbock;New Deal;Ransom Canyon;Shallowater;Slaton;Wolfforth
TX|152|New Home;Tahoka;Wilson
TX|153|Madisonville;Midway
TX|154|Jefferson;Pine Harbor
TX|155+164|Midland
TX|155|Stanton
TX|156|Mason
TX|157|Bay City;Blessing;Markham;Matagorda;Midfield;Palacios;Sargent;Van Vleck;Wadsworth
TX|158|Chula Vista;Eagle Pass;Eidson Road;El Indio;Elm Creek;Fabrica;Las Quintas Fronterizas;Normandy;Quemado;Radar Base;Rosita;Seco Mines;Siesta Acres
TX|159|Brady;Melvin;Rochelle
TX|160|Bellmead;Beverly Hills;China Spring;Crawford;Gholson;Hallsburg;Hewitt;Lacy-Lakeview;Leroy;Lorena;Moody;Riesel;Robinson;Ross;Waco;West;Willow Grove;Woodway
TX|161|Tilden
TX|162|Castroville;D'Hanis;Devine;Hondo;LaCoste;Natalia;Yancey
TX|163|Menard
TX|165+245|Thorndale
TX|165|Ben Arnold;Buckholts;Burlington;Cameron;Gause;Milano;Praesel;Rockdale
TX|166|Goldthwaite;Mullin;Priddy
TX|167|Colorado City;Lake Colorado City;Loraine;Westbrook
TX|168|Bowie;Montague;Nocona;Nocona Hills;Ringgold;St. Jo;Sunset
TX|169|Conroe;Cut and Shoot;Deerwood;Grangerland;Magnolia;Montgomery;Oak Ridge North;Panorama Village;Patton Village;Porter Heights;Roman Forest;Shenandoah;Splendora;Stagecoach;Willis;Woodbranch;Woodloch
TX|170|Cactus;Dumas;Sunray
TX|171|Daingerfield;Lone Star;Naples;Omaha
TX|172|Matador;Roaring Springs
TX|173|Appleby;Chireno;Cushing;Garrison;Nacogdoches;Redfield
TX|174|Angus;Barry;Blooming Grove;Corsicana;Dawson;Emhouse;Eureka;Frost;Goodlow;Kerens;Mildred;Mustang;Navarro;Oak Valley;Powell;Retreat;Rice;Richland
TX|175|Deweyville;Newton;South Toledo Bend
TX|176|Roscoe;Sweetwater
TX|177+204|Ingleside;Portland
TX|177|Agua Dulce;Banquete;Bishop;Driscoll;La Paloma-Lost Creek;North San Pedro;Petronila;Port Aransas;Rancho Banquete;Robstown;Sandy Hollow-Escondidas;Spring Gardens;Tierra Grande;Tierra Verde
TX|178|Farnsworth;Perryton;Waka
TX|179|Adrian;Boys Ranch;Vega;Wildorado
TX|180|Bridge City;Forest Heights;Little Cypress;Mauriceville;Orange;Pine Forest;Pinehurst;Rose City;Vidor;West Orange
TX|181+183|Mineral Wells
TX|181|Brazos;Gordon;Graford;Mingus;Palo Pinto;Santo;Strawn
TX|182+200|Tatum
TX|182|Beckville;Carthage;Gary City
TX|183+219+248|Briar
TX|183+219|Azle;Reno
TX|183+248|Springtown
TX|183|Aledo;Annetta;Annetta North;Annetta South;Carter;Cool;Dennis;Garner;Horseshoe Bend;Hudson Oaks;Millsap;Sanctuary;Weatherford;Western Lake;Willow Park
TX|184|Bovina;Farwell;Friona
TX|185|Coyanosa;Fort Stockton;Imperial;Iraan;Sheffield
TX|186|Cedar Point;Corrigan;Goodrich;Indian Springs;Livingston;Onalaska;Pleasant Hill;Seven Oaks;West Livingston
TX|187+190|Amarillo;Bushland
TX|187|Bishop Hills
TX|188|Marfa;Presidio;Redford
TX|189+249|Alba
TX|189|East Tawakoni;Emory;Point
TX|190+218|Happy
TX|190|Canyon;Lake Tanglewood;Palisades;Rockwell Place;Timbercreek Canyon;Umbarger
TX|191|Big Lake
TX|192|Camp Wood;Leakey
TX|193|Annona;Avery;Bogata;Clarksville;Detroit
TX|194|Balmorhea;Pecos;Toyah
TX|195|Austwell;Bayside;Refugio;Tivoli;Woodsboro
TX|196|Miami
TX|197|Bremond;Calvert;Franklin;Hearne
TX|198|Fate;Mobile City;Rockwall
TX|199|Ballinger;Miles;Rowena;Wingate;Winters
TX|200+211|Overton
TX|200|Henderson;Mount Enterprise;New London
TX|201|Hemphill;Milam;Pineland
TX|202|Broaddus;San Augustine
TX|203|Cape Royale;Coldspring;Oakhurst;Point Blank;Shepherd
TX|204|Country Acres;Del Sol;Edgewater Estates;Edroy;Falman;Gregory;Ingleside on the Bay;La Paloma Addition;Lake City;Lakeshore Gardens-Hidden Acres;Lakeside;Loma Linda;Mathis;Morgan Farm;Odem;Paisano Park;Rancho Chico;San Patricio;Sinton;Taft;Taft Southwest;Tradewinds
TX|205|Richland Springs;San Saba
TX|206|Eldorado
TX|207|Fluvanna;Hermleigh;Snyder
TX|208|Albany;Moran
TX|209|Center;Huxley;Joaquin;Shelbyville;Tenaha;Timpson
TX|210|Stratford;Texhoma
TX|211|Arp;Emerald Bay;Hideaway;Lindale;New Chapel Hill;Noonday;Tyler;Whitehouse;Winona
TX|212|Glen Rose
TX|213|Airport Heights;Alto Bonito Heights;Amada Acres;Anacua;B and E;Barrera;Benjamin Perez;Buena Vista;Camargito;Campo Verde;Casa Blanca;Casas;Chaparrito;Chapeno;Delmita;E. Lopez;East Alto Bonito;El Brazil;El Castillo;El Chaparral;El Mesquite;El Quiote;El Rancho Vela;El Refugio;El Socio;Elias-Fela Solis;Escobares;Eugenio Saenz;Evergreen;Falcon Heights;Falcon Village;Falconaire;Fernando Salinas;Flor del Rio;Fronton;Fronton Ranchettes;Garceno;Garciasville;Garza-Salinas II;Guadalupe Guerra;Gutierrez;H. Cuellar Estates;Hilltop;Indio;J.F. Villareal;Jardin de San Julian;La Carla;La Casita;La Chuparosa;La Escondida;La Esperanza;La Grulla;La Loma de Falcon;La Minita;La Paloma Ranchettes;La Puerta;La Rosita;La Victoria;Las Lomas;Loma Linda East;Loma Linda West;Loma Vista;Longoria;Los Alvarez;Los Arrieros;Los Barreras;Los Ebanos;Manuel Garcia;Manuel Garcia II;Martinez;Mi Ranchito Estate;Miguel Barrera;Mikes;Moraida;Narciso Pena;Netos;Nina;North Escobares;Olivia Lopez de Gutierrez;Olmito and Olmito;Pablo Pena;Palo Blanco;Pena;Quesada;Rafael Pena;Ramirez-Perez;Ramos;Ranchitos del Norte;Regino Ramirez;Rio Grande City;Rivereno;Roma;Salineño;Salineño North;Sammy Martinez;San Fernando;San Isidro;Sandoval;Santa Cruz;Santel;Sunset;Tierra Dorada;Valle Hermoso;Valle Vista;Victoria Vera;Villarreal;West Alto Bonito;Zarate
TX|214|Breckenridge
TX|215|Sterling City
TX|216|Aspermont
TX|217|Sonora
TX|218|Kress;Tulia
TX|219+248|Newark;Pecan Acres
TX|219|Arlington;Bedford;Benbrook;Blue Mound;Colleyville;Dalworthington Gardens;Edgecliff Village;Euless;Everman;Forest Hill;Haltom City;Hurst;Keller;Kennedale;Lake Worth;Lakeside;North Richland Hills;Pantego;Pelican Bay;Rendon;Richland Hills;River Oaks;Saginaw;Sansom Park;Watauga;Westover Hills;Westworth Village;White Settlement
TX|220|Buffalo Gap;Impact;Lawn;Merkel;Potosi;Trent;Tuscola;Tye
TX|221|Sanderson
TX|222|Brownfield;Meadow;Wellman
TX|223|Elbert;Throckmorton;Woodson
TX|224|Miller's Cove;Mount Pleasant;Talco;Winfield
TX|225|Carlsbad;Christoval;Grape Creek;San Angelo
TX|226+245|Cedar Park;Leander;Pflugerville;Round Rock
TX|226|Barton Creek;Bee Cave;Briarcliff;Garfield;Hornsby Bend;Hudson Bend;Jonestown;Lago Vista;Lakeway;Lost Creek;Manchaca;Manor;Point Venture;Rollingwood;San Leanna;Shady Hollow;Steiner Ranch;Sunset Valley;The Hills;Volente;Webberville;Wells Branch;West Lake Hills
TX|227|Groveton;Trinity;Westwood Shores
TX|228|Chester;Colmesneil;Ivanhoe;Warren;Woodville
TX|229|Big Sandy;Gilmer;Ore City;Union Grove
TX|230|McCamey;Rankin
TX|231|Knippa;Sabinal;Utopia;Uvalde;Uvalde Estates
TX|232|Amistad;Box Canyon;Cienegas Terrace;Del Rio;Laughlin AFB;Val Verde Park
TX|233|Ben Wheeler;Callender Lake;Canton;Edgewood;Edom;Fruitvale;Grand Saline;Myrtle Springs;Van;Wills Point
TX|234|Bloomington;Inez;Placedo;Quail Creek;Victoria
TX|235|Huntsville;New Waverly;Riverside
TX|236|Brookshire;Hempstead;Pattison;Pine Island;Prairie View
TX|237+247|Monahans
TX|237|Barstow;Grandfalls;Pyote;Southwest Sandhill;Thorntonville;Wickett
TX|238|Brenham;Burton
TX|239|Aguilares;Bonanza Hills;Botines;Bruni;Colorado Acres;El Cenizo;Four Points;Hillside Acres;La Coma;La Moca Ranch;La Presa;Laredo;Laredo Ranchettes;Laredo Ranchettes West;Las Haciendas;Las Pilas;Los Altos;Los Arcos;Los Centenarios;Los Corralitos;Los Huisaches;Los Minerales;Los Nopalitos;Los Veteranos I;Los Veteranos II;Mirando City;Oilton;Pueblo East;Pueblo Nuevo;Ranchitos East;Ranchitos Las Lomas;Ranchos Penitas West;Rio Bravo;San Carlos I;San Carlos II;Sunset Acres;Tanquecitos South Acres;Tanquecitos South Acres II;Valle Verde
TX|240|Boling;East Bernard;El Campo;Hungerford;Iago;Louise;Wharton
TX|241|Allison;Mobeetie;Shamrock;Wheeler
TX|242|Burkburnett;Cashion Community;Electra;Iowa Park;Pleasant Valley;Wichita Falls
TX|243|Harrold;Lockett;Oklaunion;Vernon
TX|244|Lasara;Los Angeles;Lyford;Port Mansfield;Ranchette Estates;Raymondville;San Perlita;Santa Monica;Sebastian;Zapata Ranch
TX|245|Brushy Creek;Coupland;Florence;Georgetown;Granger;Hutto;Jarrell;Liberty Hill;Santa Rita Ranch;Serenada;Sonterra;Taylor;Thrall;Weir
TX|246|Floresville;La Vernia;Poth;Stockdale
TX|247|Kermit;Wink
TX|248|Alvord;Aurora;Boyd;Bridgeport;Chico;Decatur;Lake Bridgeport;Paradise;Rhome;Runaway Bay
TX|249|Hawkins;Holly Lake Ranch;Mineola;Quitman;Yantis
TX|250|Plains
TX|251|Graham;Loving;Newcastle;Olney
TX|252|Falcon Lake Estates;Falcon Mesa;Las Palmas;Lopeño;Los Lobos;Medina;Morales-Sanchez;New Falcon;Ramireno;San Ygnacio;Siesta Shores;Zapata
TX|253|Amaya;Batesville;Chula Vista;Crystal City;La Pryor;Loma Grande
UT|0|Beaver;Milford;Minersville
UT|1|Bear River City;Brigham City;Corinne;Deweyville;Elwood;Fielding;Garland;Honeyville;Howell;Mantua;Perry;Plymouth;Portage;Riverside;Snowville;South Willard;Thatcher;Tremonton;Willard
UT|2|Amalga;Avon;Benson;Cache;Clarkston;Cornish;Cove;Hyde Park;Hyrum;Lewiston;Logan;Mendon;Millville;Newton;Nibley;North Logan;Paradise;Peter;Providence;Richmond;River Heights;Smithfield;Trenton;Wellsville
UT|3|Carbonville;Clear Creek;East Carbon;Helper;Kenilworth;Price;Scofield;Spring Glen;Wellington;West Wood
UT|4|Dutch John;Flaming Gorge;Manila
UT|5|Bountiful;Centerville;Clearfield;Clinton;Farmington;Fruit Heights;Kaysville;Layton;North Salt Lake;South Weber;Sunset;Syracuse;West Bountiful;West Point;Woods Cross
UT|6|Altamont;Bluebell;Duchesne;Myton;Neola;Roosevelt;Tabiona
UT|7|Castle Dale;Clawson;Cleveland;Elmo;Emery;Ferron;Green River;Huntington;Orangeville
UT|8|Antimony;Boulder;Bryce Canyon City;Cannonville;Escalante;Hatch;Henrieville;Panguitch;Tropic
UT|9|Castle Valley;Moab;Thompson Springs
UT|10|Beryl Junction;Brian Head;Cedar City;Cedar Highlands;Enoch;Kanarraville;Modena;Newcastle;Paragonah;Parowan;Summit
UT|11+24|Santaquin
UT|11|Eureka;Levan;Mona;Nephi;Rocky Ridge
UT|12|Alton;Big Water;Glendale;Kanab;Orderville
UT|13|Delta;Deseret;Fillmore;Hinckley;Holden;Kanosh;Leamington;Lynndyl;Meadow;Oak City;Oasis;Scipio;Sutherland
UT|14|Morgan;Mountain Green
UT|15|Circleville;Junction;Kingston;Marysvale
UT|16|Garden;Garden City;Laketown;Randolph;Woodruff
UT|17+24|Bluffdale;Draper
UT|17|Alta;Brighton;Copperton metro;Cottonwood Heights;Emigration Canyon metro;Granite;Herriman;Holladay;Kearns metro;Magna metro;Midvale;Millcreek;Murray;Riverton;Salt Lake City;Sandy;South Jordan;South Salt Lake;Taylorsville;West Jordan;West Valley City;White City metro
UT|18|Aneth;Blanding;Bluff;Halchita;Halls Crossing;La Sal;Mexican Hat;Montezuma Creek;Monticello;Navajo Mountain;Oljato-Monument Valley;Spanish Valley;Tselakai Dezza;White Mesa
UT|19|Centerfield;Ephraim;Fairview;Fayette;Fountain Green;Gunnison;Manti;Mayfield;Moroni;Mount Pleasant;Spring City;Sterling;Wales
UT|20|Annabella;Aurora;Central Valley;Elsinore;Glenwood;Joseph;Koosharem;Monroe;Redmond;Richfield;Salina;Sigurd
UT|21+25|Park City
UT|21|Coalville;East Basin;Echo;Francis;Henefer;Hoytsville;Kamas;Marion;Oakley;Peoa;Samak;Silver Summit;Snyderville;Summit Park;Wanship;Woodland
UT|22|Dugway;Erda;Grantsville;Ophir;Rush Valley;Stansbury Park;Stockton;Tooele;Vernon;Wendover
UT|23|Ballard;Bonanza;Fort Duchesne;Jensen;Lapoint;Maeser;Naples;Randlett;Vernal;Whiterocks
UT|24|Alpine;American Fork;Benjamin;Cedar Fort;Cedar Hills;Eagle Mountain;Elberta;Elk Ridge;Fairfield;Genola;Goshen;Highland;Hobble Creek;Lake Shore;Lehi;Lindon;Mapleton;Orem;Palmyra;Payson;Pleasant Grove;Provo;Salem;Saratoga Springs;Spanish Fork;Spring Lake;Springville;Sundance;Vineyard;West Mountain;Woodland Hills
UT|25|Charleston;Daniel;Heber;Hideout;Independence;Interlaken;Midway;Timber Lakes;Wallsburg
UT|26|Apple Valley;Central;Dammeron Valley;Enterprise;Hildale;Hurricane;Ivins;La Verkin;Leeds;New Harmony;Pine Valley;Rockville;Santa Clara;Springdale;St. George;Toquerville;Veyo;Virgin;Washington
UT|27|Bicknell;Fremont;Hanksville;Loa;Lyman;Teasdale;Torrey
UT|28|Eden;Farr West;Harrisville;Hooper;Huntsville;Liberty;Marriott-Slaterville;North Ogden;Ogden;Plain City;Pleasant View;Riverdale;Roy;South Ogden;Uintah;Washington Terrace;West Haven;Wolf Creek
VA|0+85|Belle Haven
VA|0|Accomac;Atlantic;Bayside;Bloxom;Bobtown;Boston;Captains Cove;Cats Bridge;Chase Crossing;Chincoteague;Deep Creek;Gargatha;Greenbackville;Greenbush;Hallwood;Harborton;Horntown;Keller;Lee Mont;Locust Mount;Makemie Park;Mappsburg;Mappsville;Melfa;Metompkin;Modest Town;Nelsonia;New Church;Oak Hall;Onancock;Onley;Painter;Parksley;Pastoria;Pungoteague;Quinby;Sanford;Savage Town;Savageville;Saxis;Schooner Bay;Southside Chesconessex;Tangier;Tasley;Temperanceville;Wachapreague;Wattsville;Whitesville
VA|1+43|Scottsville
VA|1+81|Afton
VA|1|Crozet;Earlysville;Esmont;Free Union;Hollymead;Ivy;Keswick;North Garden;Pantops;Piney Mountain;Rio;Rivanna;University of Virginia
VA|2|Alexandria
VA|3|Callaghan;Clifton Forge;Cliftondale Park;Iron Gate;Low Moor;Mallow;Selma
VA|4|Amelia Court House
VA|5|Amherst;Madison Heights
VA|6+19|Concord
VA|6+97|Pamplin City
VA|6|Appomattox
VA|7|Arlington
VA|8+107|Grottoes
VA|8+81|Wintergreen
VA|8|Augusta Springs;Churchville;Craigsville;Crimora;Deerfield;Dooms;Fishersville;Greenville;Harriston;Jolivue;Lyndhurst;Middlebrook;Mount Sidney;New Hope;Sherando;Stuarts Draft;Verona;Weyers Cave
VA|9|Hot Springs;Millboro;Warm Springs
VA|10|Bedford;Big Island;Forest;Moneta;Montvale;Stewartsville
VA|12|Bastian;Bland;Mechanicsburg;Rocky Gap
VA|13+105|Hollins
VA|13|Blue Ridge;Buchanan;Cloverdale;Daleville;Eagle Rock;Fincastle;Glen Wilton;Laymantown;Troutville
VA|14|Bristol
VA|15+78|Brodnax
VA|15|Alberta;Ebony;Gasburg;Lawrenceville;Warfield
VA|16+34|Breaks
VA|16|Big Rock;Grundy;Vansant
VA|17|Buckingham Courthouse;Dillwyn;Yogaville
VA|18|Buena Vista
VA|19|Altavista;Brookneal;Lynchburg;Rustburg;Timberlake
VA|20|Bowling Green;Lake Caroline;Lake Land'Or;Port Royal
VA|21+51|Hilltown
VA|21|Cana;Fancy Gap;Hillsville;Woodlawn
VA|22|Charles City
VA|23|Charlotte Court House;Drakes Branch;Keysville;Phenix
VA|24|Charlottesville
VA|25|Chesapeake
VA|26|Bellwood;Bensley;Bon Air;Brandermill;Chester;Enon;Ettrick;Manchester;Matoaca;Meadowbrook;Midlothian;Rockwood;Woodlake
VA|27+122|Shenandoah Farms
VA|27|Berryville;Boyce;Shenandoah Retreat
VA|28|Colonial Heights
VA|29|Covington
VA|30|New Castle
VA|31|Brandy Station;Culpeper
VA|32+97|Farmville
VA|32|Cumberland
VA|33|Danville
VA|34+108|Dante
VA|34|Clinchco;Clintwood;Haysi
VA|35|Dinwiddie;McKenney
VA|36|Emporia
VA|37|Tappahannock
VA|38+70|Herndon
VA|38+99|Occoquan
VA|38|Annandale;Bailey's Crossroads;Braddock;Bull Run;Burke;Burke Centre;Centreville;Chantilly;Clifton;Crosspointe;Difficult Run;Dranesville;Dunn Loring;Fair Lakes;Fair Oaks;Fairfax Station;Floris;Fort Belvoir;Fort Hunt;Franconia;Franklin Farm;George Mason;Great Falls;Great Falls Crossing;Greenbriar;Groveton;Hayfield;Huntington;Hutchison;Hybla Valley;Idylwood;Kings Park;Kings Park West;Kingstowne;Lake Barcroft;Laurel Hill;Lincolnia;Long Branch;Lorton;Mantua;Mason Neck;McLean;McNair;Merrifield;Mount Vernon;Navy;Newington;Newington Forest;North Springfield;Oakton;Pimmit Hills;Ravensworth;Reston;Rose Hill;Seven Corners;South Run;Springfield;Sully Square;Tysons;Union Mill;Vienna;West Falls Church;West Springfield;Wolf Trap;Woodburn;Woodlawn
VA|39|Fairfax
VA|40|Falls Church
VA|41|Bealeton;Calverton;Catlett;Marshall;Midland;New Baltimore;Opal;Paris;Rectortown;Remington;The Plains;Upperville;Warrenton
VA|42|Floyd
VA|43|Columbia;Lake Monticello;Palmyra
VA|44|Boones Mill;Ferrum;Henry Fork;North Shore;Penhook;Rocky Mount;Union Hall;Westlake Corner
VA|45|Franklin
VA|46|Brucetown;Gore;Lake Holiday;Middletown;Shawneeland;Stephens City
VA|47|Fredericksburg
VA|48|Eggleston;Glen Lyn;Narrows;Pearisburg;Pembroke;Rich Creek;Ripplemead
VA|49|Gloucester Courthouse;Gloucester Point
VA|50|Goochland
VA|51|Baywood;Fries;Galax;Independence;Stevens Creek;Troutdale
VA|52|Ruckersville;Stanardsville;Twin Lakes
VA|53+119|Jarratt
VA|54+78|Clarksville
VA|54|Clover;Cluster Springs;Halifax;Mountain Road;Nathalie;Riverdale;Scottsburg;South Boston;Virgilina
VA|55|Hampton
VA|56|Ashland;Hanover;Mechanicsville
VA|57|Harrisonburg
VA|58|Chamberlayne;Dumbarton;East Highland Park;Glen Allen;Highland Springs;Innsbrook;Lakeside;Laurel;Montrose;Sandston;Short Pump;Tuckahoe;Wyndham
VA|59|Bassett;Chatmoss;Collinsville;Fieldale;Horse Pasture;Laurel Park;Oak Level;Ridgeway;Sandy Level;Stanleytown;Villa Heights
VA|60|McDowell;Monterey
VA|61|Hopewell
VA|62|Benns Church;Camptown;Carrollton;Carrsville;Rushmere;Smithfield;Windsor
VA|64|Dahlgren;Dahlgren Center;Fairview Beach;King George;Passapatanzy
VA|65|Central Garage;King William;West Point
VA|66|King and Queen Court House
VA|67+86|Kilmarnock
VA|67|Irvington;Lancaster;Weems;White Stone
VA|68|Dryden;Ewing;Jonesville;Keokee;Pennington Gap;Rose Hill;St. Charles;Stickleyville
VA|69|Lexington
VA|70|Aldie;Arcola;Ashburn;Belmont;Brambleton;Broadlands;Cascades;Countryside;Dulles Town Center;Goose Creek Village;Hamilton;Hillsboro;Kincora;Lansdowne;Leesburg;Loudoun Valley Estates;Lovettsville;Lowes Island;Middleburg;Moorefield;Oak Grove;One Loudoun;Purcellville;Round Hill;South Riding;Sterling;Stone Ridge;Sugarland Run;University Center;Waterford
VA|71|Blue Ridge Shores;Louisa;Mineral
VA|72|Kenbridge;Lunenburg;Victoria
VA|73|Brightwood;Madison
VA|74|Manassas
VA|75|Manassas Park
VA|76|Martinsville
VA|77|Gwynn;Mathews
VA|78|Baskerville;Boydton;Bracey;Chase City;Fairview;La Crosse;South Hill;Thynedale;Union Level
VA|79|Deltaville;Saluda;Urbanna
VA|80|Belview;Blacksburg;Christiansburg;Elliston;Lafayette;Merrimac;Plum Creek;Prices Fork;Riner;Shawsville
VA|81|Arrington;Lovingston;Nellysford;Schuyler;Shipman
VA|82|New Kent
VA|83|Newport News
VA|84|Norfolk
VA|85|Cape Charles;Cheriton;Eastville;Exmore;Franktown;Nassawadox;Willis Wharf
VA|86|Heathsville
VA|87|Norton
VA|88|Blackstone;Burkeville;Crewe;Nottoway Court House
VA|89|Barboursville;Gordonsville;Lake of the Woods;Orange
VA|90|Luray;Shenandoah;Stanley
VA|91|Meadows of Dan;Patrick Springs;Stuart
VA|92|Petersburg
VA|93|Blairs;Chatham;Gretna;Hurt;Motley;Mount Hermon
VA|94|Poquoson
VA|95|Portsmouth
VA|96|Powhatan
VA|97|Hampden-Sydney
VA|98|Disputanta;Fort Lee;Prince George;Templeton
VA|99+115|Quantico Base
VA|99|Buckhall;Bull Run;Bull Run Mountain Estates;Cherry Hill;County Center;Dale City;Dumfries;Gainesville;Haymarket;Independent Hill;Innovation;Lake Ridge;Leesylvania;Linton Hall;Loch Lomond;Montclair;Nokesville;Potomac Mills;Quantico;Sudley;Triangle;Woodbridge;Yorkshire
VA|100|Allisonia;Belspring;Draper;Dublin;Fairlawn;Hiwassee;New River;Parrott;Pulaski;Snowville
VA|101|Radford
VA|102+122|Chester Gap
VA|102|Flint Hill;Sperryville;Washington
VA|103|Warsaw
VA|104|Richmond
VA|105|Cave Spring;Glenvar;Roanoke;Vinton
VA|106|East Lexington;Fairfield;Glasgow;Goshen
VA|107|Belmont Estates;Bridgewater;Broadway;Dayton;Elkton;Keezletown;Linville;Massanetta Springs;Massanutten;McGaheysville;Mount Crawford;Port Republic;Singers Glen;Timberville
VA|108+120|Raven
VA|108+128|St. Paul
VA|108|Castlewood;Cleveland;Honaker;Lebanon
VA|109|Salem
VA|110|Clinchport;Duffield;Dungannon;Gate City;Hiltons;Nickelsville;Weber City
VA|111|Basye;Edinburg;Maurertown;Mount Clifton;Mount Jackson;New Market;Strasburg;Toms Brook;Woodstock
VA|112+123|Saltville
VA|112|Adwolf;Allison Gap;Atkins;Chilhowie;Marion;McMullin;Seven Mile Ford;Sugar Grove
VA|113|Boykins;Branchville;Capron;Courtland;Ivor;Newsoms;Sedley;Southampton Meadows
VA|114|Lake Wilderness;Spotsylvania Courthouse
VA|115|Aquia Harbour;Boswell's Corner;Camp Barrett;Falmouth;Southern Gateway;Stafford Courthouse
VA|116|Staunton
VA|117|Suffolk
VA|118|Claremont;Dendron;Scotland;Surry
VA|119|Stony Creek;Sussex;Wakefield;Waverly
VA|120|Abbs Valley;Amonate;Bluefield;Boissevain;Cedar Bluff;Claypool Hill;Doran;Falls Mills;Gratton;Jewell Ridge;Pocahontas;Pounding Mill;Richlands;Springville;Tazewell
VA|121|Virginia Beach
VA|122|Apple Mountain Lake;Front Royal;Shenandoah Shores;Skyland Estates
VA|123|Abingdon;Damascus;Emory;Glade Spring;Meadowview;Mendota
VA|124|Waynesboro
VA|125|Colonial Beach;Montross
VA|126|Williamsburg
VA|127|Winchester
VA|128|Appalachia;Big Stone Gap;Big Stone Gap East;Coeburn;Dunbar;East Stone Gap;Osaka;Pound;Riverview;Stonega;Tacoma;The University of Virginia's College at Wise;Wise
VA|129|Austinville;Fort Chiswell;Ivanhoe;Max Meadows;Rural Retreat;Wytheville
VA|130|Bethel Manor;Yorktown
VT|0|Addison;Bridport;Bristol;Cornwall;East Middlebury;Ferrisburgh;Goshen;Granville;Hancock;Leicester;Lincoln;Middlebury;Monkton;New Haven;Orwell;Panton;Ripton;Salisbury;Shoreham;South Lincoln;Starksboro;Vergennes;Waltham;Weybridge;Whiting
VT|1+12|Stratton Mountain
VT|1|Arlington;Bennington;Dorset;East Dorset;Glastenbury;Landgrove;Manchester;Manchester Center;North Bennington;North Pownal;Old Bennington;Peru;Pownal;Pownal Center;Readsboro;Rupert;Sandgate;Searsburg;Shaftsbury;South Shaftsbury;Stamford;Sunderland;Winhall;Woodford
VT|2|Barnet;Burke;Danville;East Burke;Groton;Hardwick;Kirby;Lyndon;Lyndon Center;Lyndonville;Newark;Peacham;Ryegate;Sheffield;St. Johnsbury;Stannard;Sutton;Walden;Waterford;West Burke;Wheelock
VT|3|Bolton;Bolton Valley;Burlington;Charlotte;Colchester;East Charlotte;Essex;Essex Junction;Hanksville;Hinesburg;Huntington;Huntington Center;Jericho;Milton;Richmond;Shelburne;South Burlington;St. George;Underhill;Underhill Center;Underhill Flats;West Charlotte;Westford;Williston;Winooski
VT|4|Averill;Beecher Falls;Bloomfield;Brighton;Brunswick;Canaan;Concord;East Haven;Ferdinand;Gilman;Granby;Guildhall;Island Pond;Lemington;Lewis;Lunenburg;Maidstone;Norton;Victory
VT|5|Bakersfield;Berkshire;Enosburg Falls;Enosburgh;Fairfax;Fairfield;Fletcher;Franklin;Georgia;Highgate;Highgate Center;Highgate Springs;Montgomery;Richford;Sheldon;St. Albans;Swanton
VT|6|Alburgh;Grand Isle;Isle La Motte;North Hero;South Hero
VT|7|Belvidere;Cambridge;Eden;Elmore;Hyde Park;Jeffersonville;Johnson;Morristown;Morrisville;North Hyde Park;Stowe;Waterville;Wolcott
VT|8|Bradford;Braintree;Brookfield;Chelsea;Corinth;Fairlee;Newbury;Orange;Randolph;Strafford;Thetford;Topsham;Tunbridge;Vershire;Washington;Wells River;West Fairlee;Williamstown
VT|9|Albany;Barton;Brownington;Charleston;Coventry;Craftsbury;Derby;Derby Center;Derby Line;Glover;Greensboro;Greensboro Bend;Holland;Irasburg;Jay;Lowell;Morgan;Newport;Newport Center;North Troy;Orleans;Troy;Westfield;Westmore
VT|10|Benson;Brandon;Castleton;Castleton Four Corners;Chittenden;Clarendon;Danby;East Poultney;Fair Haven;Hubbardton;Ira;Killington;Killington Village;Mendon;Middletown Springs;Mount Holly;Mount Tabor;North Clarendon;Pawlet;Pittsfield;Pittsford;Poultney;Proctor;Rutland;Shrewsbury;Sudbury;Tinmouth;Wallingford;Wells;West Haven;West Pawlet;West Rutland
VT|11|Barre;Berlin;Cabot;Calais;Duxbury;East Barre;East Montpelier;Fayston;Graniteville;Marshfield;Middlesex;Montpelier;Moretown;Northfield;Plainfield;Roxbury;South Barre;Waitsfield;Warren;Waterbury;Waterbury Center;Websterville;Woodbury;Worcester
VT|12|Algiers;Athens;Bellows Falls;Brattleboro;Brookline;Chimney Hill;Dover;Dummerston;Grafton;Guilford;Halifax;Harmonyville;Jacksonville;Jamaica;Londonderry;Marlboro;Newfane;North Westminster;Putney;Rockingham;Saxtons River;Somerset;South Londonderry;Stratton;Townshend;Vernon;Wardsboro;West Brattleboro;West Dummerston;Westminster;Whitingham;Wilmington;Windham
VT|13|Andover;Ascutney;Baltimore;Barnard;Bethel;Bridgewater;Cavendish;Chester;Hartford;Hartford Village;Hartland;Ludlow;North Hartland;North Springfield;Norwich;Perkinsville;Plymouth;Pomfret;Proctorsville;Quechee;Reading;Rochester;Royalton;Sharon;South Royalton;South Woodstock;Springfield;Stockbridge;Weathersfield;West Windsor;West Woodstock;Weston;White River Junction;Wilder;Windsor;Woodstock
WA|0|Hatton;Lind;Othello;Ritzville;Washtucna
WA|1|Anatone;Asotin;Clarkston;Clarkston Heights-Vineland;West Clarkston-Highland
WA|2|Benton City;Finley;Kennewick;Prosser;Richland;West Richland
WA|3|Cashmere;Chelan;Chelan Falls;Entiat;Leavenworth;Manson;South Wenatchee;Sunnyslope;Wenatchee
WA|4|Bell Hill;Blyn;Carlsborg;Clallam Bay;Forks;Jamestown;Neah Bay;Port Angeles;Port Angeles East;River Road;Sekiu;Sequim
WA|5+7|Woodland
WA|5|Amboy;Barberton;Battle Ground;Brush Prairie;Camas;Cherry Grove;Dollars Corner;Duluth;Felida;Fern Prairie;Five Corners;Hazel Dell;Hockinson;La Center;Lake Shore;Lewisville;Meadow Glade;Minnehaha;Mount Vista;Orchards;Ridgefield;Salmon Creek;Vancouver;Venersborg;Washougal;Yacolt
WA|6|Dayton;Starbuck
WA|7|Beacon Hill;Castle Rock;Cougar;Kalama;Kelso;Lexington;Longview;Longview Heights;Ryderwood
WA|8+12+23|Coulee Dam
WA|8|Bridgeport;East Wenatchee;Mansfield;Rock Island;Waterville
WA|9|Barney's Junction;Barstow;Boyds;Curlew;Curlew Lake;Danville;Inchelium;Keller;Laurier;Malo;Orient;Pine Grove;Republic;Torboy;Twin Lakes
WA|10|Basin City;Connell;Kahlotus;Mesa;Pasco;West Pasco
WA|11|Pataha;Pomeroy
WA|12|Banks Lake South;Beverly;Cascade Valley;Coulee City;Crescent Bar;Desert Aire;Electric City;Ephrata;George;Grand Coulee;Hartline;Krupp;Lakeview;Marine View;Marlin;Mattawa;Moses Lake;Moses Lake North;Quincy;Royal City;Schwana;Soap Lake;Sunland Estates;Warden;Wheeler;Wilson Creek
WA|13+15|Queets
WA|13|Aberdeen;Aberdeen Gardens;Amanda Park;Brady;Central Park;Cohassett Beach;Copalis Beach;Cosmopolis;Elma;Grayland;Hogans Corner;Hoquiam;Humptulips;Malone;Markham;McCleary;Moclips;Montesano;Neilton;Oakville;Ocean City;Ocean Shores;Ocosta;Oyehut;Pacific Beach;Porter;Qui-nai-elt Village;Santiago;Satsop;Taholah;Westport
WA|14|Camano;Clinton;Coupeville;Freeland;Langley;Oak Harbor;Whidbey Island Station
WA|15|Brinnon;Marrowstone;Port Hadlock-Irondale;Port Ludlow;Port Townsend;Quilcene
WA|16+26|Auburn;Enumclaw;Milton;Pacific
WA|16+30|Bothell
WA|16|Algona;Ames Lake;Baring;Beaux Arts Village;Bellevue;Black Diamond;Boulevard Park;Bryn Mawr-Skyway;Burien;Carnation;Clyde Hill;Cottage Lake;Covington;Des Moines;Duvall;East Renton Highlands;Fairwood;Fall City;Federal Way;Hobart;Hunts Point;Issaquah;Kenmore;Kent;Kirkland;Lake Forest Park;Lake Holm;Lake Marcel-Stillwater;Lake Morton-Berrydale;Lakeland North;Lakeland South;Maple Heights-Lake Desire;Maple Valley;Medina;Mercer Island;Mirrormont;Newcastle;Normandy Park;North Bend;Ravensdale;Redmond;Renton;Riverbend;Riverpoint;Sammamish;SeaTac;Seattle;Shadow Lake;Shoreline;Skykomish;Snoqualmie;Tukwila;Union Hill-Novelty Hill;Vashon;White Center;Wilderness Rim;Woodinville;Yarrow Point
WA|17|Bainbridge Island;Bangor Base;Bethel;Bremerton;Burley;Chico;East Port Orchard;Enetai;Erlands Point;Gorst;Hansville;Indianola;Keyport;Kingston;Kitsap Lake;Lofall;Manchester;Navy Yard City;Parkwood;Port Gamble Tribal Community;Port Orchard;Poulsbo;Rocky Point;Seabeck;Silverdale;Southworth;Suquamish;Tracyton
WA|18|Cle Elum;Easton;Ellensburg;Kittitas;Ronald;Roslyn;Snoqualmie Pass;South Cle Elum;Thorp;Vantage
WA|19|Bickleton;Bingen;Centerville;Dallesport;Glenwood;Goldendale;Klickitat;Lyle;Maryhill;Roosevelt;Trout Lake;White Salmon;Wishram
WA|20|Centralia;Chehalis;Fords Prairie;Mineral;Morton;Mossyrock;Napavine;Onalaska;Packwood;Pe Ell;Toledo;Vader;Winlock
WA|21|Almira;Creston;Davenport;Harrington;Odessa;Reardan;Sprague;Wilbur
WA|22|Allyn;Belfair;Grapeview;Hoodsport;Shelton;Skokomish;Union
WA|23|Brewster;Conconully;Disautel;Elmer City;Loomis;Malott;Methow;Nespelem;Nespelem Community;North Omak;Okanogan;Omak;Oroville;Pateros;Riverside;Tonasket;Twisp;Winthrop
WA|24|Bay Center;Chinook;Ilwaco;Lebam;Long Beach;Naselle;Ocean Park;Raymond;South Bend;Tokeland;Willapa
WA|25|Cusick;Ione;Metaline;Metaline Falls;Newport
WA|26|Alder;Alderton;Anderson Island;Artondale;Ashford;Bonney Lake;Browns Point;Buckley;Canterwood;Carbonado;Clear Lake;Clover Creek;Crocker;Dash Point;DuPont;Eatonville;Edgewood;Elbe;Elk Plain;Fife;Fife Heights;Fircrest;Fort Lewis;Fox Island;Frederickson;Gig Harbor;Graham;Greenwater;Herron Island;Home;Kapowsin;Ketron Island;Key Center;La Grande;Lake Tapps;Lakewood;Longbranch;Maplewood;McChord AFB;McKenna;McMillin;Midland;North Fort Lewis;North Puyallup;Orting;Parkland;Prairie Heights;Prairie Ridge;Purdy;Puyallup;Raft Island;Rosedale;Roy;Ruston;South Creek;South Hill;South Prairie;Spanaway;Stansberry Lake;Steilacoom;Summit;Summit View;Sumner;Tacoma;Tehaleh;University Place;Vaughn;Waller;Wauna;Wilkeson;Wollochet
WA|27|Friday Harbor;Roche Harbor
WA|28|Alger;Anacortes;Bay View;Big Lake;Bow;Burlington;Clear Lake;Concrete;Conway;Edison;Hamilton;La Conner;Lake Cavanaugh;Lake McMurray;Lyman;Marblemount;Mount Vernon;Rockport;Sedro-Woolley
WA|29|Carson;North Bonneville;Stevenson
WA|30|Alderwood Manor;Arlington;Arlington Heights;Bothell East;Bothell West;Brier;Bryant;Bunk Foss;Canyon Creek;Cathcart;Cavalero;Chain Lake;Clearview;Darrington;Eastmont;Edmonds;Esperance;Everett;Fobes Hill;Gold Bar;Granite Falls;Hat Island;High Bridge;Index;Kayak Point;Lake Bosworth;Lake Cassidy;Lake Goodwin;Lake Ketchum;Lake Roesiger;Lake Stevens;Lake Stickney;Larch Way;Lochsloy;Lynnwood;Machias;Maltby;Martha Lake;Marysville;May Creek;Meadowdale;Mill Creek;Mill Creek East;Monroe;Monroe North;Mountlake Terrace;Mukilteo;North Lynnwood;North Sultan;Northwest Stanwood;Oso;Picnic Point;Silvana;Silver Firs;Sisco Heights;Snohomish;Stanwood;Startup;Sultan;Sunday Lake;Swede Heaven;Three Lakes;Verlot;Warm Beach;Woods Creek;Woodway
WA|31|Airway Heights;Cheney;Country Homes;Deer Park;Fairchild AFB;Fairfield;Fairwood;Four Lakes;Green Bluff;Latah;Liberty Lake;Mead;Medical Lake;Millwood;Otis Orchards-East Farms;Rockford;Spangle;Spokane;Spokane Valley;Town and Country;Waverly
WA|32|Addy;Chewelah;Clayton;Colville;Kettle Falls;Loon Lake;Marcus;Northport;Springdale;Suncrest;Valley
WA|33|Bucoda;Grand Mound;Lacey;Nisqually Indian Community;North Yelm;Olympia;Rainier;Rochester;Tanglewilde;Tenino;Tumwater;Yelm
WA|34|Altoona;Cathlamet;Deep River;East Cathlamet;Grays River;Lower Elochoman;Puget Island;Rosburg;Skamokawa Valley;Upper Elochoman
WA|35|Burbank;College Place;Dixie;Garrett;Prescott;Touchet;Waitsburg;Walla Walla;Walla Walla East;Wallula
WA|36|Acme;Bellingham;Birch Bay;Blaine;Custer;Deming;Everson;Ferndale;Geneva;Glacier;Kendall;Lynden;Maple Falls;Marietta-Alderwood;Nooksack;Peaceful Valley;Point Roberts;Sudden Valley;Sumas
WA|37|Albion;Colfax;Colton;Endicott;Farmington;Garfield;LaCrosse;Lamont;Malden;Oakesdale;Palouse;Pullman;Rosalia;St. John;Steptoe;Tekoa;Uniontown
WA|38|Ahtanum;Buena;Cliffdell;Cowiche;Donald;Eschbach;Gleed;Grandview;Granger;Harrah;Mabton;Moxee;Naches;Nile;Outlook;Parker;Selah;Summitview;Sunnyside;Tampico;Terrace Heights;Tieton;Toppenish;Union Gap;Wapato;White Swan;Yakima;Zillah
WI|0+10+28+55|Wisconsin Dells
WI|0|Adams;Arkdale;Dellwood;Easton;Friendship;Grand Marsh;Lake Arrowhead;Lake Camelot;Lake Sherwood
WI|1+3|Ashland
WI|1|Bayfront;Birch Hill;Butternut;Clam Lake;Diaperville;Franks Field;Glidden;Jolmaville;Marengo;Mellen;New Odanah;Odanah
WI|2+48|Turtle Lake
WI|2+8|New Auburn
WI|2|Almena;Barron;Barronett;Cameron;Chetek;Cumberland;Dallas;Haugen;Prairie Farm;Rice Lake
WI|3|Bayfield;Cable;Cornucopia;Drummond;Grand View;Herbster;Iron River;Mason;Port Wing;Washburn
WI|4+30|Dyckesville
WI|4+42+57|Pulaski
WI|4+44|Howard;Wrightstown
WI|4|Allouez;Ashwaubenon;Bellevue;De Pere;Denmark;Green Bay;Greenleaf;Hobart;Suamico
WI|5|Alma;Buffalo City;Cochrane;Fountain City;Gilmanton;Mondovi;Nelson;Waumandee
WI|6|Danbury;Grantsburg;Siren;Webster
WI|7+35|Kiel
WI|7+44+70|Appleton
WI|7+44|Kaukauna
WI|7+70|Menasha
WI|7|Brillion;Brothertown;Chilton;Forest Junction;Harrison;Hilbert;New Holstein;Potter;Sherwood;Stockbridge
WI|8+17|Eau Claire
WI|8+9|Stanley
WI|8|Bloomer;Boyd;Cadott;Chippewa Falls;Cornell;Holcombe;Jim Falls;Lake Hallie;Lake Wissota
WI|9+36|Abbotsford;Colby;Dorchester;Unity
WI|9|Chili;Curtiss;Granton;Greenwood;Humbird;Loyal;Neillsville;Owen;Thorp;Withee
WI|10+13|Columbus;Randolph
WI|10+55|Lake Wisconsin
WI|10|Arlington;Cambria;Dekorra;Doylestown;Fall River;Friesland;Lodi;Pardeeville;Portage;Poynette;Rio;Wyocena
WI|11+62|De Soto
WI|11|Bell Center;Eastman;Ferryville;Gays Mills;Lynxville;Mount Sterling;Prairie du Chien;Seneca;Soldiers Grove;Steuben;Wauzeka
WI|12+22|Belleville;Brooklyn
WI|12+27|Cambridge
WI|12+53|Edgerton
WI|12|Black Earth;Blue Mounds;Cottage Grove;Cross Plains;Dane;DeForest;Deerfield;Fitchburg;Madison;Maple Bluff;Marshall;Mazomanie;McFarland;Middleton;Monona;Mount Horeb;Oregon;Rockdale;Shorewood Hills;Stoughton;Sun Prairie;Verona;Waunakee;Windsor
WI|13+19|Waupun
WI|13+27|Watertown
WI|13+66|Hartford
WI|13|Ashippun;Beaver Dam;Brownsville;Burnett;Clyman;Fox Lake;Horicon;Hustisford;Iron Ridge;Juneau;Kekoskee;Lebanon;Lomira;Lowell;Mayville;Neosho;Reeseville;Rubicon;Theresa
WI|14|Baileys Harbor;Egg Harbor;Ellison Bay;Ephraim;Forestville;Little Sturgeon;Sister Bay;Sturgeon Bay
WI|15|Brule;Gordon;Lake Nebagamon;Oliver;Poplar;Solon Springs;Superior
WI|16|Boyceville;Colfax;Downing;Downsville;Elk Mound;Knapp;Menomonie;Ridgeland;Rock Falls;Tainter Lake;Wheeler
WI|17|Altoona;Augusta;Fairchild;Fall Creek
WI|18|Florence;Long Lake
WI|19+66|Kewaskum
WI|19|Alto;Brandon;Campbellsport;Eden;Fairwater;Fond du Lac;Mount Calvary;North Fond du Lac;Oakfield;Ripon;Rosendale;St. Cloud;St. Peter;Taycheedah;Van Dyne
WI|20|Argonne;Crandon;Laona;Mole Lake;Newald;Wabeno
WI|21+24|Livingston;Montfort;Muscoda
WI|21+32|Cuba City;Hazel Green
WI|21|Bagley;Bloomington;Blue River;Boscobel;Cassville;Dickeyville;Fennimore;Glen Haven;Kieler;Lancaster;Mount Hope;Patch Grove;Platteville;Potosi;Sandy Hook;Tennyson;Woodman
WI|22+53|Brodhead
WI|22|Albany;Browntown;Juda;Monroe;Monticello;New Glarus
WI|23+69|Berlin
WI|23|Dalton;Green Lake;Kingston;Markesan;Marquette;Princeton
WI|24+32|Blanchardville
WI|24|Arena;Avoca;Barneveld;Cobb;Dodgeville;Edmund;Highland;Hollandale;Linden;Mineral Point;Rewey;Ridgeway
WI|25|Hurley;Iron Belt;Mercer;Montreal;Pence;Saxon
WI|26|Alma Center;Black River Falls;Hatfield;Hixton;Melrose;Merrillan;Millston;Mission;Sand Pillow;Taylor
WI|27+64|Whitewater
WI|27+67|Lac La Belle
WI|27|Fort Atkinson;Hebron;Helenville;Ixonia;Jefferson;Johnson Creek;Lake Koshkonong;Lake Mills;Lake Ripley;Palmyra;Rome;Sullivan;Waterloo
WI|28|Camp Douglas;Elroy;Hustler;Lyndon Station;Mauston;Necedah;New Lisbon;Union Center;Wonewoc
WI|29+64|Genoa City
WI|29|Bristol;Kenosha;Lily Lake;New Munster;Paddock Lake;Pleasant Prairie;Powers Lake;Salem Lakes;Somers;Twin Lakes
WI|30|Algoma;Casco;Kewaunee;Luxemburg
WI|31+41|Rockland
WI|31|Bangor;Brice Prairie;French Island;Holmen;La Crosse;Mindoro;Onalaska;St. Joseph;West Salem
WI|32|Argyle;Belmont;Benton;Darlington;Gratiot;Shullsburg;South Wayne;Wiota;Woodford
WI|33|Antigo;Elcho;Post Lake;Summit Lake;White Lake
WI|34|Merrill;Tomahawk
WI|35|Clarks Mills;Cleveland;Collins;Francis Creek;Kellnersville;Manitowoc;Maribel;Mishicot;Reedsville;St. Nazianz;Two Rivers;Valders;Whitelaw
WI|36+57|Birnamwood
WI|36+71|Marshfield
WI|36|Athens;Edgar;Elderon;Fenwood;Hatley;Knowlton;Kronenwetter;Maine;Marathon City;Mosinee;Rib Mountain;Rothschild;Schofield;Spencer;Stratford;Wausau;Weston
WI|37|Amberg;Coleman;Crivitz;Dunbar;Goodman;Marinette;Niagara;Pembine;Peshtigo;Pound;Wausaukee
WI|38|Briggsville;Endeavor;Harrisville;Montello;Neshkoro;Oxford;Packwaukee;Westfield
WI|39+57|Middle Village
WI|39|Keshena;Legend Lake;Neopit;Zoar
WI|40+45|Bayside
WI|40+66+67|Milwaukee
WI|40|Brown Deer;Cudahy;Fox Point;Franklin;Glendale;Greendale;Greenfield;Hales Corners;Oak Creek;River Hills;Shorewood;South Milwaukee;St. Francis;Wauwatosa;West Allis;West Milwaukee;Whitefish Bay
WI|41+62|Ontario
WI|41|Cashton;Cataract;Kendall;Melvina;Norwalk;Oakdale;Sparta;Tomah;Tunnel City;Warrens;Wilton;Wyeville
WI|42|Abrams;Gillett;Lakewood;Lena;Mountain;Oconto;Oconto Falls;Sobieski;Suring;Townsend
WI|43|Lake Tomahawk;Minocqua;Rhinelander;Three Lakes;Woodruff
WI|44+68|New London
WI|44|Bear Creek;Black Creek;Combined Locks;Dale;Hortonville;Kimberly;Little Chute;Nichols;Seymour;Shiocton
WI|45+66|Newburg
WI|45|Belgium;Cedarburg;Fredonia;Grafton;Mequon;Port Washington;Saukville;Thiensville;Waubeka
WI|46|Arkansaw;Durand;Pepin;Stockholm
WI|47+59|River Falls;Spring Valley
WI|47|Bay City;Diamond Bluff;Ellsworth;Elmwood;Hager City;Maiden Rock;Plum City;Prescott
WI|48|Amery;Balsam Lake;Centuria;Clayton;Clear Lake;Dresser;Frederic;Lewis;Luck;Milltown;Osceola;St. Croix Falls
WI|49+71|Milladore
WI|49|Almond;Amherst;Amherst Junction;Bancroft;Junction City;Nelsonville;Park Ridge;Plover;Polonia;Rosholt;Stevens Point;Whiting
WI|50|Catawba;Kennan;Ogema;Park Falls;Phillips;Prentice
WI|51+64|Burlington
WI|51|Bohners Lake;Browns Lake;Caledonia;Eagle Lake;Elmwood Park;Mount Pleasant;North Bay;Racine;Raymond;Rochester;Sturtevant;Tichigan;Union Grove;Waterford;Wind Lake;Wind Point;Yorkville
WI|52+55|Cazenovia
WI|52+62|Viola
WI|52|Boaz;Gotham;Lone Rock;Richland Center;Sextonville;Yuba
WI|53|Beloit;Clinton;Evansville;Footville;Fulton;Hanover;Janesville;Milton;Orfordville;Shopiere
WI|54|Bruce;Conrath;Glen Flora;Hawkins;Ingram;Ladysmith;Sheldon;Tony;Weyerhaeuser
WI|55|Baraboo;Bluffview;Ironton;La Valle;Lake Delton;Lime Ridge;Loganville;Merrimac;North Freedom;Plain;Prairie du Sac;Reedsburg;Rock Springs;Sauk City;Spring Green;West Baraboo
WI|56+65|Stone Lake
WI|56|Chief Lake;Couderay;Exeland;Hayward;Little Round Lake;New Post;Radisson;Reserve;Winter
WI|57+68|Marion
WI|57|Angelica;Aniwa;Bonduel;Bowler;Caroline;Cecil;Eland;Green Valley;Gresham;Krakow;Leopolis;Mattoon;Navarino;Paac Ciinak;Pella;Pulcifer;Shawano;Thornton;Tigerton;Tilleda;Wittenberg
WI|58|Adell;Batavia;Cascade;Cedar Grove;Elkhart Lake;Gibbsville;Glenbeulah;Greenbush;Hingham;Howards Grove;Kohler;Oostburg;Plymouth;Random Lake;Sheboygan;Sheboygan Falls;Waldo
WI|59|Baldwin;Deer Park;Emerald;Glenwood City;Hammond;Houlton;Hudson;New Richmond;North Hudson;Roberts;Somerset;Star Prairie;Wilson;Woodville
WI|60|Chelsea;Gilman;Jump River;Lublin;Medford;Rib Lake;Stetsonville;Westboro;Whittlesey
WI|61|Arcadia;Blair;Dodge;Eleva;Ettrick;Galesville;Independence;Osseo;Pigeon Falls;Strum;Trempealeau;Whitehall
WI|62|Chaseburg;Coon Valley;Genoa;Hillsboro;La Farge;Readstown;Stoddard;Viroqua;Westby
WI|63|Boulder Junction;Eagle River;Lac du Flambeau;Sayner
WI|64+67|Mukwonago
WI|64|Allens Grove;Big Foot Prairie;Bloomfield;Como;Darien;Delavan;Delavan Lake;East Troy;Elkhorn;Fontana-on-Geneva Lake;Lake Geneva;Lake Ivanhoe;Lake Lorraine;Lauderdale Lakes;Lyons;Potter Lake;Sharon;Springfield;Walworth;Williams Bay
WI|65|Birchwood;Minong;Shell Lake;Spooner;Springbrook;Trego
WI|66|Allenton;Germantown;Jackson;Richfield;Slinger;West Bend
WI|67|Big Bend;Brookfield;Butler;Chenequa;Delafield;Dousman;Eagle;Elm Grove;Hartland;Lannon;Menomonee Falls;Merton;Muskego;Nashotah;New Berlin;North Lake;North Prairie;Oconomowoc;Oconomowoc Lake;Okauchee Lake;Pewaukee;Summit;Sussex;Wales;Waukesha
WI|68|Big Falls;Chain O' Lakes;Clintonville;Embarrass;Fremont;Iola;King;Manawa;Northport;Ogdensburg;Scandinavia;Waupaca;Weyauwega
WI|69|Coloma;Hancock;Lohrville;Pine River;Plainfield;Poy Sippi;Redgranite;Tustin;Wautoma;Wild Rose
WI|70|Butte des Morts;Eureka;Fox Crossing;Neenah;Omro;Oshkosh;Waukau;Winchester;Winneconne
WI|71|Arpin;Auburndale;Babcock;Biron;Ceex Haci;Hewitt;Lake Wazeecha;Nekoosa;Pittsville;Port Edwards;Rudolph;Vesper;Wisconsin Rapids
WV|0|Belington;Century;Galloway;Junior;Philippi
WV|1|Falling Waters;Hedgesville;Inwood;Martinsburg
WV|2|Comfort;Danville;Greenview;Madison;Racine;Sylvester;Twilight;Van;Whitesville
WV|3|Burnsville;Flatwoods;Gassaway;Sutton
WV|4+14|Weirton
WV|4|Beech Bottom;Bethany;Colliers;Follansbee;Hooverson Heights;Wellsburg;Windsor Heights
WV|5+39|Culloden
WV|5+49|Huntington
WV|5|Barboursville;Lesage;Milton;Pea Ridge;Salt Rock
WV|6|Grantsville
WV|7|Clay
WV|8|West Union
WV|9+19|Montgomery;Smithers
WV|9+33|Dixie
WV|9|Ansted;Beards Fork;Boomer;Charlton Heights;Cunard;Deep Water;Falls View;Fayetteville;Garten;Gatewood;Gauley Bridge;Glen Ferris;Glen Jean;Hico;Hilltop;Kimberly;Kincaid;Meadow Bridge;Mount Carbon;Mount Hope;Oak Hill;Page;Pax;Powellton;Prince;Scarbro;Thurmond
WV|10|Glenville;Sand Fork
WV|11|Bayard;Petersburg
WV|12+31|Alderson
WV|12|Fairlea;Falling Spring;Lewisburg;Quinwood;Rainelle;Ronceverte;Rupert;White Sulphur Springs
WV|13|Capon Bridge;Green Spring;Romney;Springfield
WV|14|Chester;New Cumberland;Newell
WV|15|Moorefield;Wardensville
WV|16|Anmoore;Bridgeport;Clarksburg;Despard;East View;Enterprise;Gypsy;Hepzibah;Lost Creek;Lumberport;Nutter Fort;Reynoldsville;Salem;Shinnston;Spelter;Stonewood;Wallace;West Milford;Wolf Summit
WV|17|Cottageville;Ravenswood;Ripley
WV|18|Bolivar;Charles Town;Harpers Ferry;Middleway;Ranson corporation;Shannondale;Shenandoah Junction;Shepherdstown
WV|19+21|Alum Creek
WV|19+39|Nitro
WV|19|Belle;Big Chimney;Cedar Grove;Charleston;Chelyan;Chesapeake;Clendenin;Coal Fork;Cross Lanes;Dunbar;Dupont City;East Bank;Elkview;Eskdale;Glasgow;Handley;Hansford;Hollygrove;Institute;Jefferson;Malden;Marmet;Pinch;Pratt;Rand;Shrewsbury;Sissonville;South Charleston;St. Albans;Tornado;West Dunbar
WV|20|Jane Lew;Weston
WV|21|Hamlin;Harts;West Hamlin
WV|22|Accoville;Amherstdale;Big Creek;Bruno;Chapmanville;Chauncey;Crooked Creek;Earling;Greenville;Henlawson;Holden;Justice Addition;Kistler;Logan;Mallory;Man;McConnell;Mitchell Heights;Monaville;Mount Gay-Shamrock;Neibert;Omar;Peach Creek;Robinette;Rossmore;Sarah Ann;Stollings;Switzer;Verdunville;West Logan
WV|23|Barrackville;Baxter;Carolina;Fairmont;Fairview;Farmington;Grant Town;Idamay;Mannington;Monongah;Pleasant Valley;Rachel;Rivesville;White Hall;Worthington
WV|24+34|Wheeling
WV|24|Benwood;Cameron;Glen Dale;McMechen;Moundsville
WV|25|Apple Grove;Clifton;Gallipolis Ferry;Hartford City;Henderson;Leon;Mason;New Haven;Point Pleasant
WV|26|Anawalt;Bartley;Berwind;Big Sandy;Bradshaw;Crumpler;Cucumber;Davy;Gary;Iaeger;Keystone;Kimball;Maybeury;Northfork;Pageton;Raysal;Roderfield;Vivian;War;Welch
WV|27|Athens;Bluefield;Bluewell;Bramwell;Brush Fork;Lashmeet;Matoaka;Montcalm;Oakvale;Princeton
WV|28|Burlington;Carpendale;Elk Garden;Fort Ashby;Keyser;Piedmont;Ridgeley;Wiley Ford
WV|29|Chattaroy;Delbarton;Gilbert;Gilbert Creek;Justice;Kermit;Matewan;Red Jacket;Williamson
WV|30|Blacksville;Booth;Brookhaven;Cassville;Cheat Lake;Granville;Morgantown;Osage;Pentress;Star City;Westover
WV|31|Peterstown;Union
WV|32|Bath;Berkeley Springs;Great Cacapon;Paw Paw
WV|33|Belva;Birch River;Craigsville;Fenwick;Nettie;Richwood;Summersville;Tioga
WV|34|Bethlehem;Clearview;Triadelphia;Valley Grove;West Liberty
WV|35|Brandywine;Franklin
WV|36|Belmont;St. Marys
WV|37|Arbovale;Bartow;Cass;Durbin;Frank;Green Bank;Hillsboro;Huntersville;Marlinton
WV|38|Albright;Arthurdale;Aurora;Brandonville;Bruceton Mills;Kingwood;Masontown;Newburg;Reedsville;Rowlesburg;Terra Alta;Tunnelton
WV|39|Bancroft;Buffalo;Eleanor;Hometown;Hurricane;Poca;Raymond City;Teays Valley;Winfield
WV|40|Beaver;Beckley;Bolt;Bradley;Coal City;Colcord;Crab Orchard;Daniels;Dorothy;Eccles;Ghent;Glen White;Helen;Lester;Mabscott;MacArthur;Piney View;Prosperity;Raleigh;Rhodell;Shady Spring;Sophia;Sprague;Stanaford
WV|41|Beverly;Bowden;Coalton;Dailey;East Dailey;Elkins;Harman;Helvetia;Huttonsville;Mill Creek;Montrose;Norton;Pickens;Valley Bend;Valley Head;Whitmer;Womelsdorf
WV|42|Auburn;Cairo;Ellenboro;Harrisville;Pennsboro;Pullman
WV|43|Reedy;Spencer
WV|44|Hinton
WV|45|Flemington;Grafton
WV|46|Davis;Hambleton;Hendricks;Parsons;St. George;Thomas
WV|47+51|Paden City
WV|47|Friendly;Middlebourne;Sistersville
WV|48|Adrian;Buckhannon;Hinkleville;Rock Cave
WV|49|Ceredo;Crum;Fort Gay;Kenova;Lavalette;Prichard;Wayne
WV|50|Addison;Bergoo;Camden-on-Gauley;Cowen;Parcoal;Webster Springs
WV|51|Hundred;Jacksonburg;Littleton;New Martinsville;Pine Grove;Reader;Smithfield
WV|52|Elizabeth;Newark
WV|53|Blennerhassett;Boaz;Kanawha;Lubeck;Mineralwells;North Hills;Parkersburg;Vienna;Washington;Waverly;Williamstown
WV|54|Brenton;Bud;Corinne;Covel;Glen Fork;Itmann;Kopperston;Matheny;Mullens;New Richmond;Oceana;Pineville
WY|0|Albany;Centennial;Fox Park;Laramie;Rock River;Woods Landing-Jelm
WY|1+14|Frannie
WY|1|Basin;Burlington;Byron;Cowley;Deaver;Greybull;Hyattville;Lovell;Manderson;Shell
WY|2|Gillette;Sleepy Hollow;Wright
WY|3|Arlington;Baggs;Dixon;Elk Mountain;Encampment;Hanna;Medicine Bow;Rawlins;Riverside;Ryan Park;Saratoga;Sinclair
WY|4|Douglas;Esterbrook;Glenrock;Lost Springs;Orin;Rolling Hills
WY|5|Beulah;Hulett;Moorcroft;Pine Haven;Sundance
WY|6|Arapahoe;Atlantic City;Boulder Flats;Crowheart;Dubois;Ethete;Fort Washakie;Hudson;Jeffrey City;Johnstown;Lander;Pavillion;Riverton;Shoshoni
WY|7|Fort Laramie;Hawk Springs;Huntley;LaGrange;Lingle;Torrington;Veteran;Yoder
WY|8|East Thermopolis;Kirby;Lucerne;Owl Creek;Thermopolis
WY|9|Buffalo;Kaycee
WY|10|Albin;Burns;Carpenter;Cheyenne;Fox Farm-College;Hillsdale;Pine Bluffs;Ranchettes;South Greeley;Warren AFB
WY|11|Afton;Alpine;Alpine Northeast;Alpine Northwest;Auburn;Bedford;Cokeville;Diamondville;Etna;Fairview;Fontenelle;Freedom;Grover;Kemmerer;La Barge;Nordic;Oakley;Opal;Osmond;Smoot;Star Valley Ranch;Taylor;Thayne;Turnerville
WY|12|Alcova;Antelope Hills;Bar Nunn;Bessemer Bend;Brookhurst;Casper;Casper Mountain;Edgerton;Evansville;Hartrandt;Homa Hills;Meadow Acres;Midwest;Mills;Powder River;Red Butte;Vista West
WY|13|Lance Creek;Lusk;Manville;Van Tassell
WY|14|Cody;Garland;Mammoth;Meeteetse;Powell;Ralston
WY|15|Chugcreek;Chugwater;El Rancho;Glendo;Guernsey;Hartville;Lakeview North;Slater;Westview Circle;Wheatland;Whiting;Y-O Ranch
WY|16|Arvada;Big Horn;Clearmont;Dayton;Parkman;Powder Horn;Ranchester;Sheridan;Story
WY|17|Big Piney;Bondurant;Boulder;Cora;Daniel;Marbleton;Pinedale
WY|18|Arrowhead Springs;Bairoil;Clearview Acres;Eden;Farson;Granger;Green River;James Town;Little America;McKinnon;North Rock Springs;Point of Rocks;Purple Sage;Reliance;Rock Springs;Superior;Table Rock;Wamsutter;Washam
WY|19|Alta;Hoback;Jackson;Kelly;Moose Wilson Road;Rafter J Ranch;South Park;Teton Village;Wilson
WY|20|Bear River;Carter;Evanston;Fort Bridger;Lonetree;Lyman;Mountain View;Robertson;Urie
WY|21|Ten Sleep;Worland
WY|22|Hill View Heights;Newcastle;Osage;Upton
`;

let byState: ReadonlyMap<string, readonly string[]> | undefined;

/** The lines of one state, as above. */
export function townLines(state: string): readonly string[] {
  byState ??= Map.groupBy(TOWNS.trim().split('\n'), (line) => line.slice(0, 2));
  return byState.get(state) ?? [];
}
