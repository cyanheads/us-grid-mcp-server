/**
 * @fileoverview The balancing authorities that serve each county of the Lower 48 and the District of
 * Columbia, from Form EIA-861. Written by `scripts/build-place-data.ts`: change that, not this file.
 * @module services/places/data/counties.data
 */

import type { CountyRow, UtilityRow } from '@/services/places/types.js';

/** The year the utilities reported for. */
export const COUNTY_DATA_YEAR = 2025;

/** `name|AUTHORITY,AUTHORITY`: every authority a utility has in the counties below. */
const UTILITIES = `
4-County Electric Power Assn|TVA
A & N Electric Coop|PJM
AEP Texas Central Company|ERCO
AEP Texas North Company|ERCO
AES Indiana|MISO
AGC Division of APGI Inc|MISO
ALLETE, Inc.|MISO
Access Energy Coop|AECI
Adams Electric Coop|MISO
Adams Electric Cooperative Inc|PJM
Adams Rural Electric Coop, Inc|PJM
Adams-Columbia Electric Coop|MISO
Adrian Public Utilities Comm|MISO
Agralite Electric Coop|MISO
Aha Macav Power Service|WALC
Aiken Electric Coop Inc|SC
Aitkin Public Utilities Comm|MISO
Ajo Improvement Co|AZPS
Ak-Chin Electric Utility Authority|AZPS
Alabama Power Co|SOCO
Alameda Municipal Power|CISO
Alamo Power District No 3|NEVP
Albany Utility Board|SOCO
Albemarle Electric Member Corp|PJM
Albertville Municipal Utilities Board (AL)|TVA
Alcorn County Elec Power Assn|TVA
Alfalfa Electric Coop, Inc|SWPP
Alger-Delta Coop Electric Assn|MISO
Algoma Utility Comm|MISO
Allamakee-Clayton El Coop, Inc|MISO
Alpena Power Co|MISO
Altamaha Electric Member Corp|SOCO
Amana Society Service Co|MISO
Ameren Illinois Company|MISO
Amicalola Electric Member Corp|SOCO
Anadarko Public Works Authority|SWPP
Anza Electric Coop Inc|WALC
Appalachian Electric Coop|TVA
Appalachian Power Co|PJM
Arab Electric Coop Inc|TVA
Arizona Public Service Co|AZPS
Ark Valley Elec Coop Assn, Inc|SWPP
Arkansas Valley Elec Coop Corp|SWPP
Arrowhead Electric Coop, Inc|MISO
Ashley Chicot Elec Coop, Inc|MISO
Atchison-Holt Electric Coop|AECI
Athens Utility Board|TVA
Atlantic City Electric Co|PJM
Atlantic Municipal Utilities (IA)|MISO
Auburn Board of Public Works|SWPP
Austin Energy|ERCO
Avista Corp|AVA
BARC Electric Coop Inc|PJM
BENCO Electric Cooperative|MISO
Bagley Public Utilities Comm|MISO
Bailey County Elec Coop Assn|SWPP
Baldwin County El Member Corp|SOCO
Baltimore Gas & Electric Co|PJM
Bamberg Board of Public Works|SC
Bancroft Municipal Utilities|MISO
Bandera Electric Coop, Inc|ERCO
Barbourville Utility Comm|LGEE
Barron Electric Coop|MISO
Barry Electric Coop|AECI
Bartholomew County Rural E M C|MISO
Bartlett Electric Coop, Inc|ERCO
Barton County Elec Coop, Inc|AECI
Barton Village, Inc|ISNE
Basin Electric Power Coop|SWPP
Bath Electric Gas & Water|NYIS
Bayfield Electric Coop, Inc|MISO
Beaches Energy Services|FPL
Bear Valley Electric Service|CISO
Beartooth Electric Coop, Inc|NWMT
Beauregard Electric Coop, Inc|MISO
Beaver City Corporation|PACE
Bedford Rural Elec Coop, Inc|PJM
Beltrami Electric Coop, Inc|MISO
Benton County|TVA
Benton Rural Electric Assn|BPAT
Berkeley Electric Coop Inc|SC
Big Bend Electric Coop, Inc|BPAT
Big Country Electric Coop, Inc|ERCO
Big Flat Electric Coop Inc|NWMT
Big Horn County Elec Coop, Inc|NWMT
Big Horn Rural Electric Co|SWPW
Big Sandy Rural Elec Coop Corp|PJM
Blachly-Lane County Coop El Assn|BPAT
Black Diamond Power Co|PJM
Black Hills Colorado Electric, LLC|PSCO
Black Hills Electric Coop, Inc|SWPP
Black Hills Power, Inc.|BHBA
Black River Electric Coop|AECI
Black River Electric Coop, Inc|SC
Black Warrior Elec Member Corp|SOCO
Block Island Utility District|ISNE
Bloomer Electric & Water Co|MISO
Blue Earth Light & Water|MISO
Blue Grass Energy Coop Corp|PJM
Blue Ridge Elec Member Corp|DUK
Blue Ridge Electric Coop Inc|DUK
Blue Ridge Mountain EMC|TVA
Bluebonnet Electric Coop, Inc|ERCO
Bluestem Electric Coop Inc|SWPP
Board of Water Electric & Communications|MISO
Bolivar Energy Authority|TVA
Bon Homme Yankton El Assn, Inc|SWPP
Bonneville Power Administration|BPAT
Boone County Rural EMC|MISO
Boone Electric Coop|AECI
Boone Valley Electric Coop|MISO
Borough of Berlin|PJM
Borough of Blakely|PJM
Borough of Butler|PJM
Borough of Catawissa|PJM
Borough of Chambersburg|PJM
Borough of Duncannon|PJM
Borough of East Conemaugh|PJM
Borough of Ellwood City|PJM
Borough of Ephrata|PJM
Borough of Girard|PJM
Borough of Goldsboro|PJM
Borough of Grove City|PJM
Borough of Hatfield|PJM
Borough of Kutztown|PJM
Borough of Lansdale|PJM
Borough of Lavallette|PJM
Borough of Lehighton|PJM
Borough of Lewisberry|PJM
Borough of Madison|PJM
Borough of Middletown|PJM
Borough of Mifflinburg|PJM
Borough of Milltown|PJM
Borough of New Wilmington|PJM
Borough of Olyphant|PJM
Borough of Park Ridge|PJM
Borough of Pemberton|PJM
Borough of Perkasie|PJM
Borough of Pitcairn|PJM
Borough of Quakertown|PJM
Borough of Royalton|PJM
Borough of Schuylkill Haven|PJM
Borough of Smethport|PJM
Borough of South River|PJM
Borough of St Clair|PJM
Borough of Summerhill|PJM
Borough of Tarentum|PJM
Borough of Wampum|PJM
Borough of Watsontown|PJM
Borough of Weatherly|PJM
Borough of Zelienople|PJM
Bowie-Cass Electric Coop, Inc|SWPP
Bozrah Light & Power Company|ISNE
Brainerd Public Utilities|MISO
Bremen Electric Light & Power Co|MISO
Bridger Valley Elec Assn, Inc|SWPW
Brigham City Corporation|PACE
Bristol Virginia Utilities|TVA
Broad River Electric Coop, Inc|DUK
Brodhead Water & Lighting Comm|MISO
Brown County Rural Elec Assn|MISO
Brown-Atchison E C A Inc|SWPP
Brownsville Public Utilities Board|ERCO
Brunswick Electric Member Corp|CPLE
Buckeye Rural Elec Coop, Inc|PJM
Buckeye Water C&D District|AZPS
Burke-Divide Electric Coop Inc|SWPP
Burt County Public Power Dist|SWPP
Butler County Rural Elec Coop|SWPP
Butler Public Power District|SWPP
Butler Rural El Coop Assn, Inc|SWPP
Butler Rural Electric Coop Inc|PJM
Butte Electric Coop, Inc|BHBA,SWPW
C & L Electric Coop Corp|MISO
CKenergy Electric Cooperative|SWPP
CMS Electric Coop Inc|SWPP
CORE Electric Cooperative|PSCO
Cairo Public Utility Company|MISO
Calhoun County Elec Coop Assn|MISO
Callaway Electric Cooperative|AECI
Cam Wal Electric Coop, Inc|SWPP
Canadian Valley Elec Coop, Inc|SWPP
Canby Utility Board|PGE
Caney Fork Electric Coop, Inc|TVA
Caney Valley El Coop Assn, Inc|SWPP
Cannelton Utilities|MISO
Canoochee Electric Member Corp|SOCO
Canton Municipal Utilities|MISO
Cape Hatteras Elec Member Corp|PJM
Capital Electric Coop, Inc|SWPP
Carbon Power & Light, Inc|SWPW
Carroll County|TVA
Carroll Electric Coop Corp|SWPP
Carroll Electric Coop, Inc|PJM
Carroll Electric Member Corp|SOCO
Carroll-White REMC|MISO
Carrollton Board of Public Wks|SWPP
Carteret-Craven El Member Corp|CPLE
Cascade Municipal Utilities|MISO
Cass County Elec Coop Inc|MISO
Cass Electric Coop|MISO
Cavalier Rural Elec Coop, Inc|MISO
Cedar Falls Utilities|MISO
Cedar-Knox Public Power Dist|SWPP
Cedarburg Light & Water Comm|MISO
CenterPoint Energy|ERCO
Central Alabama Electric Coop|SOCO
Central Coast Community Energy|CISO
Central Electric Coop Inc|BPAT
Central Electric Coop, Inc|PJM,SWPP
Central Electric Membership Corp.|CPLE
Central Electric Power Assn|TVA
Central Florida Elec Coop, Inc|SEC
Central Florida Tourism Oversight District|FPC
Central Georgia El Member Corp|SOCO
Central Hudson Gas & Elec Corp|NYIS
Central Lincoln People's Ut Dt|BPAT
Central Maine Power Co|ISNE
Central Missouri Elec Coop Inc|AECI
Central New Mexico El Coop, Inc|PNM
Central Rural Electric Cooperative, Inc|AECI
Central Texas Elec Coop, Inc|ERCO
Central Valley Elec Coop, Inc|SWPP
Central Virginia Electric Coop|PJM
Central Wisconsin Elec Coop|MISO
Chariton Valley Elec Coop, Inc|AECI
Charles Mix Electric Assn, Inc|SWPP
Cherokee County Elec Coop Assn|ERCO
Cherokee Electric Coop|TVA
Cherry-Todd Electric Coop, Inc|SWPP
Cherryland Electric Coop Inc|MISO
Cheyenne Light Fuel & Power|BHBA
Chickasaw Electric Coop, Inc|TVA
Chillicothe Municipal Utils (MO)|SWPP
Chimney Rock Public Power Dist|SWPW
Chippewa Valley Electric Coop|MISO
Choctaw Electric Coop Inc|SWPP
Choctawhatche Elec Coop, Inc|SOCO
Choptank Electric Cooperative, Inc|PJM
Cimarron Electric Coop|SWPP
Citizens Electric Co|PJM
Citizens Electric Corporation|MISO
City & County of San Francisco|CISO
City Utilities of Springfield|SWPP
City Water and Light Plant|MISO
City of Abbeville|DUK,MISO
City of Aberdeen|TVA
City of Acworth|SOCO
City of Ada|MISO
City of Adel|SOCO
City of Afton|MISO
City of Akron|MISO
City of Alachua|FPC
City of Albany|MISO,SWPP
City of Albemarle|DUK
City of Albion|BPAT
City of Alcoa Utilities|TVA
City of Alexander City|SOCO
City of Alexandria|MISO
City of Algona|SWPP
City of Allendale|MISO
City of Alliance|SWPP
City of Alma|SWPP
City of Alpha|MISO
City of Alta|MISO
City of Alta Vista|MISO
City of Altamont|MISO,SWPP
City of Alton|MISO
City of Altus|SWPP
City of Alvarado|MISO
City of Ames|MISO
City of Amherst|PJM
City of Amory|TVA
City of Anaheim|CISO
City of Andalusia|SOCO
City of Anderson|PJM
City of Anita|MISO
City of Anoka|MISO
City of Ansley|SWPP
City of Anthon|SWPP
City of Anthony|SWPP
City of Aplington|MISO
City of Arapahoe|SWPP
City of Arcadia|MISO,SWPP
City of Arcanum|PJM
City of Argyle|MISO
City of Arlington|MISO,SWPP
City of Arma|SWPP
City of Ashland|PACW,SWPP
City of Aspen|PSCO
City of Athens|TVA
City of Attica|SWPP
City of Auburn|MISO,PJM
City of Augusta|MISO,SWPP
City of Aurelia|MISO
City of Aurora|SWPP
City of Austin|MISO
City of Ava|AECI
City of Axtell|SWPP
City of Aztec|SWPW
City of Azusa|CISO
City of Badger|MISO
City of Baldwin City|SWPP
City of Bandon|BPAT
City of Banning|CISO
City of Bardstown|LGEE
City of Bardwell|LGEE
City of Barnesville|MISO,SOCO
City of Barron|MISO
City of Bartlett|ERCO
City of Bartow|FPL
City of Bastrop|ERCO
City of Batavia|PJM
City of Battle Creek|SWPP
City of Baudette|MISO
City of Bay City|MISO
City of Bayard|SWPW
City of Beatrice|SWPP
City of Beaver City|SWPP
City of Belleville|SWPP
City of Bellevue|MISO
City of Bellville|ERCO
City of Beloit|SWPP
City of Benham|LGEE
City of Benkelman|SWPP
City of Bennettsville|SC
City of Benson|MISO
City of Benton|MISO,TVA
City of Bentonville|SWPP
City of Berea Municipal Utility|LGEE
City of Beresford|SWPP
City of Bessemer Utilities|TVA
City of Bethany|SPA
City of Big Stone City|MISO
City of Biggs|CISO
City of Biwabik|MISO
City of Black River Falls|MISO
City of Blackwell|SWPP
City of Blaine|BPAT
City of Blakely|SOCO
City of Blanding|PACE
City of Bloomfield|AECI
City of Blooming Prairie|MISO
City of Blountstown|SOCO
City of Blue Hill|SWPP
City of Blue Mound|SWPP
City of Bluffton|PJM
City of Boerne|ERCO
City of Bonners Ferry (ID)|BPAT
City of Boscobel|MISO
City of Boulder City|WALC
City of Bountiful|PACE
City of Bowie|ERCO
City of Bowling Green|PJM,TVA
City of Brady|ERCO
City of Breckenridge|MISO
City of Breda|MISO
City of Breese|MISO
City of Brenham|ERCO
City of Brewster|MISO
City of Bridgeport|ERCO
City of Bridgeport Utilities|SWPP
City of Bristol|TVA
City of Broken Bow|SWPP
City of Bronson|SWPP
City of Brookings|SWPP
City of Brooklyn|MISO
City of Brownfield|SWPP
City of Brownsville|TVA
City of Brownton|MISO
City of Brundidge|SOCO
City of Bryan|ERCO,PJM
City of Bryant|SWPP
City of Buffalo|MISO
City of Buford|SOCO
City of Buhl|MISO
City of Burbank Water and Power|LDWP
City of Burke|SWPP
City of Burley|BPAT
City of Burlingame|SWPP
City of Burlington|SWPP,SWPW
City of Burlington Electric|ISNE
City of Burnet|ERCO
City of Burt|MISO
City of Burwell|SWPP
City of Bushnell|FPC,MISO
City of Butler|SWPP
City of Cabool|AECI
City of Cairo|SOCO
City of Caldwell|MISO
City of Caledonia|MISO
City of Calhoun|SOCO
City of Caliente|NEVP
City of California|MISO
City of Callender|MISO
City of Cambridge|SWPP
City of Camden|CPLE
City of Cameron|AECI
City of Camilla|SOCO
City of Carlisle|MISO
City of Carlyle|MISO
City of Carmi|MISO
City of Cartersville|SOCO
City of Carthage|SWPP
City of Cascade Locks|BPAT
City of Casey|MISO
City of Castroville|ERCO
City of Cavalier|MISO
City of Cawker City|SWPP
City of Celina|PJM
City of Center|PSCO
City of Central City|SWPP
City of Centralia|BPAT,MISO,SWPP
City of Ceylon|MISO
City of Chanute (KS)|SWPP
City of Chapman|SWPP
City of Chappell|SWPP
City of Charlevoix|MISO
City of Chaska|MISO
City of Chattahoochee|FPC
City of Chattanooga|TVA
City of Cheney|AVA
City of Cherryville|DUK
City of Chetopa|SWPP
City of Chewelah|AVA
City of Chickamauga|TVA
City of Chicopee|ISNE
City of Cimarron|SWPP
City of Claremore|SWPP
City of Clarksville|TVA
City of Clay Center|SWPP
City of Cleveland|PJM,TVA
City of Clewiston|FPC
City of Clinton|TVA
City of Clintonville|MISO
City of Cody|SWPW
City of Coffeyville|SWPP
City of Coggon|MISO
City of Colby|SWPP
City of Coleman|ERCO
City of College Park|SOCO
City of College Station|ERCO
City of Collins|SOCO
City of Collinsville|SWPP
City of Colman|SWPP
City of Colorado Springs|SWPW
City of Colton|CISO
City of Columbia|MISO
City of Columbia City|PJM
City of Columbiana|PJM
City of Columbus|MISO,PJM,TVA
City of Comanche|SWPP
City of Commerce|SOCO
City of Concord|DUK
City of Cookeville|TVA
City of Coon Rapids|SWPP
City of Cornell|MISO
City of Corning|MISO
City of Corona|CISO
City of Corwith|MISO
City of Coulee Dam|BPAT
City of Courtland|TVA
City of Covington|MISO,SOCO,TVA
City of Crane|AECI
City of Crete|SWPP
City of Croswell|MISO
City of Crystal Falls|MISO
City of Cuba|AECI
City of Cuba City|MISO
City of Cuero|ERCO
City of Cumberland|MISO
City of Curtis|SWPP
City of Cushing|SWPP
City of Custar|PJM
City of Cuyahoga Falls|PJM
City of Danville|MISO,PJM
City of David City|SWPP
City of Dayton|MISO,TVA
City of Deaver|PACE
City of Declo|BPAT
City of Delta|SWPW
City of Denison|SWPP
City of Denton|ERCO
City of Denver|MISO
City of Deshler|SWPP
City of Detroit Lakes|MISO
City of Dickson|TVA
City of Dighton|SWPP
City of Dike|MISO
City of Doerun|SOCO
City of Dothan|SOCO
City of Douglas|SOCO
City of Dover|PJM
City of Dowagiac|PJM
City of Drain|BPAT
City of Due West|DUK
City of Duncan|SWPP
City of Durant|MISO
City of Dyersburg|TVA
City of Dysart|MISO
City of Eagle River|MISO
City of Earlville|MISO
City of East Grand Forks|MISO
City of East Point|SOCO
City of Easton|AECI
City of Eaton Rapids|MISO
City of Edmond|SWPP
City of Eitzen|MISO
City of El Dorado Springs|SWPP
City of Elba|SOCO
City of Elberton|SOCO
City of Elbow Lake|MISO
City of Eldorado|SWPP
City of Electra|SWPP
City of Elizabeth City|CPLE
City of Elizabethton|TVA
City of Elk Point|SWPP
City of Elk River|MISO
City of Elkhorn|MISO
City of Ellaville|SOCO
City of Ellensburg|BPAT
City of Ellinwood|SWPP
City of Ellsworth|MISO
City of Elroy|MISO
City of Elsmore|SWPP
City of Elwood|SWPP
City of Ely|MISO
City of Emerson|SWPP
City of Enterprise|PACE,SWPP
City of Ephraim|PACE
City of Erath|MISO
City of Erie|SWPP
City of Escanaba|MISO
City of Escondido|CISO
City of Estelline|SWPP
City of Estherville|SWPP
City of Etowah|TVA
City of Eudora|SWPP
City of Eugene|BPAT
City of Evansville|MISO
City of Evergreen|SOCO
City of Fairbank|MISO
City of Fairburn|SOCO
City of Fairbury|SWPP
City of Fairfax|MISO
City of Fairfield|MISO
City of Fairhope|SOCO
City of Fairview|SWPP
City of Faith|SWPP
City of Fallon|NEVP
City of Falls City|SWPP
City of Falmouth|LGEE
City of Farmer City|MISO
City of Farmersville|ERCO
City of Farmington|MISO,SWPW
City of Farnhamville|MISO
City of Fayette|SWPP
City of Fayetteville|TVA
City of Fennimore|MISO
City of Flandreau|MISO
City of Flatonia|ERCO
City of Flora|MISO
City of Florence|TVA
City of Floresville|ERCO
City of Floydada|SWPP
City of Fonda|MISO
City of Fontanelle|MISO
City of Forest City|MISO
City of Forest Grove|BPAT
City of Forsyth|SOCO
City of Fort Collins|SWPW
City of Fort Meade|FPC
City of Fort Morgan|PSCO
City of Fort Pierre|SWPP
City of Fosston|MISO
City of Fountain|PSCO
City of Frankfort|LGEE,MISO
City of Franklin|PJM,SWPP,TVA
City of Frederick|SWPP
City of Fredericksburg|ERCO,MISO
City of Fredericktown|SWPP
City of Fredonia|SWPP
City of Fremont|SWPP
City of Fulton|AECI,TVA
City of Gaffney|DUK
City of Galion|PJM
City of Gallatin|SWPP,TVA
City of Gallup|PNM
City of Galva|SWPP
City of Garden City|SWPP
City of Gardner|SWPP
City of Garland|ERCO
City of Garnett|SWPP
City of Garrett|PJM
City of Gas City|PJM
City of Gastonia|DUK
City of Geary|SWPP
City of Geneseo|MISO
City of Geneva|PJM
City of Georgetown|ERCO,SC
City of Gering|SWPW
City of Giddings|ERCO
City of Gilbert|MISO
City of Gillette|SWPW
City of Gilman City|SWPP
City of Giltner|SWPP
City of Girard|SWPP
City of Gladstone|MISO
City of Glasco|SWPP
City of Glasgow|TVA
City of Glen Elder|SWPP
City of Glendale|LDWP
City of Glenwood Springs|PSCO
City of Glidden|MISO
City of Goldsmith|ERCO
City of Goldthwaite|ERCO
City of Gonzales|ERCO
City of Goodland|SWPP
City of Gothenburg|SWPP
City of Graettinger|MISO
City of Grafton|MISO
City of Granbury|ERCO
City of Grand Haven|MISO
City of Grand Island|SWPP
City of Grand Junction|MISO
City of Grand Marais|MISO
City of Granite|SWPP
City of Granite Falls|MISO
City of Grant|SWPP
City of Grantville|SOCO
City of Green Cove Springs|FMPP
City of Greendale|MISO
City of Greeneville|TVA
City of Greenfield|MISO
City of Greensburg|SWPP
City of Greenville|ERCO
City of Gridley|CISO
City of Griffin|SOCO
City of Groton|SWPP
City of Grove City|MISO
City of Gunnison|SWPW
City of Guttenberg|MISO
City of Hagerstown|MISO
City of Hallettsville|ERCO
City of Halstad|MISO
City of Hamilton|PJM
City of Hampton|SOCO
City of Hannibal|MISO
City of Harbor Springs|MISO
City of Harmony|MISO
City of Harriman|TVA
City of Harrisonburg|PJM
City of Harrisonville|SWPP
City of Hart Hydro|MISO
City of Hartford|SOCO
City of Hartley|SWPP
City of Hartselle|TVA
City of Hastings|SWPP
City of Haven|SWPP
City of Hawarden|MISO
City of Healdsburg|CISO
City of Hearne|ERCO
City of Hecla|SWPP
City of Helper|PACE
City of Hemphill|MISO
City of Hempstead|ERCO
City of Henning|MISO
City of Herington|SWPP
City of Hermann|AECI
City of Hermiston|BPAT
City of Herndon|SWPP
City of Hertford|CPLE
City of Heyburn|BPAT
City of Hickman|TVA
City of Higginsville|SWPP
City of Highland|MISO
City of Highlands|DUK
City of Hill City|SWPP
City of Hillsboro|MISO,SWPP
City of Hingham|ISNE
City of Hinton|MISO
City of Hogansville|SOCO
City of Hoisington|SWPP
City of Holdrege|SWPP
City of Holland|MISO
City of Holly Springs|TVA
City of Holton|SWPP
City of Holyoke|ISNE,SWPW
City of Holyrood|SWPP
City of Homestead|HST
City of Hominy|SWPP
City of Hondo|ERCO
City of Hope|MISO
City of Hopkinsville|TVA
City of Hopkinton|MISO
City of Horton|SWPP
City of Houston|AECI
City of Howard|MISO
City of Hubbard|PJM
City of Hubbell|SWPP
City of Hudson|PJM
City of Hugoton|SWPP
City of Humboldt|TVA
City of Hunnewell|AECI
City of Huntingburg|MISO
City of Huntsville|TVA
City of Idaho Falls|PACE
City of Imperial|SWPP
City of Independence|MISO,SWPP
City of Indianola|SWPP
City of Iola|SWPP
City of Isabel|SWPP
City of Itta Bena|MISO
City of Iuka|SWPP
City of Jackson|MISO,PJM,SOCO,TVA
City of Janesville|MISO
City of Jasper|MISO
City of Jellico|TVA
City of Jetmore|SWPP
City of Jewett City|ISNE
City of Johnson|SWPP
City of Jonesville|MISO
City of Julesburg|SWPW
City of Kahoka|MISO
City of Kansas City|SWPP
City of Kaplan|MISO
City of Kasota|MISO
City of Kasson|MISO
City of Kaukauna (WI)|MISO
City of Kennett|SWPP
City of Kiel|MISO
City of Kimball|SWPW
City of Kimballton|SWPP
City of Kingfisher|AECI
City of Kingman|SWPP
City of Kings Mountain|DUK
City of Kinston|CPLE
City of Kiowa|SWPP
City of Kirkwood|MISO
City of Kosciusko|MISO
City of La Crosse|SWPP
City of La Grange|ERCO,SOCO
City of La Harpe|SWPP
City of La Junta|PSCO
City of La Plata|SWPP
City of LaFayette|SOCO
City of LaFollette|TVA
City of Lafayette|MISO,SOCO
City of Lake City|MISO
City of Lake Crystal|MISO
City of Lake Mills|MISO
City of Lake Park|MISO
City of Lake View|MISO
City of Lake Worth Beach|FMPP
City of Lakefield|MISO
City of Lakeland|FMPP
City of Lakin|SWPP
City of Lakota|SWPP
City of Lamar|AECI,PSCO
City of Lamoni|MISO
City of Lampasas|ERCO
City of Lanett|SOCO
City of Lansing|MISO
City of Larchwood|MISO
City of Larned|SWPP
City of Las Animas|SWPW
City of Laurel|SWPP
City of Laurens|DUK,SWPP
City of Laurinburg|CPLE
City of Lawler|MISO
City of Lawrenceburg|TVA
City of Lawrenceville|SOCO
City of Le Sueur|MISO
City of Lebanon|AECI,MISO,PJM
City of Leesburg|FPC
City of Lehigh|MISO
City of Leland|MISO
City of Lenoir|TVA
City of Lenox|MISO
City of Lewes|PJM
City of Lewisburg|TVA
City of Lewisville|MISO
City of Lexington|DUK,ERCO,SWPP,TVA
City of Liberal|SWPP
City of Liberty|MISO
City of Lincoln Center|SWPP
City of Lincolnton|DUK
City of Lindsay|SPA
City of Lindsborg|SWPP
City of Linneus|MISO
City of Linton|MISO
City of Livermore|MISO
City of Livingston|MISO
City of Llano|ERCO
City of Lockhart|ERCO
City of Lodi|CISO,MISO
City of Logan|PACE
City of Logansport|MISO
City of Lompoc|CISO
City of Long Grove|MISO
City of Longmont|SWPW
City of Loveland|SWPW
City of Lowell|MISO
City of Lubbock|ERCO
City of Lucas|SWPP
City of Luling|ERCO
City of Lumberton|CPLE
City of Luray|MISO
City of Luverne|SOCO,SWPP
City of Lyons|SWPP
City of Mabel|MISO
City of Macon|AECI,TVA
City of Maddock|SWPP
City of Madelia|MISO
City of Madison|MISO,SWPP
City of Malden|SWPP
City of Manassas|PJM
City of Mangum|SWPP
City of Manitou|SWPP
City of Mankato|SWPP
City of Manning|SWPP
City of Mansfield|AECI,SOCO
City of Manti|PACE
City of Mapleton|MISO
City of Maquoketa|MISO
City of Marathon|MISO
City of Marceline|MISO
City of Marietta|SOCO
City of Marion|SWPP
City of Marlow|SWPP
City of Marquette|MISO
City of Marshall|MISO,SWPP
City of Marshfield|MISO
City of Martinsville|PJM
City of Mascoutah|MISO
City of Mason|ERCO
City of Mayfield Plant Board|TVA
City of McCleary|BPAT
City of McGregor|MISO
City of McLaughlin|SWPP
City of McLeansboro|MISO
City of McMinnville|BPAT
City of McPherson|SWPP
City of Meade|SWPP
City of Meadville|MISO
City of Medford|MISO
City of Memphis|AECI,TVA
City of Menasha|MISO
City of Mendon|PJM
City of Mesa|WALC
City of Metropolis|MISO
City of Milan|SWPP,TVA
City of Milford|PJM,SWPP
City of Miller|SWPP
City of Milton|BPAT
City of Milton-Freewater|BPAT
City of Minden|MISO,SWPP
City of Mindenmines|SWPP
City of Minidoka|BPAT
City of Minneapolis|SWPP
City of Mishawaka|PJM
City of Mitchell|SWPP
City of Monett|SWPP
City of Monmouth|BPAT
City of Monroe|DUK,PACE,SOCO
City of Monroe City|AECI
City of Montezuma|MISO,SWPP
City of Monticello|SOCO
City of Moore Haven|FPL
City of Mooreland|SWPP
City of Moorhead|SWPP
City of Mora|MISO
City of Moran|SWPP
City of Moreno Valley|CISO
City of Morganton|DUK
City of Morrill|SWPP
City of Morristown|TVA
City of Moulton|ERCO
City of Moultrie|SOCO
City of Moundridge|SWPP
City of Mount Dora|FPC
City of Mount Hope|SWPP
City of Mount Vernon|SWPP
City of Mountain Iron|MISO
City of Mountain Lake|MISO
City of Mountain View|AECI
City of Mt Pleasant|MISO,PACE,TVA
City of Mulberry|SWPP
City of Mulvane|SWPP
City of Murray|PACE,TVA
City of Muscle Shoals|TVA
City of Muscotah|SWPP
City of Naperville|PJM
City of Napoleon|PJM
City of Nashwauk|MISO
City of Natchitoches|MISO
City of Nebraska City|SWPP
City of Needles|WALC
City of Negaunee|MISO
City of Neligh|SWPP
City of Nelson|SWPP
City of Neodesha|SWPP
City of Neola|MISO
City of New Albany|TVA
City of New Bern|CPLE
City of New Braunfels|ERCO
City of New Cordell|SWPP
City of New Hampton|MISO
City of New Holstein|MISO
City of New Lisbon (WI)|MISO
City of New Madrid|MISO
City of New Martinsville|PJM
City of New Richmond|MISO
City of New Roads|MISO
City of New Ross|MISO
City of Newark|PJM
City of Newbern|TVA
City of Newberry|DUK,FPC
City of Newburg|AECI
City of Newfolden|MISO
City of Newkirk|SWPP
City of Newport|TVA
City of Newton|DUK,MISO
City of Newton Falls|PJM
City of Nicholasville|LGEE
City of Nielsville|MISO
City of Niles|PJM
City of Nixa|SWPP
City of Norcross|SOCO
City of North Little Rock|MISO
City of North Platte|SWPP
City of North St Paul|MISO
City of Northwood|MISO
City of Norton|SWPP
City of Norway|MISO
City of Norwich|ISNE
City of Norwood|ISNE
City of Oak Ridge|TVA
City of Oberlin|PJM,SWPP
City of Ocala|FMPP
City of Odessa|SWPP
City of Ogden|MISO
City of Oglesby|MISO
City of Okolona|TVA
City of Olive Hill|PJM
City of Olivia|MISO
City of Olustee|SWPP
City of Onawa|MISO
City of Onida|SWPP
City of Opelika|SOCO
City of Opp|SOCO
City of Orange City|MISO
City of Orangeburg|SCEG
City of Ord|SWPP
City of Orient|MISO
City of Orlando|SWPP
City of Orrville|PJM
City of Ortonville|MISO
City of Osage|MISO
City of Osage City|SWPP
City of Osawatomie|SWPP
City of Osborne|SWPP
City of Osceola|MISO,SWPP
City of Ottawa|SWPP
City of Owatonna|MISO
City of Owensboro|LGEE
City of Oxford|SOCO,SWPP,TVA
City of Paducah|TVA
City of Painesville|PJM
City of Palmetto|SOCO
City of Palmyra|SWPP
City of Palo Alto|CISO
City of Panora|MISO
City of Paris|AECI,LGEE,SWPP,TVA
City of Park River|MISO
City of Parker|SWPP
City of Pasadena|CISO
City of Paton|MISO
City of Paullina|MISO
City of Pawhuska|SWPP
City of Pawnee|SWPP
City of Peabody|ISNE
City of Pella|MISO
City of Pender|SWPP
City of Perry|MISO,SWPP
City of Peru|MISO
City of Peterson|MISO
City of Petoskey|MISO
City of Philadelphia|TVA
City of Piedmont|SOCO
City of Pierce|SWPP
City of Pierre|SWPP
City of Pierz|MISO
City of Piggott|SPA
City of Pine Bluffs|SWPW
City of Piqua|PJM
City of Plankinton|SWPP
City of Plaquemine|MISO
City of Plattsburgh|NYIS
City of Plummer|AVA
City of Plymouth|MISO
City of Pocahontas|MISO
City of Pomona|SWPP
City of Ponca City|SWPP
City of Pond Creek|SWPP
City of Poplar Bluff|SWPP
City of Port Angeles|BPAT
City of Portland|MISO
City of Powell|SWPW
City of Pratt|SWPP
City of Prescott|MISO,SWPP
City of Preston|MISO
City of Primghar|MISO
City of Princeton|LGEE,MISO
City of Providence|LGEE
City of Pryor|SWPP
City of Pulaski|TVA
City of Purcell|SPA
City of Quincy|FPC
City of Quitman|SOCO
City of Radford|PJM
City of Radium|SWPP
City of Randall|MISO
City of Randolph|SWPP
City of Rayne|MISO
City of Readlyn|MISO
City of Red Bud|MISO
City of Red Cloud|SWPP
City of Redding|BANC
City of Remsen|MISO
City of Rensselaer|MISO
City of Renwick|MISO
City of Richland|AECI,BPAT
City of Richland Center|MISO
City of Richmond|PJM
City of Ripley|TVA
City of Rising Sun|MISO
City of River Falls|MISO
City of Riverdale|SWPP
City of Riverside|CISO
City of Robersonville|PJM
City of Robertsdale|SOCO
City of Robinson|SWPP
City of Robstown|ERCO
City of Rock Falls|MISO
City of Rock Hill|DUK
City of Rockford|MISO
City of Rockport|AECI
City of Rockwood|TVA
City of Rocky Mount|CPLE
City of Rolla|MISO
City of Roodhouse|MISO
City of Roseau|MISO
City of Roseville|BANC
City of Round Lake|MISO
City of Rupert|BPAT
City of Rushford|MISO
City of Rushmore|MISO
City of Russell|ISNE,SWPP
City of Russellville|TVA
City of Ruston|MISO
City of Sabetha|SWPP
City of Sabula|MISO
City of Safford|WALC
City of Saint Peter|MISO
City of Salamanca|NYIS
City of Salem|AECI,PJM
City of Salisbury|SWPP
City of Sallisaw|SWPP
City of San Antonio|ERCO
City of San Augustine|MISO
City of San Marcos|ERCO
City of San Saba|ERCO
City of Sanborn|SWPP
City of Sandersville|SOCO
City of Sanger|ERCO
City of Santa Clara|CISO,PACE
City of Sargent|SWPP
City of Sauk Centre|MISO
City of Savonburg|SWPP
City of Schulenburg|ERCO
City of Schuyler|SWPP
City of Scottsboro|TVA
City of Scottsburg|MISO
City of Scranton|SWPP
City of Scribner|SWPP
City of Seaford|PJM
City of Seattle|SCL
City of Seguin|ERCO
City of Seneca|DUK,SWPP
City of Sergeant Bluff|MISO
City of Seward|SWPP
City of Seymour|AECI,ERCO
City of Sharon|MISO
City of Sharon Springs|SWPP
City of Shasta Lake|BANC
City of Sheboygan Falls|MISO
City of Shelbina|AECI
City of Shelby|DUK,PJM,SWPP
City of Shelbyville|TVA
City of Shelly|MISO
City of Sherrill|NYIS
City of Shiner|ERCO
City of Shullsburg|MISO
City of Sibley|MISO
City of Sidney|SWPW
City of Sikeston|SPA
City of Siloam Springs|SWPP
City of Sioux Center|MISO
City of Sioux Falls|MISO
City of Skiatook|SWPP
City of Slater|SWPP
City of Smithville|ERCO,TVA
City of Snyder|SWPP
City of Soda Springs|PACE
City of South Haven|PJM
City of South Norwalk|ISNE
City of South Sioux City|SWPP
City of Southport|CPLE
City of Sparta|TVA
City of Spencer|MISO,SWPP
City of Spooner|MISO
City of Spring Grove|MISO
City of Springfield|BPAT,MISO,SWPW,TVA
City of Springville|PACE
City of St Charles|MISO,PJM
City of St Clairsville|PJM
City of St Francis|SWPP
City of St George|PACE
City of St James|MISO
City of St Louis|MISO
City of St Martinville|MISO
City of St Marys|PJM,SWPP
City of St Paul|SWPP
City of St Robert|AECI
City of St. John|SWPP
City of Stafford|SWPP
City of Stanberry|SWPP
City of Stanhope|MISO
City of Stanton|MISO,SWPP
City of Staples|MISO
City of Starke|FPL
City of Starkville|TVA
City of State Center|MISO
City of Statesville|DUK
City of Steelville|AECI
City of Stephen|MISO
City of Stephenson|MISO
City of Sterling|SWPP
City of Stilwell|SWPP
City of Stockton|SWPP
City of Story City|MISO
City of Stoughton|MISO
City of Stratford|MISO
City of Stratton|SWPP
City of Strawberry Point|MISO
City of Stromsburg|SWPP
City of Stroud|SWPP
City of Stuart|MISO,SWPP
City of Sturgeon Bay|MISO
City of Sturgis|PJM
City of Sullivan|AECI,MISO
City of Sumas|PSEI
City of Summerfield|SWPP
City of Sumner|MISO
City of Superior|SWPP
City of Sutton|SWPP
City of Sweetwater|TVA
City of Sylvania|SOCO
City of Sylvester|SOCO
City of Syracuse|SWPP
City of Tacoma|TPWR
City of Tallahassee|TAL
City of Tarrant|TVA
City of Taunton|ISNE
City of Tecumseh|SWPP
City of Tell City|MISO
City of Thayer|MISO
City of Thief River Falls|MISO
City of Thomaston|SOCO
City of Thomasville|SOCO
City of Thorntown|MISO
City of Timpson|ERCO
City of Tipp City|PJM
City of Tipton|MISO
City of Tonkawa|SWPP
City of Toronto|SWPP
City of Torrington|SWPW
City of Traer|MISO
City of Traverse City|MISO
City of Trenton|SWPP,TVA
City of Trinidad|SWPW
City of Troy|BPAT,MISO,SOCO,SWPP
City of Truth or Consequences|PNM
City of Tulia|SWPP
City of Tupelo|TVA
City of Tuscumbia|TVA
City of Tuskegee|SOCO
City of Two Harbors|MISO
City of Tyler|MISO
City of Tyndall|SWPP
City of Udall|SWPP
City of Ukiah|CISO
City of Union|DUK
City of Union City|TVA
City of Unionville|AECI
City of Valentine|SWPP
City of Valley City|SWPP
City of Vanceburg|PJM
City of Vandalia|AECI
City of Vermillion|SWPP
City of Vernon|CISO
City of Victorville|CISO
City of Villisca|MISO
City of Vineland|PJM
City of Vinton|MISO
City of Virginia|MISO
City of Volga|SWPP
City of Wadena|MISO
City of Wadsworth|PJM
City of Waelder|ERCO
City of Wahoo|SWPP
City of Wakefield|MISO,SWPP
City of Wall Lake|MISO
City of Wamego|SWPP
City of Wapakoneta|PJM
City of Warren|MISO
City of Warroad|MISO
City of Waseca|MISO
City of Washington|CPLE,PACE,PJM,SOCO,SWPP
City of Water Valley|TVA
City of Waterloo|MISO
City of Waterville|SWPP
City of Wathena|SWPP
City of Watonga|SWPP
City of Wauchula|FPC
City of Wayne (NE)|SWPP
City of Waynesville|AECI
City of Waynetown|PJM
City of Waynoka|SWPP
City of Webster City|MISO
City of Weimar|ERCO
City of Weiser|BPAT
City of Wellington|SWPP
City of Wells|MISO
City of Wessington Springs|SWPP
City of West Bend|MISO
City of West Liberty|MISO
City of West Memphis|AECI
City of West Plains|SWPP
City of West Point|SOCO,SWPP,TVA
City of Westbrook|MISO
City of Westby|MISO
City of Westerville|PJM
City of Westfield|ISNE
City of Westminster|DUK
City of Wetumka|SWPP
City of Whigham|SOCO
City of White|SWPP
City of Whitesboro|ERCO
City of Whittemore|MISO
City of Wilber|SWPP
City of Williams - AZ|AZPS
City of Williamsport|MISO
City of Williston|FPC
City of Willow Springs|AECI
City of Wilson|CPLE
City of Wilton|MISO
City of Winchester|TVA
City of Windom (MN)|MISO
City of Winfield|SWPP
City of Winnfield|MISO
City of Winona|AECI
City of Winter Park|FPC
City of Winterset|MISO
City of Winterville|CPLE
City of Winthrop|MISO
City of Wisner (NE)|SWPP
City of Wood River|SWPP
City of Woodbine|SWPP
City of Woodsfield|PJM
City of Woolstock|MISO
City of Worthington|MISO
City of Wray|SWPW
City of Wymore|SWPP
City of Wynnewood|SWPP
City of Yale|SWPP
City of Yoakum|ERCO
City of Yuma|SWPW
City of Zeeland|MISO
Claiborne Electric Coop, Inc|MISO
Clark County Rural E M C|MISO
Clark Electric Coop|MISO
Clark Energy Coop Inc|PJM
Clarke Electric Coop Inc|MISO
Clarke-Washington E M C|SOCO
Clarksdale Public Utilities|MISO
Clarksville Connected Utilities|SWPP
Clatskanie Peoples Util Dist|BPAT
Claverack Rural Elec Coop Inc|PJM
Clay County Electric Coop Corp|MISO
Clay Electric Coop Inc|MISO
Clay Electric Cooperative, Inc|SEC
Clay-Union Electric Corp|SWPP
Clear River Electric and Water District|ISNE
Clearwater Power Company|AVA,BPAT
Clearwater-Polk Elec Coop Inc|MISO
Cleco Power LLC|MISO
Cleveland Electric Illum Co|PJM
Clinton Combined Utility Sys|DUK
Clinton County Elec Coop, Inc|MISO
Cloverland Electric Co-op|MISO
Clyde Light & Power|PJM
Co-Mo Electric Coop Inc|AECI
Coahoma Electric Power Assn|MISO
Coast Electric Power Assn|SOCO
Coastal Electric Coop, Inc|SC
Coastal Electric Member Corp|SOCO
Cobb Electric Membership Corp|SOCO
Codington-Clark Elec Coop, Inc|SWPP
Coldwater Board of Public Util|MISO
Coleman County Elec Coop, Inc|ERCO
Coles-Moultrie Electric Coop|MISO
Colorado River Comm of Nevada|NEVP
Colorado River Indian Irr Proj|WALC
Colquitt Electric Membership Corp|SOCO
Columbia Basin Elec Cooperative, Inc|BPAT
Columbia Power Coop Assn Inc|BPAT
Columbia Power System|TVA
Columbia River Peoples Ut Dist|BPAT
Columbia Rural Elec Assn, Inc|BPAT
Columbus Electric Coop, Inc|PNM
Comanche County Elec Coop Assn|ERCO
Commonwealth Edison Co|PJM
Community Electric Coop|PJM
Concho Valley Elec Coop Inc|ERCO
Concordia Electric Coop, Inc|MISO
Connecticut Light & Power Co|ISNE
Connexus Energy|MISO
Consolidated Cooperative|PJM
Consolidated Edison Co-NY Inc|NYIS
Consolidated Electric Coop|AECI
Consolidated Water Power Co|MISO
Consumers Energy Co|MISO
Consumers Energy Coop|MISO
Consumers Power, Inc|BPAT
Continental Divide El Coop Inc|PNM
Conway Corporation|MISO
Cooke County Elec Coop Assn|ERCO
Cookson Hills Elec Coop, Inc|AECI
Cooperative Light & Power|MISO
Coos-Curry Electric Coop, Inc|BPAT
Coosa Valley Electric Coop Inc|SOCO
Copan Public Works Authority|SWPP
Corbin City Utilities Comm|LGEE
Corn Belt Energy Corporation|MISO
Cornhusker Public Power Dist|SWPP
Corridor Energy Cooperative|MISO
Cotton Electric Coop, Inc|SWPP
Covington Electric Coop, Inc|SOCO
Coweta-Fayette El Member Corp|SOCO
Cozad Board of Public Works|SWPP
Craig-Botetourt Electric Coop|PJM
Craighead Electric Coop Corp|MISO
Crawford Electric Coop, Inc|AECI
Crawfordsville Elec, Lgt & Pwr|MISO
Crisp County Power Comm|SOCO
Crow Wing Cooperative Power & Light Comp|MISO
Cuivre River Electric Coop Inc|AECI
Cullman Electric Coop, Inc|TVA
Cullman Power Board|TVA
Cumberland Elec Member Corp|TVA
Cumberland Valley Electric, Inc.|PJM
Cuming County Public Pwr Dist|SWPP
Custer Public Power District|SWPP
DOD USMC Marine Air Ground Combat|CISO
DS&O Electric Cooperative, Inc.|SWPP
DTE Electric Company|MISO
Dahlberg Light & Power Co|MISO
Dakota Electric Association|MISO
Dakota Energy Coop Inc|SWPP
Dakota Valley Elec Coop Inc|MISO
Dalton Utilities|SOCO
Darke Rural Electric Coop, Inc|PJM
Darlington Light & Power Co|MISO
Daviess Martin County R E M C|MISO
Dawson Power District|SWPP
Dayton Power & Light Co|PJM
Deaf Smith Electric Coop, Inc|SWPP
Decatur County Rural E M C|MISO
Decatur Utilities|TVA
Deep East Texas Elec Coop Inc|MISO
Delano Municipal Utilities (MN)|MISO
Delaware County Elec Coop Inc|NYIS
Delaware Electric Cooperative|PJM
Delmarva Power|PJM
Delta Electric Power Assn|MISO
Delta Montrose Electric Assn|SWPW
Denton County Elec Coop, Inc|ERCO
Deseret Generation & Tran Coop|PACE
Diverse Power Incorporated|SOCO
Dixie Electric Coop|SOCO
Dixie Electric Membership Corp|MISO
Dixie Electric Power Assn|MISO
Dixie Escalante R E A, Inc|PACE
Dominion Energy South Carolina, Inc|SCEG
Doniphan Elec Coop Assn, Inc|SWPP
Douglas Electric Coop|BPAT
Douglas Electric Coop, Inc|SWPP
Dublin Municipal Electric Util|MISO
Dubois Rural Electric Coop Inc|MISO
Duck River Elec Member Corp|TVA
Duke Energy Carolinas, LLC|DUK
Duke Energy Florida, LLC|FPC
Duke Energy Indiana, LLC|MISO
Duke Energy Kentucky|PJM
Duke Energy Ohio Inc|PJM
Duke Energy Progress|CPLE,CPLW
Duncan Valley Elec Coop, Inc|WALC
Dunn County Electric Coop|MISO
Duquesne Light Co|PJM
Easley Combined Utility System|DUK
East Central Energy|MISO
East Central Oklahoma Elec Coop Inc|AECI
East End Mutual Elec Co Ltd|BPAT
East Mississippi Elec Pwr Assn|TVA
East-Central Iowa Rural Elec Coop|MISO
Eastern Illinois Elec Coop|MISO
Eastern Iowa Light & Power Coop|MISO
Eastern Maine Electric Coop|NBSO
Easton Utilities Comm|PJM
Eau Claire Electric Coop|MISO
Edgecombe-Martin County E M C|PJM
Edinburgh Municipal Utilities|MISO
Edisto Electric Coop, Inc|SC
Egyptian Electric Coop Assn|MISO
El Paso Electric Co|EPE
Eldridge City Utilities|MISO
Electrical Dist No2 Pinal County|WALC
Electrical Dist No3 Pinal County|AZPS
Electrical Dist No4 Pinal County|WALC
Electrical Dist No8 Maricopa|AZPS
Elkhorn Rural Public Pwr Dist|SWPP
Elmhurst Mutual Power & Light Co|BPAT
Emerald People's Utility Dist|PACW
Empire District Electric Co|SWPP
Empire Electric Assn, Inc|SWPW
EnergyUnited Elec Member Corp|DUK
Enerstar Power Corp|MISO
Entergy Arkansas LLC|MISO
Entergy Louisiana LLC|MISO
Entergy Mississippi LLC|MISO
Entergy New Orleans, LLC|MISO
Entergy Texas Inc.|MISO
Escambia River Elec Coop, Inc|SOCO
Evergy Kansas Central, Inc|SWPP
Evergy Kansas South, Inc|SWPP
Evergy Metro|SWPP
Evergy Missouri West|SWPP
Excelsior Electric Member Corp|SOCO
FEM Electric Assn, Inc|SWPP
Fairfield Electric Coop, Inc|SC
Fairmont Public Utilities Comm|MISO
Fairview City Corporation|PACE
Fall River Rural Elec Coop Inc|BPAT
Fannin County Electric Coop|ERCO
Farmers Electric Company, Ltd|BPAT
Farmers Electric Coop|MISO
Farmers Electric Coop Corp|MISO
Farmers Electric Coop, Inc|AECI,ERCO,MISO,SWPP
Farmers Rural Electric Coop Corp|PJM
Farmington River Power Company|ISNE
Fayette Electric Coop, Inc|ERCO
Fayetteville Public Works Commission|CPLE
Federated Rural Electric Assn|MISO
Fergus Electric Coop, Inc|SWPW
Fillmore City Corporation|PACE
Firelands Electric Coop, Inc|PJM
First Electric Coop Corp|MISO
FirstEnergy Pennsylvania Electric Co|PJM
Fishers Island Utility Co Inc|ISNE
Fitchburg Gas & Elec Light Co|ISNE
Fitzgerald Wtr Lgt & Bond Comm|SOCO
Flathead Electric Coop Inc|BPAT
Fleming-Mason Energy Coop Inc|PJM
Flint Electric Membership Corp|SOCO
Flint Hills Rural E C A, Inc|SWPP
Flora Utilities|PJM
Florence Utility Comm|MISO
Florida Keys El Coop Assn, Inc|FPL
Florida Power & Light Co|FPL
Florida Public Utilities Co|JEA
Foley Board of Utilities|SOCO
Forked Deer Electric Coop, Inc|TVA
Fort Belknap Electric Coop Inc|ERCO
Fort Loudoun Electric Coop|TVA
Fort Payne Improvement Authority|TVA
Fort Pierce Utilities Authority|FMPP
Fort Valley Utility Comm|SEPA
Four County Elec Member Corp|CPLE
Fox Islands Electric Coop, Inc|ISNE
Franklin Electric Coop|TVA
Franklin Rural Electric Coop|MISO
FreeState Electric Coop|SWPP
Freeborn Mower Electric Cooperative|MISO
French Broad Elec Member Corp|CPLW,TVA
Frontier Power Company|PJM
Fulton County Rural E M C|MISO
Gainesville Regional Utilities|GVL
Garkane Energy Coop, Inc|SWPW,WALC
Garland Light & Power Company|SWPW
Gascosage Electric Coop|AECI
Georgia Power Co|SOCO
Gibson Electric Members Corp|TVA
Gila River Indian Utility Authority (GRICUA)|WALC
Glacier Electric Coop, Inc|NWMT
Glades Electric Coop, Inc|SEC
Glencoe Light & Power Comm|MISO
Goldenwest Electric Coop, Inc|SWPP
Goltry Public Works Authority|SWPP
Goodhue County Coop Elec Assn|MISO
Gowrie Municipal Utilities|MISO
Grady Electric Membership Corp|SOCO
Grafton Electric|MISO
Graham County Electric Coop Inc|WALC
Grand Electric Coop, Inc|SWPP
Grand Rapids Public Util Comm|MISO
Grand River Dam Authority|SWPP
Grand Valley Power|PSCO
Grayson Rural Electric Coop Corp|PJM
Grayson-Collin Elec Coop, Inc|ERCO
Great Lakes Energy Coop|MISO
Green Mountain Power Corp|ISNE
Greenbelt Electric Coop, Inc|ERCO
Greenville Utilities Comm|CPLE
Greenwood CPW|DUK
Greenwood Utilities Comm|MISO
Greer Commission of Public Wks|DUK
GreyStone Power Corporation|SOCO
Groton Dept of Utilities|ISNE
Grundy Center Mun Light & Power|MISO
Grundy County Rural Elec Coop|MISO
Grundy Electric Coop, Inc|AECI
Guadalupe Valley Elec Coop Inc|ERCO
Guernsey-Muskingum El Coop Inc|PJM
Gulf Coast Electric Coop, Inc|SOCO
Gunnison County Elec Assn.|SWPW
Guntersville Electric Board|TVA
Guthrie County Rural E C A|MISO
H-D Electric Coop Inc|SWPP
HILCO Electric Cooperative, Inc.|ERCO
Habersham Electric Membership Corp|SOCO
Hagerstown Light Department|PJM
Halifax Electric Member Corp|CPLE
Hamilton County Elec Coop Assn|ERCO
Hancock-Wood Electric Coop Inc|PJM
Harlan Municipal Utilities|MISO
Harmon Electric Assn Inc|SWPP
Harney Electric Coop, Inc|BPAT
Harquahala Valley Pwr District|AZPS
Harrison County Rrl Elec Coop|SWPP
Harrison County Rural E M C|MISO
Harrison Rural Elec Assn, Inc|PJM
Hart Electric Member Corp|SOCO
Hartford Electric|MISO
Havana Power & Light Company|FPC
Hawley Public Utilities Comm|MISO
Haywood Electric Member Corp|DUK
Heart of Texas Electric Coop|ERCO
Heartland Power Coop|MISO
Heartland REMC|PJM
Heartland Rural Elec Coop, Inc|SWPP
Heber Light & Power Company|PACE
Henderson City Utility Comm|MISO
Hendricks County Rural E M C|MISO
Henry County Rural E M C|MISO
Hibbing Public Utilities Comm|MISO
High Plains Power Inc|SWPW
High West Energy, Inc|SWPW
Highline Electric Assn|SWPW
Hill County Electric Coop, Inc|NWMT
Hillsdale Board of Public Wks|MISO
Hohokam Irr & Drain Dist|WALC
Holmes-Wayne Electric Coop Inc|PJM
Holston Electric Coop, Inc|TVA
Holy Cross Electric Assn, Inc|PSCO
Hood River Electric Coop|BPAT
Hooversville Boro Elec Lgt Co|PJM
Horry Electric Coop Inc|SC
Houlton Water Company|NBSO
Houston County Elec Coop Inc|ERCO
Howard Electric Coop|AECI
Howard Greeley Rural P P D|SWPP
Howell-Oregon Elec Coop, Inc|AECI
Hull Municipal Light Plant|ISNE
Hurricane City Power|PACE
Hustisford Utilities|MISO
Hutchinson Utilities Comm|MISO
Hyrum City Corporation|PACE
Idaho County L&P Coop Assn, Inc|AVA
Idaho Power Co|IPCO
Illinois Rural Electric Coop|MISO
Imperial Irrigation District|IID
Indian Electric Coop, Inc|SWPP
Indiana Michigan Power Co|PJM
Indianola Municipal Utilities|MISO
Inland Power & Light Company|BPAT
Inter County Energy Coop Corp|PJM
Intercounty Electric Coop Assn|AECI
Interstate Power and Light Co|MISO
Iowa Lakes Electric Coop|SWPP
Irwin Electric Membership Corp|SOCO
Itasca-Mantrap Co-op Electrical Assn|MISO
J-A-C Electric Coop Inc|ERCO
JEA|JEA
Jackson County Rural E M C|MISO
Jackson Electric Coop, Inc|ERCO,MISO
Jackson Electric Member Corp|SOCO
Jackson Energy Coop Corp|PJM
Jackson Purchase Energy Corporation|MISO
Jamestown Board of Public Util|NYIS
Jasper County Rural E M C|MISO
Jasper-Newton Elec Coop, Inc|MISO
Jay County Rural E M C|PJM
Jefferson Davis Elec Coop, Inc|MISO
Jefferson Electric Member Corp|SOCO
Jefferson Utilities|MISO
Jemez Mountains Elec Coop, Inc|WALC
Jersey Central Power & Lt Co|PJM
Jo-Carroll Energy, Inc|MISO
Joe Wheeler Elec Member Corp|TVA
Johnson City|TVA
Johnson County Rural E M C|MISO
Jones-Onslow Elec Member Corp|CPLE
Jump River Electric Coop Inc|MISO
Juneau Utility Comm|MISO
K C Electric Association|SWPW
KBR Rural Public Power District|SWPP
KEM Electric Coop Inc|SWPP
Kandiyohi Power Coop|MISO
Kankakee Valley Rural E M C|MISO
Kanosh Town Corporation|PACE
Karnes Electric Coop Inc|ERCO
Kay Electric Coop|SWPP
Kaysville City Corporation|PACE
Keewatin Public Utilities|MISO
Kenergy Corp|MISO
Kennebunk Light & Power Dist|ISNE
Kentucky Power Co|PJM
Kentucky Utilities Co|LGEE
Kenyon Municipal Utilities|MISO
Keosauqua Municipal Light & Pwr|SWPP
Kerrville Public Utility Board|ERCO
Kiamichi Electric Coop, Inc|AECI
Kings River Conservation Dist|CISO
Kingsbury Electric Coop, Inc|SWPP
Kingsport Power Co|PJM
Kirbyville Light & Power Co|MISO
Kirkwood Meadows PUD|CISO
Kissimmee Utility Authority|FMPP
Kit Carson Electric Coop, Inc|PNM
Knoxville Utilities Board|TVA
Kootenai Electric Cooperative|AVA
Kosciusko County Rural E M C|MISO
La Farge Municipal Electric Co|MISO
La Plata Electric Assn, Inc|SWPW
La Porte City Utilities|MISO
LaCreek Electric Assn, Inc|BHBA,SWPW
Laclede Electric Coop, Inc|AECI
Lagrange County Rural E M C|MISO
Lake Country Power|MISO
Lake Mills Light & Water|MISO
Lake Placid Village, Inc|NYIS
Lake Region Electric Assn, Inc|SWPP
Lake Region Electric Coop, Inc|AECI
Lake Region Electric Cooperative|MISO
Lakeview Light & Power|BPAT
Lamar County Elec Coop Assn|ERCO
Lamb County Electric Coop, Inc|SWPP
Lane Electric Coop Inc|BPAT
Lane-Scott Electric Coop, Inc|SWPP
Lanesboro Public Utility Comm|MISO
Lassen Municipal Utility District|CISO
Lathrop Irrigation District|CISO
Laurens Electric Coop, Inc|DUK
Lawrenceburg Municipal Utils|MISO
Lea County Electric Coop, Inc|SWPP
Lee County Electric Coop, Inc|FPL
Lehi City Corporation|PACE
Levan Town Corporation|PACE
Lewis County Rural E C A|AECI
Liberty Utilities|NEVP
Liberty Utilities (Granite State Electri|ISNE
Licking Rural Electric Inc|PJM
Licking Valley Rural E C C|PJM
Lighthouse Electric Coop, Inc|ERCO
Lincoln County Power Dist No 1|NEVP
Lincoln Electric Coop, Inc|BPAT
Lincoln Electric System|SWPP
Litchfield Public Utilities|MISO
Little Ocmulgee El Member Corp|SOCO
Little River Electric Coop Inc|DUK
Lockhart Power Co|DUK
Lockwood Water & Light Company|SWPP
Logan County Coop Power & Light|PJM
Long Island Power Authority|NYIS
Lorain-Medina R E C, Inc|PJM
Los Alamos County|PNM
Los Angeles Department of Water & Power|LDWP
Lost River Electric Coop Inc|PACE
Loudon Utilities Board|TVA
Louisville Electric System|TVA
Louisville Gas & Electric Co|LGEE
Loup River Public Power Dist|SWPP
Loup Valleys Rural P P D|SWPP
Lower Valley Energy Inc|BPAT
Lower Yellowstone R E A, Inc|SWPP
Lumbee River Elec Member Corp|CPLE
Lynches River Elec Coop, Inc|SC
Lyntegar Electric Coop, Inc|SWPP
Lyon Electric Cooperative, Inc.|SWPP
Lyon Rural Electric Coop|SWPP
M J M Electric Cooperative Inc|MISO
MPD Electric Cooperative|SC
Macon Electric Coop|AECI
Madison Gas & Electric Co|MISO
Madisonville Municipal Utils|LGEE
Magic Valley Electric Coop Inc|ERCO
Magnolia Electric Power Assn|MISO
Manitowoc Public Utilities|MISO
Maquoketa Valley Rrl Elec Coop|MISO
Marias River Electric Coop Inc|NWMT
Maricopa County M W C Dist #1|AZPS
Marshall County Rural E M C|MISO
Marshall-De Kalb Electric Coop|TVA
Maryville Utilities|TVA
Massachusetts Bay Trans Authority|ISNE
Massachusetts Electric Co|ISNE
McCone Electric Coop Inc|SWPW
McCook Public Power District|SWPP
McDonough Power Coop|MISO
McKenzie Electric Coop Inc|SWPP
McLean Electric Coop, Inc|MISO
McLeod Cooperative Power Assn|MISO
McMinnville Electric System|TVA
McMullen Valley Water C&D Dist|AZPS
Meade County Rural E C C|MISO
Meadow Town Corporation|PACE
Mecklenburg Electric Cooperative|PJM
Medina Electric Coop, Inc|ERCO
Meeker Coop Light & Power Assn|MISO
Melrose Public Utilities|MISO
Menard Electric Coop|MISO
Merced Irrigation District|CISO
Meriwether Lewis Electric Coop|TVA
MiEnergy Cooperative|MISO
Miami Special Utility Authority|SWPP
Miami-Cass County Rural E M C|MISO
Mid-Carolina Electric Coop Inc|SC
Mid-Ohio Energy Coop, Inc|PJM
Mid-South Electric Coop Assn|ERCO
Mid-Yellowstone Elec Coop, Inc|SWPW
MidAmerican Energy Co|MISO
Middle Georgia El Member Corp|SOCO
Middle Tennessee E M C|TVA
Midland Power Coop|MISO
Midstate Electric Coop, Inc|BPAT
Midvale Irrigation District|PACE
Midwest Electric Member Corp|SWPP
Midwest Electric, Inc|PJM
Midwest Energy Cooperative|PJM
Midwest Energy Inc|SWPP
Mille Lacs Energy Cooperative|MISO
Minnesota Valley Coop L&P Assn|MISO
Minnesota Valley Electric Coop|MISO
Mississippi County Electric Co|MISO
Mississippi Power Co|SOCO
Missoula Electric Coop, Inc|BPAT
Missouri Rural Electric Coop|AECI
Mitchell Electric Member Corp|SOCO
Modern Electric Water Company|AVA
Modesto Irrigation District|BANC
Mohave Electric Cooperative, Inc.|WALC
Mohawk Municipal Comm|NYIS
Mohegan Tribal Utility Authority|ISNE
Monongahela Power Co|PJM
Monroe County Elec Coop, Inc|MISO
Monroe County Elec Power Assn|TVA
Mont Alto Borough|PJM
Montana-Dakota Utilities Co|MISO,SWPW
Moon Lake Electric Assn Inc|SWPW
Moose Lake Water & Light Comm|MISO
Mor-Gran-Sou Electric Coop Inc|SWPP
Mora-San Miguel Elec Coop|PNM
Moreau-Grand Electric Coop Inc|SWPP
Morenci Water and Electric|WALC
Morgan City|MISO,PACE
Morgan County Rural Elec Assn|SWPW
Mountain Electric Coop, Inc|TVA
Mountain Parks Electric, Inc|SWPW
Mountain View Elec Assn, Inc|SWPW
Mountrail-Williams Elec Coop|SWPP
Mt Carmel Public Utility Co|MISO
Mt Wheeler Power, Inc|NEVP
NSTAR Electric Company|ISNE
Nantucket Electric Co|ISNE
Nashville Electric Service|TVA
Natchez Trace Elec Power Assn|TVA
Navajo Tribal Utility Authority|PACE
Navarro County Elec Coop, Inc|ERCO
Navasota Valley Elec Coop, Inc|ERCO
Navopache Electric Coop, Inc|TEPC
Nebraska Public Power District|SWPP
Nemaha-Marshall E C A, Inc|SWPP
Nephi City Corporation|PACE
Nespelem Valley Elec Coop, Inc|BPAT
Nevada Power Co|NEVP
New Castle Municipal Serv Comm|PJM
New Enterprise R E C, Inc|PJM
New Hampshire Elec Coop Inc|ISNE
New Hampton Village Precinct|ISNE
New London Electric&Water Util|MISO
New London Municipal Utilities|MISO
New Prague Utilities Comm|MISO
New River Light & Power Co|DUK
New Smyrna Beach City of|FPL
New Ulm Public Utilities Comm|MISO
New York State Elec & Gas Corp|NYIS
New-Mac Electric Coop, Inc|AECI
Newberry Electric Coop, Inc|SC
Newberry Water & Light Board|MISO
Newnan Wtr, Sewer & Light Comm|SOCO
Newton County Rural E M C|MISO
Niagara Mohawk Power Corp.|NYIS
NineStar Connect|MISO
Ninnescah Rural E C A Inc|SWPP
Niobrara Electric Assn, Inc|SWPW
Niobrara Valley El Member Corp|SWPP
Nishnabotna Valley R E C|SWPP
Noble County R E M C|PJM
Nobles Cooperative Electric|MISO
Nodak Electric Coop Inc|MISO
Nolin Rural Electric Coop Corp|PJM
NorVal Electric Cooperative, Inc|SWPP
Norris Electric Coop|MISO
Norris Public Power District|SWPP
North Alabama Electric Coop|TVA
North Arkansas Elec Coop, Inc|MISO
North Central Elec Coop, Inc|MISO,PJM
North Central MO Elec Coop Inc|AECI
North Central Power Co Inc|MISO
North Central Public Pwr Dist|SWPP
North East Mississippi EPA|TVA
North Georgia Elec Member Corp|TVA
North Itasca Electric Coop Inc|MISO
North Plains Electric Coop Inc|SWPP
North Star Electric Coop, Inc|MISO
North West Rural Electric Coop|SWPP
North Western Elec Coop, Inc|PJM
NorthWestern Energy|SWPP
NorthWestern Energy LLC|NWMT
Northcentral Mississippi E P A|TVA
Northeast Louisiana Power Coop Inc.|MISO
Northeast Oklahoma Electric Co|SWPP
Northeast Power|SWPP
Northeastern Rural E M C|PJM
Northern Electric Coop, Inc|SWPP
Northern Indiana Pub Serv Co|MISO
Northern Lights, Inc|BPAT
Northern Neck Elec Coop, Inc|PJM
Northern Plains Electric Coop|MISO
Northern Rio Arriba E Coop Inc|PNM
Northern States Power Co|MISO
Northern States Power Co - Minnesota|MISO
Northern Virginia Elec Coop|PJM
Northern Wasco County PUD|BPAT
Northfork Electric Coop, Inc|SWPP
Northwest Rural Pub Pwr Dist|SWPW
Northwestern Electric Coop Inc|SWPP
Northwestern Rural E C A, Inc|PJM
Northwestern Wisconsin Elec Co|MISO
Norwalk Third Taxing District|ISNE
Nueces Electric Cooperative|ERCO
Oahe Electric Coop Inc|SWPP
Oakdale Electric Coop|MISO
Ocmulgee Electric Member Corp|SOCO
Oconee Electric Member Corp|SOCO
Oconomowoc Utilities|MISO
Oconto Electric Cooperative|MISO
Oconto Falls Water & Light Comm|MISO
Ocotillo Water Conserv. Dist.|SRP
Ohio Edison Co|PJM
Ohio Power Co|PJM
Ohio Valley Electric Corp|PJM
Ohop Mutual Light Company, Inc|BPAT
Okanogan County Elec Coop, Inc|BPAT
Okeene Public Works Authority|SWPP
Okefenoke Rural El Member Corp|SOCO
Oklahoma Electric Coop Inc|SWPP
Oklahoma Gas & Electric Co|SWPP
Omaha Public Power District|SWPP
Oncor Electric Delivery Company LLC|ERCO
Oneida-Madison Elec Coop, Inc|NYIS
Ontonagon County R E A|MISO
Orange & Rockland Utils Inc|NYIS
Orange County Rural E M C|MISO
Orcas Power & Light Coop|BPAT
Oregon Trail El Cons Coop, Inc|BPAT
Orlando Utilities Comm|FMPP
Osage Valley Elec Coop Assn|AECI
Osceola Electric Coop, Inc|SWPP
Otero County Electric Coop Inc|PNM
Otsego Electric Coop, Inc|NYIS
Otter Tail Power Co|MISO
Ouachita Electric Coop Corp|MISO
Overton Power District No 5|NEVP
Owen Electric Coop Inc|PJM
Ozark Border Electric Coop|AECI
Ozark Electric Coop Inc|AECI
Ozarks Electric Coop Corp|SWPP
P K M Electric Coop, Inc|MISO
PECO Energy Co|PJM
PPL Electric Utilities Corp|PJM
PUD No 1 of Asotin County|BPAT
PUD No 1 of Benton County|BPAT
PUD No 1 of Chelan County|CHPD
PUD No 1 of Clallam County|BPAT
PUD No 1 of Clark County|BPAT
PUD No 1 of Cowlitz County|BPAT
PUD No 1 of Douglas County|DOPD
PUD No 1 of Ferry County|BPAT
PUD No 1 of Franklin County|BPAT
PUD No 1 of Grays Harbor County|BPAT
PUD No 1 of Jefferson County|BPAT
PUD No 1 of Kittitas County|BPAT
PUD No 1 of Klickitat County|BPAT
PUD No 1 of Lewis County|BPAT
PUD No 1 of Mason County|BPAT
PUD No 1 of Okanogan County|DOPD
PUD No 1 of Pend Oreille County|AVA
PUD No 1 of Skamania Co|BPAT
PUD No 1 of Snohomish County|BPAT
PUD No 1 of Wahkiakum County|BPAT
PUD No 1 of Whatcom County|BPAT
PUD No 2 of Grant County|GCPD
PUD No 2 of Pacific County|BPAT
PUD No 3 of Mason County|BPAT
PacifiCorp|PACE,PACW
Pacific Gas & Electric Co.|CISO
Page Utility Enterprises|WALC
Palmetto Electric Coop Inc|SC
Panhandle Rural El Member Assn|SWPW
Panola-Harrison Elec Coop, Inc|SWPP
Paragould Municipal Utilities (AR)|SPA
Park Electric Coop Inc|NWMT
Parke County Rural E M C|MISO
Parkland Light & Water Company|BPAT
Parowan City Corporation|PACE
Paulding-Putman Elec Coop, Inc|PJM
Payson City Corporation|PACE
Pea River Electric Coop|SOCO
Peace River Electric Coop, Inc|SEC
Pearl River Valley El Pwr Assn|MISO
Pedernales Electric Coop, Inc|ERCO
Pee Dee Electric Member Corp|CPLE
Pella Cooperative Elec Assn|MISO
Pemiscot-Dunklin Elec Coop Inc|AECI
Peninsula Light Company|BPAT
Pennyrile Rural Electric Coop|TVA
People's Cooperative Services|MISO
People's Electric Cooperative|SWPP
Perennial Public Power Dist|SWPP
Petit Jean Electric Coop Corp|MISO
Philadelphia Authority for Industrial Development|PJM
Philippi Municipal Electric|PJM
Pickwick Electric Coop|TVA
Piedmont Electric Member Corp|DUK
Pierce-Pepin Coop Services|MISO
Pike County Light & Power Co|NYIS
Pioneer Electric Coop, Inc|SOCO,SWPP
Pioneer Power and Light Co|MISO
Pioneer Rural Elec Coop, Inc|PJM
Pitt & Greene Elec Member Corp|CPLE
Pittsburg Power Company|CISO
Planters Electric Member Corp|SOCO
Plateau Electric Cooperative|TVA
Platte-Clay Electric Coop, Inc|AECI
Pleasant Hill Community Line|SWPP
Plumas-Sierra Rural Elec Coop|CISO
Pointe Coupee Elec Member Corp|MISO
Polk County Rural Pub Pwr Dist|SWPP
Polk-Burnett Electric Coop|MISO
Pontotoc Electric Power Assn|TVA
Port of Oakland|CISO
Port of Stockton|CISO
Portland General Electric Co|PGE
Potomac Electric Power Co|PJM
Poudre Valley REA, Inc|SWPW
Powder River Energy Corp|BHBA,SWPW
Powell Valley Electric Coop|TVA
Prague Public Works Authority|SWPP
Prairie Energy Coop|SWPP
Prairie Land Electric Coop Inc|SWPP
Precinct of Woodsville|ISNE
Prentiss County Elec Pwr Assn|TVA
Presque Isle Elec & Gas Coop|MISO
Preston Public Utilities Comm|MISO
Price Electric Coop Inc|MISO
Price Municipal Corporation|PACE
Prince George Electric Coop|PJM
Princeton Public Utils Comm|MISO
Proctor Public Utilities Comm|MISO
Prospect Corporation|PJM
Provo City Corp|PACE
Public Serv Comm of Yazoo City|MISO
Public Service Co of Colorado|PSCO
Public Service Co of NH|ISNE
Public Service Co of NM|PNM
Public Service Co of Oklahoma|SWPP
Public Service Elec & Gas Co|PJM
Puget Sound Energy Inc|PSEI
REA Energy Coop Inc|PJM
Raccoon Valley Electric Cooperative|MISO
Raft Rural Elec Coop Inc|BPAT
Ralls County Electric Coop|AECI
Rancho Cucamonga Municipal Utility|CISO
Randolph Electric Member Corp|CPLE
Rappahannock Electric Coop|PJM
Raton Public Service Company|PSCO
Ravalli County Elec Coop, Inc|NWMT
Rayle Electric Membership Corp|SOCO
Red Lake Electric Coop, Inc|MISO
Red River Valley Coop Pwr Assn|MISO
Red River Valley Rrl Elec Assn|SWPP
Redwood Electric Coop|MISO
Redwood Falls Public Util Comm|MISO
Reedsburg Utility Comm|MISO
Renville-Sibley Coop Pwr Assn|MISO
Rice Lake Utilities|MISO
Rich Mountain Elec Coop, Inc|MISO
Richland Electric Coop|MISO
Rio Grande Electric Coop, Inc|EPE,ERCO
Rita Blanca Electric Coop, Inc|SWPP
Riverland Energy Cooperative|MISO
Riverside Electric Cooperative|IPCO
Roanoke Electric Member Corp|PJM
Rochelle Municipal Utilities|PJM
Rochester Gas & Electric Corp|NYIS
Rochester Public Utilities|MISO
Rock Energy Cooperative|MISO
Rock Rapids Municipal Utility|SWPP
Rockland Electric Co|NYIS,PJM
Rolling Hills Electric Coop|SWPP
Roosevelt County Elec Coop Inc|SWPP
Roosevelt Public Power Dist|SWPW
Roseau Electric Coop, Inc|MISO
Rosebud Electric Coop Inc|SWPP
Roughrider Electric Cooperativ|SWPP
Runestone Electric Assn|MISO
Rural Electric Conven Coop|MISO
Rural Electric Coop, Inc|SWPP
RushShelby Energy|MISO
Rusk County Electric Coop, Inc|SWPP
Rutherford Elec Member Corp|DUK
SE-MA-NO Electric Coop|AECI
SEMO Electric Cooperative|AECI
Sac-Osage Electric Coop Inc|AECI
Sacramento Municipal Util Dist|BANC
Salem City Corporation|PACE
Salem Electric|BPAT
Salmon River Electric Coop Inc|IPCO
Salt River Electric Coop Corp|PJM
Salt River Project|SRP
Sam Houston Electric Coop Inc|MISO
San Bernard Electric Coop, Inc|ERCO
San Diego Gas & Electric Co|CISO
San Isabel Electric Assn, Inc|SWPW
San Luis Valley R E C, Inc|SWPW
San Miguel Power Assn, Inc|SWPW
San Patricio Electric Coop Inc|ERCO
Sand Mountain Electric Coop|TVA
Sangre De Cristo Elec Assn Inc|SWPW
Santee Electric Coop, Inc|SC
Satilla Rural Elec Member Corporation|SOCO
Sawnee Electric Membership Corporation|SOCO
Scenic Rivers Energy Coop|MISO
Seaside Heights Municipal Utility (NJ)|PJM
Sedgwick County El Coop Assn Inc|SWPP
Sequachee Valley Electric Coop|TVA
Sevier County Electric System|TVA
Seville Board of Public Affairs|PJM
Shakopee Public Utilities Comm|MISO
Shawano Municipal Utilities|MISO
Sheffield Utilities|TVA
Shelby Electric Coop, Inc|MISO
Shelby Energy Coop, Inc|PJM
Shelter Cove Resort Improvement Dist No. 1|CISO
Shenandoah Valley Elec Coop|PJM
Sheridan Electric Coop, Inc|SWPP
Sierra Electric Coop, Inc|PNM
Sierra Pacific Power Co|NEVP
Singing River Elec Cooperative|MISO,SOCO
Sioux Valley SW Elec Coop|SWPP
Slash Pine Elec Member Corp|SOCO
Sleepy Eye Public Utility Comm|MISO
Slinger Utilities|MISO
Slope Electric Coop Inc|SWPP
Snapping Shoals El Member Corp|SOCO
Socorro Electric Coop, Inc|PNM
Somerset Rural Elec Coop, Inc|PJM
South Alabama Elec Coop, Inc|SOCO
South Carolina Public Service Authority|SC
South Central Ark El Coop, Inc|MISO
South Central Electric Assn|MISO
South Central Indiana REMC|MISO
South Central Power Company|PJM
South Central Public Pwr Dist|SWPP
South Kentucky Rural E C C|PJM
South Louisiana Elec Coop Assn|MISO
South Plains Electric Coop Inc|ERCO,SWPP
South River Elec Member Corp|CPLE
South Side Electric, Inc|BPAT
South Vienna Corporation|PJM
Southeast Colorado Power Assn|SWPW
Southeast Electric Coop, Inc|SWPP,SWPW
Southeastern Electric Coop Inc|SWPP
Southeastern IL Elec Coop, Inc|MISO
Southeastern Indiana R E M C|MISO
Southern California Edison Co|CISO
Southern Illinois Elec Coop|MISO
Southern Indiana Gas & Elec Co|MISO
Southern Indiana R E C, Inc|MISO
Southern Iowa Elec Coop, Inc|AECI
Southern Maryland Elec Coop Inc|PJM
Southern Pine Elec Coop, Inc|SOCO
Southern Pine Electric Cooperative|MISO
Southern Pioneer Electric Company|SWPP
Southern Public Power District|SWPP
Southern Rivers Energy|SOCO
Southside Electric Coop, Inc|PJM
Southwest Arkansas E C C|MISO
Southwest Electric Coop, Inc|AECI
Southwest Iowa Rural Elec Coop|MISO
Southwest Louisiana E M C|MISO
Southwest Mississippi E P A|MISO
Southwest Public Power Dist|SWPP
Southwest Rural Elec Assn Inc|SWPP
Southwest Tennessee E M C|TVA
Southwest Texas Elec Coop, Inc|ERCO
Southwestern Electric Coop Inc|MISO,PNM
Southwestern Electric Power Co|SWPP
Southwestern Public Service Co|SWPP
Spanish Fork City Corporation|PACE
Spoon River Electric Coop, Inc|MISO
Spring City Corporation|PACE
Spring Valley Pub Utils Comm|MISO
Springer Electric Coop, Inc|PNM
Springfield Public Utils Comm|MISO
St Croix Electric Coop|MISO
Stanton County Public Pwr Dist|SWPP
Stearns Cooperative Elec Assn|MISO
Steele-Waseca Cooperative Electric|MISO
Steuben County Rural E M C|MISO
Steuben Rural Elec Coop, Inc|NYIS
Stillwater Utilities Authority|SWPP
Strawberry Electric Serv Dist|PACE
Sullivan County R E C, Inc|PJM
Sulphur Springs Valley E C Inc|WALC
Sumner-Cowley Elec Coop, Inc|SWPP
Sumter Electric Coop, Inc|SEC
Sumter Electric Member Corp|SOCO
Sun Prairie Utilities|MISO
Sun River Electric Coop, Inc|SWPW
Superior Water and Light Co|MISO
Surprise Valley Electrification|PACW
Surry-Yadkin Elec Member Corp|DUK
Sussex Rural Electric Coop Inc|PJM
Suwannee Valley Elec Coop Inc|SEC
Swisher Electric Coop, Inc|SWPP
Sylacauga Utilities Board|SOCO
T I P Rural Electric Coop|MISO
Tahlequah Public Works Authority|SWPP
Tallahatchie Valley E P A|TVA
Tallapoosa River Elec Coop Inc|SOCO
Talquin Electric Coop, Inc|SEC
Tampa Electric Co|TEC
Tanner Electric Coop|BPAT
Taylor County Rural E C C|PJM
Taylor Electric Coop|MISO
Taylor Electric Coop Inc|ERCO
Tecumseh Utility Authority|SWPP
Tennessee Valley Authority|TVA
Tennessee Valley Electric Coop|TVA
Terrebonne Parish Consol Gov't|MISO
Texas A&M, Utilities & Energy Services|ERCO
Texas-New Mexico Power Co|ERCO
The Narragansett Electric Co|ISNE
The Potomac Edison Company|PJM
The Toledo Edison Co|PJM
The Town of Lyndon Elec Dept|ISNE
Three Notch Elec Member Corp|SEPA
Three Rivers Electric Coop|AECI
Thumb Electric Coop of Mich|MISO
Thurmont Municipal Light Co|PJM
Ticaboo Electric Improvement District|WALC
Tideland Electric Member Corp|PJM
Tillamook Peoples Utility Dist|BPAT
Tipmont Rural Elec Member Corp|MISO
Tippah Electric Power Assn|TVA
Tipton Municipal Electric Util|MISO
Tishomingo County E P A|TVA
Todd-Wadena Electric Coop|MISO
Tohono O'Odham Utility Authority|AZPS
Tombigbee Electric Coop, Inc|SOCO
Tombigbee Electric Power Assn|TVA
Tongue River Electric Coop Inc|NWMT
Town of Advance|MISO
Town of Apex|CPLE
Town of Argos|MISO
Town of Ashburnham|ISNE
Town of Ashland|ISNE
Town of Avilla|PJM
Town of Ayden|CPLE
Town of Bainbridge|MISO
Town of Bargersville|MISO
Town of Basin|PACE
Town of Bedford|PJM
Town of Belhaven|CPLE
Town of Belmont|ISNE
Town of Benson|CPLE
Town of Berlin|PJM
Town of Black Creek|CPLE
Town of Blackstone|PJM
Town of Bostic|DUK
Town of Boyce|MISO
Town of Boylston|ISNE
Town of Braintree|ISNE
Town of Braman|SWPP
Town of Brinson|SOCO
Town of Brooklyn|MISO
Town of Brookston|MISO
Town of Centerville|MISO
Town of Chalmers|MISO
Town of Chester|ISNE
Town of Clayton|CPLE,PJM
Town of Coatesville|MISO
Town of Concord|ISNE
Town of Cornelius|DUK
Town of Crane|MISO
Town of Culpeper|PJM
Town of Dallas|DUK
Town of Danvers|ISNE
Town of Drexel|DUK
Town of Dunreith|MISO
Town of Eatonville|BPAT
Town of Edenton|CPLE
Town of Elkton|PJM
Town of Enfield|PJM
Town of Erwin|TVA
Town of Estes Park|SWPW
Town of Etna Green|MISO
Town of Farmville|CPLE
Town of Ferdinand|MISO
Town of Fleming|SWPW
Town of Forest City|DUK
Town of Fort Laramie|SWPW
Town of Fort Supply|SWPP
Town of Fountain|CPLE
Town of Frankton|PJM
Town of Fredonia|WALC
Town of Fremont|CPLE
Town of Front Royal|PJM
Town of Georgetown|ISNE
Town of Granada|SWPW
Town of Granite Falls|DUK
Town of Groton|ISNE
Town of Groveland|ISNE
Town of Guernsey|SWPW
Town of Gueydan|MISO
Town of Hamilton|PJM
Town of Hardwick|ISNE
Town of Haxtun|SWPW
Town of High Point|DUK
Town of Hobgood|CPLE
Town of Holden|ISNE,PACE
Town of Holly|SWPW
Town of Hookerton|CPLE
Town of Hudson|ISNE
Town of Huntersville|DUK
Town of Ipswich|ISNE
Town of Jamestown|MISO
Town of Kingsford Heights|MISO
Town of Knightstown|PJM
Town of La Grange|CPLE
Town of Ladoga|MISO
Town of Landis|DUK
Town of Langford|SWPP
Town of Laverne|SWPP
Town of Lingle|SWPW
Town of Littleton|ISNE
Town of Louisburg|CPLE
Town of Lucama|CPLE
Town of Lusk|SWPW
Town of Lyons|PSCO
Town of MacClesfield|CPLE
Town of Madison|ISNE
Town of Maiden|DUK
Town of Manilla|MISO
Town of Mannford|SWPP
Town of Mansfield|ISNE
Town of Marblehead|ISNE
Town of Massena|NYIS
Town of McCormick|SCEG
Town of Merrimac|ISNE
Town of Middleborough|ISNE
Town of Middleton|ISNE
Town of Middletown|MISO,PJM
Town of Montezuma|MISO
Town of Murphy|TVA
Town of New Carlisle|PJM
Town of North Attleborough|ISNE
Town of Oak City|PACE,PJM
Town of Oak Creek|SWPW
Town of Paoli|MISO
Town of Paragonah|PACE
Town of Paxton|ISNE
Town of Pendleton|MISO
Town of Pickstown|SWPP
Town of Pikeville|CPLE
Town of Pinetops|CPLE
Town of Pineville|DUK
Town of Pittsboro|MISO
Town of Princeton|ISNE
Town of Prosperity|DUK
Town of Reading|ISNE
Town of Red Springs|CPLE
Town of Richlands|PJM
Town of Rockville|MISO
Town of Rowley|ISNE
Town of Ruston|TPWR
Town of Ryan|SWPP
Town of Scotland Neck|CPLE
Town of Selma|CPLE
Town of Sharpsburg|CPLE
Town of Shrewsbury|ISNE
Town of Smithfield|CPLE
Town of Smyrna|PJM
Town of South Coffeyville|SWPP
Town of South Hadley|ISNE
Town of South Whitley|PJM
Town of Spiceland|PJM
Town of Spiro|SWPP
Town of Springer|PNM
Town of Stantonsburg|CPLE
Town of Steilacoom|BPAT
Town of Sterling|ISNE
Town of Stowe|ISNE
Town of Straughn|MISO
Town of Tarboro|CPLE
Town of Templeton|ISNE
Town of Thatcher|WALC
Town of Veedersburg|MISO
Town of Vidalia|MISO
Town of Vinton|MISO
Town of Wake Forest|CPLE
Town of Wakefield|ISNE,PJM
Town of Walkerton|MISO
Town of Wallingford|ISNE
Town of Walstonburg|CPLE
Town of Warren|PJM
Town of Waynesville|DUK
Town of Wellesley|ISNE
Town of Welsh|MISO
Town of West Boylston|ISNE
Town of Westfield|SWPP
Town of Wheatland|SWPW
Town of Wickenburg|AZPS
Town of Williamsport|PJM
Town of Winamac|MISO
Town of Windsor|PJM
Town of Winnsboro|SCEG
Town of Wolfeboro|ISNE
Traverse Electric Coop, Inc|SWPP
Trenton Municipal Utilities|SWPP
Tri-County Elec Member Corp (GA)|SOCO
Tri-County Elec Member Corp (NC)|CPLE
Tri-County Elec Member Corp (TN)|TVA
Tri-County Electric Coop (MI)|MISO
Tri-County Electric Coop Assn (MO)|AECI
Tri-County Electric Coop, Inc (FL)|SEC
Tri-County Electric Coop, Inc (IL)|MISO
Tri-County Electric Coop, Inc (OK)|SWPP
Tri-County Electric Coop, Inc (SC)|SC
Tri-County Electric Coop, Inc (TX)|ERCO
Tri-County Rural Elec Coop Inc (PA)|PJM
Tri-State Electric Member Corp|TVA
Trico Electric Cooperative Inc|WALC
Tricounty Rural Elec Coop, Inc|PJM
Trinity Public Utilities Dist|BANC
Trinity Valley Elec Coop Inc|ERCO
Truckee Donner P U D|NEVP
Truman Public Utilities Comm|MISO
Tucson Electric Power Co|TEPC
Tullahoma Board-Public Utils|TVA
Tuolumne County Pub Power Agny|CISO
Turlock Irrigation District|TIDC
Twin County Electric Pwr Assn|MISO
Twin Valley Electric Coop Inc|SWPP
Twin Valleys Public Power Dist|SWPP
Two Rivers Water & Light|MISO
UGI Utilities, Inc|PJM
UNS Electric, Inc|TEPC
USBIA-Mission Valley Power|NWMT
USBIA-San Carlos Project|WALC
Umatilla Electric Coop Assn|BPAT
Umpqua Indian Utility Cooperative|BPAT
Union County Electric Coop Inc|SWPP
Union Electric Co|MISO
Union Electric Membership Corp|DUK
Union Rural Electric Coop, Inc|PJM
United Electric Co-op, Inc|BPAT
United Electric Coop Service Inc|ERCO
United Electric Coop, Inc|AECI,PJM
United Illuminating Co|ISNE
United Power, Inc|SWPW
Unitil Energy Systems|ISNE
University of Illinois|PJM
Upper Cumberland E M C|TVA
Upper Michigan Energy Resources Corp.|MISO
Upper Peninsula Power Company|MISO
Upshur Rural Elec Coop Corp|SWPP
Upson Elec Member Corp|SOCO
Utilities Dist-Western IN REMC|MISO
Utility Board of the City of Key West, F|FMPP
Valley Electric Assn, Inc|CISO
Valley Rural Electric Coop Inc|PJM
Van Buren Light & Power Dist|NBSO
Vera Irrigation District #15|BPAT
Verdigris Valley Elec Coop Inc|AECI
Verendrye Electric Coop Inc|MISO
Vermont Electric Cooperative, Inc|ISNE
Vernon Electric Coop|MISO
Versant Power|ISNE,NBSO
Victoria Electric Coop, Inc|ERCO
Victory Electric Coop Assn Inc|SWPP
Vigilante Electric Coop, Inc|NWMT
Village of Akron|NYIS
Village of Andover|NYIS
Village of Angelica|NYIS
Village of Arcade|NYIS
Village of Arcadia|PJM
Village of Arnold|SWPP
Village of Bangor|MISO
Village of Baraga|MISO
Village of Bartley|SWPP
Village of Beach City|PJM
Village of Belmont|MISO
Village of Benton|MISO
Village of Bergen|NYIS
Village of Bethany|MISO
Village of Bethel|PJM
Village of Black Earth|MISO
Village of Blanchester|PJM
Village of Bloomdale|PJM
Village of Boonville|NYIS
Village of Bradner|PJM
Village of Bradshaw|SWPP
Village of Brainard|SWPP
Village of Brewster|PJM
Village of Brocton|NYIS
Village of Cadott|MISO
Village of Callaway|SWPP
Village of Campbell|SWPP
Village of Carey|PJM
Village of Cashton|MISO
Village of Castile|NYIS
Village of Chatham|MISO
Village of Chelsea|MISO
Village of Chester|SWPP
Village of Churchville|NYIS
Village of Clinton|MISO
Village of Cygnet|PJM
Village of Daggett|MISO
Village of Davenport|SWPP
Village of Decatur|SWPP
Village of Deshler|PJM
Village of Dorchester|SWPP
Village of Edgerton|PJM
Village of Eldorado|PJM
Village of Elk Creek|SWPP
Village of Elmore|PJM
Village of Endicott|NYIS,SWPP
Village of Enosburg Falls|ISNE
Village of Fairmont|SWPP
Village of Fairport|NYIS
Village of Frankfort|NYIS
Village of Freeburg|MISO
Village of Freeport|NYIS
Village of Genoa|PJM
Village of Georgetown|PJM
Village of Glouster|PJM
Village of Grafton|PJM
Village of Green Island|NYIS
Village of Greene|NYIS
Village of Greenport|NYIS
Village of Greenup|MISO
Village of Greenwich|PJM
Village of Greenwood|SWPP
Village of Gresham|MISO
Village of Groton|NYIS
Village of Hamersville|PJM
Village of Hamilton|NYIS
Village of Hampton|SWPP
Village of Haskins|PJM
Village of Hazel Green|MISO
Village of Hemingford|SWPP
Village of Hildreth|SWPP
Village of Holley|NYIS
Village of Hyde Park|ISNE
Village of Ilion|NYIS
Village of Jackson Center|PJM
Village of Jacksonville|ISNE
Village of Johnson|ISNE
Village of L'Anse|MISO
Village of Ladd|MISO
Village of Lakeview|PJM
Village of Little Valley|NYIS
Village of Lodi|PJM
Village of Lucas|PJM
Village of Ludlow|ISNE
Village of Lyman|SWPW
Village of Marathon|NYIS
Village of Marshallville|PJM
Village of Mayville|NYIS
Village of Mazomanie|MISO
Village of Merrillan|MISO
Village of Milan|PJM
Village of Minster|PJM
Village of Monroeville|PJM
Village of Montpelier|PJM
Village of Morrill|SWPP
Village of Morrisville|ISNE
Village of Mt. Horeb|MISO
Village of Mullen|SWPP
Village of Muscoda|MISO
Village of New Bremen|PJM
Village of New Glarus|MISO
Village of New Knoxville|PJM
Village of Northfield|ISNE
Village of Oak Harbor|PJM
Village of Obetz|PJM
Village of Ohio City|PJM
Village of Orleans|ISNE
Village of Oxford|SWPP
Village of Pardeeville|MISO
Village of Paw Paw|PJM
Village of Pemberville|PJM
Village of Penn Yan|NYIS
Village of Philadelphia|NYIS
Village of Pioneer|PJM
Village of Plymouth|PJM
Village of Polk|SWPP
Village of Prague|SWPP
Village of Prairie Du Sac|MISO
Village of Rantoul|MISO
Village of Republic|PJM
Village of Reynolds|SWPP
Village of Richmondville|NYIS
Village of Ripley|PJM
Village of Riverton|MISO
Village of Rockville Centre|NYIS
Village of Rouses Point|NYIS
Village of Sauk City|MISO
Village of Sebewaing|MISO
Village of Sherburne|NYIS
Village of Shickley|SWPP
Village of Shiloh|PJM
Village of Silver Springs|NYIS
Village of Skaneateles|NYIS
Village of Solvay|NYIS
Village of Spalding|SWPP
Village of Spencerport|NYIS
Village of Springville|NYIS
Village of Stratford|MISO
Village of Swanton|ISNE
Village of Sycamore|PJM
Village of Talmage|SWPP
Village of Theresa|NYIS
Village of Tontogany|PJM
Village of Trempealeau|MISO
Village of Tupper Lake|NYIS
Village of Union City|MISO
Village of Versailles|PJM
Village of Viola|MISO
Village of Walthill|SWPP
Village of Watkins Glen|NYIS
Village of Waunakee|MISO
Village of Wauneta|SWPP
Village of Waynesfield|PJM
Village of Wellington|PJM
Village of Wellsville|NYIS
Village of Westfield|NYIS
Village of Wharton|PJM
Village of Wilcox|SWPP
Village of Winnetka|PJM
Village of Winside|SWPP
Village of Woodville|PJM
Village of Yellow Springs|PJM
Virginia Electric & Power Co|PJM
Virginia Tech Electric Service|PJM
Volunteer Electric Coop|TVA
Wagoner Public Works Authority|SWPP
Wake Electric Membership Corp|CPLE
Walters Public Works Authority|SWPP
Walton Electric Member Corp|SOCO
Warren County Rural E M C|MISO
Warren Electric Coop Inc|PJM
Warren Rural Elec Coop Corp|TVA
Wasco Electric Coop, Inc|BPAT
Washington Elec Member Corp|SOCO
Washington Electric Coop|ISNE,PJM
Washington Island El Coop, Inc|MISO
Washington-St Tammany E C, Inc|MISO
Waterloo Light & Water Comm|MISO
Watertown Municipal Utilities|SWPP
Waupun Utilities|MISO
Waverly Municipal Elec Utility|MISO
Wayne-White Counties Elec Coop|MISO
Weakley County Mun Elec Sys|TVA
Weatherford Mun Utility System|ERCO
Webster Electric Coop|AECI
Wells Rural Electric Co|NEVP
Wellsborough Electric Co|PJM
Wellton-Mohawk Irr & Drain Dist|WALC
West Central Electric Coop Inc|AECI,SWPP
West Florida El Coop Assn, Inc|SOCO
West Kentucky Rural E C C|TVA
West Oregon Electric Coop Inc|BPAT
West Point Utility System|MISO
West River Electric Assn Inc|SWPP
Western Area Power Administration|SWPP,SWPW,WALC
Western Coop Electric Assn Inc|SWPP
Western Illinois Elec Coop|MISO
Western Indiana Energy REMC|MISO
Western Iowa Power Coop|SWPP
Westfield Electric Company|MISO
Wharton County Elec Coop, Inc|ERCO
Wheat Belt Public Power Dist|SWPW
Wheatland Electric Coop, Inc|SWPP
Wheatland Rural Elec Assn, Inc|SWPW
Wheeling Power Co|PJM
Whetstone Valley Elec Coop Inc|SWPP
White River Electric Assn, Inc|SWPW
White River Valley El Coop Inc|AECI
Whitehall Electric Utility|MISO
Whitewater Valley Rural EMC|MISO
Wild Rice Electric Coop, Inc|MISO
Williamstown Utility Comm|PJM
Willmar Municipal Utilities (MN)|MISO
Willwood Light & Power Company|PACE
Winner Municipal Utility|SWPP
Wiregrass Electric Coop, Inc|SOCO
Wisconsin Dells Electric Util|MISO
Wisconsin Electric Power Co|MISO
Wisconsin Power & Light Co|MISO
Wisconsin Public Service Corp|MISO
Wisconsin Rapids W W & L Comm|MISO
Wise Electric Coop Inc|ERCO
Withlacoochee River Elec Coop|SEC
Wonewoc Electric & Water Util|MISO
Wood County Electric Coop, Inc|SWPP
Woodbury County Rural E C A|SWPP
Woodruff Electric Coop Corp|MISO
Wright-Hennepin Coop Elec Assn|MISO
Wyandotte Municipal Serv Comm|MISO
Wyrulec Company|SWPW
Y-W Electric Assn Inc|SWPW
Yakama Power|BPAT
Yampa Valley Electric Assn Inc|PSCO
Yazoo Valley Elec Power Assn|MISO
Yellowstone Valley Elec Co-op|SWPW
York Electric Coop Inc|DUK
`;

/**
 * `state|county|AUTHORITY:utility,utility;AUTHORITY:…`. A utility is the position of its name above,
 * from 0. A county with one authority has no utilities listed.
 */
const COUNTIES = `
AL|Autauga|SOCO
AL|Baldwin|SOCO
AL|Barbour|SOCO
AL|Bibb|SOCO
AL|Blount|SOCO
AL|Bullock|SOCO
AL|Butler|SOCO
AL|Calhoun|SOCO:19,989,1352;TVA:228
AL|Chambers|SOCO
AL|Cherokee|SOCO:19;TVA:228
AL|Chilton|SOCO
AL|Choctaw|SOCO
AL|Clarke|SOCO
AL|Clay|SOCO
AL|Cleburne|SOCO
AL|Coffee|SOCO
AL|Colbert|TVA
AL|Conecuh|SOCO
AL|Coosa|SOCO
AL|Covington|SOCO
AL|Crenshaw|SOCO
AL|Cullman|SOCO:19;TVA:39,1369,1370
AL|Dale|SOCO
AL|Dallas|SOCO
AL|DeKalb|TVA
AL|Elmore|SOCO
AL|Escambia|SOCO
AL|Etowah|SOCO:19,1352;TVA:228,1734
AL|Fayette|SOCO
AL|Franklin|SOCO:19;TVA:1059,1501
AL|Geneva|SOCO
AL|Greene|SOCO
AL|Hale|SOCO
AL|Henry|SOCO
AL|Houston|SOCO
AL|Jackson|TVA
AL|Jefferson|SOCO:19;TVA:331,1173
AL|Lamar|SOCO
AL|Lauderdale|TVA
AL|Lawrence|SOCO:19;TVA:461,1369,1630
AL|Lee|SOCO
AL|Limestone|TVA
AL|Lowndes|SOCO
AL|Macon|SOCO
AL|Madison|TVA
AL|Marengo|SOCO
AL|Marion|SOCO
AL|Marshall|SOCO:19;TVA:24,39,228,1547,1734,1846,2080
AL|Mobile|SOCO
AL|Monroe|SOCO
AL|Montgomery|SOCO
AL|Morgan|TVA
AL|Perry|SOCO
AL|Pickens|SOCO
AL|Pike|SOCO
AL|Randolph|SOCO
AL|Russell|SOCO
AL|Shelby|SOCO
AL|St Clair|SOCO
AL|Sumter|SOCO
AL|Talladega|SOCO
AL|Tallapoosa|SOCO
AL|Tuscaloosa|SOCO
AL|Walker|SOCO
AL|Washington|SOCO
AL|Wilcox|SOCO
AL|Winston|SOCO:19;TVA:1369
AR|Arkansas|MISO
AR|Ashley|MISO
AR|Baxter|MISO
AR|Benton|SWPP
AR|Boone|MISO:1449;SWPP:192
AR|Bradley|MISO
AR|Calhoun|MISO
AR|Carroll|MISO:1449;SWPP:192,2150
AR|Chicot|MISO
AR|Clark|MISO
AR|Clay|MISO:1300,1449;SPA:993
AR|Cleburne|MISO
AR|Cleveland|MISO
AR|Columbia|MISO
AR|Conway|MISO
AR|Craighead|MISO
AR|Crawford|SWPP
AR|Crittenden|AECI:1248;MISO:1363,1449
AR|Cross|MISO
AR|Dallas|MISO
AR|Desha|MISO
AR|Drew|MISO
AR|Faulkner|MISO
AR|Franklin|SWPP
AR|Fulton|MISO
AR|Garland|MISO
AR|Grant|MISO
AR|Greene|MISO:1300,1363,1449;SPA:1953
AR|Hempstead|MISO:692,1449,2112,2140;SWPP:2150
AR|Hot Spring|MISO
AR|Howard|MISO:2039,2112,2140;SWPP:2150
AR|Independence|MISO
AR|Izard|MISO
AR|Jackson|MISO
AR|Jefferson|MISO
AR|Johnson|MISO:1449;SWPP:42,1297,1899
AR|Lafayette|MISO:1449,2140;SWPP:2150
AR|Lawrence|MISO
AR|Lee|MISO
AR|Lincoln|MISO
AR|Little River|MISO:2140;SWPP:2150
AR|Logan|MISO:1449;SWPP:42,973,1899,2150
AR|Lonoke|MISO
AR|Madison|SWPP
AR|Marion|MISO
AR|Miller|MISO:1449,2140;SWPP:2150
AR|Mississippi|MISO
AR|Monroe|MISO
AR|Montgomery|MISO
AR|Nevada|MISO
AR|Newton|MISO:1449,1972;SWPP:42,192
AR|Ouachita|MISO
AR|Perry|MISO
AR|Phillips|MISO
AR|Pike|MISO:1449,2112;SWPP:2150
AR|Poinsett|MISO
AR|Polk|MISO:2039,2140;SWPP:2150
AR|Pope|MISO:1449,1972;SWPP:42,192
AR|Prairie|MISO
AR|Pulaski|MISO
AR|Randolph|MISO
AR|Saline|MISO
AR|Scott|MISO:1449;SWPP:42,1899,2150
AR|Searcy|MISO
AR|Sebastian|SWPP
AR|Sevier|MISO:2039,2140;SWPP:2150
AR|Sharp|MISO
AR|St Francis|MISO
AR|Stone|MISO
AR|Union|MISO
AR|Van Buren|MISO
AR|Washington|SWPP
AR|White|MISO
AR|Woodruff|MISO
AR|Yell|MISO:1449,1478;SWPP:42
AZ|Apache|AZPS:40;PACE:1808;TEPC:1811;WALC:2640
AZ|Cochise|AZPS:40;PNM:1331;TEPC:2402;WALC:2167,2640
AZ|Coconino|AZPS:40,1262;PACE:1808;WALC:1509,1782,1949,2269,2640
AZ|Gila|AZPS:40;SRP:2072;TEPC:1811;WALC:2413,2640
AZ|Graham|AZPS:40;WALC:1063,1418,1524,2167,2360,2413
AZ|Greenlee|AZPS:40;TEPC:1811;WALC:1418,1795
AZ|La Paz|AZPS:1745;WALC:1324,2640
AZ|Maricopa|AZPS:40,165,1441,1559,1732,2212,2376;SRP:1890,2072;WALC:849,1514,2413,2640
AZ|Mohave|AZPS:40;PACE:1404;TEPC:2411;WALC:14,1509,1782,2640
AZ|Navajo|AZPS:40;PACE:1808;TEPC:1811;WALC:2640
AZ|Pima|AZPS:17,40,2212;TEPC:2402;WALC:2167,2396,2413,2640
AZ|Pinal|AZPS:18,40,1439,2212;SRP:2072;WALC:1438,1440,1514,1582,2396,2413,2640
AZ|Santa Cruz|AZPS:40;TEPC:2411;WALC:2167,2396
AZ|Yavapai|AZPS:40;WALC:1782,2640
AZ|Yuma|AZPS:40;WALC:2633,2640
CA|Alameda|CISO:20,1948,1993;WALC:2640
CA|Alpine|CISO:1658,1948;NEVP:1691
CA|Amador|CISO
CA|Butte|CISO:334,636,1948;WALC:2640
CA|Calaveras|CISO:1948;WALC:2640
CA|Colusa|CISO:1948;WALC:2640
CA|Contra Costa|CISO:1948;WALC:2640
CA|Del Norte|PACW
CA|El Dorado|CISO:1948;NEVP:1691
CA|Fresno|CISO:1654,1948,2128;WALC:2640
CA|Glenn|CISO:1948;WALC:2640
CA|Humboldt|CISO
CA|Imperial|CISO:2128;IID:1602;WALC:2640
CA|Inyo|CISO:2128,2434;LDWP:1708
CA|Kern|CISO
CA|Kings|CISO
CA|Lake|CISO
CA|Lassen|CISO:1682,1948,1988;PACW:2174;WALC:2640
CA|Los Angeles|CISO:300,976,1211,2128;LDWP:376,611,1708
CA|Madera|CISO:1948,2128;WALC:2640
CA|Marin|CISO
CA|Mariposa|CISO
CA|Mendocino|CISO
CA|Merced|CISO:1753,1948;TIDC:2405;WALC:2640
CA|Modoc|CISO:1948;PACW:1947,2174;WALC:2640
CA|Mono|CISO:2128,2434;NEVP:1691
CA|Monterey|CISO
CA|Napa|CISO
CA|Nevada|CISO:1948;NEVP:1691,2400;WALC:2640
CA|Orange|CISO
CA|Placer|BANC:1053,2067;CISO:1948;NEVP:1691,2400;WALC:2640
CA|Plumas|CISO:1948,1988;NEVP:1691
CA|Riverside|CISO:304,458,873,1039,2128;IID:1602;WALC:36,2640
CA|Sacramento|BANC:2067;CISO:1948;WALC:2640
CA|San Benito|CISO
CA|San Bernardino|CISO:72,446,1212,1375,1948,2025,2128;WALC:14,897,1324,2640
CA|San Diego|CISO:533,1948,2075,2128;IID:1602
CA|San Francisco|CISO
CA|San Joaquin|BANC:1781;CISO:795,1683,1948,1994;WALC:2640
CA|San Luis Obispo|CISO
CA|San Mateo|CISO:242,1948;WALC:2640
CA|Santa Barbara|CISO
CA|Santa Clara|CISO:971,1076,1948;WALC:2640
CA|Santa Cruz|CISO
CA|Shasta|BANC:1028,1095;CISO:1948;PACW:1947;WALC:2640
CA|Sierra|CISO:1948,1988;NEVP:1691
CA|Siskiyou|CISO:1948;PACW:1947;WALC:2640
CA|Solano|CISO:1948,1983;WALC:2640
CA|Sonoma|CISO:660,1948;WALC:2640
CA|Stanislaus|BANC:1781;CISO:1948;TIDC:2405;WALC:2640
CA|Sutter|CISO:1948;WALC:2640
CA|Tehama|CISO:1948;WALC:2640
CA|Trinity|BANC:2398;CISO:1948;WALC:2640
CA|Tulare|CISO
CA|Tuolumne|CISO:1948,2128,2404;TIDC:2405;WALC:2640
CA|Ventura|CISO
CA|Yolo|BANC:2067;CISO:1948;WALC:2640
CA|Yuba|CISO:1948;WALC:2640
CO|Adams|PSCO:176,2015;SWPW:1797,2424,2640
CO|Alamosa|PSCO:2015;SWPW:2077
CO|Arapahoe|PSCO:176,2015;SWPW:1797,1800
CO|Archuleta|PSCO:2015;SWPW:1665
CO|Baca|PSCO:2015;SWPP:2391;SWPW:1123,2123
CO|Bent|PSCO:758,2015;SWPW:765,2123
CO|Boulder|PSCO:2015,2303;SWPW:800,1997,2259,2424,2640
CO|Broomfield|SWPW
CO|Chaffee|PSCO:176,2015;SWPW:2081,2640
CO|Cheyenne|SWPP:2648;SWPW:1636,2123
CO|Clear Creek|PSCO:176,2015;SWPW:2640
CO|Conejos|PSCO:2015;SWPW:2077
CO|Costilla|PSCO:2015;SWPW:2076,2077
CO|Crowley|PSCO:89,2015;SWPW:1800,2123
CO|Custer|PSCO:89,2015;SWPW:2076,2081,2640
CO|Delta|PSCO:1528,2015;SWPW:480,1397,2640
CO|Denver|PSCO
CO|Dolores|PSCO:2015;SWPW:1446,2078,2640
CO|Douglas|PSCO:176,2015;SWPW:1800,2640
CO|Eagle|PSCO
CO|El Paso|PSCO:89,176,575,2015;SWPW:445,1800,2123,2640
CO|Elbert|PSCO:176,2015;SWPW:1800
CO|Fremont|PSCO:89,176,2015;SWPW:2076,2081,2640
CO|Garfield|PSCO:612,1528,1585,2015;SWPW:1790,2640,2652
CO|Gilpin|PSCO:2015;SWPW:2424
CO|Grand|PSCO:2015,2678;SWPW:1799,2640
CO|Gunnison|PSCO:1585,2015;SWPW:640,1397,1546,2640
CO|Hinsdale|PSCO:2015;SWPW:1546,1665,2077
CO|Huerfano|PSCO:2015;SWPW:2076
CO|Jackson|SWPW
CO|Jefferson|PSCO:176,2015;SWPW:2424,2640
CO|Kiowa|PSCO:2015;SWPP:2648;SWPW:1636,2123
CO|Kit Carson|SWPW
CO|La Plata|PSCO:2015;SWPW:1665,2640
CO|Lake|PSCO:2015;SWPW:2081,2640
CO|Larimer|PSCO:2015;SWPW:570,801,1578,1799,1997,2259,2640
CO|Las Animas|PNM:2149;PSCO:2015;SWPW:1191,2076,2123
CO|Lincoln|SWPW
CO|Logan|PSCO:2015;SWPW:1578,1579,1797,2263,2640
CO|Mesa|PSCO:1528,1585,2015;SWPW:2078,2640
CO|Mineral|PSCO:2015;SWPW:1665,2077
CO|Moffat|PSCO:2015,2678;SWPW:1790,2640,2652
CO|Montezuma|PSCO:2015;SWPW:1446,2640
CO|Montrose|PSCO:2015;SWPW:1397,2078,2640
CO|Morgan|PSCO:572,2015;SWPW:1579,1797,2640
CO|Otero|PSCO:89,743,2015;SWPW:2076,2123
CO|Ouray|PSCO:2015;SWPW:1397,2078,2640
CO|Park|PSCO
CO|Phillips|SWPW
CO|Pitkin|PSCO
CO|Prowers|PSCO:758,2015;SWPP:2648;SWPW:2123,2273,2285
CO|Pueblo|PSCO:89,2015;SWPW:1800,2076,2123,2640
CO|Rio Blanco|PACE:1399;PSCO:2015,2678;SWPW:1790,2640,2652
CO|Rio Grande|PSCO:410,2015;SWPW:2077
CO|Routt|PSCO:2015,2678;SWPW:1799,2322,2640
CO|Saguache|PSCO:410,2015;SWPW:1546,2077,2081,2640
CO|San Juan|SWPW
CO|San Miguel|PSCO:2015;SWPW:1446,2078,2640
CO|Sedgwick|SWPW
CO|Summit|PSCO:2015;SWPW:1799,2640
CO|Teller|PSCO:89,176,2015;SWPW:445
CO|Washington|PSCO:2015;SWPW:1579,1797,1800,2640,2676
CO|Weld|PSCO:2015;SWPW:800,1578,1579,1797,1997,2424,2640
CO|Yuma|PSCO:2015;SWPW:1283,1288,1579,2640,2676
CT|Fairfield|ISNE
CT|Hartford|ISNE
CT|Litchfield|ISNE
CT|Middlesex|ISNE
CT|New Haven|ISNE
CT|New London|ISNE
CT|Tolland|ISNE
CT|Windham|ISNE
DC|District of Columbia|PJM
DE|Kent|PJM
DE|New Castle|PJM
DE|Sussex|PJM
FL|Alachua|FPC:252,917,1413;FPL:1490;GVL:1508;SEC:212,1302
FL|Baker|FPL:1490;SEC:1302;SOCO:1897
FL|Bay|FPC:1413;FPL:1490;SOCO:1545
FL|Bradford|FPL:1141,1490;SEC:1302
FL|Brevard|FPC:1413;FPL:1490;SEC:1961
FL|Broward|FPL
FL|Calhoun|JEA:1491;SOCO:343,1545,2635
FL|Charlotte|FPL
FL|Citrus|FPC:1413;SEC:2169,2668
FL|Clay|FMPP:630;FPL:1490;JEA:1614;SEC:1302
FL|Collier|FPL
FL|Columbia|FPC:1413;FPL:1490;SEC:1302,2177
FL|DeSoto|FPL:1490;SEC:1961
FL|Dixie|FPC:1413;SEC:212,2389
FL|Duval|FPL:71,1490;JEA:1614;SEC:1302
FL|Escambia|FPL:1490;SOCO:1454
FL|Flagler|FPC:1413;FPL:1490;SEC:1302
FL|Franklin|FPC
FL|Gadsden|FPC:419,1018,1565;SEC:2184
FL|Gilchrist|FPC:1413;SEC:212,1302
FL|Glades|FPL:868,1490;SEC:1516
FL|Gulf|FPC:1413;SOCO:1545
FL|Hamilton|FPC:1413;SEC:2177
FL|Hardee|FPC:1235;FPL:1490;SEC:1961
FL|Hendry|FPC:432;FPL:1490,1687;SEC:1516
FL|Hernando|FPC:1413;SEC:2169,2668
FL|Highlands|FPC:1413;FPL:1490;SEC:1516,1961
FL|Hillsborough|FPC:1413;SEC:1961;TEC:2185
FL|Holmes|FPL:1490;SOCO:237,2635
FL|Indian River|FPL:1490;SEC:1961
FL|Jackson|FPL:1490;JEA:1491;SOCO:1545,2635
FL|Jefferson|FPC:1413;SEC:2389
FL|Lafayette|FPC:1413;SEC:212,2177
FL|Lake|FPC:774,880,1413;SEC:1302,2169
FL|Lee|FPL
FL|Leon|FPC:1413;SEC:2184;TAL:1172
FL|Levy|FPC:1264,1413;SEC:212,1302,2169
FL|Liberty|JEA:1491;SEC:2184
FL|Madison|FPC:1413;SEC:2389
FL|Manatee|FPL:1490;SEC:1961
FL|Marion|FMPP:939;FPC:1413;SEC:212,1302,2169
FL|Martin|FPL
FL|Miami Dade|FPL:1490;HST:689
FL|Monroe|FMPP:2433;FPL:1489,1490,1687
FL|Nassau|FPL:1490;JEA:1491,1614;SOCO:1897
FL|Okaloosa|FPL:1490;SOCO:237
FL|Okeechobee|FPL:1490;SEC:1516
FL|Orange|FMPP:1908;FPC:213,1273,1413;FPL:1490
FL|Osceola|FMPP:1659,1908;FPC:213,1413;FPL:1490;SEC:1961
FL|Palm Beach|FMPP:753;FPL:1490
FL|Pasco|FPC:1413;SEC:2169,2668;TEC:2185
FL|Pinellas|FPC:1413;TEC:2185
FL|Polk|FMPP:755;FPC:571,1413;FPL:310;SEC:1961,2668;TEC:2185
FL|Putnam|FPL:1490;SEC:1302
FL|Santa Rosa|FPL:1490;SOCO:237,1454
FL|Sarasota|FPL:1490;SEC:1961
FL|Seminole|FPC:1413;FPL:1490
FL|St Johns|FPL:71,1490;JEA:1614
FL|St Lucie|FMPP:1497;FPL:1490
FL|Sumter|FPC:385,774,1413;SEC:2169,2668
FL|Suwannee|FPC:1413;FPL:1490;SEC:1302,2177
FL|Taylor|FPC:1413;SEC:2389
FL|Union|FPL:1490;SEC:1302
FL|Volusia|FPC:1413;FPL:1490,1825;SEC:1302
FL|Wakulla|FPC:1413;SEC:2184
FL|Walton|FPL:1490;SOCO:237,1545
FL|Washington|FPL:1490;SOCO:1545,2635
GA|Appling|SOCO
GA|Atkinson|SOCO
GA|Bacon|SOCO
GA|Baker|SEPA:2200;SOCO:1512,1779
GA|Baldwin|SOCO
GA|Banks|SOCO
GA|Barrow|SOCO
GA|Bartow|SOCO
GA|Ben Hill|SOCO
GA|Berrien|SOCO
GA|Bibb|SOCO
GA|Bleckley|SOCO
GA|Brantley|SOCO
GA|Brooks|SOCO
GA|Bryan|SOCO
GA|Bulloch|SOCO
GA|Burke|SOCO
GA|Butts|SOCO
GA|Calhoun|SOCO
GA|Camden|SOCO
GA|Candler|SOCO
GA|Carroll|SOCO
GA|Catoosa|SOCO:1512;TVA:420,1853
GA|Charlton|SOCO
GA|Chatham|SOCO
GA|Chattahoochee|SOCO
GA|Chattooga|SOCO:1512;TVA:1853
GA|Cherokee|SOCO
GA|Clarke|SOCO
GA|Clay|SEPA:2200;SOCO:1400,1512
GA|Clayton|SOCO
GA|Clinch|SOCO
GA|Cobb|SOCO
GA|Coffee|SOCO
GA|Colquitt|SOCO
GA|Columbia|SOCO
GA|Cook|SOCO
GA|Coweta|SOCO
GA|Crawford|SEPA:1498;SOCO:1485,1512,2138,2431
GA|Crisp|SOCO
GA|Dade|SOCO:1512;TVA:420
GA|Dawson|SOCO
GA|DeKalb|SOCO
GA|Decatur|SEPA:2200;SOCO:1512,1522,1779,2238
GA|Dodge|SOCO
GA|Dooly|SOCO
GA|Dougherty|SOCO
GA|Douglas|SOCO
GA|Early|SEPA:2200;SOCO:339,1400,1512,1779
GA|Echols|SOCO
GA|Effingham|SOCO
GA|Elbert|SOCO
GA|Emanuel|SOCO
GA|Evans|SOCO
GA|Fannin|SOCO:34;TVA:101,2395
GA|Fayette|SOCO
GA|Floyd|SOCO:194,1512;TVA:1853
GA|Forsyth|SOCO
GA|Franklin|SOCO
GA|Fulton|SOCO
GA|Gilmer|SOCO:34,1512;TVA:101
GA|Glascock|SOCO
GA|Glynn|SOCO
GA|Gordon|SOCO:34,391,1512;TVA:1853
GA|Grady|SOCO
GA|Greene|SOCO
GA|Gwinnett|SOCO
GA|Habersham|SOCO
GA|Hall|SOCO
GA|Hancock|SOCO
GA|Haralson|SOCO
GA|Harris|SOCO
GA|Hart|SOCO
GA|Heard|SOCO
GA|Henry|SOCO
GA|Houston|SOCO
GA|Irwin|SOCO
GA|Jackson|SOCO
GA|Jasper|SOCO
GA|Jeff Davis|SOCO
GA|Jefferson|SOCO
GA|Jenkins|SOCO
GA|Johnson|SOCO
GA|Jones|SOCO
GA|Lamar|SOCO
GA|Lanier|SOCO
GA|Laurens|SOCO
GA|Lee|SOCO
GA|Liberty|SOCO
GA|Lincoln|SOCO
GA|Long|SOCO
GA|Lowndes|SOCO
GA|Lumpkin|SOCO
GA|Macon|SOCO
GA|Madison|SOCO
GA|Marion|SOCO
GA|McDuffie|SOCO
GA|McIntosh|SOCO
GA|Meriwether|SOCO
GA|Miller|SEPA:2200;SOCO:1512,1779
GA|Mitchell|SOCO
GA|Monroe|SOCO
GA|Montgomery|SOCO
GA|Morgan|SOCO
GA|Murray|SOCO:34,214,1512;TVA:1853
GA|Muscogee|SOCO
GA|Newton|SOCO
GA|Oconee|SOCO
GA|Oglethorpe|SOCO
GA|Paulding|SOCO
GA|Peach|SEPA:1498;SOCO:1485,1512
GA|Pickens|SOCO
GA|Pierce|SOCO
GA|Pike|SOCO
GA|Polk|SOCO
GA|Pulaski|SOCO
GA|Putnam|SOCO
GA|Quitman|SOCO
GA|Rabun|DUK:1567;SOCO:1512,1551
GA|Randolph|SOCO
GA|Richmond|SOCO
GA|Rockdale|SOCO
GA|Schley|SOCO
GA|Screven|SOCO
GA|Seminole|SEPA:2200;SOCO:1512
GA|Spalding|SOCO
GA|Stephens|SOCO
GA|Stewart|SOCO
GA|Sumter|SOCO
GA|Talbot|SOCO
GA|Taliaferro|SOCO
GA|Tattnall|SOCO
GA|Taylor|SOCO
GA|Telfair|SOCO
GA|Terrell|SOCO
GA|Thomas|SOCO
GA|Tift|SOCO
GA|Toombs|SOCO
GA|Towns|TVA
GA|Treutlen|SOCO
GA|Troup|SOCO
GA|Turner|SOCO
GA|Twiggs|SOCO
GA|Union|TVA
GA|Upson|SOCO
GA|Walker|SOCO:745,1512;TVA:420,425,1853
GA|Walton|SOCO
GA|Ware|SOCO
GA|Warren|SOCO
GA|Washington|SOCO
GA|Wayne|SOCO
GA|Webster|SOCO
GA|Wheeler|SOCO
GA|White|SOCO
GA|Whitfield|SOCO:1382,1512;TVA:1853
GA|Wilcox|SOCO
GA|Wilkes|SOCO
GA|Wilkinson|SOCO
GA|Worth|SOCO
IA|Adair|MISO
IA|Adams|MISO
IA|Allamakee|MISO
IA|Appanoose|AECI:225,2132;MISO:1609
IA|Audubon|MISO:48,1469,1548,1762,2022;SWPP:732,1838,2644
IA|Benton|MISO
IA|Black Hawk|MISO
IA|Boone|MISO
IA|Bremer|MISO:29,483,1025,1164,1426,1609,1762,2626;SWPP:168
IA|Buchanan|MISO
IA|Buena Vista|MISO:264,825,1609,1762,2022;SWPP:1610
IA|Butler|MISO:202,281,1502,1541,1609,1762;SWPP:168
IA|Calhoun|MISO
IA|Carroll|MISO:356,613,1609,1762,2022;SWPP:455,820,2644
IA|Cass|MISO:48,276,1469,1548,1609,1762,2142,2626;SWPP:1838
IA|Cedar|MISO
IA|Cerro Gordo|MISO:1502,1569,1609,1762;SWPP:168,2001
IA|Cherokee|MISO:294,1609,1762;SWPP:1610,1857,2671
IA|Chickasaw|MISO:29,265,579,769,907,1569,1609,1755,1762;SWPP:168
IA|Clarke|MISO
IA|Clay|MISO:1120,1609;SWPP:1610,1857
IA|Clayton|MISO
IA|Clinton|MISO
IA|Crawford|MISO:1762,2022,2307;SWPP:481,1560,1838,1857,2644
IA|Dallas|MISO
IA|Davis|AECI:7,225,341,2132;MISO:1609
IA|Decatur|AECI:1542;MISO:759,1294,1609,2142
IA|Delaware|MISO
IA|Des Moines|AECI:7;MISO:475,1428,1609,1822
IA|Dickinson|MISO:751,1474,1609;SWPP:852,1610,1910
IA|Dubuque|MISO
IA|Emmet|MISO:1474,1609;SWPP:535,1610
IA|Fayette|MISO:29,541,1426,1609,1755;SWPP:168
IA|Floyd|MISO:1046,1502,1569,1609,1762;SWPP:168
IA|Franklin|MISO:1502,1609,1762,1765;SWPP:168,2001
IA|Fremont|AECI:45;MISO:1762,2142
IA|Greene|MISO
IA|Grundy|MISO
IA|Guthrie|MISO:972,1158,1469,1548,1609,1765,2022;SWPP:455
IA|Hamilton|MISO:200,522,1138,1151,1153,1240,1609,1762,1765;SWPP:1987,2001
IA|Hancock|MISO:110,459,567,1569,1609;SWPP:2001
IA|Hardin|MISO:1502,1541,1609,1762,1765;SWPP:2001
IA|Harrison|MISO:1762;SWPP:1279,1560,1838,2644
IA|Henry|AECI:7;MISO:475,886,1428,1609,1822
IA|Howard|MISO
IA|Humboldt|MISO:110,791,1031,1246,1762,1765;SWPP:2001
IA|Ida|MISO:1762,2022;SWPP:1610,1857,2644,2671
IA|Iowa|MISO
IA|Jackson|MISO
IA|Jasper|MISO
IA|Jefferson|AECI:7;MISO:1609,2180
IA|Johnson|MISO
IA|Jones|MISO
IA|Keokuk|AECI:7;MISO:1609,2180
IA|Kossuth|MISO:59,383,1246,1260,1474,1569,1609,1762,1765;SWPP:259,1610,2001
IA|Lee|AECI:7;MISO:1609,2638
IA|Linn|MISO
IA|Louisa|AECI:7;MISO:1428,1609,2626
IA|Lucas|AECI:225;MISO:1294,1609
IA|Lyon|MISO:763,1609,1762,1840;SWPP:1721,1857,1910,2050
IA|Madison|MISO
IA|Mahaska|MISO
IA|Marion|AECI:225;MISO:982,1609,1762,1965
IA|Marshall|MISO
IA|Mills|MISO
IA|Mitchell|MISO
IA|Monona|MISO:823,947,1762;SWPP:1560,2644,2671
IA|Monroe|AECI:225;MISO:1609,1762
IA|Montgomery|MISO
IA|Muscatine|MISO
IA|O'Brien|MISO:978,1012,1609,1762;SWPP:655,1073,1610,1857,1910
IA|Osceola|MISO:1104,1474,1609,1840;SWPP:1610,1721,1857,1910
IA|Page|AECI:45,2422;MISO:1762,2142
IA|Palo Alto|MISO:619,1246,1609,1762;SWPP:1610
IA|Plymouth|MISO:251,680,1029,1762;SWPP:1610,1857,2374,2671
IA|Pocahontas|MISO:178,565,1001,1609,1762,1765;SWPP:767,1610
IA|Polk|MISO
IA|Pottawattamie|MISO:48,902,1762,2626;SWPP:1098,1560,1838
IA|Poweshiek|MISO
IA|Ringgold|AECI:1542,2422;MISO:1294,1609,2142
IA|Sac|MISO:178,292,752,1223,1762,2022;SWPP:1610,1857,2644
IA|Scott|MISO
IA|Shelby|MISO:48,1556,1762;SWPP:1098,1560,1838,2644
IA|Sioux|MISO:267,659,951,1108,1609,1762;SWPP:1721,1857
IA|Story|MISO
IA|Tama|MISO
IA|Taylor|AECI:2422;MISO:778,1609,1762,2142
IA|Union|MISO
IA|Van Buren|AECI:7,2132;MISO:1609;SWPP:1651
IA|Wapello|AECI:7,225,2132;MISO:1609,2180
IA|Warren|MISO
IA|Washington|AECI:7;MISO:1428,1467,1609,1762,2180,2626
IA|Wayne|AECI:225,1542;MISO:1294,1609
IA|Webster|MISO:178,394,477,775,1153,1521,1609,1762,1765;SWPP:2001
IA|Winnebago|MISO:567,750,1569,1609;SWPP:2001
IA|Winneshiek|MISO
IA|Woodbury|MISO:1090,1762;SWPP:279,1857,2644,2671
IA|Worth|MISO:1504,1523,1569,1609;SWPP:2001
IA|Wright|MISO:110,200,1281,1502,1609,1762,1765;SWPP:2001
ID|Ada|IPCO
ID|Adams|IPCO
ID|Bannock|IPCO:1600;PACE:1947
ID|Bear Lake|PACE
ID|Benewah|AVA:51,999,1305,1662;BPAT:1606
ID|Bingham|IPCO:1600;PACE:1947
ID|Blaine|IPCO:1600,2070;PACE:1709
ID|Boise|IPCO
ID|Bonner|AVA:51,1662;BPAT:1606,1868
ID|Bonneville|BPAT:1715;PACE:706,1947
ID|Boundary|BPAT
ID|Butte|PACE
ID|Camas|IPCO
ID|Canyon|IPCO
ID|Caribou|BPAT:1715;PACE:1114,1947
ID|Cassia|BPAT:255,378,479,1424,2023,2121,2420;IPCO:1600
ID|Clark|BPAT:1464;NWMT:2445;PACE:1947
ID|Clearwater|AVA
ID|Custer|IPCO:2070;PACE:1709
ID|Elmore|IPCO
ID|Franklin|PACE
ID|Fremont|BPAT:1464;PACE:1947
ID|Gem|IPCO
ID|Gooding|IPCO
ID|Idaho|AVA:51,1305,1599;BPAT:1777;IPCO:1600
ID|Jefferson|BPAT:1464;PACE:1947
ID|Jerome|IPCO
ID|Kootenai|AVA:51,1662;BPAT:1606,1868
ID|Latah|AVA
ID|Lemhi|IPCO
ID|Lewis|AVA
ID|Lincoln|IPCO
ID|Madison|BPAT:1464;PACE:1947
ID|Minidoka|BPAT:378,672,858,1055,1424,1466,2420;IPCO:1600,2044
ID|Nez Perce|AVA
ID|Oneida|BPAT:2023;IPCO:1600;PACE:1947
ID|Owyhee|BPAT:2023;IPCO:1600
ID|Payette|IPCO
ID|Power|BPAT:2023;IPCO:1600;PACE:1947
ID|Shoshone|AVA
ID|Teton|BPAT:1464;PACE:1947
ID|Twin Falls|IPCO
ID|Valley|IPCO
ID|Washington|BPAT:1242;IPCO:1600
IL|Adams|MISO
IL|Alexander|MISO
IL|Bond|MISO
IL|Boone|MISO:2049;PJM:1333
IL|Brown|MISO
IL|Bureau|MISO:33,1013,1355,2524;PJM:1333
IL|Calhoun|MISO
IL|Carroll|MISO:1629;PJM:1333
IL|Cass|MISO
IL|Champaign|MISO:33,1355,1427,2564;PJM:2426
IL|Christian|MISO
IL|Clark|MISO
IL|Clay|MISO
IL|Clinton|MISO
IL|Coles|MISO
IL|Cook|PJM
IL|Crawford|MISO
IL|Cumberland|MISO
IL|DeKalb|PJM
IL|DeWitt|MISO
IL|Douglas|MISO
IL|DuPage|PJM
IL|Edgar|MISO
IL|Edwards|MISO
IL|Effingham|MISO
IL|Fayette|MISO
IL|Ford|MISO:33,1355,1427;PJM:1333
IL|Franklin|MISO
IL|Fulton|MISO
IL|Gallatin|MISO
IL|Greene|MISO
IL|Grundy|PJM
IL|Hamilton|MISO
IL|Hancock|MISO
IL|Hardin|MISO
IL|Henderson|MISO
IL|Henry|MISO
IL|Iroquois|MISO
IL|Jackson|MISO
IL|Jasper|MISO
IL|Jefferson|MISO
IL|Jersey|MISO
IL|Jo Daviess|MISO:1629,2085;PJM:1333
IL|Johnson|MISO
IL|Kane|PJM
IL|Kankakee|PJM
IL|Kendall|MISO:33,1355;PJM:1333
IL|Knox|MISO
IL|LaSalle|MISO:33,942,985,1355;PJM:1333
IL|Lake|PJM
IL|Lawrence|MISO
IL|Lee|PJM
IL|Livingston|MISO:33,1355,1427;PJM:1333
IL|Logan|MISO
IL|Macon|MISO
IL|Macoupin|MISO
IL|Madison|MISO
IL|Marion|MISO
IL|Marshall|MISO:33,1355;PJM:1333
IL|Mason|MISO
IL|Massac|MISO
IL|McDonough|MISO
IL|McHenry|MISO:2049;PJM:1333
IL|McLean|MISO
IL|Menard|MISO
IL|Mercer|MISO
IL|Monroe|MISO
IL|Montgomery|MISO
IL|Morgan|MISO
IL|Moultrie|MISO
IL|Ogle|PJM
IL|Peoria|MISO
IL|Perry|MISO
IL|Piatt|MISO
IL|Pike|MISO
IL|Pope|MISO
IL|Pulaski|MISO
IL|Putnam|MISO
IL|Randolph|MISO
IL|Richland|MISO
IL|Rock Island|MISO
IL|Saline|MISO
IL|Sangamon|MISO
IL|Schuyler|MISO
IL|Scott|MISO
IL|Shelby|MISO
IL|St Clair|MISO
IL|Stark|MISO
IL|Stephenson|MISO:2049,2085;PJM:1333
IL|Tazewell|MISO
IL|Union|MISO
IL|Vermilion|MISO
IL|Wabash|MISO
IL|Warren|MISO
IL|Washington|MISO
IL|Wayne|MISO
IL|White|MISO
IL|Whiteside|MISO:253,1044,1629;PJM:1333
IL|Will|PJM
IL|Williamson|MISO
IL|Winnebago|MISO:2049;PJM:1333
IL|Woodford|MISO:33,1355;PJM:1333
IN|Adams|PJM
IN|Allen|PJM
IN|Bartholomew|MISO
IN|Benton|MISO
IN|Blackford|PJM
IN|Boone|MISO
IN|Brown|MISO
IN|Carroll|MISO:195,1414,1867,2207;PJM:1487
IN|Cass|MISO
IN|Clark|MISO
IN|Clay|MISO
IN|Clinton|MISO
IN|Crawford|MISO
IN|Daviess|MISO:4,1385,1414,2432;PJM:1229
IN|DeKalb|MISO:1867,2162;PJM:292,593,1604,1839
IN|Dearborn|MISO
IN|Decatur|MISO
IN|Delaware|MISO:1414,1575;PJM:1604,1623
IN|Dubois|MISO
IN|Elkhart|MISO:1669,1733,1867;PJM:1604,1770,1839
IN|Fayette|MISO
IN|Floyd|MISO
IN|Fountain|MISO
IN|Franklin|MISO
IN|Fulton|MISO
IN|Gibson|MISO
IN|Grant|MISO:1414;PJM:594,1570,1604
IN|Greene|MISO
IN|Hamilton|MISO:4,108,576,1414,1834;PJM:1604
IN|Hancock|MISO
IN|Harrison|MISO
IN|Hendricks|MISO
IN|Henry|MISO:781,1414,1575,2061,2253,2316,2357;PJM:1604,2292,2350
IN|Howard|MISO:195,1414;PJM:1604
IN|Huntington|MISO:1414;PJM:1570,1604,1865,2369
IN|Jackson|MISO
IN|Jasper|MISO
IN|Jay|PJM
IN|Jefferson|MISO
IN|Jennings|MISO
IN|Johnson|MISO
IN|Knox|MISO
IN|Kosciusko|MISO:1414,1507,1663,1733,1867,2260;PJM:1570,1839,1865
IN|LaPorte|MISO:1640,1867,2291;PJM:1604
IN|Lagrange|MISO:1669,1867,2162;PJM:1604,1770,1839
IN|Lake|MISO
IN|Lawrence|MISO
IN|Madison|MISO:4,1414,1575,1834,2326;PJM:275,1604,2268
IN|Marion|MISO
IN|Marshall|MISO:154,1507,1640,1733,1867,2218;PJM:1604
IN|Martin|MISO
IN|Miami|MISO:985,1414,1507,1757;PJM:1570,1604
IN|Monroe|MISO
IN|Montgomery|MISO:108,914,1365,1384,1414,1574,1955,2207,2294;PJM:1238
IN|Morgan|MISO
IN|Newton|MISO
IN|Noble|MISO:1669,1867;PJM:448,1604,1839,1865,2221
IN|Ohio|MISO
IN|Orange|MISO
IN|Owen|MISO
IN|Parke|MISO
IN|Perry|MISO
IN|Pike|MISO
IN|Porter|MISO
IN|Posey|MISO
IN|Pulaski|MISO
IN|Putnam|MISO
IN|Randolph|MISO:1414,1575,2655;PJM:1604,1623
IN|Ripley|MISO
IN|Rush|MISO:1389,1414,1575,1834,2061;PJM:2292
IN|Scott|MISO
IN|Shelby|MISO
IN|Spencer|MISO
IN|St Joseph|MISO:1640,1733,1867,2366;PJM:860,1604,1770,2319
IN|Starke|MISO
IN|Steuben|MISO:1669,1867,2162;PJM:1604,1839
IN|Sullivan|MISO
IN|Switzerland|MISO
IN|Tippecanoe|MISO
IN|Tipton|MISO:576,1414,2209;PJM:1604
IN|Union|MISO
IN|Vanderburgh|MISO
IN|Vermillion|MISO
IN|Vigo|MISO
IN|Wabash|MISO:1414,1663,1757;PJM:1570,1604,1865
IN|Warren|MISO
IN|Warrick|MISO
IN|Washington|MISO
IN|Wayne|MISO:642,1409,1414,1575,2241,2655;PJM:1034
IN|Wells|MISO:1414;PJM:346,1604,1623
IN|White|MISO
IN|Whitley|MISO:1414,1663;PJM:448,1570,1604,1839,1865,2349
KS|Allen|SWPP
KS|Anderson|SWPP
KS|Atchison|SWPP
KS|Barber|SWPP
KS|Barton|SWPP
KS|Bourbon|SWPP
KS|Brown|SWPP
KS|Butler|SWPP
KS|Chase|SWPP
KS|Chautauqua|SWPP
KS|Cherokee|SWPP
KS|Cheyenne|SWPP
KS|Clark|SWPP
KS|Clay|SWPP
KS|Cloud|SWPP
KS|Coffey|SWPP
KS|Comanche|SWPP
KS|Cowley|SWPP
KS|Crawford|SWPP
KS|Decatur|SWPP
KS|Dickinson|SWPP
KS|Doniphan|SWPP
KS|Douglas|SWPP
KS|Edwards|SWPP
KS|Elk|SWPP
KS|Ellis|SWPP
KS|Ellsworth|SWPP
KS|Finney|SWPP
KS|Ford|SWPP
KS|Franklin|SWPP
KS|Geary|SWPP
KS|Gove|SWPP
KS|Graham|SWPP
KS|Grant|SWPP
KS|Gray|SWPP
KS|Greeley|SWPP
KS|Greenwood|SWPP
KS|Hamilton|SWPP
KS|Harper|SWPP
KS|Harvey|SWPP
KS|Haskell|SWPP
KS|Hodgeman|SWPP
KS|Jackson|SWPP
KS|Jefferson|SWPP
KS|Jewell|SWPP
KS|Johnson|SWPP
KS|Kearny|SWPP
KS|Kingman|SWPP
KS|Kiowa|SWPP
KS|Labette|SWPP
KS|Lane|SWPP
KS|Leavenworth|SWPP
KS|Lincoln|SWPP
KS|Linn|SWPP
KS|Logan|SWPP
KS|Lyon|SWPP
KS|Marion|SWPP
KS|Marshall|SWPP
KS|McPherson|SWPP
KS|Meade|SWPP
KS|Miami|SWPP
KS|Mitchell|SWPP
KS|Montgomery|SWPP
KS|Morris|SWPP
KS|Morton|SWPP
KS|Nemaha|SWPP
KS|Neosho|SWPP
KS|Ness|SWPP
KS|Norton|SWPP
KS|Osage|SWPP
KS|Osborne|SWPP
KS|Ottawa|SWPP
KS|Pawnee|SWPP
KS|Phillips|SWPP
KS|Pottawatomie|SWPP
KS|Pratt|SWPP
KS|Rawlins|SWPP
KS|Reno|SWPP
KS|Republic|SWPP
KS|Rice|SWPP
KS|Riley|SWPP
KS|Rooks|SWPP
KS|Rush|SWPP
KS|Russell|MISO:807;SWPP:804,1058,1771,2052,2641
KS|Saline|SWPP
KS|Scott|SWPP
KS|Sedgwick|SWPP
KS|Seward|SWPP
KS|Shawnee|SWPP
KS|Sheridan|SWPP
KS|Sherman|SWPP
KS|Smith|SWPP
KS|Stafford|SWPP
KS|Stanton|SWPP
KS|Stevens|SWPP
KS|Sumner|SWPP
KS|Thomas|SWPP
KS|Trego|SWPP
KS|Wabaunsee|SWPP
KS|Wallace|SWPP
KS|Washington|SWPP
KS|Wichita|SWPP
KS|Wilson|SWPP
KS|Woodson|SWPP
KS|Wyandotte|SWPP
KY|Adair|LGEE:1649;PJM:1470,2117,2187;TVA:2386
KY|Allen|TVA
KY|Anderson|LGEE:1649;PJM:98,2071,2095
KY|Ballard|LGEE:1649;MISO:1619
KY|Barren|LGEE:1649;PJM:1470;TVA:609,2386,2617
KY|Bath|LGEE:1649;PJM:1293,1484
KY|Bell|LGEE:1649;PJM:1372
KY|Boone|PJM
KY|Bourbon|LGEE:973,1649;PJM:98,1293
KY|Boyd|PJM
KY|Boyle|LGEE:1649;PJM:1607
KY|Bracken|LGEE:1649;PJM:98,1484
KY|Breathitt|PJM
KY|Breckinridge|MISO:1646,1746;PJM:1842
KY|Bullitt|LGEE:1649,1712;PJM:1842,2071
KY|Butler|TVA
KY|Caldwell|LGEE:1013,1649;MISO:1646
KY|Calloway|TVA
KY|Campbell|LGEE:1649;PJM:1415,1916
KY|Carlisle|LGEE:306,1649;MISO:1619;TVA:1513,2636
KY|Carroll|LGEE:1649;PJM:1916,2095
KY|Carter|PJM
KY|Casey|LGEE:1649;PJM:1607,2117,2187
KY|Christian|LGEE:1649;TVA:693,1968
KY|Clark|LGEE:1649;PJM:1293
KY|Clay|LGEE:1649;PJM:1372,1618,1648
KY|Clinton|PJM:2117;TVA:2386
KY|Crittenden|LGEE:1649;MISO:1646
KY|Cumberland|PJM:2117,2187;TVA:2386
KY|Daviess|LGEE:965,1649;MISO:1646
KY|Edmonson|LGEE:1649;PJM:1470;TVA:2617
KY|Elliott|PJM
KY|Estill|LGEE:1649;PJM:98,1293,1618
KY|Fayette|LGEE:1649;PJM:98,1293
KY|Fleming|LGEE:1649;PJM:1484
KY|Floyd|PJM
KY|Franklin|LGEE:576,1649;PJM:98,2095
KY|Fulton|LGEE:1649;TVA:583,673,1513
KY|Gallatin|LGEE:1649;PJM:1415,1916
KY|Garrard|LGEE:1649;PJM:98,1607,1618
KY|Grant|LGEE:1649;PJM:98,1415,1916,2657;TVA:1968
KY|Graves|MISO:1619;TVA:836,1513,2636
KY|Grayson|LGEE:1649;MISO:1746;PJM:1470,1842;TVA:2617
KY|Green|LGEE:1649;PJM:1470,1842,2187
KY|Greenup|PJM
KY|Hancock|MISO
KY|Hardin|LGEE:1649,1712;MISO:1746;PJM:1470,1842
KY|Harlan|LGEE:323,1649;PJM:1372;TVA:2386
KY|Harrison|LGEE:1649;PJM:98
KY|Hart|LGEE:1649;PJM:1470,1842,2187
KY|Henderson|LGEE:1649;MISO:1573,1646
KY|Henry|LGEE:1649,1712;PJM:98,2095
KY|Hickman|LGEE:1649;TVA:1513,2636
KY|Hopkins|LGEE:1649,1726;MISO:1646;TVA:2386
KY|Jackson|PJM
KY|Jefferson|LGEE:1712;PJM:2071,2095
KY|Jessamine|LGEE:924,1649;PJM:98
KY|Johnson|PJM
KY|Kenton|PJM
KY|Knott|PJM
KY|Knox|LGEE:61,1354,1649;PJM:1372
KY|Larue|LGEE:1649;PJM:1470,1607,1842,2071
KY|Laurel|LGEE:1649;PJM:1372,1618,2117
KY|Lawrence|PJM
KY|Lee|LGEE:1649;PJM:1618,1694
KY|Leslie|PJM
KY|Letcher|PJM
KY|Lewis|PJM
KY|Lincoln|LGEE:1649;PJM:1607,1618,2117
KY|Livingston|LGEE:1649;MISO:1619,1646;TVA:1968,2636
KY|Logan|TVA
KY|Lyon|LGEE:1649;MISO:1646
KY|Madison|LGEE:329,1649;PJM:98,1293,1607,1618
KY|Magoffin|PJM
KY|Marion|LGEE:1649;PJM:1607,2071,2187
KY|Marshall|MISO:1619;TVA:327,2191,2636
KY|Martin|PJM
KY|Mason|LGEE:1649;PJM:1484
KY|McCracken|LGEE:1649;MISO:1619;TVA:967
KY|McCreary|LGEE:1649;PJM:1372,2117
KY|McLean|LGEE:1649;MISO:1646
KY|Meade|LGEE:1712;MISO:1746;PJM:1842
KY|Menifee|PJM
KY|Mercer|LGEE:1649;PJM:98,1607,2071
KY|Metcalfe|PJM:1470,2187;TVA:2386
KY|Monroe|PJM:1470;TVA:2386
KY|Montgomery|LGEE:1649;PJM:1293
KY|Morgan|PJM
KY|Muhlenberg|LGEE:1649;MISO:1646;TVA:1968
KY|Nelson|LGEE:305,1649;PJM:98,1607,2071
KY|Nicholas|LGEE:1649;PJM:98,1484
KY|Ohio|LGEE:1649;MISO:1646,1746;TVA:2617
KY|Oldham|LGEE:1649,1712;PJM:2095
KY|Owen|LGEE:1649;PJM:1916,2095
KY|Owsley|PJM
KY|Pendleton|LGEE:551,1649;PJM:98,1415,1916
KY|Perry|PJM
KY|Pike|PJM
KY|Powell|PJM
KY|Pulaski|LGEE:1649;PJM:1607,1618,2117
KY|Robertson|LGEE:1649;PJM:98,1484
KY|Rockcastle|LGEE:1649;PJM:1607,1618,2117
KY|Rowan|LGEE:1649;PJM:1293,1484,1529,1648
KY|Russell|LGEE:1649;PJM:2117,2187
KY|Scott|LGEE:1649;PJM:98,1916
KY|Shelby|LGEE:576,1649,1712;PJM:98,2071,2095
KY|Simpson|TVA
KY|Spencer|LGEE:1649,1712;PJM:98,2071,2095
KY|Taylor|LGEE:1649;PJM:1607,1842,2187
KY|Todd|TVA
KY|Trigg|TVA
KY|Trimble|LGEE:1649,1712;PJM:2095
KY|Union|LGEE:1649;MISO:1646
KY|Warren|PJM:1470;TVA:353,2617
KY|Washington|LGEE:1649;PJM:98,1607,2071
KY|Wayne|PJM
KY|Webster|LGEE:1014,1649;MISO:1646
KY|Whitley|LGEE:1354,1649;PJM:1372;TVA:717
KY|Wolfe|PJM
KY|Woodford|LGEE:576,1649;PJM:98
LA|Acadia|MISO
LA|Allen|MISO
LA|Ascension|MISO
LA|Assumption|MISO
LA|Avoyelles|MISO
LA|Beauregard|MISO
LA|Bienville|MISO:1290,1450;SWPP:2150
LA|Bossier|MISO:1450;SWPP:2150
LA|Caddo|SWPP
LA|Calcasieu|MISO
LA|Caldwell|MISO
LA|Cameron|MISO
LA|Catahoula|MISO
LA|Claiborne|MISO
LA|Concordia|MISO
LA|DeSoto|MISO:1307;SWPP:1952,2150
LA|East Baton Rouge|MISO
LA|East Carroll|MISO
LA|East Feliciana|MISO
LA|Evangeline|MISO
LA|Franklin|MISO
LA|Grant|MISO:1307,1336,1450;SWPP:2150
LA|Iberia|MISO
LA|Iberville|MISO
LA|Jackson|MISO
LA|Jefferson|MISO
LA|Jefferson Davis|MISO
LA|La Salle|MISO
LA|Lafayette|MISO
LA|Lafourche|MISO
LA|Lincoln|MISO
LA|Livingston|MISO
LA|Madison|MISO
LA|Morehouse|MISO
LA|Natchitoches|MISO:895,1307,1450;SWPP:2150
LA|Orleans|MISO
LA|Ouachita|MISO
LA|Plaquemines|MISO
LA|Pointe Coupee|MISO
LA|Rapides|MISO
LA|Red River|MISO:1307,1450;SWPP:2150
LA|Richland|MISO
LA|Sabine|MISO:1307,1450;SWPP:2150
LA|St Bernard|MISO
LA|St Charles|MISO
LA|St Helena|MISO
LA|St James|MISO
LA|St John The Baptist|MISO
LA|St Landry|MISO
LA|St Martin|MISO
LA|St Mary|MISO
LA|St Tammany|MISO
LA|Tangipahoa|MISO
LA|Tensas|MISO
LA|Terrebonne|MISO
LA|Union|MISO
LA|Vermilion|MISO
LA|Vernon|MISO:74,1307,1450;SWPP:2150
LA|Washington|MISO
LA|Webster|MISO:856,1290,1450;SWPP:2150
LA|West Baton Rouge|MISO
LA|West Carroll|MISO
LA|West Feliciana|MISO
LA|Winn|MISO:1271,1450;SWPP:2150
MA|Barnstable|ISNE
MA|Berkshire|ISNE
MA|Bristol|ISNE
MA|Dukes|ISNE
MA|Essex|ISNE
MA|Franklin|ISNE
MA|Hampden|ISNE
MA|Hampshire|ISNE
MA|Middlesex|ISNE
MA|Nantucket|ISNE
MA|Norfolk|ISNE
MA|Plymouth|ISNE
MA|Suffolk|ISNE
MA|Worcester|ISNE
MD|Allegany|PJM
MD|Anne Arundel|PJM
MD|Baltimore|PJM
MD|Baltimore City|PJM
MD|Calvert|PJM
MD|Caroline|PJM
MD|Carroll|PJM
MD|Cecil|PJM
MD|Charles|PJM
MD|Dorchester|PJM
MD|Frederick|PJM
MD|Garrett|PJM
MD|Harford|PJM
MD|Howard|PJM
MD|Kent|PJM
MD|Montgomery|PJM
MD|Prince Georges|PJM
MD|Queen Annes|PJM
MD|Somerset|PJM
MD|St Marys|PJM
MD|Talbot|PJM
MD|Washington|PJM
MD|Wicomico|PJM
MD|Worcester|PJM
ME|Androscoggin|ISNE
ME|Aroostook|NBSO
ME|Cumberland|ISNE
ME|Franklin|ISNE
ME|Hancock|ISNE
ME|Kennebec|ISNE
ME|Knox|ISNE
ME|Lincoln|ISNE
ME|Oxford|ISNE
ME|Penobscot|ISNE:217,2442;NBSO:1429,2442
ME|Piscataquis|ISNE
ME|Sagadahoc|ISNE
ME|Somerset|ISNE
ME|Waldo|ISNE
ME|Washington|ISNE:2442;NBSO:1429
ME|York|ISNE
MI|Alcona|MISO
MI|Alger|MISO
MI|Allegan|MISO:684,1343,1531;PJM:1115,1604
MI|Alpena|MISO
MI|Antrim|MISO
MI|Arenac|MISO
MI|Baraga|MISO
MI|Barry|MISO
MI|Bay|MISO
MI|Benzie|MISO
MI|Berrien|PJM
MI|Branch|MISO
MI|Calhoun|MISO
MI|Cass|PJM
MI|Charlevoix|MISO
MI|Cheboygan|MISO
MI|Chippewa|MISO
MI|Clare|MISO
MI|Clinton|MISO
MI|Crawford|MISO
MI|Delta|MISO
MI|Dickinson|MISO
MI|Eaton|MISO
MI|Emmet|MISO
MI|Genesee|MISO
MI|Gladwin|MISO
MI|Gogebic|MISO
MI|Grand Traverse|MISO
MI|Gratiot|MISO
MI|Hillsdale|MISO
MI|Houghton|MISO
MI|Huron|MISO
MI|Ingham|MISO
MI|Ionia|MISO
MI|Iosco|MISO
MI|Iron|MISO
MI|Isabella|MISO
MI|Jackson|MISO
MI|Kalamazoo|MISO:1343;PJM:1604,1770
MI|Kalkaska|MISO
MI|Kent|MISO
MI|Keweenaw|MISO
MI|Lake|MISO
MI|Lapeer|MISO
MI|Leelanau|MISO
MI|Lenawee|MISO:1343,1377,2480;PJM:1770
MI|Livingston|MISO
MI|Luce|MISO
MI|Mackinac|MISO
MI|Macomb|MISO
MI|Manistee|MISO
MI|Marquette|MISO
MI|Mason|MISO
MI|Mecosta|MISO
MI|Menominee|MISO
MI|Midland|MISO
MI|Missaukee|MISO
MI|Monroe|MISO:1343,1377;PJM:1770
MI|Montcalm|MISO
MI|Montmorency|MISO
MI|Muskegon|MISO
MI|Newaygo|MISO
MI|Oakland|MISO
MI|Oceana|MISO
MI|Ogemaw|MISO
MI|Ontonagon|MISO
MI|Osceola|MISO
MI|Oscoda|MISO
MI|Otsego|MISO
MI|Ottawa|MISO
MI|Presque Isle|MISO
MI|Roscommon|MISO
MI|Saginaw|MISO
MI|Sanilac|MISO
MI|Schoolcraft|MISO
MI|Shiawassee|MISO
MI|St Clair|MISO
MI|St Joseph|MISO:1343;PJM:1160,1604,1770
MI|Tuscola|MISO
MI|Van Buren|MISO:1343;PJM:1115,1604,1770,2555
MI|Washtenaw|MISO
MI|Wayne|MISO
MI|Wexford|MISO
MN|Aitkin|MISO
MN|Anoka|MISO
MN|Becker|MISO
MN|Beltrami|MISO
MN|Benton|MISO
MN|Big Stone|MISO:13,957,1913;SWPP:2382
MN|Blue Earth|MISO
MN|Brown|MISO
MN|Carlton|MISO
MN|Carver|MISO
MN|Cass|MISO
MN|Chippewa|MISO:13,627,1639,1773,1873,1913,2037;SWPP:2640
MN|Chisago|MISO
MN|Clay|MISO:307,1566,1675,1873,1913,2032,2656;SWPP:870,2640
MN|Clearwater|MISO
MN|Cook|MISO
MN|Cottonwood|MISO
MN|Crow Wing|MISO
MN|Dakota|MISO
MN|Dodge|MISO
MN|Douglas|MISO
MN|Faribault|MISO
MN|Fillmore|MISO
MN|Freeborn|MISO
MN|Goodhue|MISO
MN|Grant|MISO:511,1675,1913,2058;SWPP:2382,2640
MN|Hennepin|MISO
MN|Houston|MISO
MN|Hubbard|MISO
MN|Isanti|MISO
MN|Itasca|MISO
MN|Jackson|MISO
MN|Kanabec|MISO
MN|Kandiyohi|MISO
MN|Kittson|MISO
MN|Koochiching|MISO
MN|Lac Qui Parle|MISO:814,1773,1873,1913;SWPP:1549,2640
MN|Lake|MISO
MN|Lake of The Woods|MISO
MN|Le Sueur|MISO
MN|Lincoln|MISO:1199,1773,1840,1873,1913;SWPP:1720,2102
MN|Lyon|MISO:831,1773,1840,1873,1913,2034;SWPP:1720
MN|Mahnomen|MISO
MN|Marshall|MISO
MN|Martin|MISO
MN|McLeod|MISO
MN|Meeker|MISO
MN|Mille Lacs|MISO
MN|Morrison|MISO
MN|Mower|MISO
MN|Murray|MISO:1474,1840,1873,2034,2113;SWPP:1720,2102
MN|Nicollet|MISO
MN|Nobles|MISO:12,359,1054,1057,1282,1474,1840,1873;SWPP:2102
MN|Norman|MISO
MN|Olmsted|MISO
MN|Otter Tail|MISO:6,666,1218,1675,1913,2058,2211;SWPP:2640
MN|Pennington|MISO
MN|Pine|MISO
MN|Pipestone|MISO:1840,1873;SWPP:1720,2102
MN|Polk|MISO:502,574,925,1306,1873,1913,1920,2031,2032,2656;SWPP:2640
MN|Pope|MISO
MN|Ramsey|MISO
MN|Red Lake|MISO
MN|Redwood|MISO
MN|Renville|MISO
MN|Rice|MISO
MN|Rock|MISO:1840,1873;SWPP:808,2102
MN|Roseau|MISO
MN|Scott|MISO
MN|Sherburne|MISO
MN|Sibley|MISO
MN|St Louis|MISO
MN|Stearns|MISO
MN|Steele|MISO
MN|Stevens|MISO:13,1913,2058;SWPP:2382,2640
MN|Swift|MISO:13,326,1639,1773,1913;SWPP:2640
MN|Todd|MISO
MN|Traverse|MISO:1913;SWPP:2382
MN|Wabasha|MISO
MN|Wadena|MISO
MN|Waseca|MISO
MN|Washington|MISO
MN|Watonwan|MISO
MN|Wilkin|MISO:355,1675,1873,1913;SWPP:2382,2640
MN|Winona|MISO
MN|Wright|MISO
MN|Yellow Medicine|MISO:627,1773,1873,1913;SWPP:1549,1720,2640
MO|Adair|AECI:1690,1724,2388;MISO:2417
MO|Andrew|AECI:2422;SWPP:1458
MO|Atchison|AECI:45,1047,2422;SWPP:1458
MO|Audrain|AECI:109,179,1209,1341,2024;MISO:2417
MO|Barry|AECI:63,1828,1918;SWPP:192,862,1445
MO|Barton|AECI:66,758,2066;SWPP:783,857,1445,1458
MO|Bates|AECI:1909;SWPP:386,1457,1458
MO|Benton|AECI:218,1313,1909,2066,2141;SWPP:1458
MO|Bollinger|AECI:92,1917,2065;MISO:241,2417
MO|Boone|AECI:109,179,1341,1591;MISO:412,447,2417
MO|Buchanan|AECI:504,1986,2422;SWPP:1458
MO|Butler|AECI:1917;MISO:1300,2417;SWPP:1005
MO|Caldwell|AECI:1469,1986;MISO:2417
MO|Callaway|AECI:109,179,583,1341;MISO:2417
MO|Camden|AECI:1032,1313,1511,1668,2141;MISO:2417
MO|Cape Girardeau|AECI:92,2065;MISO:241,714,2417
MO|Carroll|AECI:1469;SWPP:196,1457,1458
MO|Carter|AECI
MO|Cass|AECI:1909,2634;SWPP:652,1457,1458
MO|Cedar|AECI:66,2066,2141;SWPP:508,1445,1458
MO|Chariton|AECI:1469,1591,1724;MISO:2417;SWPP:1067,1457
MO|Christian|AECI:1918,2630,2653;SWPP:927,1445
MO|Clark|AECI:1690,2388;MISO:723,2417
MO|Clay|AECI:1986;MISO:2417;SWPP:1457,1458
MO|Clinton|AECI:397,1469,1986,2422;MISO:2417;SWPP:1458
MO|Cole|AECI:1313,2201;MISO:2417
MO|Cooper|AECI:1313;MISO:2417
MO|Crawford|AECI:467,1145,1161,1364,1608;MISO:2417
MO|Dade|AECI:66,1918,2066,2141;SWPP:1445,1458,1703
MO|Dallas|AECI:1668,2141,2630;SWPP:1445
MO|Daviess|AECI:1469,1542,2422;MISO:2417;SWPP:586,1458
MO|DeKalb|AECI:397,1469,1986,2422;MISO:2417;SWPP:1458
MO|Dent|AECI
MO|Douglas|AECI
MO|Dunklin|AECI:1917,1966;MISO:2417;SWPP:729,815
MO|Franklin|AECI:1161,1364,2201;MISO:2417
MO|Gasconade|AECI:668,1364,1608,2201;MISO:2417
MO|Gentry|AECI:1542,2422;MISO:2417;SWPP:253,1137,1458
MO|Greene|AECI:1918,2141,2630;SWPP:243,1445
MO|Grundy|AECI:1542;SWPP:1458,2383
MO|Harrison|AECI:1469,1542,2422;SPA:332;SWPP:604,1458
MO|Henry|AECI:1909,2066;SWPP:1458
MO|Hickory|AECI:2066,2141;SWPP:1445
MO|Holt|AECI:45,2422;SWPP:1458
MO|Howard|AECI:109,1591;MISO:2417;SWPP:556,1457
MO|Howell|AECI:885,1265,1593;SWPP:1249
MO|Iron|AECI:92;MISO:2417
MO|Jackson|AECI:2634;SWPP:708,1457,1458
MO|Jasper|AECI:66,1828,1918;SWPP:403,1445
MO|Jefferson|AECI:1364;MISO:241,2417
MO|Johnson|AECI:1909,2634;SWPP:1457,1458
MO|Knox|AECI:1690,1724,2388;MISO:2417
MO|Laclede|AECI
MO|Lafayette|AECI:297,2634;SWPP:674,940,1457,1458
MO|Lawrence|AECI:1828,1918;SWPP:862,882,1445
MO|Lewis|AECI:1690;MISO:2417
MO|Lincoln|AECI:1341,1368;MISO:2417
MO|Linn|AECI:1469,1542,1724,1849;MISO:789,826,844,2417
MO|Livingston|AECI:1469,1542;MISO:2417;SWPP:233,1457,1458
MO|Macon|AECI:811,1724,2388;MISO:2417;SWPP:744
MO|Madison|AECI:92;MISO:2417;SWPP:580
MO|Maries|AECI:1511,1608,2201;MISO:2417
MO|Marion|AECI:865,1690,1778,2024;MISO:647,2417;SWPP:970
MO|McDonald|AECI:63,1828;SWPP:192,1445
MO|Mercer|AECI:1542;SWPP:1458
MO|Miller|AECI:1313,1511,2201;MISO:2417
MO|Mississippi|AECI:2065;MISO:2417
MO|Moniteau|AECI:1313,2201;MISO:393,2417
MO|Monroe|AECI:109,865,973,1341,1724,1778,2024;MISO:2417
MO|Montgomery|AECI:179,1341,1368;MISO:2417
MO|Morgan|AECI:1313;MISO:2417
MO|New Madrid|AECI:1917,1966,2065;MISO:910,2417;SPA:1106
MO|Newton|AECI
MO|Nodaway|AECI:45,2422;SWPP:1458
MO|Oregon|AECI:1593,1917;MISO:1177,1300
MO|Osage|AECI:2201;MISO:2417
MO|Ozark|AECI
MO|Pemiscot|AECI:1966;MISO:2417
MO|Perry|MISO
MO|Pettis|AECI:218,1313,2634;MISO:2417;SWPP:1457,1458
MO|Phelps|AECI:918,1364,1511,1608;MISO:1050,1129,2417
MO|Pike|AECI:1341,1368,2024;MISO:2417
MO|Platte|AECI:1986,2422;SWPP:1457,1458
MO|Polk|AECI:1918,2066,2141;SWPP:1445
MO|Pulaski|AECI:1032,1134,1237,1511,1608,1668;MISO:2417
MO|Putnam|AECI
MO|Ralls|AECI:865,1341,2024;MISO:647,984,2417
MO|Randolph|AECI:109,1591,1724;MISO:2417;SWPP:1457
MO|Ray|AECI:1469,1986;MISO:2417;SWPP:1458
MO|Reynolds|AECI:92,1917;MISO:2417
MO|Ripley|AECI:1917;MISO:1300
MO|Saline|AECI:218,1313;MISO:2417;SWPP:831,1111,1457
MO|Schuyler|AECI:2388;MISO:2417
MO|Scotland|AECI:846,1690,2388;MISO:2417
MO|Scott|AECI:2065;MISO:2417;SPA:1106
MO|Shannon|AECI
MO|Shelby|AECI
MO|St Charles|AECI:1368;MISO:2417
MO|St Clair|AECI:1909,2066,2141;SWPP:962,1445,1458
MO|St Francois|MISO
MO|St Louis|MISO
MO|St Louis City|MISO
MO|Ste Genevieve|MISO
MO|Stoddard|AECI:1917,2065;MISO:2417
MO|Stone|AECI:463,1918,2653;SWPP:192,1445
MO|Sullivan|AECI:1542,1724,1849,2388;MISO:2417;SWPP:851
MO|Taney|AECI:1593,2653;SWPP:192,1445
MO|Texas|AECI
MO|Vernon|AECI:66,1909,2066;SWPP:1458
MO|Warren|AECI:179,1368;MISO:2417
MO|Washington|AECI:1364;MISO:2417
MO|Wayne|AECI
MO|Webster|AECI
MO|Worth|AECI:2422;SWPP:1458
MO|Wright|AECI
MS|Adams|MISO
MS|Alcorn|TVA
MS|Amite|MISO
MS|Attala|MISO:739,1396,1451;TVA:211,1425
MS|Benton|TVA
MS|Bolivar|MISO
MS|Calhoun|MISO:1451;TVA:1807,1992
MS|Carroll|MISO
MS|Chickasaw|TVA
MS|Choctaw|MISO:1396,1451;TVA:0
MS|Claiborne|MISO
MS|Clarke|MISO:1403;SOCO:1776;TVA:1425
MS|Clay|MISO:1451;TVA:0,1250
MS|Coahoma|MISO
MS|Copiah|MISO
MS|Covington|MISO:1403,1451,1962,2135;SOCO:442,1776
MS|DeSoto|MISO:1314,1451;TVA:1861
MS|Forrest|MISO:1403,1962,2135;SOCO:1776
MS|Franklin|MISO
MS|George|MISO:1962,2101;SOCO:1776
MS|Greene|MISO:2101;SOCO:1776
MS|Grenada|MISO
MS|Hancock|SOCO
MS|Harrison|MISO:2101;SOCO:1315,1776
MS|Hinds|MISO
MS|Holmes|MISO
MS|Humphreys|MISO
MS|Issaquena|MISO
MS|Itawamba|TVA
MS|Jackson|MISO:1962,2101;SOCO:1776
MS|Jasper|MISO:1403,2135;SOCO:1776;TVA:1425
MS|Jefferson|MISO
MS|Jefferson Davis|MISO:1451,1962,2135;SOCO:1776
MS|Jones|MISO:1403;SOCO:1776
MS|Kemper|TVA
MS|Lafayette|TVA
MS|Lamar|MISO:1962;SOCO:1776
MS|Lauderdale|SOCO:1776;TVA:1425
MS|Lawrence|MISO
MS|Leake|MISO:1451;SOCO:1776;TVA:211
MS|Lee|TVA
MS|Leflore|MISO
MS|Lincoln|MISO
MS|Lowndes|TVA
MS|Madison|MISO
MS|Marion|MISO:1962;SOCO:1776
MS|Marshall|TVA
MS|Monroe|TVA
MS|Montgomery|MISO
MS|Neshoba|SOCO:1776;TVA:988,1425
MS|Newton|MISO:2135;SOCO:1776;TVA:211,1425
MS|Noxubee|TVA
MS|Oktibbeha|TVA
MS|Panola|MISO:1451;TVA:2182
MS|Pearl River|MISO:1962;SOCO:1315,1776
MS|Perry|MISO:1403,1962,2101;SOCO:1776
MS|Pike|MISO
MS|Pontotoc|TVA
MS|Prentiss|TVA
MS|Quitman|MISO
MS|Rankin|MISO:1451,2135;TVA:211
MS|Scott|MISO:1451,2135;SOCO:1776;TVA:211
MS|Sharkey|MISO
MS|Simpson|MISO
MS|Smith|MISO:1451,2135;SOCO:1776
MS|Stone|MISO:1962,2101;SOCO:1776
MS|Sunflower|MISO
MS|Tallahatchie|MISO:1314,1396,1451;TVA:2182
MS|Tate|MISO:1451;TVA:211,2182
MS|Tippah|TVA
MS|Tishomingo|TVA
MS|Tunica|MISO
MS|Union|TVA
MS|Walthall|MISO
MS|Warren|MISO
MS|Washington|MISO
MS|Wayne|MISO:1403,2101;SOCO:1776;TVA:1425
MS|Webster|MISO:1396,1451;TVA:0,1807
MS|Wilkinson|MISO
MS|Winston|TVA
MS|Yalobusha|MISO:1451;TVA:1230,2182
MS|Yazoo|MISO
MT|Beaverhead|NWMT
MT|Big Horn|BHBA:1998;NWMT:84,1860,2215;SWPW:85,1761,1998,2680
MT|Blaine|NWMT:83,1580,1860;SWPW:1475
MT|Broadwater|NWMT
MT|Carbon|BPAT:1483;NWMT:73,1860;SWPW:85,2680
MT|Carter|BHBA:91;NWMT:2215;SWPP:1525;SWPW:2124
MT|Cascade|NWMT:1860;SWPW:1475,2172
MT|Chouteau|NWMT:1580,1860;SWPW:1475,2172
MT|Custer|MISO:1789;NWMT:2215;SWPW:1738,1761,2124
MT|Daniels|MISO:1789;SWPP:1843,2098
MT|Dawson|MISO:1789;NWMT:2215;SWPP:1518,1716;SWPW:1738
MT|Deer Lodge|NWMT
MT|Fallon|MISO:1789;NWMT:2215;SWPP:1518;SWPW:2124
MT|Fergus|NWMT:1580,1860;SWPW:1475
MT|Flathead|BPAT:1483,1697;NWMT:1515,2412
MT|Gallatin|BPAT:1464;NWMT:1860,1954,2445
MT|Garfield|SWPW
MT|Glacier|NWMT
MT|Golden Valley|NWMT:1860;SWPW:1475
MT|Granite|BPAT:1777;NWMT:1860
MT|Hill|NWMT
MT|Jefferson|NWMT
MT|Judith Basin|NWMT:1860;SWPW:1475,2172
MT|Lake|BPAT:1483,1777;NWMT:2412
MT|Lewis and Clark|NWMT:1860,2445;SWPW:2172
MT|Liberty|NWMT:1580,1731,1860;SWPW:2172
MT|Lincoln|BPAT
MT|Madison|NWMT
MT|McCone|MISO:1789;SWPP:1843;SWPW:1738
MT|Meagher|NWMT:1860,1954,2445;SWPW:1475
MT|Mineral|BPAT:1777;NWMT:1860
MT|Missoula|BPAT:1777;NWMT:1860,2029,2412
MT|Musselshell|NWMT:1860;SWPW:1475,2680
MT|Park|BPAT:1483;NWMT:1860,1954
MT|Petroleum|SWPW
MT|Phillips|NWMT:83,1860;SWPP:1843
MT|Pondera|NWMT:1515,1731,1860;SWPW:2172
MT|Powder River|BHBA:91,1998;NWMT:2215;SWPW:1998,2124
MT|Powell|BPAT:1777;NWMT:1860
MT|Prairie|MISO:1789;NWMT:2215;SWPW:1738
MT|Ravalli|BPAT:1777;NWMT:1860,2029
MT|Richland|MISO:1789;SWPP:1716,1741;SWPW:1738
MT|Roosevelt|MISO:1789;SWPP:1716,1843,2098;SWPW:1738
MT|Rosebud|MISO:1789;NWMT:1860,2215;SWPW:1738,1761
MT|Sanders|AVA:51;BPAT:1483,1868;NWMT:1860,2412
MT|Sheridan|MISO:1789;SWPP:2098
MT|Silver Bow|NWMT
MT|Stillwater|NWMT:73,1860;SWPW:1475,2680
MT|Sweet Grass|NWMT:73,1860,1954;SWPW:1475
MT|Teton|NWMT:1860;SWPW:2172
MT|Toole|NWMT:1515,1731;SWPW:2172
MT|Treasure|SWPW
MT|Valley|NWMT:83,1860;SWPP:1843
MT|Wheatland|NWMT:1860;SWPW:1475
MT|Wibaux|MISO:1789;SWPP:1518,1741
MT|Yellowstone|NWMT:1860;SWPW:1475,1761,2680
NC|Alamance|CPLE:1417,2026;DUK:1412,1976
NC|Alexander|DUK
NC|Alleghany|DUK
NC|Anson|CPLE:1417,1964;DUK:1412
NC|Ashe|DUK
NC|Avery|CPLW:1417;DUK:99;TVA:1798
NC|Beaufort|CPLE:1229,1417,2227;PJM:1432,2205,2608
NC|Bertie|PJM
NC|Bladen|CPLE
NC|Brunswick|CPLE:163,1118,1417;PJM:2608
NC|Buncombe|CPLW:1417,1505;DUK:1412,1567
NC|Burke|DUK:874,1412,2063,2252;TVA:1798
NC|Cabarrus|DUK:453,1412,1447,2418;PJM:2608
NC|Caldwell|DUK
NC|Camden|PJM
NC|Carteret|CPLE
NC|Caswell|CPLE:1417;DUK:1412,1976
NC|Catawba|DUK
NC|Chatham|CPLE:210,1417,2026;DUK:1412,1976
NC|Cherokee|DUK:1412;TVA:101,2318,2395
NC|Chowan|CPLE:2255;PJM:23,2045,2608
NC|Clay|DUK
NC|Cleveland|DUK
NC|Columbus|CPLE
NC|Craven|CPLE:197,904,1417,1633;PJM:2205
NC|Cumberland|CPLE:1417,1473,1717,2120;PJM:2608
NC|Currituck|PJM
NC|Dare|PJM
NC|Davidson|DUK
NC|Davie|DUK
NC|Duplin|CPLE
NC|Durham|CPLE:1417,2612;DUK:1412,1976
NC|Edgecombe|CPLE:1049,1266,1417,1982,2304,2329,2343,2358;PJM:1432,2608
NC|Forsyth|DUK
NC|Franklin|CPLE
NC|Gaston|DUK
NC|Gates|PJM
NC|Graham|DUK:1412;TVA:2191
NC|Granville|CPLE:1417,2612;DUK:1412,1976;PJM:1748,2608
NC|Greene|CPLE
NC|Guilford|CPLE:1417;DUK:1412,1447,2282
NC|Halifax|CPLE:1417,1553,2283,2341;PJM:1432,2045,2257,2608
NC|Harnett|CPLE
NC|Haywood|CPLW:1417;DUK:1567,2370
NC|Henderson|CPLW:1417;DUK:1412
NC|Hertford|PJM
NC|Hoke|CPLE
NC|Hyde|PJM
NC|Iredell|DUK
NC|Jackson|CPLW:1417;DUK:676,1412,1567
NC|Johnston|CPLE
NC|Jones|CPLE
NC|Lee|CPLE
NC|Lenoir|CPLE
NC|Lincoln|DUK
NC|Macon|DUK
NC|Madison|CPLW:1417,1505;DUK:1567
NC|Martin|CPLE:1229,1553;PJM:1040,1432,2279,2321,2608
NC|McDowell|CPLW:1417,1505;DUK:1412,2063
NC|Mecklenburg|DUK
NC|Mitchell|CPLW:1417,1505;DUK:2063
NC|Montgomery|CPLE:1417,1964,2026;DUK:1447
NC|Moore|CPLE
NC|Nash|CPLE:1049,1266,1417,1553,2343,2612;PJM:1432,2608
NC|New Hanover|CPLE
NC|Northampton|PJM
NC|Onslow|CPLE
NC|Orange|CPLE:1417;DUK:1412,1976
NC|Pamlico|CPLE:1417;PJM:2205
NC|Pasquotank|CPLE:514;PJM:23,2608
NC|Pender|CPLE
NC|Perquimans|CPLE:671;PJM:23,2045,2608
NC|Person|CPLE:1417;DUK:1412,1976;PJM:1748,2608
NC|Pitt|CPLE:1229,1266,1275,1417,1534,1982,2222,2261,2267;PJM:1432,2608
NC|Polk|DUK
NC|Randolph|CPLE:210,1417,2026;DUK:1412,1447,2282
NC|Richmond|CPLE
NC|Robeson|CPLE
NC|Rockingham|DUK
NC|Rowan|DUK
NC|Rutherford|CPLW:1417;DUK:158,1412,2063,2233,2264
NC|Sampson|CPLE
NC|Scotland|CPLE
NC|Stanly|CPLE:1417,1964;DUK:254,1412,2418
NC|Stokes|DUK
NC|Surry|DUK
NC|Swain|DUK
NC|Transylvania|DUK
NC|Tyrrell|PJM
NC|Union|CPLE:1964;DUK:864,1412,2418
NC|Vance|CPLE:1417,2612;PJM:1748
NC|Wake|CPLE:1417,2217,2364,2612;DUK:1412
NC|Warren|CPLE:1417,1553;PJM:1748,2608
NC|Washington|PJM
NC|Watauga|DUK:99,1824;TVA:1798
NC|Wayne|CPLE
NC|Wilkes|DUK
NC|Wilson|CPLE:1266,1417,1982,2231,2301,2343,2353,2385;PJM:1432
NC|Yadkin|DUK
NC|Yancey|CPLW
ND|Adams|MISO:1789;SWPP:2106,2640
ND|Barnes|MISO:199,1841,1870,1913;SWPP:1207,2640
ND|Benson|MISO:1841,1870,1913;SWPP:812,2640
ND|Billings|MISO:1789;SWPP:1518,1741,2057,2640
ND|Bottineau|MISO
ND|Bowman|MISO:1789;SWPP:2106,2640
ND|Burke|MISO:1789;SWPP:166,1801
ND|Burleigh|MISO:1789,1913;SWPP:189,1638,2640
ND|Cass|MISO:199,1841,1873,1913;SWPP:2640
ND|Cavalier|MISO
ND|Dickey|MISO:199,1381,1789,1913;SWPP:2640
ND|Divide|MISO:1789;SWPP:166,1801,2098
ND|Dunn|MISO:1789;SWPP:1741,2057,2640
ND|Eddy|MISO:1841,1870,1913;SWPP:2640
ND|Emmons|MISO:1789;SWPP:189,1638,2640
ND|Foster|MISO:1870,1913;SWPP:2640
ND|Golden Valley|MISO:1789;SWPP:1518,1741,2057,2640
ND|Grand Forks|MISO:932,1841,1873,1913;SWPP:2640
ND|Grant|MISO:1789;SWPP:1792,2640
ND|Griggs|MISO:1841,1870,1913;SWPP:2640
ND|Hettinger|MISO:1789;SWPP:1792,2057,2106
ND|Kidder|MISO:1789,1870,1913;SWPP:189,1638,2640
ND|LaMoure|MISO:199,1381,1789,1913;SWPP:2640
ND|Logan|MISO:1381,1789,1913;SWPP:1638
ND|McHenry|MISO:1742,1848,1873,1913,2439;SWPP:2640
ND|McIntosh|MISO:1381,1789;SWPP:1638
ND|McKenzie|MISO:1789;SWPP:1716,1741,2640
ND|McLean|MISO:1742,1913,2439;SWPP:189,1038,1801,2640
ND|Mercer|MISO:1789;SWPP:68,1139,1741,1792,2057,2640
ND|Morton|MISO:1789;SWPP:1792,2640
ND|Mountrail|MISO:1742,1789,1913,2439;SWPP:166,1801,2640
ND|Nelson|MISO:1841,1913;SWPP:757,2640
ND|Oliver|MISO:1789;SWPP:1792,2057,2640
ND|Pembina|MISO
ND|Pierce|MISO:1848,1870,1913,2439;SWPP:2640
ND|Ramsey|MISO:201,1841,1870,1913;SWPP:2640
ND|Ransom|MISO:199,1381,1913;SWPP:2640
ND|Renville|MISO:1789,1848,1913,2439;SWPP:166
ND|Richland|MISO:199,1381,1789,1913;SWPP:2382
ND|Rolette|MISO
ND|Sargent|MISO:199,1381,1913;SWPP:2640
ND|Sheridan|MISO:1742,1913,2439;SWPP:189
ND|Sioux|MISO:1789;SWPP:1792
ND|Slope|MISO:1789;SWPP:1518,2057,2106,2640
ND|Stark|MISO:1789;SWPP:2057,2640
ND|Steele|MISO:692,1093,1841,1913;SWPP:2640
ND|Stutsman|MISO:1381,1870,1913;SWPP:2640
ND|Towner|MISO:1870,1913;SWPP:2640
ND|Traill|MISO:199,678,1841,1873,1913;SWPP:2640
ND|Walsh|MISO
ND|Ward|MISO:1742,1789,1873,1913,2439;SWPP:166,1801,2640
ND|Wells|MISO:1870,1913,2439;SWPP:2640
ND|Williams|MISO:1789;SWPP:166,1716,1801,2098,2640
NE|Adams|SWPP
NE|Antelope|SWPP
NE|Arthur|SWPW
NE|Banner|SWPW
NE|Blaine|SWPP
NE|Boone|SWPP
NE|Box Butte|SWPP:261,1812,2515;SWPW:234,1877,1951
NE|Boyd|SWPP
NE|Brown|SWPP
NE|Buffalo|SWPP
NE|Burt|SWPP
NE|Butler|SWPP
NE|Cass|SWPP
NE|Cedar|SWPP
NE|Chase|SWPP:707,1768,2145,2597;SWPW:1579
NE|Cherry|BHBA:1667;SWPP:229,1206,1374,1637,1812;SWPW:1667,1877,1951
NE|Cheyenne|SWPW
NE|Clay|SWPP
NE|Colfax|SWPP
NE|Cuming|SWPP
NE|Custer|SWPP
NE|Dakota|SWPP
NE|Dawes|SWPP:1812;SWPW:1836,1877
NE|Dawson|SWPP
NE|Deuel|SWPP:416,1812;SWPW:1579,2647
NE|Dixon|SWPP
NE|Dodge|SWPP
NE|Douglas|SWPP
NE|Dundy|SWPP:324,2145;SWPW:1579,2676
NE|Fillmore|SWPP
NE|Franklin|SWPP
NE|Frontier|SWPP
NE|Furnas|SWPP
NE|Gage|SWPP
NE|Garden|SWPP:1812;SWPW:1951,2647
NE|Garfield|SWPP
NE|Gosper|SWPP
NE|Grant|SWPP:1374;SWPW:1951
NE|Greeley|SWPP
NE|Hall|SWPP
NE|Hamilton|SWPP
NE|Harlan|SWPP
NE|Hayes|SWPP
NE|Hitchcock|SWPP
NE|Holt|SWPP
NE|Hooker|SWPP:1374,2543;SWPW:1951
NE|Howard|SWPP
NE|Jefferson|SWPP
NE|Johnson|SWPP
NE|Kearney|SWPP
NE|Keith|SWPP:1768,1812;SWPW:2647
NE|Keya Paha|SWPP
NE|Kimball|SWPW
NE|Knox|SWPP
NE|Lancaster|SWPP
NE|Lincoln|SWPP
NE|Logan|SWPP
NE|Loup|SWPP
NE|Madison|SWPP
NE|McPherson|SWPP:1374;SWPW:1951
NE|Merrick|SWPP
NE|Morrill|SWPP:261,361,1812;SWPW:234,316,1578,1951,2647
NE|Nance|SWPP
NE|Nemaha|SWPP
NE|Nuckolls|SWPP
NE|Otoe|SWPP
NE|Pawnee|SWPP
NE|Perkins|SWPP:628,1768,1812;SWPW:1579
NE|Phelps|SWPP
NE|Pierce|SWPP
NE|Platte|SWPP
NE|Polk|SWPP
NE|Red Willow|SWPP
NE|Richardson|SWPP
NE|Rock|SWPP
NE|Saline|SWPP
NE|Sarpy|SWPP
NE|Saunders|SWPP
NE|Scotts Bluff|SWPP:861,1812,2540;SWPW:234,600,2054,2530,2675
NE|Seward|SWPP
NE|Sheridan|SWPP:1812;SWPW:1877,1951
NE|Sherman|SWPP
NE|Sioux|SWPP:1812,2540;SWPW:234,1836,1877,1951,2054,2675
NE|Stanton|SWPP
NE|Thayer|SWPP
NE|Thomas|SWPP
NE|Thurston|SWPP
NE|Valley|SWPP
NE|Washington|SWPP
NE|Wayne|SWPP
NE|Webster|SWPP
NE|Wheeler|SWPP
NE|York|SWPP
NH|Belknap|ISNE
NH|Carroll|ISNE
NH|Cheshire|ISNE
NH|Coos|ISNE
NH|Grafton|ISNE
NH|Hillsborough|ISNE
NH|Merrimack|ISNE
NH|Rockingham|ISNE
NH|Strafford|ISNE
NH|Sullivan|ISNE
NJ|Atlantic|PJM
NJ|Bergen|NYIS:2051;PJM:135,2019,2051
NJ|Burlington|PJM
NJ|Camden|PJM
NJ|Cape May|PJM
NJ|Cumberland|PJM
NJ|Essex|PJM
NJ|Gloucester|PJM
NJ|Hudson|PJM
NJ|Hunterdon|PJM
NJ|Mercer|PJM
NJ|Middlesex|PJM
NJ|Monmouth|PJM
NJ|Morris|PJM
NJ|Ocean|PJM
NJ|Passaic|NYIS:2051;PJM:113,1628,2019,2051
NJ|Salem|PJM
NJ|Somerset|PJM
NJ|Sussex|NYIS:2051;PJM:1628,2051,2176
NJ|Union|PJM
NJ|Warren|PJM
NM|Bernalillo|PNM
NM|Catron|PNM:2017,2099,2108;TEPC:1811
NM|Chaves|PNM:219,1911;SWPP:222,1686,2053,2151
NM|Cibola|PNM
NM|Colfax|PNM:1660,2149,2156,2352;PSCO:2028
NM|Curry|PNM:2017;SWPP:1469,2053,2151
NM|De Baca|PNM:219;SWPP:1469,2053
NM|Dona Ana|EPE:1436;PNM:1331,2017
NM|Eddy|EPE:2041;SWPP:222,1686,2151
NM|Grant|PNM:1331,2017;WALC:1418
NM|Guadalupe|PNM:219,1793;SWPP:1469
NM|Harding|PNM:2149,2156;SWPP:1469
NM|Hidalgo|PNM:1331,2017;WALC:1418
NM|Lea|SWPP
NM|Lincoln|PNM
NM|Los Alamos|PNM
NM|Luna|EPE:1436;PNM:1331,2017,2099
NM|McKinley|PACE:1808;PNM:587,1346,2017;WALC:1627
NM|Mora|PNM
NM|Otero|EPE:1436,2041;PNM:1911,2017;SWPP:222
NM|Quay|PNM:2149;SWPP:1469,2151
NM|Rio Arriba|PNM:1660,1871;SWPW:554;WALC:1627
NM|Roosevelt|SWPP
NM|San Juan|PACE:1808;PNM:2017;SWPW:299,554;WALC:1627,2640
NM|San Miguel|PNM:219,1793,2017,2156;SWPP:1469
NM|Sandoval|PNM:219,1346,2017;WALC:1627
NM|Santa Fe|PNM:219,1793,2017;WALC:1627
NM|Sierra|EPE:1436;PNM:1193,2099,2108
NM|Socorro|PNM
NM|Taos|PNM
NM|Torrance|PNM
NM|Union|PNM:2017,2149,2156;SWPP:2391
NM|Valencia|PNM
NV|Carson City|NEVP
NV|Churchill|NEVP
NV|Clark|CISO:2434;NEVP:1323,1816,1915;WALC:14,350,2640
NV|Douglas|NEVP
NV|Elko|BPAT:2023;NEVP:1803,2100,2631
NV|Esmeralda|CISO:2434;NEVP:2100
NV|Eureka|NEVP
NV|Humboldt|BPAT:1558;NEVP:2100
NV|Lander|NEVP
NV|Lincoln|NEVP
NV|Lyon|NEVP
NV|Mineral|NEVP
NV|Nye|CISO:2434;NEVP:1803,1816,2100
NV|Pershing|NEVP
NV|Storey|NEVP
NV|Washoe|CISO:1988;NEVP:2100;PACW:2174
NV|White Pine|NEVP
NY|Albany|NYIS
NY|Allegany|NYIS
NY|Bronx|NYIS
NY|Broome|NYIS
NY|Cattaraugus|NYIS
NY|Cayuga|NYIS
NY|Chautauqua|NYIS
NY|Chemung|NYIS:1827;PJM:1479
NY|Chenango|NYIS
NY|Clinton|NYIS
NY|Columbia|NYIS
NY|Cortland|NYIS
NY|Delaware|NYIS
NY|Dutchess|NYIS
NY|Erie|NYIS
NY|Essex|NYIS
NY|Franklin|NYIS
NY|Fulton|NYIS
NY|Genesee|NYIS
NY|Greene|NYIS
NY|Hamilton|NYIS
NY|Herkimer|NYIS
NY|Jefferson|NYIS
NY|Kings|NYIS
NY|Lewis|NYIS
NY|Livingston|NYIS
NY|Madison|NYIS
NY|Monroe|NYIS
NY|Montgomery|NYIS
NY|Nassau|NYIS
NY|New York|NYIS
NY|Niagara|NYIS
NY|Oneida|NYIS
NY|Onondaga|NYIS
NY|Ontario|NYIS
NY|Orange|NYIS
NY|Orleans|NYIS
NY|Oswego|NYIS
NY|Otsego|NYIS
NY|Putnam|NYIS
NY|Queens|NYIS
NY|Rensselaer|NYIS
NY|Richmond|NYIS
NY|Rockland|NYIS
NY|Saratoga|NYIS
NY|Schenectady|NYIS
NY|Schoharie|NYIS
NY|Schuyler|NYIS
NY|Seneca|NYIS
NY|St Lawrence|NYIS
NY|Steuben|NYIS
NY|Suffolk|ISNE:1480;NYIS:1705,2504
NY|Sullivan|NYIS
NY|Tioga|NYIS:1827;PJM:1479
NY|Tompkins|NYIS
NY|Ulster|NYIS
NY|Warren|NYIS
NY|Washington|NYIS
NY|Wayne|NYIS
NY|Westchester|NYIS
NY|Wyoming|NYIS
NY|Yates|NYIS
OH|Adams|PJM
OH|Allen|PJM
OH|Ashland|PJM
OH|Ashtabula|PJM
OH|Athens|PJM
OH|Auglaize|PJM
OH|Belmont|PJM
OH|Brown|PJM
OH|Butler|PJM
OH|Carroll|PJM
OH|Champaign|PJM
OH|Clark|PJM
OH|Clermont|PJM
OH|Clinton|PJM
OH|Columbiana|PJM
OH|Coshocton|PJM
OH|Crawford|PJM
OH|Cuyahoga|PJM
OH|Darke|PJM
OH|Defiance|PJM
OH|Delaware|PJM
OH|Erie|PJM
OH|Fairfield|PJM
OH|Fayette|PJM
OH|Franklin|PJM
OH|Fulton|PJM
OH|Gallia|PJM
OH|Geauga|PJM
OH|Greene|PJM
OH|Guernsey|PJM
OH|Hamilton|PJM
OH|Hancock|PJM
OH|Hardin|PJM
OH|Harrison|PJM
OH|Henry|PJM
OH|Highland|PJM
OH|Hocking|PJM
OH|Holmes|PJM
OH|Huron|PJM
OH|Jackson|PJM
OH|Jefferson|PJM
OH|Knox|PJM
OH|Lake|PJM
OH|Lawrence|PJM
OH|Licking|PJM
OH|Logan|PJM
OH|Lorain|PJM
OH|Lucas|PJM
OH|Madison|PJM
OH|Mahoning|PJM
OH|Marion|PJM
OH|Medina|PJM
OH|Meigs|PJM
OH|Mercer|PJM
OH|Miami|PJM
OH|Monroe|PJM
OH|Montgomery|PJM
OH|Morgan|PJM
OH|Morrow|PJM
OH|Muskingum|PJM
OH|Noble|PJM
OH|Ottawa|PJM
OH|Paulding|PJM
OH|Perry|PJM
OH|Pickaway|PJM
OH|Pike|PJM
OH|Portage|PJM
OH|Preble|PJM
OH|Putnam|PJM
OH|Richland|PJM
OH|Ross|PJM
OH|Sandusky|PJM
OH|Scioto|PJM
OH|Seneca|PJM
OH|Shelby|PJM
OH|Stark|PJM
OH|Summit|PJM
OH|Trumbull|PJM
OH|Tuscarawas|PJM
OH|Union|PJM
OH|Van Wert|PJM
OH|Vinton|PJM
OH|Warren|PJM
OH|Washington|PJM
OH|Wayne|PJM
OH|Williams|PJM
OH|Wood|PJM
OH|Wyandot|PJM
OK|Adair|AECI:1349,1674;SWPP:42,1149,1863,1899,1919
OK|Alfalfa|SWPP
OK|Atoka|AECI:1653;SWPP:236,1899,1970,2018,2125
OK|Beaver|SWPP
OK|Beckham|SWPP
OK|Blaine|SWPP
OK|Bryan|SWPP
OK|Caddo|SWPP
OK|Canadian|SWPP
OK|Carter|SWPP
OK|Cherokee|AECI:1349,1674;SWPP:1863,1899,1919,2018,2181
OK|Choctaw|SWPP
OK|Cimarron|PNM:2149;SWPP:2391
OK|Cleveland|SWPP
OK|Coal|SWPP
OK|Comanche|SWPP
OK|Cotton|SWPP
OK|Craig|SWPP
OK|Creek|AECI:220,1423;SWPP:181,1603,1899,2018,2308
OK|Custer|SWPP
OK|Delaware|AECI:1674;SWPP:1445,1863,1919,2018
OK|Dewey|SWPP
OK|Ellis|SWPP
OK|Garfield|AECI:220;SWPP:26,239,1643,1899
OK|Garvin|SPA:787;SWPP:1285,1899,1970,2060
OK|Grady|SWPP
OK|Grant|SWPP
OK|Greer|SWPP
OK|Harmon|SWPP
OK|Harper|SWPP
OK|Haskell|AECI:1349;SWPP:1899,2018
OK|Hughes|SWPP
OK|Jackson|SWPP
OK|Jefferson|SWPP
OK|Johnston|SWPP
OK|Kay|SWPP
OK|Kingfisher|AECI:733;SWPP:239,1899
OK|Kiowa|SWPP
OK|Latimer|AECI:1349,1653;SWPP:2018
OK|Le Flore|AECI:1349,1653;MISO:2039;SWPP:42,236,1899,2018,2351
OK|Lincoln|AECI:220,1423;SWPP:181,1157,1899,2000
OK|Logan|AECI:220;SWPP:239,955,1899
OK|Love|SWPP
OK|Major|SWPP
OK|Marshall|SWPP
OK|Mayes|AECI:1674;SWPP:1015,1527,1863,2018
OK|McClain|SPA:1017;SWPP:1898,1899,1970,2018,2060
OK|McCurtain|MISO:2039,2140;SWPP:236,2018
OK|McIntosh|AECI:1423;SWPP:181,1899,2018
OK|Murray|SWPP
OK|Muskogee|AECI:1349,1423,1674;SWPP:1899
OK|Noble|AECI:220;SWPP:984,1603,1643,1899
OK|Nowata|AECI:2438;SWPP:1863,2018,2347
OK|Okfuskee|AECI:1423;SWPP:181,1899,2018
OK|Oklahoma|AECI:220;SWPP:181,239,506,1898,1899
OK|Okmulgee|AECI:1423;SWPP:181,1899,2018
OK|Osage|AECI:2438;SWPP:690,979,1003,1110,1603,1643,1899,2018
OK|Ottawa|SWPP
OK|Pawnee|AECI:220;SWPP:980,1603,1899
OK|Payne|AECI:220;SWPP:472,1286,1603,1899,2164
OK|Pittsburg|AECI:1349,1653;SWPP:1899,1970,2018
OK|Pontotoc|SWPP
OK|Pottawatomie|SWPP
OK|Pushmataha|AECI:1653;SWPP:236,2018
OK|Roger Mills|SWPP
OK|Rogers|AECI:1674,2438;SWPP:428,1863,2018
OK|Seminole|AECI:1423;SWPP:181,1899,1970
OK|Sequoyah|AECI:1349;SWPP:42,1068,1899,1919
OK|Stephens|SWPP
OK|Texas|SWPP
OK|Tillman|SWPP
OK|Tulsa|AECI:1423,2438;SWPP:443,1110,1603,1899,2018
OK|Wagoner|AECI:1423,1674;SWPP:1899,2018,2611
OK|Washington|AECI:2438;SWPP:1353,2018
OK|Washita|SWPP
OK|Woods|SWPP
OK|Woodward|SWPP
OR|Baker|BPAT:107,1907;IPCO:1600
OR|Benton|BPAT:1345;PACW:1444,1947
OR|Clackamas|BPAT:107;PGE:182,1995
OR|Clatsop|BPAT:107,1298,2206,2637;PACW:1947
OR|Columbia|BPAT:107,1298,1329,2637;PGE:1995
OR|Coos|BPAT:107,216,303,1351,1407;PACW:1947
OR|Crook|BPAT:107,208,1558;PACW:1947
OR|Curry|BPAT
OR|Deschutes|BPAT:107,208,1558,1766;PACW:1947
OR|Douglas|BPAT:107,216,494,1351,1407,2415;PACW:1444,1947
OR|Gilliam|BPAT:107,1326,2618;PACW:1947
OR|Grant|BPAT:208,1327,1907;IPCO:1600
OR|Harney|BPAT:1558,1907;IPCO:1600
OR|Hood River|BPAT:107,404,1586;PACW:1947
OR|Jackson|PACW
OR|Jefferson|BPAT:107,208,2618;PACW:1947
OR|Josephine|PACW
OR|Klamath|BPAT:107,1766;PACW:1947
OR|Lake|BPAT:107,1558,1766;PACW:1947,2174
OR|Lane|BPAT:87,107,216,538,1123,1345,1407,1679,1766;PACW:1444,1947
OR|Lincoln|BPAT:107,216,1345;PACW:1947
OR|Linn|BPAT:107,208,1345;PACW:1444,1947
OR|Malheur|BPAT:1558;IPCO:1600
OR|Marion|BPAT:107,1345,2069;PACW:1947;PGE:1995
OR|Morrow|BPAT:107,1326,2414;PACW:1947
OR|Multnomah|BPAT:107,404,1329;PACW:1947;PGE:1995
OR|Polk|BPAT:107,863,1345,2069;PACW:1947;PGE:1995
OR|Sherman|BPAT:107,1326,2618;PACW:1947
OR|Tillamook|BPAT:107,2206,2637;PACW:1947
OR|Umatilla|BPAT:107,669,855,1326,1327,1330,2414;PACW:1947
OR|Union|BPAT
OR|Wallowa|BPAT:1305;IPCO:1600;PACW:1947
OR|Wasco|BPAT:107,208,1875,2618;PACW:1947
OR|Washington|BPAT:107,568,2637;PGE:1995
OR|Wheeler|BPAT
OR|Yamhill|BPAT:107,841,2206,2637;PGE:1995
PA|Adams|PJM
PA|Allegheny|PJM
PA|Armstrong|PJM
PA|Beaver|PJM
PA|Bedford|PJM
PA|Berks|PJM
PA|Blair|PJM
PA|Bradford|PJM
PA|Bucks|PJM
PA|Butler|PJM
PA|Cambria|PJM
PA|Cameron|PJM
PA|Carbon|PJM
PA|Centre|PJM
PA|Chester|PJM
PA|Clarion|PJM
PA|Clearfield|PJM
PA|Clinton|PJM
PA|Columbia|PJM
PA|Crawford|PJM
PA|Cumberland|PJM
PA|Dauphin|PJM
PA|Delaware|PJM
PA|Elk|PJM
PA|Erie|PJM
PA|Fayette|PJM
PA|Forest|PJM
PA|Franklin|PJM
PA|Fulton|PJM
PA|Greene|PJM
PA|Huntingdon|PJM
PA|Indiana|PJM
PA|Jefferson|PJM
PA|Juniata|PJM
PA|Lackawanna|PJM
PA|Lancaster|PJM
PA|Lawrence|PJM
PA|Lebanon|PJM
PA|Lehigh|PJM
PA|Luzerne|PJM
PA|Lycoming|PJM
PA|McKean|PJM
PA|Mercer|PJM
PA|Mifflin|PJM
PA|Monroe|PJM
PA|Montgomery|PJM
PA|Montour|PJM
PA|Northampton|PJM
PA|Northumberland|PJM
PA|Perry|PJM
PA|Philadelphia|PJM
PA|Pike|NYIS:1978;PJM:1479,1922
PA|Potter|PJM
PA|Schuylkill|PJM
PA|Snyder|PJM
PA|Somerset|PJM
PA|Sullivan|PJM
PA|Susquehanna|PJM
PA|Tioga|PJM
PA|Union|PJM
PA|Venango|PJM
PA|Warren|PJM
PA|Washington|PJM
PA|Wayne|PJM
PA|Westmoreland|PJM
PA|Wyoming|PJM
PA|York|PJM
RI|Bristol|ISNE
RI|Kent|ISNE
RI|Newport|ISNE
RI|Providence|ISNE
RI|Washington|ISNE
SC|Abbeville|DUK:245,495,1412,1684,1701;SCEG:1405
SC|Aiken|SC:15,1758;SCEG:1405
SC|Allendale|SC:1434,1950;SCEG:1405
SC|Anderson|DUK
SC|Bamberg|SC:58,1316,1434;SCEG:1405
SC|Barnwell|SC:15,1434;SCEG:1405
SC|Beaufort|SC:1950;SCEG:1405
SC|Berkeley|SC:80,1434,2111;SCEG:1405
SC|Calhoun|SC:15,2392;SCEG:1405
SC|Charleston|SC:80;SCEG:1405
SC|Cherokee|DUK
SC|Chester|DUK:1412,1702,2681;SC:1461
SC|Chesterfield|CPLE:1417;SC:1718,1723
SC|Clarendon|CPLE:1417;SC:93,2082
SC|Colleton|SC:1316,1434;SCEG:1405
SC|Darlington|CPLE:1417;SC:1723
SC|Dillon|CPLE:1417;SC:1723
SC|Dorchester|SC:80,1316,1434;SCEG:1405
SC|Edgefield|DUK:1412;SC:15;SCEG:1405
SC|Fairfield|DUK:1412;SC:1461,1829;SCEG:1405,2380
SC|Florence|CPLE:1417;SC:1723,2082
SC|Georgetown|CPLE:1417;SC:599,2082,2111
SC|Greenville|DUK
SC|Greenwood|DUK:1412,1535,1701;SC:15;SCEG:1405
SC|Hampton|SC:1434,1950;SCEG:1405
SC|Horry|CPLE:1417;SC:1588,2111
SC|Jasper|SC:1950;SCEG:1405
SC|Kershaw|CPLE:396,1417;DUK:1412;SC:93,1461,1718,2392
SC|Lancaster|DUK:1412,2681;SC:1718
SC|Laurens|DUK:767,1309,1412,1684;SC:1829
SC|Lee|CPLE:396,1417;SC:93,1723
SC|Lexington|SC:15,1758,1829,2392;SCEG:1405
SC|Marion|CPLE:1417;SC:1723
SC|Marlboro|CPLE:1417;SC:325,1723
SC|McCormick|DUK:1412,1701;SC:15;SCEG:1405,2312
SC|Newberry|DUK:158,917,1412,1684,2333;SC:1758,1829;SCEG:1405
SC|Oconee|DUK
SC|Orangeburg|SC:15,1434,2392;SCEG:952,1405
SC|Pickens|DUK
SC|Richland|SC:1461,1758,2392;SCEG:1405
SC|Saluda|DUK:1412;SC:15,1758;SCEG:1405
SC|Spartanburg|DUK
SC|Sumter|CPLE:396,1417;SC:93,2392
SC|Union|DUK:158,1203,1412,1684,1702;SCEG:1405
SC|Williamsburg|CPLE:1417;SC:2082
SC|York|DUK:158,1045,1412,1702,2681;SC:1461
SD|Aurora|SWPP
SD|Beadle|SWPP
SD|Bennett|BHBA:1667;SWPW:1667
SD|Bon Homme|SWPP
SD|Brookings|MISO:1913;SWPP:286,295,365,1217,1258,1549,1655,2102
SD|Brown|MISO:1789;SWPP:638,662,1673,1859,1866
SD|Brule|SWPP
SD|Buffalo|SWPP
SD|Butte|BHBA:91,172;SWPP:1525;SWPW:172
SD|Campbell|MISO:1789;SWPP:180
SD|Charles Mix|SWPP
SD|Clark|SWPP
SD|Clay|SWPP
SD|Codington|MISO:1913;SWPP:1319,1549,1859,2624,2651
SD|Corson|MISO:1789;SWPP:839,1525,1794
SD|Custer|BHBA:91;SWPP:90
SD|Davison|SWPP
SD|Day|MISO:1789,1913;SWPP:1319,1673,1859,1866
SD|Deuel|MISO:1913;SWPP:1319,1549,1859,2102,2651
SD|Dewey|SWPP
SD|Douglas|SWPP
SD|Edmunds|MISO:1789;SWPP:1460,1859,1866
SD|Fall River|BHBA:91;SWPP:90;SWPW:1836
SD|Faulk|MISO:1789;SWPP:1380,1460,1859,1866
SD|Grant|MISO:333,1789,1913;SWPP:1319,1549,2651
SD|Gregory|SWPP
SD|Haakon|SWPP
SD|Hamlin|MISO:1913;SWPP:372,534,1319,1549,1655,1859,2102
SD|Hand|SWPP
SD|Hanson|MISO:1873;SWPP:209,1859,2125
SD|Harding|MISO:1789;SWPP:1525,2124
SD|Hughes|SWPP
SD|Hutchinson|MISO:1873;SWPP:1408,1859,2125
SD|Hyde|SWPP
SD|Jackson|BHBA:1667;SWPP:2634,2639;SWPW:1667
SD|Jerauld|SWPP
SD|Jones|SWPP
SD|Kingsbury|MISO:301,1913;SWPP:286,1319,1380,1655,1859,2102
SD|Lake|MISO:814,1873,1913;SWPP:2102,2125
SD|Lawrence|BHBA:91,172;SWPP:90;SWPW:172
SD|Lincoln|MISO:1762,1873;SWPP:330,1303,2125
SD|Lyman|SWPP
SD|Marshall|MISO:1913;SWPP:1673,1859,1866,2296,2382
SD|McCook|MISO:1873;SWPP:2102,2125
SD|McPherson|MISO:1789;SWPP:1460,1866
SD|Meade|BHBA:91,172;SWPP:90,548,1525,2639;SWPW:172
SD|Mellette|BHBA:1667;SWPP:229,2056,2634;SWPW:1667
SD|Miner|MISO:697,1873;SWPP:209,1380,2102,2125
SD|Minnehaha|MISO:1109,1873;SWPP:2102,2125
SD|Moody|MISO:559,1873,1913;SWPP:444,2102
SD|Oglala Lakota|BHBA:1667;SWPP:90,1812,2639;SWPW:1667
SD|Pennington|BHBA:91;SWPP:90,2639
SD|Perkins|MISO:1789;SWPP:1525
SD|Potter|MISO:1789;SWPP:180
SD|Roberts|MISO:1789,1913;SWPP:1319,1673,2382,2651
SD|Sanborn|MISO:1873;SWPP:209,1380,1859
SD|Spink|SWPP
SD|Stanley|SWPP
SD|Sully|SWPP
SD|Todd|BHBA:1667;SWPP:229;SWPW:1667
SD|Tripp|SWPP
SD|Turner|MISO:1873;SWPP:975,1303,1859,2102,2125
SD|Union|MISO:1762;SWPP:330,516,1303,2125,2416
SD|Walworth|MISO:1789;SWPP:180
SD|Yankton|SWPP
SD|Ziebach|SWPP
TN|Anderson|TVA
TN|Bedford|TVA
TN|Benton|TVA
TN|Bledsoe|TVA
TN|Blount|TVA
TN|Bradley|TVA
TN|Campbell|PJM:1372;TVA:433,717,746
TN|Cannon|TVA
TN|Carroll|TVA
TN|Carter|TVA
TN|Cheatham|TVA
TN|Chester|TVA
TN|Claiborne|PJM:1372;TVA:746,1999
TN|Clay|TVA
TN|Cocke|TVA
TN|Coffee|TVA
TN|Crockett|TVA
TN|Cumberland|TVA
TN|Davidson|TVA
TN|DeKalb|TVA
TN|Decatur|TVA
TN|Dickson|TVA
TN|Dyer|TVA
TN|Fayette|TVA
TN|Fentress|TVA
TN|Franklin|TVA
TN|Gibson|TVA
TN|Giles|TVA
TN|Grainger|TVA
TN|Greene|TVA
TN|Grundy|TVA
TN|Hamblen|TVA
TN|Hamilton|TVA
TN|Hancock|TVA
TN|Hardeman|TVA
TN|Hardin|TVA
TN|Hawkins|PJM:1656;TVA:1584,1999
TN|Haywood|TVA
TN|Henderson|TVA
TN|Henry|TVA
TN|Hickman|TVA
TN|Houston|TVA
TN|Humphreys|TVA
TN|Jackson|TVA
TN|Jefferson|TVA
TN|Johnson|TVA
TN|Knox|TVA
TN|Lake|TVA
TN|Lauderdale|TVA
TN|Lawrence|TVA
TN|Lewis|TVA
TN|Lincoln|TVA
TN|Loudon|TVA
TN|Macon|TVA
TN|Madison|TVA
TN|Marion|TVA
TN|Marshall|TVA
TN|Maury|TVA
TN|McMinn|TVA
TN|McNairy|TVA
TN|Meigs|TVA
TN|Monroe|TVA
TN|Montgomery|TVA
TN|Moore|TVA
TN|Morgan|TVA
TN|Obion|TVA
TN|Overton|TVA
TN|Perry|TVA
TN|Pickett|PJM:2117;TVA:2427,2610
TN|Polk|TVA
TN|Putnam|TVA
TN|Rhea|TVA
TN|Roane|TVA
TN|Robertson|TVA
TN|Rutherford|TVA
TN|Scott|PJM:2117;TVA:1985,2610
TN|Sequatchie|TVA
TN|Sevier|TVA
TN|Shelby|TVA
TN|Smith|TVA
TN|Stewart|TVA
TN|Sullivan|PJM:1656;TVA:362,515,1631
TN|Sumner|TVA
TN|Tipton|MISO:1449;TVA:462,2147
TN|Trousdale|TVA
TN|Unicoi|TVA
TN|Union|TVA
TN|Van Buren|TVA
TN|Warren|TVA
TN|Washington|PJM:1656;TVA:515,1631,2258
TN|Wayne|TVA
TN|Weakley|TVA
TN|White|TVA
TN|Williamson|TVA
TN|Wilson|TVA
TX|Anderson|ERCO
TX|Andrews|ERCO:1901;SWPP:1719,2151
TX|Angelina|ERCO:1590,1901;MISO:1622,2073
TX|Aransas|ERCO
TX|Archer|ERCO:3,1494,1613,1901,2195,2393;SWPP:2146
TX|Armstrong|ERCO:1533;SWPP:2151,2178
TX|Atascosa|ERCO
TX|Austin|ERCO
TX|Bailey|SWPP
TX|Bandera|ERCO
TX|Bastrop|ERCO
TX|Baylor|ERCO:3,1092,1901,2195,2393;SWPP:2146
TX|Bee|ERCO
TX|Bell|ERCO
TX|Bexar|ERCO
TX|Blanco|ERCO
TX|Borden|ERCO:82,1901;SWPP:1719,2151
TX|Bosque|ERCO
TX|Bowie|MISO:2140;SWPP:151,2150
TX|Brazoria|ERCO
TX|Brazos|ERCO:371,441,1760,1810,2194;MISO:1453
TX|Brewster|ERCO
TX|Briscoe|ERCO:3,1695;SWPP:2151,2178
TX|Brooks|ERCO
TX|Brown|ERCO
TX|Burleson|ERCO:65,102,371;MISO:389,1453
TX|Burnet|ERCO
TX|Caldwell|ERCO
TX|Calhoun|ERCO
TX|Callahan|ERCO
TX|Cameron|ERCO
TX|Camp|SWPP
TX|Carson|SWPP
TX|Cass|MISO:2140;SWPP:151,2150,2430
TX|Castro|SWPP
TX|Chambers|ERCO:205;MISO:1453
TX|Cherokee|ERCO
TX|Childress|ERCO:3,1533,1695,2119;SWPP:1557,2119,2150
TX|Clay|ERCO
TX|Cochran|SWPP
TX|Coke|ERCO
TX|Coleman|ERCO
TX|Collin|ERCO
TX|Collingsworth|ERCO:1533,1695;SWPP:2150
TX|Colorado|ERCO
TX|Comal|ERCO
TX|Comanche|ERCO
TX|Concho|ERCO
TX|Cooke|ERCO
TX|Coryell|ERCO
TX|Cottle|ERCO:3,1695,2119;SWPP:2119,2151
TX|Crane|ERCO
TX|Crockett|ERCO
TX|Crosby|ERCO:1695,2119;SWPP:2119,2151
TX|Culberson|EPE:1436;ERCO:1901,2041
TX|Dallam|PNM:2149;SWPP:2042,2151,2391
TX|Dallas|ERCO
TX|Dawson|ERCO:1901;SWPP:1719,2151
TX|DeWitt|ERCO
TX|Deaf Smith|SWPP
TX|Delta|ERCO
TX|Denton|ERCO
TX|Dickens|ERCO:3,1695,2119;SWPP:2119
TX|Dimmit|ERCO
TX|Donley|ERCO:1533,1695;SWPP:2150,2151
TX|Duval|ERCO
TX|Eastland|ERCO
TX|Ector|ERCO:614,1901;SWPP:2151
TX|Edwards|ERCO
TX|El Paso|EPE:1436;ERCO:2041
TX|Ellis|ERCO
TX|Erath|ERCO
TX|Falls|ERCO:1568,1810,1901;MISO:1453
TX|Fannin|ERCO
TX|Fayette|ERCO
TX|Fisher|ERCO
TX|Floyd|ERCO:1695,2119;SWPP:564,2119,2151
TX|Foard|ERCO:3,2119,2393;SWPP:2119,2146,2151
TX|Fort Bend|ERCO
TX|Franklin|ERCO:1469,2195;SWPP:151,2150,2670
TX|Freestone|ERCO
TX|Frio|ERCO
TX|Gaines|ERCO:1901;SWPP:1686,1719,2151
TX|Galveston|ERCO:205,2195;MISO:1453
TX|Garza|ERCO:82,2119;SWPP:1719,2119,2151
TX|Gillespie|ERCO
TX|Glasscock|ERCO
TX|Goliad|ERCO
TX|Gonzales|ERCO
TX|Gray|ERCO:1533;SWPP:2150,2151
TX|Grayson|ERCO
TX|Gregg|SWPP
TX|Grimes|ERCO:1760,2074;MISO:1453
TX|Guadalupe|ERCO
TX|Hale|ERCO:1695,2119;SWPP:1678,2119,2151,2178
TX|Hall|ERCO:3,1695,2119;SWPP:2119,2150
TX|Hamilton|ERCO
TX|Hansford|SWPP
TX|Hardeman|ERCO:3,2119;SWPP:1557,2119,2146
TX|Hardin|MISO
TX|Harris|ERCO:205,2074;MISO:1453
TX|Harrison|SWPP
TX|Hartley|PNM:2149;SWPP:2042,2151
TX|Haskell|ERCO
TX|Hays|ERCO
TX|Hemphill|ERCO:1533;SWPP:1855,2151
TX|Henderson|ERCO
TX|Hidalgo|ERCO
TX|Hill|ERCO
TX|Hockley|ERCO:2119;SWPP:1678,1719,2119,2151
TX|Hood|ERCO
TX|Hopkins|ERCO:1469,1901;SWPP:2150,2670
TX|Houston|ERCO:1590,1901;MISO:1453
TX|Howard|ERCO:1901;SWPP:1719
TX|Hudspeth|EPE:1436;ERCO:2041
TX|Hunt|ERCO
TX|Hutchinson|SWPP
TX|Irion|ERCO
TX|Jack|ERCO
TX|Jackson|ERCO
TX|Jasper|MISO
TX|Jeff Davis|ERCO
TX|Jefferson|MISO
TX|Jim Hogg|ERCO
TX|Jim Wells|ERCO
TX|Johnson|ERCO
TX|Jones|ERCO
TX|Karnes|ERCO
TX|Kaufman|ERCO
TX|Kendall|ERCO
TX|Kenedy|ERCO
TX|Kent|ERCO:3,82,1901,2119;SWPP:2119
TX|Kerr|ERCO
TX|Kimble|ERCO
TX|King|ERCO:3,2119,2393;SWPP:2119
TX|Kinney|ERCO
TX|Kleberg|ERCO
TX|Knox|ERCO
TX|La Salle|ERCO
TX|Lamar|ERCO
TX|Lamb|ERCO:2119;SWPP:55,1678,2119,2151
TX|Lampasas|ERCO
TX|Lavaca|ERCO
TX|Lee|ERCO
TX|Leon|ERCO:1590,1810,1901;MISO:1453
TX|Liberty|ERCO:205;MISO:784,1453,2073
TX|Limestone|ERCO:1809,1810,1901;MISO:1453
TX|Lipscomb|SWPP
TX|Live Oak|ERCO
TX|Llano|ERCO
TX|Loving|ERCO
TX|Lubbock|ERCO:803,2119;SWPP:1719,2119,2151
TX|Lynn|ERCO:1901,2119;SWPP:1719,2119,2151
TX|Madison|ERCO:1590,1760,1810;MISO:1453
TX|Marion|SWPP
TX|Martin|ERCO:1901;SWPP:1719
TX|Mason|ERCO
TX|Matagorda|ERCO
TX|Maverick|ERCO
TX|McCulloch|ERCO
TX|McLennan|ERCO
TX|McMullen|ERCO
TX|Medina|ERCO
TX|Menard|ERCO
TX|Midland|ERCO:1901;SWPP:2151
TX|Milam|ERCO:65,102,1568,1901;MISO:1453
TX|Mills|ERCO
TX|Mitchell|ERCO
TX|Montague|ERCO
TX|Montgomery|ERCO:205,1760,2074;MISO:1453,2073
TX|Moore|SWPP
TX|Morris|SWPP
TX|Motley|ERCO:3,1695,2119;SWPP:2119,2151
TX|Nacogdoches|ERCO:227,1901;MISO:1391;SWPP:2062
TX|Navarro|ERCO
TX|Newton|MISO
TX|Nolan|ERCO
TX|Nueces|ERCO
TX|Ochiltree|SWPP
TX|Oldham|SWPP
TX|Orange|MISO
TX|Palo Pinto|ERCO
TX|Panola|MISO:1391;SWPP:1952,2062,2150
TX|Parker|ERCO
TX|Parmer|SWPP
TX|Pecos|ERCO
TX|Polk|MISO
TX|Potter|SWPP
TX|Presidio|ERCO
TX|Rains|ERCO:1469,2195;SWPP:2150,2670
TX|Randall|ERCO:1533;SWPP:2151,2178
TX|Reagan|ERCO
TX|Real|ERCO
TX|Red River|ERCO:1677,1901,2195;SWPP:151,2150
TX|Reeves|ERCO
TX|Refugio|ERCO
TX|Roberts|ERCO:1533;SWPP:1855,2151
TX|Robertson|ERCO:371,661,1810,2195;MISO:1453
TX|Rockwall|ERCO
TX|Runnels|ERCO
TX|Rusk|ERCO:227,1901;MISO:1391;SWPP:2062,2150,2430
TX|Sabine|MISO
TX|San Augustine|MISO
TX|San Jacinto|MISO
TX|San Patricio|ERCO
TX|San Saba|ERCO
TX|Schleicher|ERCO
TX|Scurry|ERCO
TX|Shackelford|ERCO
TX|Shelby|ERCO:1182;MISO:1391;SWPP:2062,2150
TX|Sherman|SWPP
TX|Smith|ERCO:227,1901;SWPP:2150,2430,2670
TX|Somervell|ERCO
TX|Starr|ERCO
TX|Stephens|ERCO
TX|Sterling|ERCO
TX|Stonewall|ERCO:3,82,2119,2393;SWPP:2119
TX|Sutton|ERCO
TX|Swisher|ERCO:1695;SWPP:1194,2151,2178
TX|Tarrant|ERCO
TX|Taylor|ERCO
TX|Terrell|ERCO
TX|Terry|ERCO:1901;SWPP:367,1719,2151
TX|Throckmorton|ERCO
TX|Titus|ERCO:2195;SWPP:151,2150,2670
TX|Tom Green|ERCO
TX|Travis|ERCO
TX|Trinity|ERCO:1590,1901;MISO:1453,2073
TX|Tyler|MISO
TX|Upshur|SWPP
TX|Upton|ERCO
TX|Uvalde|ERCO
TX|Val Verde|ERCO
TX|Van Zandt|ERCO:1469,1901,2195,2399;SWPP:2150,2670
TX|Victoria|ERCO
TX|Walker|ERCO:1590,1760;MISO:1453,2073
TX|Waller|ERCO:205,665,1760,2074;MISO:1453
TX|Ward|ERCO
TX|Washington|ERCO:102,358,1472;MISO:1453
TX|Webb|ERCO
TX|Wharton|ERCO
TX|Wheeler|ERCO:1533;SWPP:1855,2150,2151
TX|Wichita|ERCO:3,1901;SWPP:513,2146
TX|Wilbarger|ERCO:3,1901,2393;SWPP:2146,2151
TX|Willacy|ERCO
TX|Williamson|ERCO
TX|Wilson|ERCO
TX|Winkler|ERCO
TX|Wise|ERCO
TX|Wood|ERCO:1469,1901;SWPP:2150,2430,2670
TX|Yoakum|SWPP
TX|Young|ERCO
TX|Zapata|ERCO
TX|Zavala|ERCO
UT|Beaver|PACE
UT|Box Elder|BPAT:2023;PACE:156,1947
UT|Cache|PACE
UT|Carbon|PACE
UT|Daggett|SWPW:155,1790;WALC:2640
UT|Davis|PACE
UT|Duchesne|PACE:1947;SWPW:1790
UT|Emery|PACE
UT|Garfield|PACE:1947;SWPW:1509;WALC:2204
UT|Grand|PACE
UT|Iron|PACE:1404,1947,1957,2324;SWPW:1509
UT|Juab|NEVP:1803;PACE:1689,1814,1947
UT|Kane|SWPW
UT|Millard|NEVP:1803;PACE:1404,1476,1641,1747,1947,2284,2321
UT|Morgan|PACE
UT|Piute|PACE:1947;SWPW:1509
UT|Rich|PACE
UT|Salt Lake|PACE:889,1947;WALC:2640
UT|San Juan|PACE:340,1808,1947;SWPW:1446;WALC:2640
UT|Sanpete|PACE
UT|Sevier|PACE:864,1947;SWPW:1509
UT|Summit|PACE:1947;SWPW:155
UT|Tooele|NEVP:1803,2631;PACE:1947
UT|Uintah|PACE:1947;SWPW:1790;WALC:2640
UT|Utah|PACE
UT|Wasatch|PACE:1572,1947;SWPW:1790
UT|Washington|PACE:528,1076,1128,1229,1404,1595,1947;SWPW:1509
UT|Wayne|SWPW
UT|Weber|PACE
VA|Accomack|PJM
VA|Albemarle|PJM
VA|Alexandria City|PJM
VA|Alleghany|PJM
VA|Amelia|PJM
VA|Amherst|PJM
VA|Appomattox|PJM
VA|Arlington|PJM
VA|Augusta|PJM
VA|Bath|PJM
VA|Bedford|PJM
VA|Bedford City|PJM
VA|Bland|PJM
VA|Botetourt|PJM
VA|Bristol City|PJM:2608;TVA:157
VA|Brunswick|PJM
VA|Buchanan|PJM
VA|Buckingham|PJM
VA|Buena Vista City|PJM
VA|Campbell|PJM
VA|Caroline|PJM
VA|Carroll|PJM
VA|Charles City|PJM
VA|Charlotte|PJM
VA|Charlottesville City|PJM
VA|Chesapeake City|PJM
VA|Chesterfield|PJM
VA|Clarke|PJM
VA|Colonial Heights City|PJM
VA|Covington City|PJM
VA|Craig|PJM
VA|Culpeper|PJM
VA|Cumberland|PJM
VA|Danville City|PJM
VA|Dickenson|LGEE:1649;PJM:38
VA|Dinwiddie|PJM
VA|Emporia City|PJM
VA|Essex|PJM
VA|Fairfax|PJM
VA|Fairfax City|PJM
VA|Falls Church City|PJM
VA|Fauquier|PJM
VA|Floyd|PJM
VA|Fluvanna|PJM
VA|Franklin|PJM
VA|Franklin City|PJM
VA|Frederick|PJM
VA|Fredericksburg City|PJM
VA|Giles|PJM
VA|Gloucester|PJM
VA|Goochland|PJM
VA|Grayson|PJM
VA|Greene|PJM
VA|Greensville|PJM
VA|Halifax|PJM
VA|Hampton City|PJM
VA|Hanover|PJM
VA|Harrisonburg City|PJM
VA|Henrico|PJM
VA|Henry|PJM
VA|Highland|PJM
VA|Hopewell City|PJM
VA|Isle of Wight|PJM
VA|James City|PJM
VA|King George|PJM
VA|King William|PJM
VA|King and Queen|PJM
VA|Lancaster|PJM
VA|Lee|LGEE:1649;TVA:1999
VA|Lexington City|PJM
VA|Loudoun|PJM
VA|Louisa|PJM
VA|Lunenburg|PJM
VA|Madison|PJM
VA|Manassas City|PJM
VA|Manassas Park City|PJM
VA|Martinsville City|PJM
VA|Mathews|PJM
VA|Mecklenburg|PJM
VA|Middlesex|PJM
VA|Montgomery|PJM
VA|Nelson|PJM
VA|New Kent|PJM
VA|Newport News City|PJM
VA|Norfolk City|PJM
VA|Northampton|PJM
VA|Northumberland|PJM
VA|Norton City|LGEE
VA|Nottoway|PJM
VA|Orange|PJM
VA|Page|PJM
VA|Patrick|PJM
VA|Petersburg City|PJM
VA|Pittsylvania|PJM
VA|Poquoson City|PJM
VA|Portsmouth City|PJM
VA|Powhatan|PJM
VA|Prince Edward|PJM
VA|Prince George|PJM
VA|Prince William|PJM
VA|Pulaski|PJM
VA|Radford City|PJM
VA|Rappahannock|PJM
VA|Richmond|PJM
VA|Richmond City|PJM
VA|Roanoke|PJM
VA|Rockbridge|PJM
VA|Rockingham|PJM
VA|Russell|LGEE:1649;PJM:38
VA|Salem City|PJM
VA|Scott|LGEE:1649;PJM:38;TVA:157,1999
VA|Shenandoah|PJM
VA|Smyth|PJM
VA|Southampton|PJM
VA|Spotsylvania|PJM
VA|Stafford|PJM
VA|Staunton City|PJM
VA|Suffolk City|PJM
VA|Surry|PJM
VA|Sussex|PJM
VA|Tazewell|PJM
VA|Virginia Beach City|PJM
VA|Warren|PJM
VA|Washington|PJM:38;TVA:157
VA|Waynesboro City|PJM
VA|Westmoreland|PJM
VA|Williamsburg City|PJM
VA|Winchester City|PJM
VA|Wise|LGEE:1649;PJM:38;TVA:1999
VA|Wythe|PJM
VA|York|PJM
VT|Addison|ISNE
VT|Bennington|ISNE
VT|Caledonia|ISNE
VT|Chittenden|ISNE
VT|Essex|ISNE
VT|Franklin|ISNE
VT|Grand Isle|ISNE
VT|Lamoille|ISNE
VT|Orange|ISNE
VT|Orleans|ISNE
VT|Rutland|ISNE
VT|Washington|ISNE
VT|Windham|ISNE
VT|Windsor|ISNE
WA|Adams|AVA:51;BPAT:81,107,1606;GCPD:1944
WA|Asotin|AVA:51,1305;BPAT:1606,1923
WA|Benton|BPAT:79,107,1032,1924,1935;PACW:1947
WA|Chelan|BPAT:107;CHPD:1925
WA|Clallam|BPAT
WA|Clark|BPAT
WA|Columbia|BPAT:1330,1606;PACW:1947
WA|Cowlitz|BPAT:107,1928,1936;PACW:1947
WA|Douglas|BPAT:107,460,1815;DOPD:1929;GCPD:1944
WA|Ferry|AVA:51;BPAT:107,1815,1930
WA|Franklin|BPAT
WA|Garfield|AVA:1305;BPAT:1606;PACW:1947
WA|Grant|AVA:51;BPAT:81,107,460;GCPD:1944
WA|Grays Harbor|BPAT
WA|Island|BPAT:1941;PSEI:2020
WA|Jefferson|BPAT
WA|King|BPAT:107,854,2186;CHPD:1925;PSEI:2020;SCL:1087;TPWR:1171
WA|Kitsap|BPAT:107,1946,1967;PSEI:2020
WA|Kittitas|BPAT:107,520,1934;CHPD:1925;GCPD:1944;PSEI:2020
WA|Klickitat|BPAT
WA|Lewis|BPAT:79,107,412,1932,1936;TPWR:1171
WA|Lincoln|AVA:51;BPAT:81,107,1606;GCPD:1944
WA|Mason|BPAT:1937,1946;TPWR:1171
WA|Okanogan|BPAT:107,460,1815,1895,1930;CHPD:1925;DOPD:1938
WA|Pacific|BPAT
WA|Pend Oreille|AVA:51,1939;BPAT:107,1868
WA|Pierce|BPAT:107,854,1443,1676,1894,1936,1946,1956,1967,2186,2254,2354;PSEI:2020;TPWR:1171,2339
WA|San Juan|BPAT
WA|Skagit|BPAT:107;PSEI:2020
WA|Skamania|BPAT
WA|Snohomish|BPAT
WA|Spokane|AVA:51,421,1662,1780;BPAT:107,1606,2437
WA|Stevens|AVA:51,424;BPAT:107,1606
WA|Thurston|BPAT:107,412,1932,1936,2186;PSEI:2020
WA|Wahkiakum|BPAT
WA|Walla Walla|BPAT:107,1330,1606;PACW:1947
WA|Whatcom|BPAT:107,338,1943;PSEI:1162,2020
WA|Whitman|AVA:51,1305;BPAT:81,1606
WA|Yakima|BPAT:79,107,1935,2677;PACW:1947
WI|Adams|MISO
WI|Ashland|MISO
WI|Barron|MISO
WI|Bayfield|MISO
WI|Brown|MISO
WI|Buffalo|MISO
WI|Burnett|MISO
WI|Calumet|MISO
WI|Chippewa|MISO
WI|Clark|MISO
WI|Columbia|MISO
WI|Crawford|MISO
WI|Dane|MISO
WI|Dodge|MISO
WI|Door|MISO
WI|Douglas|MISO
WI|Dunn|MISO
WI|Eau Claire|MISO
WI|Florence|MISO
WI|Fond Du Lac|MISO
WI|Forest|MISO
WI|Grant|MISO
WI|Green|MISO
WI|Green Lake|MISO
WI|Iowa|MISO
WI|Iron|MISO
WI|Jackson|MISO
WI|Jefferson|MISO
WI|Juneau|MISO
WI|Kenosha|MISO
WI|Kewaunee|MISO
WI|La Crosse|MISO
WI|Lafayette|MISO
WI|Langlade|MISO
WI|Lincoln|MISO
WI|Manitowoc|MISO
WI|Marathon|MISO
WI|Marinette|MISO
WI|Marquette|MISO
WI|Menominee|MISO
WI|Milwaukee|MISO
WI|Monroe|MISO
WI|Oconto|MISO
WI|Oneida|MISO
WI|Outagamie|MISO
WI|Ozaukee|MISO
WI|Pepin|MISO
WI|Pierce|MISO
WI|Polk|MISO
WI|Portage|MISO
WI|Price|MISO
WI|Racine|MISO
WI|Richland|MISO
WI|Rock|MISO
WI|Rusk|MISO
WI|Sauk|MISO
WI|Sawyer|MISO
WI|Shawano|MISO
WI|Sheboygan|MISO
WI|St Croix|MISO
WI|Taylor|MISO
WI|Trempealeau|MISO
WI|Vernon|MISO
WI|Vilas|MISO
WI|Walworth|MISO
WI|Washburn|MISO
WI|Washington|MISO
WI|Waukesha|MISO
WI|Waupaca|MISO
WI|Waushara|MISO
WI|Winnebago|MISO
WI|Wood|MISO
WV|Barbour|PJM
WV|Berkeley|PJM
WV|Boone|PJM
WV|Braxton|PJM
WV|Brooke|PJM
WV|Cabell|PJM
WV|Calhoun|PJM
WV|Clay|PJM
WV|Doddridge|PJM
WV|Fayette|PJM
WV|Gilmer|PJM
WV|Grant|PJM
WV|Greenbrier|PJM
WV|Hampshire|PJM
WV|Hancock|PJM
WV|Hardy|PJM
WV|Harrison|PJM
WV|Jackson|PJM
WV|Jefferson|PJM
WV|Kanawha|PJM
WV|Lewis|PJM
WV|Lincoln|PJM
WV|Logan|PJM
WV|Marion|PJM
WV|Marshall|PJM
WV|Mason|PJM
WV|McDowell|PJM
WV|Mercer|PJM
WV|Mineral|PJM
WV|Mingo|PJM
WV|Monongalia|PJM
WV|Monroe|PJM
WV|Morgan|PJM
WV|Nicholas|PJM
WV|Ohio|PJM
WV|Pendleton|PJM
WV|Pleasants|PJM
WV|Pocahontas|PJM
WV|Preston|PJM
WV|Putnam|PJM
WV|Raleigh|PJM
WV|Randolph|PJM
WV|Ritchie|PJM
WV|Roane|PJM
WV|Summers|PJM
WV|Taylor|PJM
WV|Tucker|PJM
WV|Tyler|PJM
WV|Upshur|PJM
WV|Wayne|PJM
WV|Webster|PJM
WV|Wetzel|PJM
WV|Wirt|PJM
WV|Wood|PJM
WV|Wyoming|PJM
WY|Albany|BHBA:231;PACE:1947;SWPW:190,1578,2640,2649
WY|Big Horn|PACE:478,1947,2225;SWPW:85,1510,1577,2640
WY|Campbell|BHBA:91,1998;SWPW:603,1998
WY|Carbon|PACE:1947;PSCO:2678;SWPW:190,1577,2640
WY|Converse|PACE:1947;SWPW:1836,2640
WY|Crook|BHBA:91,1998;SWPW:603,1998,2124
WY|Fremont|PACE:1767,1947;SWPW:1577,2640
WY|Goshen|SWPW
WY|Hot Springs|PACE:1947;SWPW:1577,2640
WY|Johnson|BHBA:1998;PACE:1947;SWPW:85,1577,1789,1998
WY|Laramie|BHBA:231;SWPW:994,1578,2640,2649,2675
WY|Lincoln|BPAT:1715;PACE:1947;SWPW:155,2640
WY|Natrona|PACE:1947;SWPW:1577,2640
WY|Niobrara|SWPW
WY|Park|NWMT:73,1860;PACE:1947,2659;SWPW:85,435,1008,1510,1577,2640
WY|Platte|PACE:1947;SWPW:1836,2277,2375,2640,2649,2675
WY|Sheridan|BHBA:1998;NWMT:84;SWPW:85,1789,1998
WY|Sublette|BPAT:1715;PACE:1947
WY|Sweetwater|PACE:1947;SWPW:155,2640
WY|Teton|BPAT:1464,1715;NWMT:1860;SWPW:1577
WY|Uinta|PACE:1947;SWPW:155
WY|Washakie|PACE:1947;SWPW:85,1577,2640
WY|Weston|BHBA:91,1998;SWPW:1836,1998
`;

let utilities: readonly UtilityRow[] | undefined;

/** Every utility. Parsed on the first call. */
export function utilityRows(): readonly UtilityRow[] {
  utilities ??= UTILITIES.trim()
    .split('\n')
    .map((line) => {
      const [name = '', authorities = ''] = line.split('|');
      return { name, authorities: authorities.split(',') };
    });
  return utilities;
}

let rows: readonly CountyRow[] | undefined;

/** Every county. Parsed on the first call. */
export function countyRows(): readonly CountyRow[] {
  if (rows) return rows;
  const names = utilityRows().map(({ name }) => name);
  rows = COUNTIES.trim()
    .split('\n')
    .map((line) => {
      const [state = '', county = '', authorities = ''] = line.split('|');
      return {
        state,
        county,
        authorities: authorities.split(';').map((entry) => {
          const [authority = '', utilities] = entry.split(':');
          return {
            authority,
            utilities: utilities?.split(',').map((position) => names[Number(position)] ?? '') ?? [],
          };
        }),
      };
    });
  return rows;
}
