/**
 * @fileoverview The balancing authorities that serve each county of the Lower 48 and the District of
 * Columbia, from Form EIA-861. Written by `scripts/build-place-data.ts`: change that, not this file.
 * @module services/places/data/counties.data
 */

import type { CountyRow } from '@/services/places/types.js';

/** The year the utilities reported for. */
export const COUNTY_DATA_YEAR = 2025;

/** One name a line, for the utilities in counties that have several authorities. */
const UTILITIES = `
4-County Electric Power Assn
AEP Texas North Company
AES Indiana
ALLETE, Inc.
Access Energy Coop
Adrian Public Utilities Comm
Agralite Electric Coop
Aha Macav Power Service
Aiken Electric Coop Inc
Ajo Improvement Co
Ak-Chin Electric Utility Authority
Alabama Power Co
Alameda Municipal Power
Albemarle Electric Member Corp
Albertville Municipal Utilities Board (AL)
Alfalfa Electric Coop, Inc
Allamakee-Clayton El Coop, Inc
Ameren Illinois Company
Amicalola Electric Member Corp
Anza Electric Coop Inc
Appalachian Power Co
Arab Electric Coop Inc
Arizona Public Service Co
Arkansas Valley Elec Coop Corp
Atchison-Holt Electric Coop
Atlantic Municipal Utilities (IA)
Avista Corp
Bailey County Elec Coop Assn
Bamberg Board of Public Works
Bancroft Municipal Utilities
Barbourville Utility Comm
Barry Electric Coop
Bartlett Electric Coop, Inc
Barton County Elec Coop, Inc
Basin Electric Power Coop
Beaches Energy Services
Bear Valley Electric Service
Beartooth Electric Coop, Inc
Beauregard Electric Coop, Inc
Benton Rural Electric Assn
Berkeley Electric Coop Inc
Big Bend Electric Coop, Inc
Big Country Electric Coop, Inc
Big Flat Electric Coop Inc
Big Horn County Elec Coop, Inc
Big Horn Rural Electric Co
Blachly-Lane County Coop El Assn
Black Hills Colorado Electric, LLC
Black Hills Electric Coop, Inc
Black Hills Power, Inc.
Black River Electric Coop
Black River Electric Coop, Inc
Blue Grass Energy Coop Corp
Blue Ridge Elec Member Corp
Blue Ridge Mountain EMC
Bluebonnet Electric Coop, Inc
Bonneville Power Administration
Boone County Rural EMC
Boone Electric Coop
Boone Valley Electric Coop
Borough of Butler
Borough of Park Ridge
Bowie-Cass Electric Coop, Inc
Bremen Electric Light & Power Co
Bridger Valley Elec Assn, Inc
Brigham City Corporation
Bristol Virginia Utilities
Broad River Electric Coop, Inc
Brunswick Electric Member Corp
Buckeye Water C&D District
Burke-Divide Electric Coop Inc
Butler County Rural Elec Coop
Butte Electric Coop, Inc
CORE Electric Cooperative
Calhoun County Elec Coop Assn
Callaway Electric Cooperative
Cam Wal Electric Coop, Inc
Canadian Valley Elec Coop, Inc
Canby Utility Board
Capital Electric Coop, Inc
Carbon Power & Light, Inc
Carroll Electric Coop Corp
Carroll Electric Member Corp
Carroll-White REMC
Carrollton Board of Public Wks
Carteret-Craven El Member Corp
Cass County Elec Coop Inc
Cass Electric Coop
Cavalier Rural Elec Coop, Inc
Cedar Falls Utilities
CenterPoint Energy
Central Electric Coop Inc
Central Electric Coop, Inc
Central Electric Membership Corp.
Central Electric Power Assn
Central Florida Elec Coop, Inc
Central Florida Tourism Oversight District
Central Georgia El Member Corp
Central Lincoln People's Ut Dt
Central Maine Power Co
Central Missouri Elec Coop Inc
Central New Mexico El Coop, Inc
Central Rural Electric Cooperative, Inc
Central Valley Elec Coop, Inc
Chariton Valley Elec Coop, Inc
Cherokee County Elec Coop Assn
Cherokee Electric Coop
Cherry-Todd Electric Coop, Inc
Cheyenne Light Fuel & Power
Chillicothe Municipal Utils (MO)
Chimney Rock Public Power Dist
Choctaw Electric Coop Inc
Choctawhatche Elec Coop, Inc
Cimarron Electric Coop
Citizens Electric Corporation
City & County of San Francisco
City Utilities of Springfield
City of Abbeville
City of Akron
City of Alachua
City of Albany
City of Albemarle
City of Albion
City of Algona
City of Alliance
City of Alta
City of Alta Vista
City of Alton
City of Anderson
City of Anita
City of Anthon
City of Aplington
City of Arlington
City of Auburn
City of Aurelia
City of Aurora
City of Ava
City of Aztec
City of Azusa
City of Badger
City of Bandon
City of Banning
City of Bardstown
City of Bardwell
City of Barnesville
City of Bartow
City of Bayard
City of Benham
City of Benkelman
City of Bennettsville
City of Benson
City of Benton
City of Berea Municipal Utility
City of Beresford
City of Bessemer Utilities
City of Bethany
City of Big Stone City
City of Biggs
City of Blaine
City of Blakely
City of Blanding
City of Bloomfield
City of Blountstown
City of Bluffton
City of Boulder City
City of Bowling Green
City of Breckenridge
City of Breda
City of Brenham
City of Brewster
City of Bridgeport Utilities
City of Bristol
City of Brookings
City of Brownfield
City of Bryan
City of Bryant
City of Burbank Water and Power
City of Burley
City of Burt
City of Bushnell
City of Butler
City of Caldwell
City of Calhoun
City of California
City of Callender
City of Camden
City of Cameron
City of Carthage
City of Cascade Locks
City of Center
City of Centralia
City of Chappell
City of Chattahoochee
City of Chattanooga
City of Cheney
City of Chewelah
City of Chickamauga
City of Claremore
City of Clewiston
City of Clinton
City of Cody
City of College Station
City of Collins
City of Collinsville
City of Colman
City of Colorado Springs
City of Colton
City of Columbia
City of Columbia City
City of Concord
City of Coon Rapids
City of Corona
City of Corwith
City of Coulee Dam
City of Courtland
City of Covington
City of Crane
City of Cuba
City of Cushing
City of Danville
City of Dayton
City of Deaver
City of Declo
City of Delta
City of Denison
City of Denver
City of Drain
City of Due West
City of East Grand Forks
City of Easton
City of Edmond
City of El Dorado Springs
City of Elbow Lake
City of Electra
City of Elizabeth City
City of Elizabethton
City of Elk Point
City of Ellensburg
City of Ellsworth
City of Enterprise
City of Escondido
City of Estelline
City of Estherville
City of Eugene
City of Fairbank
City of Faith
City of Falmouth
City of Farmington
City of Fayette
City of Flandreau
City of Floydada
City of Fonda
City of Forest City
City of Forest Grove
City of Fort Collins
City of Fort Meade
City of Fort Morgan
City of Fosston
City of Fountain
City of Frankfort
City of Fredericksburg
City of Fredericktown
City of Fulton
City of Gallatin
City of Gallup
City of Garrett
City of Gas City
City of Georgetown
City of Gering
City of Gillette
City of Gilman City
City of Glasgow
City of Glendale
City of Glenwood Springs
City of Glidden
City of Goldsmith
City of Graettinger
City of Granite Falls
City of Grant
City of Green Cove Springs
City of Gridley
City of Groton
City of Gunnison
City of Hagerstown
City of Hannibal
City of Harrisonville
City of Hartley
City of Hawarden
City of Healdsburg
City of Hearne
City of Hecla
City of Hempstead
City of Henning
City of Hermann
City of Hermiston
City of Hertford
City of Heyburn
City of Hickman
City of Higginsville
City of Highlands
City of Hillsboro
City of Hinton
City of Holland
City of Homestead
City of Hominy
City of Hope
City of Hopkinsville
City of Howard
City of Idaho Falls
City of Imperial
City of Independence
City of Jackson
City of Jellico
City of Kahoka
City of Kennett
City of Kimballton
City of Kingfisher
City of Kosciusko
City of La Junta
City of La Plata
City of LaFayette
City of LaFollette
City of Lake Mills
City of Lake Park
City of Lake View
City of Lake Worth Beach
City of Lakeland
City of Lakota
City of Lamar
City of Lamoni
City of Larchwood
City of Las Animas
City of Laurens
City of Lawler
City of Leesburg
City of Lehigh
City of Lenox
City of Lewisville
City of Liberal
City of Liberty
City of Lindsay
City of Linneus
City of Livermore
City of Lodi
City of Longmont
City of Loveland
City of Lubbock
City of Lucas
City of Luray
City of Luverne
City of Macon
City of Maddock
City of Madison
City of Malden
City of Manning
City of Mapleton
City of Marathon
City of Marceline
City of Marshall
City of Mayfield Plant Board
City of McLaughlin
City of McMinnville
City of Meadville
City of Memphis
City of Mesa
City of Milan
City of Milford
City of Milton
City of Milton-Freewater
City of Minden
City of Mindenmines
City of Minidoka
City of Mishawaka
City of Mitchell
City of Monett
City of Monmouth
City of Monroe
City of Monroe City
City of Moore Haven
City of Moorhead
City of Moreno Valley
City of Morganton
City of Mount Dora
City of Mount Vernon
City of Mountain View
City of Mt Pleasant
City of Murray
City of Natchitoches
City of Needles
City of Neola
City of New Bern
City of New Hampton
City of New Madrid
City of New Ross
City of Newberry
City of Newburg
City of Nicholasville
City of Nielsville
City of Nixa
City of Northwood
City of Ocala
City of Odessa
City of Oglesby
City of Onawa
City of Orange City
City of Orangeburg
City of Orlando
City of Ortonville
City of Osceola
City of Owensboro
City of Paducah
City of Palmyra
City of Palo Alto
City of Panora
City of Paris
City of Parker
City of Pasadena
City of Paullina
City of Pawhuska
City of Pawnee
City of Pella
City of Perry
City of Peru
City of Philadelphia
City of Piedmont
City of Piggott
City of Pine Bluffs
City of Plummer
City of Pocahontas
City of Ponca City
City of Poplar Bluff
City of Powell
City of Primghar
City of Princeton
City of Providence
City of Pryor
City of Purcell
City of Quincy
City of Readlyn
City of Redding
City of Remsen
City of Renwick
City of Richland
City of Richmond
City of Riverdale
City of Riverside
City of Robersonville
City of Rock Falls
City of Rock Hill
City of Rockford
City of Rockport
City of Rocky Mount
City of Rolla
City of Roseville
City of Round Lake
City of Rupert
City of Rushmore
City of Russell
City of Russellville
City of Safford
City of Salisbury
City of Sallisaw
City of Sanborn
City of Santa Clara
City of Seattle
City of Sergeant Bluff
City of Seymour
City of Sharon
City of Shasta Lake
City of Shelby
City of Sibley
City of Sikeston
City of Sioux Center
City of Sioux Falls
City of Skiatook
City of Slater
City of Soda Springs
City of South Haven
City of Southport
City of Spencer
City of Springfield
City of St George
City of St James
City of St Robert
City of Stanberry
City of Stanhope
City of Stanton
City of Starke
City of Steelville
City of Stilwell
City of Story City
City of Stratford
City of Stroud
City of Stuart
City of Sturgis
City of Sullivan
City of Sumas
City of Sumner
City of Tacoma
City of Tallahassee
City of Tarrant
City of Thayer
City of Timpson
City of Trinidad
City of Truth or Consequences
City of Tulia
City of Tyler
City of Union
City of Valentine
City of Valley City
City of Vandalia
City of Vernon
City of Victorville
City of Volga
City of Wadena
City of Wall Lake
City of Washington
City of Water Valley
City of Wauchula
City of Waynesville
City of Waynetown
City of Webster City
City of Weiser
City of West Bend
City of West Memphis
City of West Plains
City of West Point
City of White
City of Whittemore
City of Williams - AZ
City of Williston
City of Willow Springs
City of Wilson
City of Winnfield
City of Winter Park
City of Winterville
City of Woodbine
City of Woolstock
City of Worthington
City of Wray
City of Wynnewood
City of Yale
City of Yuma
Claiborne Electric Coop, Inc
Clark Energy Coop Inc
Clarke Electric Coop Inc
Clarksville Connected Utilities
Clatskanie Peoples Util Dist
Clay County Electric Coop Corp
Clay Electric Cooperative, Inc
Clay-Union Electric Corp
Clearwater Power Company
Clearwater-Polk Elec Coop Inc
Cleco Power LLC
Clinton Combined Utility Sys
Co-Mo Electric Coop Inc
Coahoma Electric Power Assn
Coast Electric Power Assn
Coastal Electric Coop, Inc
Codington-Clark Elec Coop, Inc
Colorado River Comm of Nevada
Colorado River Indian Irr Proj
Columbia Basin Elec Cooperative, Inc
Columbia Power Coop Assn Inc
Columbia River Peoples Ut Dist
Columbia Rural Elec Assn, Inc
Columbus Electric Coop, Inc
Commonwealth Edison Co
Concordia Electric Coop, Inc
Consolidated Electric Coop
Consumers Energy Co
Consumers Power, Inc
Continental Divide El Coop Inc
Cookson Hills Elec Coop, Inc
Coos-Curry Electric Coop, Inc
Coosa Valley Electric Coop Inc
Copan Public Works Authority
Corbin City Utilities Comm
Corn Belt Energy Corporation
Craighead Electric Coop Corp
Crawford Electric Coop, Inc
Crawfordsville Elec, Lgt & Pwr
Cuivre River Electric Coop Inc
Cullman Electric Coop, Inc
Cullman Power Board
Cumberland Valley Electric, Inc.
Custer Public Power District
DOD USMC Marine Air Ground Combat
DTE Electric Company
Dakota Energy Coop Inc
Dakota Valley Elec Coop Inc
Dalton Utilities
Darlington Light & Power Co
Daviess Martin County R E M C
Decatur County Rural E M C
Deep East Texas Elec Coop Inc
Delta Electric Power Assn
Delta Montrose Electric Assn
Deseret Generation & Tran Coop
Diverse Power Incorporated
Dixie Electric Power Assn
Dixie Escalante R E A, Inc
Dominion Energy South Carolina, Inc
Douglas Electric Coop
Douglas Electric Coop, Inc
Dublin Municipal Electric Util
Duke Energy Carolinas, LLC
Duke Energy Florida, LLC
Duke Energy Indiana, LLC
Duke Energy Kentucky
Duke Energy Progress
Duncan Valley Elec Coop, Inc
East Central Oklahoma Elec Coop Inc
East End Mutual Elec Co Ltd
East Mississippi Elec Pwr Assn
East-Central Iowa Rural Elec Coop
Eastern Illinois Elec Coop
Eastern Iowa Light & Power Coop
Eastern Maine Electric Coop
Edgecombe-Martin County E M C
Edisto Electric Coop, Inc
El Paso Electric Co
Electrical Dist No2 Pinal County
Electrical Dist No3 Pinal County
Electrical Dist No4 Pinal County
Electrical Dist No8 Maricopa
Elmhurst Mutual Power & Light Co
Emerald People's Utility Dist
Empire District Electric Co
Empire Electric Assn, Inc
EnergyUnited Elec Member Corp
Entergy Arkansas LLC
Entergy Louisiana LLC
Entergy Mississippi LLC
Entergy Texas Inc.
Escambia River Elec Coop, Inc
Evergy Metro
Evergy Missouri West
FEM Electric Assn, Inc
Fairfield Electric Coop, Inc
Fall River Rural Elec Coop Inc
Farmers Electric Company, Ltd
Farmers Electric Coop
Farmers Electric Coop, Inc
Farmers Rural Electric Coop Corp
Fayette Electric Coop, Inc
Fayetteville Public Works Commission
Federated Rural Electric Assn
Fergus Electric Coop, Inc
Fillmore City Corporation
First Electric Coop Corp
FirstEnergy Pennsylvania Electric Co
Fishers Island Utility Co Inc
Flathead Electric Coop Inc
Fleming-Mason Energy Coop Inc
Flint Electric Membership Corp
Flora Utilities
Florida Keys El Coop Assn, Inc
Florida Power & Light Co
Florida Public Utilities Co
Fort Belknap Electric Coop Inc
Fort Pierce Utilities Authority
Fort Valley Utility Comm
Franklin Electric Coop
Franklin Rural Electric Coop
Freeborn Mower Electric Cooperative
French Broad Elec Member Corp
Fulton County Rural E M C
Gainesville Regional Utilities
Garkane Energy Coop, Inc
Garland Light & Power Company
Gascosage Electric Coop
Georgia Power Co
Gibson Electric Members Corp
Gila River Indian Utility Authority (GRICUA)
Glacier Electric Coop, Inc
Glades Electric Coop, Inc
Goldenwest Electric Coop, Inc
Gowrie Municipal Utilities
Grady Electric Membership Corp
Grafton Electric
Graham County Electric Coop Inc
Grand Electric Coop, Inc
Grand River Dam Authority
Grand Valley Power
Grayson Rural Electric Coop Corp
Great Lakes Energy Coop
Greenbelt Electric Coop, Inc
Greenville Utilities Comm
Greenwood CPW
Grundy County Rural Elec Coop
Grundy Electric Coop, Inc
Gulf Coast Electric Coop, Inc
Gunnison County Elec Assn.
Guntersville Electric Board
Guthrie County Rural E C A
H-D Electric Coop Inc
Habersham Electric Membership Corp
Halifax Electric Member Corp
Harlan Municipal Utilities
Harmon Electric Assn Inc
Harney Electric Coop, Inc
Harquahala Valley Pwr District
Harrison County Rrl Elec Coop
Havana Power & Light Company
Hawley Public Utilities Comm
Haywood Electric Member Corp
Heart of Texas Electric Coop
Heartland Power Coop
Heartland REMC
Heber Light & Power Company
Henderson City Utility Comm
Hendricks County Rural E M C
Henry County Rural E M C
High Plains Power Inc
High West Energy, Inc
Highline Electric Assn
Hill County Electric Coop, Inc
Hohokam Irr & Drain Dist
Holston Electric Coop, Inc
Holy Cross Electric Assn, Inc
Hood River Electric Coop
Horry Electric Coop Inc
Houlton Water Company
Houston County Elec Coop Inc
Howard Electric Coop
Howell-Oregon Elec Coop, Inc
Hurricane City Power
Idaho County L&P Coop Assn, Inc
Idaho Power Co
Imperial Irrigation District
Indian Electric Coop, Inc
Indiana Michigan Power Co
Inland Power & Light Company
Inter County Energy Coop Corp
Intercounty Electric Coop Assn
Interstate Power and Light Co
Iowa Lakes Electric Coop
J-A-C Electric Coop Inc
JEA
Jackson Energy Coop Corp
Jackson Purchase Energy Corporation
Jasper-Newton Elec Coop, Inc
Jay County Rural E M C
Jemez Mountains Elec Coop, Inc
Jersey Central Power & Lt Co
Jo-Carroll Energy, Inc
Joe Wheeler Elec Member Corp
Johnson City
Jones-Onslow Elec Member Corp
K C Electric Association
KBR Rural Public Power District
KEM Electric Coop Inc
Kandiyohi Power Coop
Kankakee Valley Rural E M C
Kanosh Town Corporation
Kay Electric Coop
Kenergy Corp
Kentucky Power Co
Kentucky Utilities Co
Keosauqua Municipal Light & Pwr
Kiamichi Electric Coop, Inc
Kings River Conservation Dist
Kingsbury Electric Coop, Inc
Kingsport Power Co
Kissimmee Utility Authority
Kit Carson Electric Coop, Inc
Kootenai Electric Cooperative
Kosciusko County Rural E M C
La Plata Electric Assn, Inc
LaCreek Electric Assn, Inc
Laclede Electric Coop, Inc
Lagrange County Rural E M C
Lake Region Electric Assn, Inc
Lake Region Electric Coop, Inc
Lake Region Electric Cooperative
Lakeview Light & Power
Lamar County Elec Coop Assn
Lamb County Electric Coop, Inc
Lane Electric Coop Inc
Lassen Municipal Utility District
Lathrop Irrigation District
Laurens Electric Coop, Inc
Lea County Electric Coop, Inc
Lee County Electric Coop, Inc
Levan Town Corporation
Lewis County Rural E C A
Liberty Utilities
Licking Valley Rural E C C
Lighthouse Electric Coop, Inc
Lincoln Electric Coop, Inc
Little River Electric Coop Inc
Lockhart Power Co
Lockwood Water & Light Company
Long Island Power Authority
Los Angeles Department of Water & Power
Lost River Electric Coop Inc
Louisville Gas & Electric Co
Lower Valley Energy Inc
Lower Yellowstone R E A, Inc
Lumbee River Elec Member Corp
Lynches River Elec Coop, Inc
Lyntegar Electric Coop, Inc
Lyon Electric Cooperative, Inc.
Lyon Rural Electric Coop
MPD Electric Cooperative
Macon Electric Coop
Madisonville Municipal Utils
Marias River Electric Coop Inc
Maricopa County M W C Dist #1
Marshall County Rural E M C
Marshall-De Kalb Electric Coop
McCone Electric Coop Inc
McKenzie Electric Coop Inc
McLean Electric Coop, Inc
McMullen Valley Water C&D Dist
Meade County Rural E C C
Meadow Town Corporation
Mecklenburg Electric Cooperative
Merced Irrigation District
MiEnergy Cooperative
Miami-Cass County Rural E M C
Mid-Carolina Electric Coop Inc
Mid-South Electric Coop Assn
Mid-Yellowstone Elec Coop, Inc
MidAmerican Energy Co
Midland Power Coop
Midstate Electric Coop, Inc
Midvale Irrigation District
Midwest Electric Member Corp
Midwest Energy Cooperative
Midwest Energy Inc
Minnesota Valley Coop L&P Assn
Mississippi Power Co
Missoula Electric Coop, Inc
Missouri Rural Electric Coop
Mitchell Electric Member Corp
Modern Electric Water Company
Modesto Irrigation District
Mohave Electric Cooperative, Inc.
Montana-Dakota Utilities Co
Moon Lake Electric Assn Inc
Mor-Gran-Sou Electric Coop Inc
Mora-San Miguel Elec Coop
Moreau-Grand Electric Coop Inc
Morenci Water and Electric
Morgan County Rural Elec Assn
Mountain Electric Coop, Inc
Mountain Parks Electric, Inc
Mountain View Elec Assn, Inc
Mountrail-Williams Elec Coop
Mt Wheeler Power, Inc
Natchez Trace Elec Power Assn
Navajo Tribal Utility Authority
Navarro County Elec Coop, Inc
Navasota Valley Elec Coop, Inc
Navopache Electric Coop, Inc
Nebraska Public Power District
Nephi City Corporation
Nespelem Valley Elec Coop, Inc
Nevada Power Co
New London Municipal Utilities
New River Light & Power Co
New Smyrna Beach City of
New York State Elec & Gas Corp
New-Mac Electric Coop, Inc
Newberry Electric Coop, Inc
NineStar Connect
Niobrara Electric Assn, Inc
Nishnabotna Valley R E C
Noble County R E M C
Nobles Cooperative Electric
Nodak Electric Coop Inc
Nolin Rural Electric Coop Corp
NorVal Electric Cooperative, Inc
North Alabama Electric Coop
North Central Elec Coop, Inc
North Central MO Elec Coop Inc
North Georgia Elec Member Corp
North Plains Electric Coop Inc
North West Rural Electric Coop
NorthWestern Energy
NorthWestern Energy LLC
Northcentral Mississippi E P A
Northeast Oklahoma Electric Co
Northeastern Rural E M C
Northern Electric Coop, Inc
Northern Indiana Pub Serv Co
Northern Lights, Inc
Northern Plains Electric Coop
Northern Rio Arriba E Coop Inc
Northern States Power Co - Minnesota
Northern Wasco County PUD
Northwest Rural Pub Pwr Dist
Ocotillo Water Conserv. Dist.
Ohop Mutual Light Company, Inc
Okanogan County Elec Coop, Inc
Okefenoke Rural El Member Corp
Oklahoma Electric Coop Inc
Oklahoma Gas & Electric Co
Oncor Electric Delivery Company LLC
Oregon Trail El Cons Coop, Inc
Orlando Utilities Comm
Osage Valley Elec Coop Assn
Osceola Electric Coop, Inc
Otero County Electric Coop Inc
Otter Tail Power Co
Overton Power District No 5
Owen Electric Coop Inc
Ozark Border Electric Coop
Ozark Electric Coop Inc
Ozarks Electric Coop Corp
P K M Electric Coop, Inc
PPL Electric Utilities Corp
PUD No 1 of Asotin County
PUD No 1 of Benton County
PUD No 1 of Chelan County
PUD No 1 of Cowlitz County
PUD No 1 of Douglas County
PUD No 1 of Ferry County
PUD No 1 of Grays Harbor County
PUD No 1 of Kittitas County
PUD No 1 of Klickitat County
PUD No 1 of Lewis County
PUD No 1 of Mason County
PUD No 1 of Okanogan County
PUD No 1 of Pend Oreille County
PUD No 1 of Snohomish County
PUD No 1 of Whatcom County
PUD No 2 of Grant County
PUD No 3 of Mason County
PacifiCorp
Pacific Gas & Electric Co.
Page Utility Enterprises
Palmetto Electric Coop Inc
Panhandle Rural El Member Assn
Panola-Harrison Elec Coop, Inc
Paragould Municipal Utilities (AR)
Park Electric Coop Inc
Parke County Rural E M C
Parkland Light & Water Company
Parowan City Corporation
Peace River Electric Coop, Inc
Pearl River Valley El Pwr Assn
Pee Dee Electric Member Corp
Pella Cooperative Elec Assn
Pemiscot-Dunklin Elec Coop Inc
Peninsula Light Company
Pennyrile Rural Electric Coop
People's Electric Cooperative
Petit Jean Electric Coop Corp
Piedmont Electric Member Corp
Pike County Light & Power Co
Pitt & Greene Elec Member Corp
Pittsburg Power Company
Plateau Electric Cooperative
Platte-Clay Electric Coop, Inc
Pleasant Hill Community Line
Plumas-Sierra Rural Elec Coop
Pontotoc Electric Power Assn
Port of Oakland
Port of Stockton
Portland General Electric Co
Poudre Valley REA, Inc
Powder River Energy Corp
Powell Valley Electric Coop
Prague Public Works Authority
Prairie Energy Coop
Public Service Co of Colorado
Public Service Co of NM
Public Service Co of Oklahoma
Public Service Elec & Gas Co
Puget Sound Energy Inc
Raccoon Valley Electric Cooperative
Raft Rural Elec Coop Inc
Ralls County Electric Coop
Rancho Cucamonga Municipal Utility
Randolph Electric Member Corp
Raton Public Service Company
Ravalli County Elec Coop, Inc
Red Lake Electric Coop, Inc
Red River Valley Coop Pwr Assn
Redwood Electric Coop
Renville-Sibley Coop Pwr Assn
Rich Mountain Elec Coop, Inc
Rio Grande Electric Coop, Inc
Rita Blanca Electric Coop, Inc
Riverside Electric Cooperative
Roanoke Electric Member Corp
Rock Energy Cooperative
Rock Rapids Municipal Utility
Rockland Electric Co
Rolling Hills Electric Coop
Roosevelt County Elec Coop Inc
Roosevelt Public Power Dist
Rosebud Electric Coop Inc
Roughrider Electric Cooperativ
Runestone Electric Assn
Rural Electric Coop, Inc
RushShelby Energy
Rusk County Electric Coop, Inc
Rutherford Elec Member Corp
SEMO Electric Cooperative
Sac-Osage Electric Coop Inc
Sacramento Municipal Util Dist
Salem Electric
Salmon River Electric Coop Inc
Salt River Electric Coop Corp
Salt River Project
Sam Houston Electric Coop Inc
San Bernard Electric Coop, Inc
San Diego Gas & Electric Co
San Isabel Electric Assn, Inc
San Luis Valley R E C, Inc
San Miguel Power Assn, Inc
Sand Mountain Electric Coop
Sangre De Cristo Elec Assn Inc
Santee Electric Coop, Inc
Scenic Rivers Energy Coop
Shelby Energy Coop, Inc
Sheridan Electric Coop, Inc
Sierra Electric Coop, Inc
Sierra Pacific Power Co
Singing River Elec Cooperative
Sioux Valley SW Elec Coop
Slope Electric Coop Inc
Socorro Electric Coop, Inc
South Carolina Public Service Authority
South Central Ark El Coop, Inc
South Central Electric Assn
South Kentucky Rural E C C
South Plains Electric Coop Inc
South River Elec Member Corp
South Side Electric, Inc
Southeast Colorado Power Assn
Southeast Electric Coop, Inc
Southeastern Electric Coop Inc
Southern California Edison Co
Southern Iowa Elec Coop, Inc
Southern Pine Electric Cooperative
Southern Rivers Energy
Southwest Arkansas E C C
Southwest Electric Coop, Inc
Southwest Iowa Rural Elec Coop
Southwest Public Power Dist
Southwest Rural Elec Assn Inc
Southwest Tennessee E M C
Southwestern Electric Coop Inc
Southwestern Electric Power Co
Southwestern Public Service Co
Springer Electric Coop, Inc
Steuben County Rural E M C
Stillwater Utilities Authority
Sulphur Springs Valley E C Inc
Sumter Electric Coop, Inc
Sun River Electric Coop, Inc
Surprise Valley Electrification
Sussex Rural Electric Coop Inc
Suwannee Valley Elec Coop Inc
Swisher Electric Coop, Inc
T I P Rural Electric Coop
Tahlequah Public Works Authority
Tallahatchie Valley E P A
Talquin Electric Coop, Inc
Tampa Electric Co
Tanner Electric Coop
Taylor County Rural E C C
Tennessee Valley Authority
Texas A&M, Utilities & Energy Services
Texas-New Mexico Power Co
Three Notch Elec Member Corp
Three Rivers Electric Coop
Ticaboo Electric Improvement District
Tideland Electric Member Corp
Tillamook Peoples Utility Dist
Tipmont Rural Elec Member Corp
Tipton Municipal Electric Util
Todd-Wadena Electric Coop
Tohono O'Odham Utility Authority
Tongue River Electric Coop Inc
Town of Apex
Town of Argos
Town of Avilla
Town of Ayden
Town of Basin
Town of Belhaven
Town of Black Creek
Town of Bostic
Town of Brinson
Town of Centerville
Town of Drexel
Town of Dunreith
Town of Eatonville
Town of Edenton
Town of Enfield
Town of Erwin
Town of Estes Park
Town of Etna Green
Town of Farmville
Town of Fleming
Town of Forest City
Town of Fountain
Town of Frankton
Town of Fredonia
Town of Granada
Town of Guernsey
Town of Hamilton
Town of High Point
Town of Hobgood
Town of Holden
Town of Holly
Town of Kingsford Heights
Town of Knightstown
Town of Ladoga
Town of Langford
Town of Lucama
Town of Lyons
Town of MacClesfield
Town of Manilla
Town of Mannford
Town of McCormick
Town of Middletown
Town of Murphy
Town of New Carlisle
Town of Oak City
Town of Oak Creek
Town of Paragonah
Town of Pendleton
Town of Pinetops
Town of Prosperity
Town of Ruston
Town of Scotland Neck
Town of Sharpsburg
Town of South Coffeyville
Town of South Whitley
Town of Spiceland
Town of Spiro
Town of Springer
Town of Stantonsburg
Town of Steilacoom
Town of Straughn
Town of Tarboro
Town of Thatcher
Town of Wake Forest
Town of Walkerton
Town of Warren
Town of Waynesville
Town of Westfield
Town of Wheatland
Town of Wickenburg
Town of Winnsboro
Traverse Electric Coop, Inc
Trenton Municipal Utilities
Tri-County Elec Member Corp (NC)
Tri-County Elec Member Corp (TN)
Tri-County Electric Coop Assn (MO)
Tri-County Electric Coop, Inc (FL)
Tri-County Electric Coop, Inc (OK)
Tri-County Electric Coop, Inc (SC)
Tri-County Electric Coop, Inc (TX)
Tri-State Electric Member Corp
Trico Electric Cooperative Inc
Trinity Public Utilities Dist
Trinity Valley Elec Coop Inc
Truckee Donner P U D
Tucson Electric Power Co
Tuolumne County Pub Power Agny
Turlock Irrigation District
UNS Electric, Inc
USBIA-Mission Valley Power
USBIA-San Carlos Project
Umatilla Electric Coop Assn
Umpqua Indian Utility Cooperative
Union County Electric Coop Inc
Union Electric Co
Union Electric Membership Corp
United Electric Co-op, Inc
United Electric Coop, Inc
United Power, Inc
University of Illinois
Upper Cumberland E M C
Upshur Rural Elec Coop Corp
Upson Elec Member Corp
Utilities Dist-Western IN REMC
Utility Board of the City of Key West, F
Valley Electric Assn, Inc
Van Buren Light & Power Dist
Vera Irrigation District #15
Verdigris Valley Elec Coop Inc
Verendrye Electric Coop Inc
Versant Power
Vigilante Electric Coop, Inc
Village of Clinton
Village of Greenport
Village of Hemingford
Village of Ladd
Village of Lyman
Village of Morrill
Village of Mullen
Village of Paw Paw
Village of Rantoul
Village of Wauneta
Virginia Electric & Power Co
Volunteer Electric Coop
Wagoner Public Works Authority
Wake Electric Membership Corp
Warren Rural Elec Coop Corp
Wasco Electric Coop, Inc
Watertown Municipal Utilities
Waverly Municipal Elec Utility
Webster Electric Coop
Wells Rural Electric Co
Wellton-Mohawk Irr & Drain Dist
West Central Electric Coop Inc
West Florida El Coop Assn, Inc
West Kentucky Rural E C C
West Oregon Electric Coop Inc
West Point Utility System
West River Electric Assn Inc
Western Area Power Administration
Western Coop Electric Assn Inc
Western Iowa Power Coop
Wheat Belt Public Power Dist
Wheatland Electric Coop, Inc
Wheatland Rural Elec Assn, Inc
Whetstone Valley Elec Coop Inc
White River Electric Assn, Inc
White River Valley El Coop Inc
Whitewater Valley Rural EMC
Wild Rice Electric Coop, Inc
Williamstown Utility Comm
Willwood Light & Power Company
Withlacoochee River Elec Coop
Wood County Electric Coop, Inc
Woodbury County Rural E C A
Wyrulec Company
Y-W Electric Assn Inc
Yakama Power
Yampa Valley Electric Assn Inc
Yellowstone Valley Elec Co-op
York Electric Coop Inc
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
AL|Calhoun|SOCO:11,424,575;TVA:106
AL|Chambers|SOCO
AL|Cherokee|SOCO:11;TVA:106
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
AL|Cullman|SOCO:11;TVA:21,583,584
AL|Dale|SOCO
AL|Dallas|SOCO
AL|DeKalb|TVA
AL|Elmore|SOCO
AL|Escambia|SOCO
AL|Etowah|SOCO:11,575;TVA:106,811
AL|Fayette|SOCO
AL|Franklin|SOCO:11;TVA:458,663
AL|Geneva|SOCO
AL|Greene|SOCO
AL|Hale|SOCO
AL|Henry|SOCO
AL|Houston|SOCO
AL|Jackson|TVA
AL|Jefferson|SOCO:11;TVA:154,500
AL|Lamar|SOCO
AL|Lauderdale|TVA
AL|Lawrence|SOCO:11;TVA:214,583,747
AL|Lee|SOCO
AL|Limestone|TVA
AL|Lowndes|SOCO
AL|Macon|SOCO
AL|Madison|TVA
AL|Marengo|SOCO
AL|Marion|SOCO
AL|Marshall|SOCO:11;TVA:14,21,106,694,811,875,1015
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
AL|Winston|SOCO:11;TVA:583
AR|Arkansas|MISO
AR|Ashley|MISO
AR|Baxter|MISO
AR|Benton|SWPP
AR|Boone|MISO:631;SWPP:81
AR|Bradley|MISO
AR|Calhoun|MISO
AR|Carroll|MISO:631;SWPP:81,1048
AR|Chicot|MISO
AR|Clark|MISO
AR|Clay|MISO:548,631;SPA:425
AR|Cleburne|MISO
AR|Cleveland|MISO
AR|Columbia|MISO
AR|Conway|MISO
AR|Craighead|MISO
AR|Crawford|SWPP
AR|Crittenden|AECI:524;MISO:579,631
AR|Cross|MISO
AR|Dallas|MISO
AR|Desha|MISO
AR|Drew|MISO
AR|Faulkner|MISO
AR|Franklin|SWPP
AR|Fulton|MISO
AR|Garland|MISO
AR|Grant|MISO
AR|Greene|MISO:548,579,631;SPA:937
AR|Hempstead|MISO:305,631,1028,1041;SWPP:1048
AR|Hot Spring|MISO
AR|Howard|MISO:984,1028,1041;SWPP:1048
AR|Independence|MISO
AR|Izard|MISO
AR|Jackson|MISO
AR|Jefferson|MISO
AR|Johnson|MISO:631;SWPP:23,546,899
AR|Lafayette|MISO:631,1041;SWPP:1048
AR|Lawrence|MISO
AR|Lee|MISO
AR|Lincoln|MISO
AR|Little River|MISO:1041;SWPP:1048
AR|Logan|MISO:631;SWPP:23,414,899,1048
AR|Lonoke|MISO
AR|Madison|SWPP
AR|Marion|MISO
AR|Miller|MISO:631,1041;SWPP:1048
AR|Mississippi|MISO
AR|Monroe|MISO
AR|Montgomery|MISO
AR|Nevada|MISO
AR|Newton|MISO:631,950;SWPP:23,81
AR|Ouachita|MISO
AR|Perry|MISO
AR|Phillips|MISO
AR|Pike|MISO:631,1028;SWPP:1048
AR|Poinsett|MISO
AR|Polk|MISO:984,1041;SWPP:1048
AR|Pope|MISO:631,950;SWPP:23,81
AR|Prairie|MISO
AR|Pulaski|MISO
AR|Randolph|MISO
AR|Saline|MISO
AR|Scott|MISO:631;SWPP:23,899,1048
AR|Searcy|MISO
AR|Sebastian|SWPP
AR|Sevier|MISO:984,1041;SWPP:1048
AR|Sharp|MISO
AR|St Francis|MISO
AR|Stone|MISO
AR|Union|MISO
AR|Van Buren|MISO
AR|Washington|SWPP
AR|White|MISO
AR|Woodruff|MISO
AR|Yell|MISO:631,650;SWPP:23
AZ|Apache|AZPS:22;PACE:853;TEPC:856;WALC:1219
AZ|Cochise|AZPS:22;PNM:566;TEPC:1165;WALC:1053,1219
AZ|Coconino|AZPS:22,529;PACE:853;WALC:669,839,933,1103,1219
AZ|Gila|AZPS:22;SRP:1008;TEPC:856;WALC:1170,1219
AZ|Graham|AZPS:22;WALC:459,611,681,1053,1142,1170
AZ|Greenlee|AZPS:22;TEPC:856;WALC:611,845
AZ|La Paz|AZPS:815;WALC:561,1219
AZ|Maricopa|AZPS:22,69,625,702,809,1078,1149;SRP:894,1008;WALC:364,674,1170,1219
AZ|Mohave|AZPS:22;PACE:601;TEPC:1168;WALC:7,669,839,1219
AZ|Navajo|AZPS:22;PACE:853;TEPC:856;WALC:1219
AZ|Pima|AZPS:9,22,1078;TEPC:1165;WALC:1053,1161,1170,1219
AZ|Pinal|AZPS:10,22,623,1078;SRP:1008;WALC:622,624,674,718,1161,1170,1219
AZ|Santa Cruz|AZPS:22;TEPC:1168;WALC:1053,1161
AZ|Yavapai|AZPS:22;WALC:839,1219
AZ|Yuma|AZPS:22;WALC:1212,1219
CA|Alameda|CISO:12,932,960;WALC:1219
CA|Alpine|CISO
CA|Amador|CISO
CA|Butte|CISO:157,280,932;WALC:1219
CA|Calaveras|CISO:932;WALC:1219
CA|Colusa|CISO:932;WALC:1219
CA|Contra Costa|CISO:932;WALC:1219
CA|Del Norte|PACW
CA|El Dorado|CISO
CA|Fresno|CISO:762,932,1037;WALC:1219
CA|Glenn|CISO:932;WALC:1219
CA|Humboldt|CISO
CA|Imperial|CISO:1037;IID:730;WALC:1219
CA|Inyo|CISO:1037,1185;LDWP:795
CA|Kern|CISO
CA|Kings|CISO
CA|Lake|CISO
CA|Lassen|CISO:780,932,958;PACW:1056;WALC:1219
CA|Los Angeles|CISO:138,416,511,1037;LDWP:176,272,795
CA|Madera|CISO:932,1037;WALC:1219
CA|Marin|CISO
CA|Mariposa|CISO
CA|Mendocino|CISO
CA|Merced|CISO:819,932;TIDC:1167;WALC:1219
CA|Modoc|CISO:932;PACW:931,1056;WALC:1219
CA|Mono|CISO
CA|Monterey|CISO
CA|Napa|CISO
CA|Nevada|CISO:787,932;NEVP:1164;WALC:1219
CA|Orange|CISO
CA|Placer|BANC:453,1004;CISO:787,932;NEVP:1164;WALC:1219
CA|Plumas|CISO
CA|Riverside|CISO:141,211,380,445,1037;IID:730;WALC:19,1219
CA|Sacramento|BANC:1004;CISO:932;WALC:1219
CA|San Benito|CISO
CA|San Bernardino|CISO:36,206,512,587,932,976,1037;WALC:7,388,561,1219
CA|San Diego|CISO:240,932,1011,1037;IID:730
CA|San Francisco|CISO
CA|San Joaquin|BANC:838;CISO:343,781,932,961;WALC:1219
CA|San Luis Obispo|CISO
CA|San Mateo|CISO:115,932;WALC:1219
CA|Santa Barbara|CISO
CA|Santa Clara|CISO:412,463,932;WALC:1219
CA|Santa Cruz|CISO
CA|Shasta|BANC:439,468;CISO:932;PACW:931;WALC:1219
CA|Sierra|CISO
CA|Siskiyou|CISO:932;PACW:931;WALC:1219
CA|Solano|CISO:932,954;WALC:1219
CA|Sonoma|CISO:288,932;WALC:1219
CA|Stanislaus|BANC:838;CISO:932;TIDC:1167;WALC:1219
CA|Sutter|CISO:932;WALC:1219
CA|Tehama|CISO:932;WALC:1219
CA|Trinity|BANC:1162;CISO:932;WALC:1219
CA|Tulare|CISO
CA|Tuolumne|CISO:932,1037,1166;TIDC:1167;WALC:1219
CA|Ventura|CISO
CA|Yolo|BANC:1004;CISO:932;WALC:1219
CA|Yuba|CISO:932;WALC:1219
CO|Adams|PSCO:73,968;SWPW:846,1178,1219
CO|Alamosa|PSCO:968;SWPW:1013
CO|Arapahoe|PSCO:73,968;SWPW:846,849
CO|Archuleta|PSCO:968;SWPW:769
CO|Baca|PSCO:968;SWPP:1157;SWPW:480,1034
CO|Bent|PSCO:328,968;SWPW:331,1034
CO|Boulder|PSCO:968,1116;SWPW:344,963,1096,1178,1219
CO|Broomfield|SWPW
CO|Chaffee|PSCO:73,968;SWPW:1016,1219
CO|Cheyenne|SWPP:1223;SWPW:750,1034
CO|Clear Creek|PSCO:73,968;SWPW:1219
CO|Conejos|PSCO:968;SWPW:1013
CO|Costilla|PSCO:968;SWPW:1012,1013
CO|Crowley|PSCO:47,968;SWPW:849,1034
CO|Custer|PSCO:47,968;SWPW:1012,1016,1219
CO|Delta|PSCO:684,968;SWPW:223,597,1219
CO|Denver|PSCO
CO|Dolores|PSCO:968;SWPW:629,1014,1219
CO|Douglas|PSCO:73,968;SWPW:849,1219
CO|Eagle|PSCO
CO|El Paso|PSCO:47,73,258,968;SWPW:205,849,1034,1219
CO|Elbert|PSCO:73,968;SWPW:849
CO|Fremont|PSCO:47,73,968;SWPW:1012,1016,1219
CO|Garfield|PSCO:273,684,720,968;SWPW:841,1219,1226
CO|Gilpin|PSCO:968;SWPW:1178
CO|Grand|PSCO:968,1238;SWPW:848,1219
CO|Gunnison|PSCO:720,968;SWPW:282,597,693,1219
CO|Hinsdale|PSCO:968;SWPW:693,769,1013
CO|Huerfano|PSCO:968;SWPW:1012
CO|Jackson|SWPW
CO|Jefferson|PSCO:73,968;SWPW:1178,1219
CO|Kiowa|PSCO:968;SWPP:1223;SWPW:750,1034
CO|Kit Carson|SWPW
CO|La Plata|PSCO:968;SWPW:769,1219
CO|Lake|PSCO:968;SWPW:1016,1219
CO|Larimer|PSCO:968;SWPW:254,345,715,848,963,1096,1219
CO|Las Animas|PNM:1047;PSCO:968;SWPW:503,1012,1034
CO|Lincoln|SWPW
CO|Logan|PSCO:968;SWPW:715,716,846,1099,1219
CO|Mesa|PSCO:684,720,968;SWPW:1014,1219
CO|Mineral|PSCO:968;SWPW:769,1013
CO|Moffat|PSCO:968,1238;SWPW:841,1219,1226
CO|Montezuma|PSCO:968;SWPW:629,1219
CO|Montrose|PSCO:968;SWPW:597,1014,1219
CO|Morgan|PSCO:256,968;SWPW:716,846,1219
CO|Otero|PSCO:47,318,968;SWPW:1012,1034
CO|Ouray|PSCO:968;SWPW:597,1014,1219
CO|Park|PSCO
CO|Phillips|SWPW
CO|Pitkin|PSCO
CO|Prowers|PSCO:328,968;SWPP:1223;SWPW:1034,1104,1110
CO|Pueblo|PSCO:47,968;SWPW:849,1012,1034,1219
CO|Rio Blanco|PACE:598;PSCO:968,1238;SWPW:841,1219,1226
CO|Rio Grande|PSCO:189,968;SWPW:1013
CO|Routt|PSCO:968,1238;SWPW:848,1125,1219
CO|Saguache|PSCO:189,968;SWPW:693,1013,1016,1219
CO|San Juan|SWPW
CO|San Miguel|PSCO:968;SWPW:629,1014,1219
CO|Sedgwick|SWPW
CO|Summit|PSCO:968;SWPW:848,1219
CO|Teller|PSCO:47,73,968;SWPW:205
CO|Washington|PSCO:968;SWPW:716,846,849,1219,1236
CO|Weld|PSCO:968;SWPW:344,715,716,846,963,1178,1219
CO|Yuma|PSCO:968;SWPW:539,542,716,1219,1236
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
FL|Alachua|FPC:119,394,607;FPL:658;GVL:668;SEC:95,549
FL|Baker|FPL:658;SEC:549;SOCO:897
FL|Bay|FPC:607;FPL:658;SOCO:692
FL|Bradford|FPL:487,658;SEC:549
FL|Brevard|FPC:607;FPL:658;SEC:942
FL|Broward|FPL
FL|Calhoun|JEA:659;SOCO:162,692,1214
FL|Charlotte|FPL
FL|Citrus|FPC:607;SEC:1054,1232
FL|Clay|FMPP:279;FPL:658;JEA:739;SEC:549
FL|Collier|FPL
FL|Columbia|FPC:607;FPL:658;SEC:549,1058
FL|DeSoto|FPL:658;SEC:942
FL|Dixie|FPC:607;SEC:95,1156
FL|Duval|FPL:35,658;JEA:739;SEC:549
FL|Escambia|FPL:658;SOCO:635
FL|Flagler|FPC:607;FPL:658;SEC:549
FL|Franklin|FPC
FL|Gadsden|FPC:192,437,704;SEC:1063
FL|Gilchrist|FPC:607;SEC:95,549
FL|Glades|FPL:378,658;SEC:676
FL|Gulf|FPC:607;SOCO:692
FL|Hamilton|FPC:607;SEC:1058
FL|Hardee|FPC:518;FPL:658;SEC:942
FL|Hendry|FPC:198;FPL:658,784;SEC:676
FL|Hernando|FPC:607;SEC:1054,1232
FL|Highlands|FPC:607;FPL:658;SEC:676,942
FL|Hillsborough|FPC:607;SEC:942;TEC:1064
FL|Holmes|FPL:658;SOCO:112,1214
FL|Indian River|FPL:658;SEC:942
FL|Jackson|FPL:658;JEA:659;SOCO:692,1214
FL|Jefferson|FPC:607;SEC:1156
FL|Lafayette|FPC:607;SEC:95,1058
FL|Lake|FPC:334,382,607;SEC:549,1054
FL|Lee|FPL
FL|Leon|FPC:607;SEC:1063;TAL:499
FL|Levy|FPC:530,607;SEC:95,549,1054
FL|Liberty|JEA:659;SEC:1063
FL|Madison|FPC:607;SEC:1156
FL|Manatee|FPL:658;SEC:942
FL|Marion|FMPP:400;FPC:607;SEC:95,549,1054
FL|Martin|FPL
FL|Miami Dade|FPL:658;HST:303
FL|Monroe|FMPP:1184;FPL:657,658,784
FL|Nassau|FPL:658;JEA:659,739;SOCO:897
FL|Okaloosa|FPL:658;SOCO:112
FL|Okeechobee|FPL:658;SEC:676
FL|Orange|FMPP:902;FPC:96,534,607;FPL:658
FL|Osceola|FMPP:765,902;FPC:96,607;FPL:658;SEC:942
FL|Palm Beach|FMPP:325;FPL:658
FL|Pasco|FPC:607;SEC:1054,1232;TEC:1064
FL|Pinellas|FPC:607;TEC:1064
FL|Polk|FMPP:326;FPC:255,607;FPL:145;SEC:942,1232;TEC:1064
FL|Putnam|FPL:658;SEC:549
FL|Santa Rosa|FPL:658;SOCO:112,635
FL|Sarasota|FPL:658;SEC:942
FL|Seminole|FPC:607;FPL:658
FL|St Johns|FPL:35,658;JEA:739
FL|St Lucie|FMPP:661;FPL:658
FL|Sumter|FPC:179,334,607;SEC:1054,1232
FL|Suwannee|FPC:607;FPL:658;SEC:549,1058
FL|Taylor|FPC:607;SEC:1156
FL|Union|FPL:658;SEC:549
FL|Volusia|FPC:607;FPL:658,863;SEC:549
FL|Wakulla|FPC:607;SEC:1063
FL|Walton|FPL:658;SOCO:112,692
FL|Washington|FPL:658;SOCO:692,1214
GA|Appling|SOCO
GA|Atkinson|SOCO
GA|Bacon|SOCO
GA|Baker|SEPA:1070;SOCO:672,836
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
GA|Catoosa|SOCO:672;TVA:193,878
GA|Charlton|SOCO
GA|Chatham|SOCO
GA|Chattahoochee|SOCO
GA|Chattooga|SOCO:672;TVA:878
GA|Cherokee|SOCO
GA|Clarke|SOCO
GA|Clay|SEPA:1070;SOCO:599,672
GA|Clayton|SOCO
GA|Clinch|SOCO
GA|Cobb|SOCO
GA|Coffee|SOCO
GA|Colquitt|SOCO
GA|Columbia|SOCO
GA|Cook|SOCO
GA|Coweta|SOCO
GA|Crawford|SEPA:662;SOCO:655,672,1040,1182
GA|Crisp|SOCO
GA|Dade|SOCO:672;TVA:193
GA|Dawson|SOCO
GA|DeKalb|SOCO
GA|Decatur|SEPA:1070;SOCO:672,679,836,1088
GA|Dodge|SOCO
GA|Dooly|SOCO
GA|Dougherty|SOCO
GA|Douglas|SOCO
GA|Early|SEPA:1070;SOCO:159,599,672,836
GA|Echols|SOCO
GA|Effingham|SOCO
GA|Elbert|SOCO
GA|Emanuel|SOCO
GA|Evans|SOCO
GA|Fannin|SOCO:18;TVA:54,1160
GA|Fayette|SOCO
GA|Floyd|SOCO:82,672;TVA:878
GA|Forsyth|SOCO
GA|Franklin|SOCO
GA|Fulton|SOCO
GA|Gilmer|SOCO:18,672;TVA:54
GA|Glascock|SOCO
GA|Glynn|SOCO
GA|Gordon|SOCO:18,182,672;TVA:878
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
GA|Miller|SEPA:1070;SOCO:672,836
GA|Mitchell|SOCO
GA|Monroe|SOCO
GA|Montgomery|SOCO
GA|Morgan|SOCO
GA|Murray|SOCO:18,97,672;TVA:878
GA|Muscogee|SOCO
GA|Newton|SOCO
GA|Oconee|SOCO
GA|Oglethorpe|SOCO
GA|Paulding|SOCO
GA|Peach|SEPA:662;SOCO:655,672
GA|Pickens|SOCO
GA|Pierce|SOCO
GA|Pike|SOCO
GA|Polk|SOCO
GA|Pulaski|SOCO
GA|Putnam|SOCO
GA|Quitman|SOCO
GA|Rabun|DUK:706;SOCO:672,697
GA|Randolph|SOCO
GA|Richmond|SOCO
GA|Rockdale|SOCO
GA|Schley|SOCO
GA|Screven|SOCO
GA|Seminole|SEPA:1070;SOCO:672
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
GA|Walker|SOCO:320,672;TVA:193,196,878
GA|Walton|SOCO
GA|Ware|SOCO
GA|Warren|SOCO
GA|Washington|SOCO
GA|Wayne|SOCO
GA|Webster|SOCO
GA|Wheeler|SOCO
GA|White|SOCO
GA|Whitfield|SOCO:591,672;TVA:878
GA|Wilcox|SOCO
GA|Wilkes|SOCO
GA|Wilkinson|SOCO
GA|Worth|SOCO
IA|Adair|MISO
IA|Adams|MISO
IA|Allamakee|MISO
IA|Appanoose|AECI:104,1038;MISO:736
IA|Audubon|MISO:25,643,695,825,973;SWPP:315,869,1221
IA|Benton|MISO
IA|Black Hawk|MISO
IA|Boone|MISO
IA|Bremer|MISO:16,225,438,497,615,736,825,1209;SWPP:71
IA|Buchanan|MISO
IA|Buena Vista|MISO:125,356,736,825,973;SWPP:737
IA|Butler|MISO:89,131,664,690,736,825;SWPP:71
IA|Calhoun|MISO
IA|Carroll|MISO:167,274,736,825,973;SWPP:210,354,1221
IA|Cass|MISO:25,129,643,695,736,825,1043,1209;SWPP:869
IA|Cedar|MISO
IA|Cerro Gordo|MISO:664,708,736,825;SWPP:71,967
IA|Cherokee|MISO:134,736,825;SWPP:737,880,1234
IA|Chickasaw|MISO:16,126,260,333,391,708,736,820,825;SWPP:71
IA|Clarke|MISO
IA|Clay|MISO:479,736;SWPP:737,880
IA|Clayton|MISO
IA|Clinton|MISO
IA|Crawford|MISO:825,973,1118;SWPP:224,703,869,880,1221
IA|Dallas|MISO
IA|Davis|AECI:4,104,161,1038;MISO:736
IA|Decatur|AECI:691;MISO:329,545,736,1043
IA|Delaware|MISO
IA|Des Moines|AECI:4;MISO:219,617,736,861
IA|Dickinson|MISO:323,647,736;SWPP:366,737,904
IA|Dubuque|MISO
IA|Emmet|MISO:647,736;SWPP:242,737
IA|Fayette|MISO:16,244,615,736,820;SWPP:71
IA|Floyd|MISO:449,664,708,736,825;SWPP:71
IA|Franklin|MISO:664,736,825,826;SWPP:71,967
IA|Fremont|AECI:24;MISO:825,1043
IA|Greene|MISO
IA|Grundy|MISO
IA|Guthrie|MISO:413,493,643,695,736,826,973;SWPP:210
IA|Hamilton|MISO:87,238,485,490,491,521,736,825,826;SWPP:957,967
IA|Hancock|MISO:59,212,252,708,736;SWPP:967
IA|Hardin|MISO:664,690,736,825,826;SWPP:967
IA|Harrison|MISO:825;SWPP:536,703,869,1221
IA|Henry|AECI:4;MISO:219,385,617,736,861
IA|Howard|MISO
IA|Humboldt|MISO:59,342,441,523,825,826;SWPP:967
IA|Ida|MISO:825,973;SWPP:737,880,1221,1234
IA|Iowa|MISO
IA|Jackson|MISO
IA|Jasper|MISO
IA|Jefferson|AECI:4;MISO:736,1060
IA|Johnson|MISO
IA|Jones|MISO
IA|Keokuk|AECI:4;MISO:736,1060
IA|Kossuth|MISO:29,178,523,528,647,708,736,825,826;SWPP:123,737,967
IA|Lee|AECI:4;MISO:736,1217
IA|Linn|MISO
IA|Louisa|AECI:4;MISO:617,736,1209
IA|Lucas|AECI:104;MISO:545,736
IA|Lyon|MISO:330,736,825,871;SWPP:804,880,904,990
IA|Madison|MISO
IA|Mahaska|MISO
IA|Marion|AECI:104;MISO:420,736,825,945
IA|Marshall|MISO
IA|Mills|MISO
IA|Mitchell|MISO
IA|Monona|MISO:355,403,825;SWPP:703,1221,1234
IA|Monroe|AECI:104;MISO:736,825
IA|Montgomery|MISO
IA|Muscatine|MISO
IA|O'Brien|MISO:417,432,736,825;SWPP:286,462,737,880,904
IA|Osceola|MISO:470,647,736,871;SWPP:737,804,880,904
IA|Page|AECI:24,1177;MISO:825,1043
IA|Palo Alto|MISO:276,523,736,825;SWPP:737
IA|Plymouth|MISO:118,301,440,825;SWPP:737,880,1147,1234
IA|Pocahontas|MISO:74,251,428,736,825,826;SWPP:332,737
IA|Polk|MISO
IA|Pottawattamie|MISO:25,389,825,1209;SWPP:469,703,869
IA|Poweshiek|MISO
IA|Ringgold|AECI:691,1177;MISO:545,736,1043
IA|Sac|MISO:74,133,324,515,825,973;SWPP:737,880,1221
IA|Scott|MISO
IA|Shelby|MISO:25,699,825;SWPP:469,703,869,1221
IA|Sioux|MISO:127,287,404,472,736,825;SWPP:804,880
IA|Story|MISO
IA|Tama|MISO
IA|Taylor|AECI:1177;MISO:336,736,825,1043
IA|Union|MISO
IA|Van Buren|AECI:4,1038;MISO:736;SWPP:760
IA|Wapello|AECI:4,104,1038;MISO:736,1060
IA|Warren|MISO
IA|Washington|AECI:4;MISO:617,642,736,825,1060,1209
IA|Wayne|AECI:104,691;MISO:545,736
IA|Webster|MISO:74,184,220,335,491,678,736,825,826;SWPP:967
IA|Winnebago|MISO:252,322,708,736;SWPP:967
IA|Winneshiek|MISO
IA|Woodbury|MISO:465,825;SWPP:130,880,1221,1234
IA|Worth|MISO:665,680,708,736;SWPP:967
IA|Wright|MISO:59,87,537,664,736,825,826;SWPP:967
ID|Ada|IPCO
ID|Adams|IPCO
ID|Bannock|IPCO:729;PACE:931
ID|Bear Lake|PACE
ID|Benewah|AVA:26,427,551,767;BPAT:733
ID|Bingham|IPCO:729;PACE:931
ID|Blaine|IPCO:729,1006;PACE:796
ID|Boise|IPCO
ID|Bonner|AVA:26,767;BPAT:733,888
ID|Bonneville|BPAT:798;PACE:308,931
ID|Boundary|BPAT
ID|Butte|PACE
ID|Camas|IPCO
ID|Canyon|IPCO
ID|Caribou|BPAT:798;PACE:476,931
ID|Cassia|BPAT:122,177,222,613,974,1033,1176;IPCO:729
ID|Clark|BPAT:640;NWMT:1191;PACE:931
ID|Clearwater|AVA
ID|Custer|IPCO:1006;PACE:796
ID|Elmore|IPCO
ID|Franklin|PACE
ID|Fremont|BPAT:640;PACE:931
ID|Gem|IPCO
ID|Gooding|IPCO
ID|Idaho|AVA:26,551,728;BPAT:834;IPCO:729
ID|Jefferson|BPAT:640;PACE:931
ID|Jerome|IPCO
ID|Kootenai|AVA:26,767;BPAT:733,888
ID|Latah|AVA
ID|Lemhi|IPCO
ID|Lewis|AVA
ID|Lincoln|IPCO
ID|Madison|BPAT:640;PACE:931
ID|Minidoka|BPAT:177,296,371,455,613,641,1176;IPCO:729,987
ID|Nez Perce|AVA
ID|Oneida|BPAT:974;IPCO:729;PACE:931
ID|Owyhee|BPAT:974;IPCO:729
ID|Payette|IPCO
ID|Power|BPAT:974;IPCO:729;PACE:931
ID|Shoshone|AVA
ID|Teton|BPAT:640;PACE:931
ID|Twin Falls|IPCO
ID|Valley|IPCO
ID|Washington|BPAT:522;IPCO:729
IL|Adams|MISO
IL|Alexander|MISO
IL|Bond|MISO
IL|Boone|MISO:989;PJM:567
IL|Brown|MISO
IL|Bureau|MISO:17,433,578,1195;PJM:567
IL|Calhoun|MISO
IL|Carroll|MISO:746;PJM:567
IL|Cass|MISO
IL|Champaign|MISO:17,578,616,1200;PJM:1179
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
IL|Ford|MISO:17,578,616;PJM:567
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
IL|Jo Daviess|MISO:746,1018;PJM:567
IL|Johnson|MISO
IL|Kane|PJM
IL|Kankakee|PJM
IL|Kendall|MISO:17,578;PJM:567
IL|Knox|MISO
IL|LaSalle|MISO:17,402,422,578;PJM:567
IL|Lake|PJM
IL|Lawrence|MISO
IL|Lee|PJM
IL|Livingston|MISO:17,578,616;PJM:567
IL|Logan|MISO
IL|Macon|MISO
IL|Macoupin|MISO
IL|Madison|MISO
IL|Marion|MISO
IL|Marshall|MISO:17,578;PJM:567
IL|Mason|MISO
IL|Massac|MISO
IL|McDonough|MISO
IL|McHenry|MISO:989;PJM:567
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
IL|Stephenson|MISO:989,1018;PJM:567
IL|Tazewell|MISO
IL|Union|MISO
IL|Vermilion|MISO
IL|Wabash|MISO
IL|Warren|MISO
IL|Washington|MISO
IL|Wayne|MISO
IL|White|MISO
IL|Whiteside|MISO:120,447,746;PJM:567
IL|Will|PJM
IL|Williamson|MISO
IL|Winnebago|MISO:989;PJM:567
IL|Woodford|MISO:17,578;PJM:567
IN|Adams|PJM
IN|Allen|PJM
IN|Bartholomew|MISO
IN|Benton|MISO
IN|Blackford|PJM
IN|Boone|MISO
IN|Brown|MISO
IN|Carroll|MISO:83,608,887,1075;PJM:656
IN|Cass|MISO
IN|Clark|MISO
IN|Clay|MISO
IN|Clinton|MISO
IN|Crawford|MISO
IN|Daviess|MISO:2,593,608,1183;PJM:516
IN|DeKalb|MISO:887,1051;PJM:133,265,732,870
IN|Dearborn|MISO
IN|Decatur|MISO
IN|Delaware|MISO:608,713;PJM:732,743
IN|Dubois|MISO
IN|Elkhart|MISO:772,810,887;PJM:732,830,870
IN|Fayette|MISO
IN|Floyd|MISO
IN|Fountain|MISO
IN|Franklin|MISO
IN|Fulton|MISO
IN|Gibson|MISO
IN|Grant|MISO:608;PJM:266,709,732
IN|Greene|MISO
IN|Hamilton|MISO:2,57,259,608,867;PJM:732
IN|Hancock|MISO
IN|Harrison|MISO
IN|Hendricks|MISO
IN|Henry|MISO:337,608,713,999,1091,1121,1140;PJM:732,1112,1135
IN|Howard|MISO:83,608;PJM:732
IN|Huntington|MISO:608;PJM:709,732,885,1145
IN|Jackson|MISO
IN|Jasper|MISO
IN|Jay|PJM
IN|Jefferson|MISO
IN|Jennings|MISO
IN|Johnson|MISO
IN|Knox|MISO
IN|Kosciusko|MISO:608,667,768,810,887,1097;PJM:709,870,885
IN|LaPorte|MISO:754,887,1111;PJM:732
IN|Lagrange|MISO:772,887,1051;PJM:732,830,870
IN|Lake|MISO
IN|Lawrence|MISO
IN|Madison|MISO:2,608,713,867,1127;PJM:128,732,1102
IN|Marion|MISO
IN|Marshall|MISO:63,667,754,810,887,1081;PJM:732
IN|Martin|MISO
IN|Miami|MISO:422,608,667,821;PJM:709,732
IN|Monroe|MISO
IN|Montgomery|MISO:57,393,581,592,608,712,939,1075,1113;PJM:520
IN|Morgan|MISO
IN|Newton|MISO
IN|Noble|MISO:772,887;PJM:208,732,870,885,1082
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
IN|Randolph|MISO:608,713,1228;PJM:732,743
IN|Ripley|MISO
IN|Rush|MISO:594,608,713,867,999;PJM:1112
IN|Scott|MISO
IN|Shelby|MISO
IN|Spencer|MISO
IN|St Joseph|MISO:754,810,887,1144;PJM:372,732,830,1123
IN|Starke|MISO
IN|Steuben|MISO:772,887,1051;PJM:732,870
IN|Sullivan|MISO
IN|Switzerland|MISO
IN|Tippecanoe|MISO
IN|Tipton|MISO:259,608,1076;PJM:732
IN|Union|MISO
IN|Vanderburgh|MISO
IN|Vermillion|MISO
IN|Vigo|MISO
IN|Wabash|MISO:608,768,821;PJM:709,732,885
IN|Warren|MISO
IN|Warrick|MISO
IN|Washington|MISO
IN|Wayne|MISO:283,605,608,713,1089,1228;PJM:443
IN|Wells|MISO:608;PJM:163,732,743
IN|White|MISO
IN|Whitley|MISO:608,768;PJM:208,709,732,870,885,1134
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
KS|Russell|MISO:348;SWPP:347,457,831,992,1220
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
KY|Adair|LGEE:759;PJM:644,1030,1066;TVA:1154
KY|Allen|TVA
KY|Anderson|LGEE:759;PJM:52,1007,1019
KY|Ballard|LGEE:759;MISO:741
KY|Barren|LGEE:759;PJM:644;TVA:271,1154,1206
KY|Bath|LGEE:759;PJM:544,654
KY|Bell|LGEE:759;PJM:585
KY|Boone|PJM
KY|Bourbon|LGEE:414,759;PJM:52,544
KY|Boyd|PJM
KY|Boyle|LGEE:759;PJM:734
KY|Bracken|LGEE:759;PJM:52,654
KY|Breathitt|PJM
KY|Breckinridge|MISO:757,816;PJM:873
KY|Bullitt|LGEE:759,797;PJM:873,1007
KY|Butler|TVA
KY|Caldwell|LGEE:433,759;MISO:757
KY|Calloway|TVA
KY|Campbell|LGEE:759;PJM:609,908
KY|Carlisle|LGEE:143,759;MISO:741;TVA:673,1215
KY|Carroll|LGEE:759;PJM:908,1019
KY|Carter|PJM
KY|Casey|LGEE:759;PJM:734,1030,1066
KY|Christian|LGEE:759;TVA:306,948
KY|Clark|LGEE:759;PJM:544
KY|Clay|LGEE:759;PJM:585,740,758
KY|Clinton|PJM:1030;TVA:1154
KY|Crittenden|LGEE:759;MISO:757
KY|Cumberland|PJM:1030,1066;TVA:1154
KY|Daviess|LGEE:409,759;MISO:757
KY|Edmonson|LGEE:759;PJM:644;TVA:1206
KY|Elliott|PJM
KY|Estill|LGEE:759;PJM:52,544,740
KY|Fayette|LGEE:759;PJM:52,544
KY|Fleming|LGEE:759;PJM:654
KY|Floyd|PJM
KY|Franklin|LGEE:259,759;PJM:52,1019
KY|Fulton|LGEE:759;TVA:262,297,673
KY|Gallatin|LGEE:759;PJM:609,908
KY|Garrard|LGEE:759;PJM:52,734,740
KY|Grant|LGEE:759;PJM:52,609,908,1230;TVA:948
KY|Graves|MISO:741;TVA:359,673,1215
KY|Grayson|LGEE:759;MISO:816;PJM:644,873;TVA:1206
KY|Green|LGEE:759;PJM:644,873,1066
KY|Greenup|PJM
KY|Hancock|MISO
KY|Hardin|LGEE:759,797;MISO:816;PJM:644,873
KY|Harlan|LGEE:147,759;PJM:585;TVA:1154
KY|Harrison|LGEE:759;PJM:52
KY|Hart|LGEE:759;PJM:644,873,1066
KY|Henderson|LGEE:759;MISO:711,757
KY|Henry|LGEE:759,797;PJM:52,1019
KY|Hickman|LGEE:759;TVA:673,1215
KY|Hopkins|LGEE:759,807;MISO:757;TVA:1154
KY|Jackson|PJM
KY|Jefferson|LGEE:797;PJM:1007,1019
KY|Jessamine|LGEE:396,759;PJM:52
KY|Johnson|PJM
KY|Kenton|PJM
KY|Knott|PJM
KY|Knox|LGEE:30,577,759;PJM:585
KY|Larue|LGEE:759;PJM:644,734,873,1007
KY|Laurel|LGEE:759;PJM:585,740,1030
KY|Lawrence|PJM
KY|Lee|LGEE:759;PJM:740,788
KY|Leslie|PJM
KY|Letcher|PJM
KY|Lewis|PJM
KY|Lincoln|LGEE:759;PJM:734,740,1030
KY|Livingston|LGEE:759;MISO:741,757;TVA:948,1215
KY|Logan|TVA
KY|Lyon|LGEE:759;MISO:757
KY|Madison|LGEE:152,759;PJM:52,544,734,740
KY|Magoffin|PJM
KY|Marion|LGEE:759;PJM:734,1007,1066
KY|Marshall|MISO:741;TVA:151,1067,1215
KY|Martin|PJM
KY|Mason|LGEE:759;PJM:654
KY|McCracken|LGEE:759;MISO:741;TVA:410
KY|McCreary|LGEE:759;PJM:585,1030
KY|McLean|LGEE:759;MISO:757
KY|Meade|LGEE:797;MISO:816;PJM:873
KY|Menifee|PJM
KY|Mercer|LGEE:759;PJM:52,734,1007
KY|Metcalfe|PJM:644,1066;TVA:1154
KY|Monroe|PJM:644;TVA:1154
KY|Montgomery|LGEE:759;PJM:544
KY|Morgan|PJM
KY|Muhlenberg|LGEE:759;MISO:757;TVA:948
KY|Nelson|LGEE:142,759;PJM:52,734,1007
KY|Nicholas|LGEE:759;PJM:52,654
KY|Ohio|LGEE:759;MISO:757,816;TVA:1206
KY|Oldham|LGEE:759,797;PJM:1019
KY|Owen|LGEE:759;PJM:908,1019
KY|Owsley|PJM
KY|Pendleton|LGEE:246,759;PJM:52,609,908
KY|Perry|PJM
KY|Pike|PJM
KY|Powell|PJM
KY|Pulaski|LGEE:759;PJM:734,740,1030
KY|Robertson|LGEE:759;PJM:52,654
KY|Rockcastle|LGEE:759;PJM:734,740,1030
KY|Rowan|LGEE:759;PJM:544,654,685,758
KY|Russell|LGEE:759;PJM:1030,1066
KY|Scott|LGEE:759;PJM:52,908
KY|Shelby|LGEE:259,759,797;PJM:52,1007,1019
KY|Simpson|TVA
KY|Spencer|LGEE:759,797;PJM:52,1007,1019
KY|Taylor|LGEE:759;PJM:734,873,1066
KY|Todd|TVA
KY|Trigg|TVA
KY|Trimble|LGEE:759,797;PJM:1019
KY|Union|LGEE:759;MISO:757
KY|Warren|PJM:644;TVA:165,1206
KY|Washington|LGEE:759;PJM:52,734,1007
KY|Wayne|PJM
KY|Webster|LGEE:434,759;MISO:757
KY|Whitley|LGEE:577,759;PJM:585;TVA:312
KY|Wolfe|PJM
KY|Woodford|LGEE:259,759;PJM:52
LA|Acadia|MISO
LA|Allen|MISO
LA|Ascension|MISO
LA|Assumption|MISO
LA|Avoyelles|MISO
LA|Beauregard|MISO
LA|Bienville|MISO:543,632;SWPP:1048
LA|Bossier|MISO:632;SWPP:1048
LA|Caddo|SWPP
LA|Calcasieu|MISO
LA|Caldwell|MISO
LA|Cameron|MISO
LA|Catahoula|MISO
LA|Claiborne|MISO
LA|Concordia|MISO
LA|DeSoto|MISO:553;SWPP:936,1048
LA|East Baton Rouge|MISO
LA|East Carroll|MISO
LA|East Feliciana|MISO
LA|Evangeline|MISO
LA|Franklin|MISO
LA|Grant|MISO:553,568,632;SWPP:1048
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
LA|Natchitoches|MISO:387,553,632;SWPP:1048
LA|Orleans|MISO
LA|Ouachita|MISO
LA|Plaquemines|MISO
LA|Pointe Coupee|MISO
LA|Rapides|MISO
LA|Red River|MISO:553,632;SWPP:1048
LA|Richland|MISO
LA|Sabine|MISO:553,632;SWPP:1048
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
LA|Vernon|MISO:38,553,632;SWPP:1048
LA|Washington|MISO
LA|Webster|MISO:369,543,632;SWPP:1048
LA|West Baton Rouge|MISO
LA|West Carroll|MISO
LA|West Feliciana|MISO
LA|Winn|MISO:533,632;SWPP:1048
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
ME|Aroostook|ISNE:1190;NBSO:618,723,1186,1190
ME|Cumberland|ISNE
ME|Franklin|ISNE
ME|Hancock|ISNE:99,1190;NBSO:1190
ME|Kennebec|ISNE
ME|Knox|ISNE
ME|Lincoln|ISNE
ME|Oxford|ISNE
ME|Penobscot|ISNE:99,1190;NBSO:618,1190
ME|Piscataquis|ISNE:99,1190;NBSO:1190
ME|Sagadahoc|ISNE
ME|Somerset|ISNE
ME|Waldo|ISNE:99,1190;NBSO:1190
ME|Washington|ISNE:1190;NBSO:618,1190
ME|York|ISNE
MI|Alcona|MISO
MI|Alger|MISO
MI|Allegan|MISO:302,570,686;PJM:477,732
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
MI|Kalamazoo|MISO:570;PJM:732,830
MI|Kalkaska|MISO
MI|Kent|MISO
MI|Keweenaw|MISO
MI|Lake|MISO
MI|Lapeer|MISO
MI|Leelanau|MISO
MI|Lenawee|MISO:570,588,1192;PJM:830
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
MI|Monroe|MISO:570,588;PJM:830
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
MI|St Joseph|MISO:570;PJM:494,732,830
MI|Tuscola|MISO
MI|Van Buren|MISO:570;PJM:477,732,830,1199
MI|Washtenaw|MISO
MI|Wayne|MISO
MI|Wexford|MISO
MN|Aitkin|MISO
MN|Anoka|MISO
MN|Becker|MISO
MN|Beltrami|MISO
MN|Benton|MISO
MN|Big Stone|MISO:6,407,906;SWPP:1151
MN|Blue Earth|MISO
MN|Brown|MISO
MN|Carlton|MISO
MN|Carver|MISO
MN|Cass|MISO
MN|Chippewa|MISO:6,277,753,832,891,906,983;SWPP:1219
MN|Chisago|MISO
MN|Clay|MISO:144,705,775,891,906,981,1229;SWPP:379,1219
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
MN|Grant|MISO:232,775,906,997;SWPP:1151,1219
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
MN|Lac Qui Parle|MISO:352,832,891,906;SWPP:696,1219
MN|Lake|MISO
MN|Lake of The Woods|MISO
MN|Le Sueur|MISO
MN|Lincoln|MISO:506,832,871,891,906;SWPP:803,1024
MN|Lyon|MISO:358,832,871,891,906,982;SWPP:803
MN|Mahnomen|MISO
MN|Marshall|MISO
MN|Martin|MISO
MN|McLeod|MISO
MN|Meeker|MISO
MN|Mille Lacs|MISO
MN|Morrison|MISO
MN|Mower|MISO
MN|Murray|MISO:647,871,891,982,1029;SWPP:803,1024
MN|Nicollet|MISO
MN|Nobles|MISO:5,169,454,456,538,647,871,891;SWPP:1024
MN|Norman|MISO
MN|Olmsted|MISO
MN|Otter Tail|MISO:3,292,514,775,906,997,1077;SWPP:1219
MN|Pennington|MISO
MN|Pine|MISO
MN|Pipestone|MISO:871,891;SWPP:803,1024
MN|Polk|MISO:228,257,397,552,891,906,912,980,981,1229;SWPP:1219
MN|Pope|MISO
MN|Ramsey|MISO
MN|Red Lake|MISO
MN|Redwood|MISO
MN|Renville|MISO
MN|Rice|MISO
MN|Rock|MISO:871,891;SWPP:349,1024
MN|Roseau|MISO
MN|Scott|MISO
MN|Sherburne|MISO
MN|Sibley|MISO
MN|St Louis|MISO
MN|Stearns|MISO
MN|Steele|MISO
MN|Stevens|MISO:6,906,997;SWPP:1151,1219
MN|Swift|MISO:6,150,753,832,906;SWPP:1219
MN|Todd|MISO
MN|Traverse|MISO:906;SWPP:1151
MN|Wabasha|MISO
MN|Wadena|MISO
MN|Waseca|MISO
MN|Washington|MISO
MN|Watonwan|MISO
MN|Wilkin|MISO:166,775,891,906;SWPP:1151,1219
MN|Winona|MISO
MN|Wright|MISO
MN|Yellow Medicine|MISO:277,832,891,906;SWPP:696,803,1219
MO|Adair|AECI:786,806,1155;MISO:1174
MO|Andrew|AECI:1177;SWPP:637
MO|Atchison|AECI:24,450,1177;SWPP:637
MO|Audrain|AECI:58,75,510,569,975;MISO:1174
MO|Barry|AECI:31,865,910;SWPP:81,374,628
MO|Barton|AECI:33,328,1003;SWPP:338,370,628,637
MO|Bates|AECI:903;SWPP:180,636,637
MO|Benton|AECI:100,555,903,1003,1042;SWPP:637
MO|Bollinger|AECI:50,909,1002;MISO:114,1174
MO|Boone|AECI:58,75,569,725;MISO:190,207,1174
MO|Buchanan|AECI:229,956,1177;SWPP:637
MO|Butler|AECI:909;MISO:548,1174;SWPP:430
MO|Caldwell|AECI:643,956;MISO:1174
MO|Callaway|AECI:58,75,262,569;MISO:1174
MO|Camden|AECI:442,555,671,771,1042;MISO:1174
MO|Cape Girardeau|AECI:50,1002;MISO:114,311,1174
MO|Carroll|AECI:643;SWPP:84,636,637
MO|Carter|AECI
MO|Cass|AECI:903,1213;SWPP:285,636,637
MO|Cedar|AECI:33,1003,1042;SWPP:231,628,637
MO|Chariton|AECI:643,725,806;MISO:1174;SWPP:460,636
MO|Christian|AECI:910,1210,1227;SWPP:398,628
MO|Clark|AECI:786,1155;MISO:313,1174
MO|Clay|AECI:956;MISO:1174;SWPP:636,637
MO|Clinton|AECI:186,643,956,1177;MISO:1174;SWPP:637
MO|Cole|AECI:555,1071;MISO:1174
MO|Cooper|AECI:555;MISO:1174
MO|Crawford|AECI:217,488,495,580,735;MISO:1174
MO|Dade|AECI:33,910,1003,1042;SWPP:628,637,793
MO|Dallas|AECI:771,1042,1210;SWPP:628
MO|Daviess|AECI:643,691,1177;MISO:1174;SWPP:263,637
MO|DeKalb|AECI:186,643,956,1177;MISO:1174;SWPP:637
MO|Dent|AECI
MO|Douglas|AECI
MO|Dunklin|AECI:909,946;MISO:1174;SWPP:314,353
MO|Franklin|AECI:495,580,1071;MISO:1174
MO|Gasconade|AECI:293,580,735,1071;MISO:1174
MO|Gentry|AECI:691,1177;MISO:1174;SWPP:120,484,637
MO|Greene|AECI:910,1042,1210;SWPP:116,628
MO|Grundy|AECI:691;SWPP:637,1152
MO|Harrison|AECI:643,691,1177;SPA:155;SWPP:270,637
MO|Henry|AECI:903,1003;SWPP:637
MO|Hickory|AECI:1003,1042;SWPP:628
MO|Holt|AECI:24,1177;SWPP:637
MO|Howard|AECI:58,725;MISO:1174;SWPP:248,636
MO|Howell|AECI:384,531,726;SWPP:525
MO|Iron|AECI:50;MISO:1174
MO|Jackson|AECI:1213;SWPP:310,636,637
MO|Jasper|AECI:33,865,910;SWPP:187,628
MO|Jefferson|AECI:580;MISO:114,1174
MO|Johnson|AECI:903,1213;SWPP:636,637
MO|Knox|AECI:786,806,1155;MISO:1174
MO|Laclede|AECI
MO|Lafayette|AECI:136,1213;SWPP:298,401,636,637
MO|Lawrence|AECI:865,910;SWPP:374,383,628
MO|Lewis|AECI:786;MISO:1174
MO|Lincoln|AECI:569,582;MISO:1174
MO|Linn|AECI:643,691,806,877;MISO:341,357,362,1174
MO|Livingston|AECI:643,691;MISO:1174;SWPP:109,636,637
MO|Macon|AECI:350,806,1155;MISO:1174;SWPP:319
MO|Madison|AECI:50;MISO:1174;SWPP:261
MO|Maries|AECI:671,735,1071;MISO:1174
MO|Marion|AECI:377,786,835,975;MISO:284,1174;SWPP:411
MO|McDonald|AECI:31,865;SWPP:81,628
MO|Mercer|AECI:691;SWPP:637
MO|Miller|AECI:555,671,1071;MISO:1174
MO|Mississippi|AECI:1002;MISO:1174
MO|Moniteau|AECI:555,1071;MISO:183,1174
MO|Monroe|AECI:58,377,414,569,806,835,975;MISO:1174
MO|Montgomery|AECI:75,569,582;MISO:1174
MO|Morgan|AECI:555;MISO:1174
MO|New Madrid|AECI:909,946,1002;MISO:392,1174;SPA:471
MO|Newton|AECI
MO|Nodaway|AECI:24,1177;SWPP:637
MO|Oregon|AECI:726,909;MISO:501,548
MO|Osage|AECI:1071;MISO:1174
MO|Ozark|AECI
MO|Pemiscot|AECI:946;MISO:1174
MO|Perry|MISO
MO|Pettis|AECI:100,555,1213;MISO:1174;SWPP:636,637
MO|Phelps|AECI:395,580,671,735;MISO:452,482,1174
MO|Pike|AECI:569,582,975;MISO:1174
MO|Platte|AECI:956,1177;SWPP:636,637
MO|Polk|AECI:910,1003,1042;SWPP:628
MO|Pulaski|AECI:442,483,519,671,735,771;MISO:1174
MO|Putnam|AECI
MO|Ralls|AECI:377,569,975;MISO:284,421,1174
MO|Randolph|AECI:58,725,806;MISO:1174;SWPP:636
MO|Ray|AECI:643,956;MISO:1174;SWPP:637
MO|Reynolds|AECI:50,909;MISO:1174
MO|Ripley|AECI:909;MISO:548
MO|Saline|AECI:100,555;MISO:1174;SWPP:358,475,636
MO|Schuyler|AECI:1155;MISO:1174
MO|Scotland|AECI:363,786,1155;MISO:1174
MO|Scott|AECI:1002;MISO:1174;SPA:471
MO|Shannon|AECI
MO|Shelby|AECI
MO|St Charles|AECI:582;MISO:1174
MO|St Clair|AECI:903,1003,1042;SWPP:408,628,637
MO|St Francois|MISO
MO|St Louis|MISO
MO|St Louis City|MISO
MO|Ste Genevieve|MISO
MO|Stoddard|AECI:909,1002;MISO:1174
MO|Stone|AECI:216,910,1227;SWPP:81,628
MO|Sullivan|AECI:691,806,877,1155;MISO:1174;SWPP:365
MO|Taney|AECI:726,1227;SWPP:81,628
MO|Texas|AECI
MO|Vernon|AECI:33,903,1003;SWPP:637
MO|Warren|AECI:75,582;MISO:1174
MO|Washington|AECI:580;MISO:1174
MO|Wayne|AECI
MO|Webster|AECI
MO|Worth|AECI:1177;SWPP:637
MO|Wright|AECI
MS|Adams|MISO
MS|Alcorn|TVA
MS|Amite|MISO
MS|Attala|MISO:317,596,633;TVA:94,614
MS|Benton|TVA
MS|Bolivar|MISO
MS|Calhoun|MISO:633;TVA:852,959
MS|Carroll|MISO
MS|Chickasaw|TVA
MS|Choctaw|MISO:596,633;TVA:0
MS|Claiborne|MISO
MS|Clarke|MISO:600;SOCO:833;TVA:614
MS|Clay|MISO:633;TVA:0,526
MS|Coahoma|MISO
MS|Copiah|MISO
MS|Covington|MISO:600,633,943,1039;SOCO:202,833
MS|DeSoto|MISO:556,633;TVA:883
MS|Forrest|MISO:600,943,1039;SOCO:833
MS|Franklin|MISO
MS|George|MISO:943,1023;SOCO:833
MS|Greene|MISO:1023;SOCO:833
MS|Grenada|MISO
MS|Hancock|SOCO
MS|Harrison|MISO:1023;SOCO:557,833
MS|Hinds|MISO
MS|Holmes|MISO
MS|Humphreys|MISO
MS|Issaquena|MISO
MS|Itawamba|TVA
MS|Jackson|MISO:943,1023;SOCO:833
MS|Jasper|MISO:600,1039;SOCO:833;TVA:614
MS|Jefferson|MISO
MS|Jefferson Davis|MISO:633,943,1039;SOCO:833
MS|Jones|MISO:600;SOCO:833
MS|Kemper|TVA
MS|Lafayette|TVA
MS|Lamar|MISO:943;SOCO:833
MS|Lauderdale|SOCO:833;TVA:614
MS|Lawrence|MISO
MS|Leake|MISO:633;SOCO:833;TVA:94
MS|Lee|TVA
MS|Leflore|MISO
MS|Lincoln|MISO
MS|Lowndes|TVA
MS|Madison|MISO
MS|Marion|MISO:943;SOCO:833
MS|Marshall|TVA
MS|Monroe|TVA
MS|Montgomery|MISO
MS|Neshoba|SOCO:833;TVA:423,614
MS|Newton|MISO:1039;SOCO:833;TVA:94,614
MS|Noxubee|TVA
MS|Oktibbeha|TVA
MS|Panola|MISO:633;TVA:1062
MS|Pearl River|MISO:943;SOCO:557,833
MS|Perry|MISO:600,943,1023;SOCO:833
MS|Pike|MISO
MS|Pontotoc|TVA
MS|Prentiss|TVA
MS|Quitman|MISO
MS|Rankin|MISO:633,1039;TVA:94
MS|Scott|MISO:633,1039;SOCO:833;TVA:94
MS|Sharkey|MISO
MS|Simpson|MISO
MS|Smith|MISO:633,1039;SOCO:833
MS|Stone|MISO:943,1023;SOCO:833
MS|Sunflower|MISO
MS|Tallahatchie|MISO:556,596,633;TVA:1062
MS|Tate|MISO:633;TVA:94,1062
MS|Tippah|TVA
MS|Tishomingo|TVA
MS|Tunica|MISO
MS|Union|TVA
MS|Walthall|MISO
MS|Warren|MISO
MS|Washington|MISO
MS|Wayne|MISO:600,1023;SOCO:833;TVA:614
MS|Webster|MISO:596,633;TVA:0,852
MS|Wilkinson|MISO
MS|Winston|TVA
MS|Yalobusha|MISO:633;TVA:517,1062
MS|Yazoo|MISO
MT|Beaverhead|NWMT
MT|Big Horn|BHBA:964;NWMT:44,882,1079;SWPW:45,824,964,1239
MT|Blaine|NWMT:43,717,882;SWPW:648
MT|Broadwater|NWMT
MT|Carbon|BPAT:653;NWMT:37,882;SWPW:45,1239
MT|Carter|BHBA:49;NWMT:1079;SWPP:682;SWPW:1035
MT|Cascade|NWMT:882;SWPW:648,1055
MT|Chouteau|NWMT:717,882;SWPW:648,1055
MT|Custer|NWMT:1079;SWPP:840;SWPW:812,824,1035
MT|Daniels|SWPP
MT|Dawson|NWMT:1079;SWPP:677,799,840;SWPW:812
MT|Deer Lodge|NWMT
MT|Fallon|NWMT:1079;SWPP:677,840;SWPW:1035
MT|Fergus|NWMT:717,882;SWPW:648
MT|Flathead|BPAT:653,790;NWMT:675,1169
MT|Gallatin|BPAT:640;NWMT:882,938,1191
MT|Garfield|SWPW
MT|Glacier|NWMT
MT|Golden Valley|NWMT:882;SWPW:648
MT|Granite|BPAT:834;NWMT:882
MT|Hill|NWMT
MT|Jefferson|NWMT
MT|Judith Basin|NWMT:882;SWPW:648,1055
MT|Lake|BPAT:653,834;NWMT:1169
MT|Lewis and Clark|NWMT:882,1191;SWPW:1055
MT|Liberty|NWMT:717,808,882;SWPW:1055
MT|Lincoln|BPAT
MT|Madison|NWMT
MT|McCone|SWPP:840,874;SWPW:812
MT|Meagher|NWMT:882,938,1191;SWPW:648
MT|Mineral|BPAT:834;NWMT:882
MT|Missoula|BPAT:834;NWMT:882,979,1169
MT|Musselshell|NWMT:882;SWPW:648,1239
MT|Park|BPAT:653;NWMT:882,938
MT|Petroleum|SWPW
MT|Phillips|NWMT:43,882;SWPP:874
MT|Pondera|NWMT:675,808,882;SWPW:1055
MT|Powder River|BHBA:49,964;NWMT:1079;SWPW:964,1035
MT|Powell|BPAT:834;NWMT:882
MT|Prairie|NWMT:1079;SWPP:840;SWPW:812
MT|Ravalli|BPAT:834;NWMT:882,979
MT|Richland|SWPP:799,813,840;SWPW:812
MT|Roosevelt|SWPP:799,840,874,1020;SWPW:812
MT|Rosebud|NWMT:882,1079;SWPP:840;SWPW:812,824
MT|Sanders|AVA:26;BPAT:653,888;NWMT:882,1169
MT|Sheridan|SWPP
MT|Silver Bow|NWMT
MT|Stillwater|NWMT:37,882;SWPW:648,1239
MT|Sweet Grass|NWMT:37,882,938;SWPW:648
MT|Teton|NWMT:882;SWPW:1055
MT|Toole|NWMT:675,808;SWPW:1055
MT|Treasure|SWPW
MT|Valley|NWMT:43,882;SWPP:874
MT|Wheatland|NWMT:882;SWPW:648
MT|Wibaux|SWPP
MT|Yellowstone|NWMT:882;SWPW:648,824,1239
NC|Alamance|CPLE:610,977;DUK:606,951
NC|Alexander|DUK
NC|Alleghany|DUK
NC|Anson|CPLE:610,944;DUK:606
NC|Ashe|DUK
NC|Avery|CPLE:610;DUK:53;TVA:847
NC|Beaufort|CPLE:516,610,1085;PJM:619,1073,1202
NC|Bertie|PJM
NC|Bladen|CPLE
NC|Brunswick|CPLE:68,478,610;PJM:1202
NC|Buncombe|CPLE:610,666;DUK:606,706
NC|Burke|DUK:381,606,1001,1090;TVA:847
NC|Cabarrus|DUK:209,606,630,1175;PJM:1202
NC|Caldwell|DUK
NC|Camden|PJM
NC|Carteret|CPLE
NC|Caswell|CPLE:610;DUK:606,951
NC|Catawba|DUK
NC|Chatham|CPLE:93,610,977;DUK:606,951
NC|Cherokee|DUK:606;TVA:54,1122,1160
NC|Chowan|CPLE:1093;PJM:13,988,1202
NC|Clay|DUK
NC|Cleveland|DUK
NC|Columbus|CPLE
NC|Craven|CPLE:85,390,610,749;PJM:1073
NC|Cumberland|CPLE:610,646,800,1032;PJM:1202
NC|Currituck|PJM
NC|Dare|PJM
NC|Davidson|DUK
NC|Davie|DUK
NC|Duplin|CPLE
NC|Durham|CPLE:610,1205;DUK:606,951
NC|Edgecombe|CPLE:451,532,610,953,1117,1128,1132,1141;PJM:619,1202
NC|Forsyth|DUK
NC|Franklin|CPLE
NC|Gaston|DUK
NC|Gates|PJM
NC|Graham|DUK:606;TVA:1067
NC|Granville|CPLE:610,1205;DUK:606,951;PJM:818,1202
NC|Greene|CPLE
NC|Guilford|CPLE:610;DUK:606,630,1107
NC|Halifax|CPLE:610,698,1108,1131;PJM:619,988,1094,1202
NC|Harnett|CPLE
NC|Haywood|CPLE:610;DUK:706,1146
NC|Henderson|CPLE:610;DUK:606
NC|Hertford|PJM
NC|Hoke|CPLE
NC|Hyde|PJM
NC|Iredell|DUK
NC|Jackson|CPLE:610;DUK:299,606,706
NC|Johnston|CPLE
NC|Jones|CPLE
NC|Lee|CPLE
NC|Lenoir|CPLE
NC|Lincoln|DUK
NC|Macon|DUK
NC|Madison|CPLE:610,666;DUK:706
NC|Martin|CPLE:516,698;PJM:446,619,1106,1124,1202
NC|McDowell|CPLE:610,666;DUK:606,1001
NC|Mecklenburg|DUK
NC|Mitchell|CPLE:610,666;DUK:1001
NC|Montgomery|CPLE:610,944,977;DUK:630
NC|Moore|CPLE
NC|Nash|CPLE:451,532,610,698,1132,1205;PJM:619,1202
NC|New Hanover|CPLE
NC|Northampton|PJM
NC|Onslow|CPLE
NC|Orange|CPLE:610;DUK:606,951
NC|Pamlico|CPLE:610;PJM:1073
NC|Pasquotank|CPLE:234;PJM:13,1202
NC|Pender|CPLE
NC|Perquimans|CPLE:295;PJM:13,988,1202
NC|Person|CPLE:610;DUK:606,951;PJM:818,1202
NC|Pitt|CPLE:516,532,535,610,688,953,1083,1098,1101;PJM:619,1202
NC|Polk|DUK
NC|Randolph|CPLE:93,610,977;DUK:606,630,1107
NC|Richmond|CPLE
NC|Robeson|CPLE
NC|Rockingham|DUK
NC|Rowan|DUK
NC|Rutherford|CPLE:610;DUK:67,606,1001,1087,1100
NC|Sampson|CPLE
NC|Scotland|CPLE
NC|Stanly|CPLE:610,944;DUK:121,606,1175
NC|Stokes|DUK
NC|Surry|DUK
NC|Swain|DUK
NC|Transylvania|DUK
NC|Tyrrell|PJM
NC|Union|CPLE:944;DUK:376,606,1175
NC|Vance|CPLE:610,1205;PJM:818
NC|Wake|CPLE:610,1080,1143,1205;DUK:606
NC|Warren|CPLE:610,698;PJM:818,1202
NC|Washington|PJM
NC|Watauga|DUK:53,862;TVA:847
NC|Wayne|CPLE
NC|Wilkes|DUK
NC|Wilson|CPLE:532,610,953,1086,1115,1132,1138,1153;PJM:619
NC|Yadkin|DUK
NC|Yancey|CPLE
ND|Adams|MISO:840;SWPP:1025,1219
ND|Barnes|MISO:86,872,889,906;SWPP:509,1219
ND|Benson|MISO:872,889,906;SWPP:351,1219
ND|Billings|MISO:840;SWPP:677,813,996,1219
ND|Bottineau|MISO
ND|Bowman|MISO:840;SWPP:1025,1219
ND|Burke|MISO:840;SWPP:70,850
ND|Burleigh|MISO:840,906;SWPP:79,752,1219
ND|Cass|MISO:86,872,891,906;SWPP:1219
ND|Cavalier|MISO
ND|Dickey|MISO:86,590,840,906;SWPP:1219
ND|Divide|MISO:840;SWPP:70,850,1020
ND|Dunn|MISO:840;SWPP:813,996,1219
ND|Eddy|MISO:872,889,906;SWPP:1219
ND|Emmons|MISO:840;SWPP:79,752,1219
ND|Foster|MISO:889,906;SWPP:1219
ND|Golden Valley|MISO:840;SWPP:677,813,996,1219
ND|Grand Forks|MISO:399,872,891,906;SWPP:1219
ND|Grant|MISO:840;SWPP:842,1219
ND|Griggs|MISO:872,889,906;SWPP:1219
ND|Hettinger|MISO:840;SWPP:842,996,1025
ND|Kidder|MISO:840,889,906;SWPP:79,752,1219
ND|LaMoure|MISO:86,590,840,906;SWPP:1219
ND|Logan|MISO:590,840,906;SWPP:752
ND|McHenry|MISO:814,876,891,906,1189;SWPP:1219
ND|McIntosh|MISO:590,840;SWPP:752
ND|McKenzie|MISO:840;SWPP:799,813,1219
ND|McLean|MISO:814,906,1189;SWPP:79,444,850,1219
ND|Mercer|MISO:840;SWPP:34,486,813,842,996,1219
ND|Morton|MISO:840;SWPP:842,1219
ND|Mountrail|MISO:814,840,906,1189;SWPP:70,850,1219
ND|Nelson|MISO:872,906;SWPP:327,1219
ND|Oliver|MISO:840;SWPP:842,996,1219
ND|Pembina|MISO
ND|Pierce|MISO:876,889,906,1189;SWPP:1219
ND|Ramsey|MISO:88,872,889,906;SWPP:1219
ND|Ransom|MISO:86,590,906;SWPP:1219
ND|Renville|MISO:840,876,906,1189;SWPP:70
ND|Richland|MISO:86,590,840,906;SWPP:1151
ND|Rolette|MISO
ND|Sargent|MISO:86,590,906;SWPP:1219
ND|Sheridan|MISO:814,906,1189;SWPP:79
ND|Sioux|MISO:840;SWPP:842
ND|Slope|MISO:840;SWPP:677,996,1025,1219
ND|Stark|MISO:840;SWPP:996,1219
ND|Steele|MISO:305,467,872,906;SWPP:1219
ND|Stutsman|MISO:590,889,906;SWPP:1219
ND|Towner|MISO:889,906;SWPP:1219
ND|Traill|MISO:86,300,872,891,906;SWPP:1219
ND|Walsh|MISO
ND|Ward|MISO:814,840,891,906,1189;SWPP:70,850,1219
ND|Wells|MISO:889,906,1189;SWPP:1219
ND|Williams|MISO:840;SWPP:70,799,850,1020,1219
NE|Adams|SWPP
NE|Antelope|SWPP
NE|Arthur|SWPW
NE|Banner|SWPW
NE|Blaine|SWPP
NE|Boone|SWPP
NE|Box Butte|SWPP:124,857,1194;SWPW:110,893,935
NE|Boyd|SWPP
NE|Brown|SWPP
NE|Buffalo|SWPP
NE|Burt|SWPP
NE|Butler|SWPP
NE|Cass|SWPP
NE|Cedar|SWPP
NE|Chase|SWPP:309,829,1044,1201;SWPW:716
NE|Cherry|BHBA:770;SWPP:107,508,586,751,857;SWPW:770,893,935
NE|Cheyenne|SWPW
NE|Clay|SWPP
NE|Colfax|SWPP
NE|Cuming|SWPP
NE|Custer|SWPP
NE|Dakota|SWPP
NE|Dawes|SWPP:857;SWPW:868,893
NE|Dawson|SWPP
NE|Deuel|SWPP:191,857;SWPW:716,1222
NE|Dixon|SWPP
NE|Dodge|SWPP
NE|Douglas|SWPP
NE|Dundy|SWPP:148,1044;SWPW:716,1236
NE|Fillmore|SWPP
NE|Franklin|SWPP
NE|Frontier|SWPP
NE|Furnas|SWPP
NE|Gage|SWPP
NE|Garden|SWPP:857;SWPW:935,1222
NE|Garfield|SWPP
NE|Gosper|SWPP
NE|Grant|SWPP:586;SWPW:935
NE|Greeley|SWPP
NE|Hall|SWPP
NE|Hamilton|SWPP
NE|Harlan|SWPP
NE|Hayes|SWPP
NE|Hitchcock|SWPP
NE|Holt|SWPP
NE|Hooker|SWPP:586,1198;SWPW:935
NE|Howard|SWPP
NE|Jefferson|SWPP
NE|Johnson|SWPP
NE|Kearney|SWPP
NE|Keith|SWPP:829,857;SWPW:1222
NE|Keya Paha|SWPP
NE|Kimball|SWPW
NE|Knox|SWPP
NE|Lancaster|SWPP
NE|Lincoln|SWPP
NE|Logan|SWPP
NE|Loup|SWPP
NE|Madison|SWPP
NE|McPherson|SWPP:586;SWPW:935
NE|Merrick|SWPP
NE|Morrill|SWPP:124,170,857;SWPW:110,146,715,935,1222
NE|Nance|SWPP
NE|Nemaha|SWPP
NE|Nuckolls|SWPP
NE|Otoe|SWPP
NE|Pawnee|SWPP
NE|Perkins|SWPP:278,829,857;SWPW:716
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
NE|Scotts Bluff|SWPP:373,857,1197;SWPW:110,268,994,1196,1235
NE|Seward|SWPP
NE|Sheridan|SWPP:857;SWPW:893,935
NE|Sherman|SWPP
NE|Sioux|SWPP:857,1197;SWPW:110,868,893,935,994,1235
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
NJ|Bergen|NYIS:991;PJM:61,971,991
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
NJ|Passaic|NYIS:991;PJM:60,745,971,991
NJ|Salem|PJM
NJ|Somerset|PJM
NJ|Sussex|NYIS:991;PJM:745,991,1057
NJ|Union|PJM
NJ|Warren|PJM
NM|Bernalillo|PNM
NM|Catron|PNM:969,1021,1026;TEPC:856
NM|Chaves|PNM:101,905;SWPP:103,783,993,1049
NM|Cibola|PNM
NM|Colfax|PNM:766,1047,1050,1137;PSCO:978
NM|Curry|PNM:969;SWPP:643,993,1049
NM|De Baca|PNM:101;SWPP:643,993
NM|Dona Ana|EPE:621;PNM:566,969
NM|Eddy|EPE:985;SWPP:103,783,1049
NM|Grant|PNM:566,969;WALC:611
NM|Guadalupe|PNM:101,843;SWPP:643
NM|Harding|PNM:1047,1050;SWPP:643
NM|Hidalgo|PNM:566,969;WALC:611
NM|Lea|SWPP
NM|Lincoln|PNM
NM|Los Alamos|PNM
NM|Luna|EPE:621;PNM:566,969,1021
NM|McKinley|PACE:853;PNM:264,572,969;WALC:744
NM|Mora|PNM
NM|Otero|EPE:621,985;PNM:905,969;SWPP:103
NM|Quay|PNM:1047;SWPP:643,1049
NM|Rio Arriba|PNM:766,890;SWPW:247;WALC:744
NM|Roosevelt|SWPP
NM|San Juan|PACE:853;PNM:969;SWPW:137,247;WALC:744,1219
NM|San Miguel|PNM:101,843,969,1050;SWPP:643
NM|Sandoval|PNM:101,572,969;WALC:744
NM|Santa Fe|PNM:101,843,969;WALC:744
NM|Sierra|EPE:621;PNM:504,1021,1026
NM|Socorro|PNM
NM|Taos|PNM
NM|Torrance|PNM
NM|Union|PNM:969,1047,1050;SWPP:1157
NM|Valencia|PNM
NV|Carson City|NEVP
NV|Churchill|NEVP
NV|Clark|CISO:1185;NEVP:560,860,907;WALC:7,164,1219
NV|Douglas|NEVP
NV|Elko|BPAT:974;NEVP:851,1022,1211
NV|Esmeralda|CISO:1185;NEVP:1022
NV|Eureka|NEVP
NV|Humboldt|BPAT:701;NEVP:1022
NV|Lander|NEVP
NV|Lincoln|NEVP
NV|Lyon|NEVP
NV|Mineral|NEVP
NV|Nye|CISO:1185;NEVP:851,860,1022
NV|Pershing|NEVP
NV|Storey|NEVP
NV|Washoe|CISO:958;NEVP:1022;PACW:1056
NV|White Pine|NEVP
NY|Albany|NYIS
NY|Allegany|NYIS
NY|Bronx|NYIS
NY|Broome|NYIS
NY|Cattaraugus|NYIS
NY|Cayuga|NYIS
NY|Chautauqua|NYIS
NY|Chemung|NYIS:864;PJM:651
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
NY|Suffolk|ISNE:652;NYIS:794,1193
NY|Sullivan|NYIS
NY|Tioga|NYIS:864;PJM:651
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
OK|Adair|AECI:573,774;SWPP:23,489,884,899,911
OK|Alfalfa|SWPP
OK|Atoka|AECI:761;SWPP:111,899,949,970,1036
OK|Beaver|SWPP
OK|Beckham|SWPP
OK|Blaine|SWPP
OK|Bryan|SWPP
OK|Caddo|SWPP
OK|Canadian|SWPP
OK|Carter|SWPP
OK|Cherokee|AECI:573,774;SWPP:884,899,911,970,1061
OK|Choctaw|SWPP
OK|Cimarron|PNM:1047;SWPP:1157
OK|Cleveland|SWPP
OK|Coal|SWPP
OK|Comanche|SWPP
OK|Cotton|SWPP
OK|Craig|SWPP
OK|Creek|AECI:102,612;SWPP:77,731,899,970,1119
OK|Custer|SWPP
OK|Delaware|AECI:774;SWPP:628,884,911,970
OK|Dewey|SWPP
OK|Ellis|SWPP
OK|Garfield|AECI:102;SWPP:15,113,756,899
OK|Garvin|SPA:340;SWPP:540,899,949,998
OK|Grady|SWPP
OK|Grant|SWPP
OK|Greer|SWPP
OK|Harmon|SWPP
OK|Harper|SWPP
OK|Haskell|AECI:573;SWPP:899,970
OK|Hughes|SWPP
OK|Jackson|SWPP
OK|Jefferson|SWPP
OK|Johnston|SWPP
OK|Kay|SWPP
OK|Kingfisher|AECI:316;SWPP:113,899
OK|Kiowa|SWPP
OK|Latimer|AECI:573,761;SWPP:970
OK|Le Flore|AECI:573,761;MISO:984;SWPP:23,111,899,970,1136
OK|Lincoln|AECI:102,612;SWPP:77,492,899,966
OK|Logan|AECI:102;SWPP:113,406,899
OK|Love|SWPP
OK|Major|SWPP
OK|Marshall|SWPP
OK|Mayes|AECI:774;SWPP:435,683,884,970
OK|McClain|SPA:436;SWPP:898,899,949,970,998
OK|McCurtain|MISO:984,1041;SWPP:111,970
OK|McIntosh|AECI:612;SWPP:77,899,970
OK|Murray|SWPP
OK|Muskogee|AECI:573,612,774;SWPP:899
OK|Noble|AECI:102;SWPP:421,731,756,899
OK|Nowata|AECI:1188;SWPP:884,970,1133
OK|Okfuskee|AECI:612;SWPP:77,899,970
OK|Oklahoma|AECI:102;SWPP:77,113,230,898,899
OK|Okmulgee|AECI:612;SWPP:77,899,970
OK|Osage|AECI:1188;SWPP:304,418,429,474,731,756,899,970
OK|Ottawa|SWPP
OK|Pawnee|AECI:102;SWPP:419,731,899
OK|Payne|AECI:102;SWPP:218,541,731,899,1052
OK|Pittsburg|AECI:573,761;SWPP:899,949,970
OK|Pontotoc|SWPP
OK|Pottawatomie|SWPP
OK|Pushmataha|AECI:761;SWPP:111,970
OK|Roger Mills|SWPP
OK|Rogers|AECI:774,1188;SWPP:197,884,970
OK|Seminole|AECI:612;SWPP:77,899,949
OK|Sequoyah|AECI:573;SWPP:23,461,899,911
OK|Stephens|SWPP
OK|Texas|SWPP
OK|Tillman|SWPP
OK|Tulsa|AECI:612,1188;SWPP:203,474,731,899,970
OK|Wagoner|AECI:612,774;SWPP:899,970,1204
OK|Washington|AECI:1188;SWPP:576,970
OK|Washita|SWPP
OK|Woods|SWPP
OK|Woodward|SWPP
OR|Baker|BPAT:56,901;IPCO:729
OR|Benton|BPAT:571;PACW:627,931
OR|Clackamas|BPAT:56;PGE:78,962
OR|Clatsop|BPAT:56,547,1074,1216;PACW:931
OR|Columbia|BPAT:56,547,564,1216;PGE:962
OR|Coos|BPAT:56,98,140,574,603;PACW:931
OR|Crook|BPAT:56,91,701;PACW:931
OR|Curry|BPAT
OR|Deschutes|BPAT:56,91,701,827;PACW:931
OR|Douglas|BPAT:56,98,226,574,603,1172;PACW:627,931
OR|Gilliam|BPAT:56,562,1207;PACW:931
OR|Grant|BPAT:91,563,901;IPCO:729
OR|Harney|BPAT:701,901;IPCO:729
OR|Hood River|BPAT:56,188,721;PACW:931
OR|Jackson|PACW
OR|Jefferson|BPAT:56,91,1207;PACW:931
OR|Josephine|PACW
OR|Klamath|BPAT:56,827;PACW:931
OR|Lake|BPAT:56,701,827;PACW:931,1056
OR|Lane|BPAT:46,56,98,243,480,571,603,779,827;PACW:627,931
OR|Lincoln|BPAT:56,98,571;PACW:931
OR|Linn|BPAT:56,91,571;PACW:627,931
OR|Malheur|BPAT:701;IPCO:729
OR|Marion|BPAT:56,571,1005;PACW:931;PGE:962
OR|Morrow|BPAT:56,562,1171;PACW:931
OR|Multnomah|BPAT:56,188,564;PACW:931;PGE:962
OR|Polk|BPAT:56,375,571,1005;PACW:931;PGE:962
OR|Sherman|BPAT:56,562,1207;PACW:931
OR|Tillamook|BPAT:56,1074,1216;PACW:931
OR|Umatilla|BPAT:56,294,368,562,563,565,1171;PACW:931
OR|Union|BPAT
OR|Wallowa|BPAT:551;IPCO:729;PACW:931
OR|Wasco|BPAT:56,91,892,1207;PACW:931
OR|Washington|BPAT:56,253,1216;PGE:962
OR|Wheeler|BPAT
OR|Yamhill|BPAT:56,361,1074,1216;PGE:962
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
PA|Pike|NYIS:952;PJM:651,913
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
SC|Abbeville|DUK:117,227,606,782,791;SCEG:602
SC|Aiken|SC:8,822;SCEG:602
SC|Allendale|SC:620,934;SCEG:602
SC|Anderson|DUK
SC|Bamberg|SC:28,558,620;SCEG:602
SC|Barnwell|SC:8,620;SCEG:602
SC|Beaufort|SC:934;SCEG:602
SC|Berkeley|SC:40,620,1027;SCEG:602
SC|Calhoun|SC:8,1158;SCEG:602
SC|Charleston|SC:40;SCEG:602
SC|Cherokee|DUK
SC|Chester|DUK:606,792,1240;SC:639
SC|Chesterfield|CPLE:610;SC:801,805
SC|Clarendon|CPLE:610;SC:51,1017
SC|Colleton|SC:558,620;SCEG:602
SC|Darlington|CPLE:610;SC:805
SC|Dillon|CPLE:610;SC:805
SC|Dorchester|SC:40,558,620;SCEG:602
SC|Edgefield|DUK:606;SC:8;SCEG:602
SC|Fairfield|DUK:606;SC:639,866;SCEG:602,1150
SC|Florence|CPLE:610;SC:805,1017
SC|Georgetown|CPLE:610;SC:267,1017,1027
SC|Greenville|DUK
SC|Greenwood|DUK:606,689,791;SC:8;SCEG:602
SC|Hampton|SC:620,934;SCEG:602
SC|Horry|CPLE:610;SC:722,1027
SC|Jasper|SC:934;SCEG:602
SC|Kershaw|CPLE:185,610;DUK:606;SC:51,639,801,1158
SC|Lancaster|DUK:606,1240;SC:801
SC|Laurens|DUK:332,554,606,782;SC:866
SC|Lee|CPLE:185,610;SC:51,805
SC|Lexington|SC:8,822,866,1158;SCEG:602
SC|Marion|CPLE:610;SC:805
SC|Marlboro|CPLE:610;SC:149,805
SC|McCormick|DUK:606,791;SC:8;SCEG:602,1120
SC|Newberry|DUK:67,394,606,782,1129;SC:822,866;SCEG:602
SC|Oconee|DUK
SC|Orangeburg|SC:8,620,1158;SCEG:405,602
SC|Pickens|DUK
SC|Richland|SC:639,822,1158;SCEG:602
SC|Saluda|DUK:606;SC:8,822;SCEG:602
SC|Spartanburg|DUK
SC|Sumter|CPLE:185,610;SC:51,1158
SC|Union|DUK:67,507,606,782,792;SCEG:602
SC|Williamsburg|CPLE:610;SC:1017
SC|York|DUK:67,448,606,792,1240;SC:639
SD|Aurora|SWPP
SD|Beadle|SWPP
SD|Bennett|BHBA:770;SWPW:770
SD|Bon Homme|SWPP
SD|Brookings|MISO:906;SWPP:132,135,172,513,527,696,763,1024
SD|Brown|MISO:840;SWPP:281,290,773,881,886
SD|Brule|SWPP
SD|Buffalo|SWPP
SD|Butte|BHBA:49,72;SWPP:682;SWPW:72
SD|Campbell|MISO:840;SWPP:76
SD|Charles Mix|SWPP
SD|Clark|SWPP
SD|Clay|SWPP
SD|Codington|MISO:906;SWPP:559,696,881,1208,1225
SD|Corson|MISO:840;SWPP:360,682,844
SD|Custer|BHBA:49;SWPP:48
SD|Davison|SWPP
SD|Day|MISO:840,906;SWPP:559,773,881,886
SD|Deuel|MISO:906;SWPP:559,696,881,1024,1225
SD|Dewey|SWPP
SD|Douglas|SWPP
SD|Edmunds|MISO:840;SWPP:638,881,886
SD|Fall River|BHBA:49;SWPP:48;SWPW:868
SD|Faulk|MISO:840;SWPP:589,638,881,886
SD|Grant|MISO:156,840,906;SWPP:559,696,1225
SD|Gregory|SWPP
SD|Haakon|SWPP
SD|Hamlin|MISO:906;SWPP:175,241,559,696,763,881,1024
SD|Hand|SWPP
SD|Hanson|MISO:891;SWPP:92,881,1036
SD|Harding|MISO:840;SWPP:682,1035
SD|Hughes|SWPP
SD|Hutchinson|MISO:891;SWPP:604,881,1036
SD|Hyde|SWPP
SD|Jackson|BHBA:770;SWPP:1213,1218;SWPW:770
SD|Jerauld|SWPP
SD|Jones|SWPP
SD|Kingsbury|MISO:139,906;SWPP:132,559,589,763,881,1024
SD|Lake|MISO:352,891,906;SWPP:1024,1036
SD|Lawrence|BHBA:49,72;SWPP:48;SWPW:72
SD|Lincoln|MISO:825,891;SWPP:153,550,1036
SD|Lyman|SWPP
SD|Marshall|MISO:906;SWPP:773,881,886,1114,1151
SD|McCook|MISO:891;SWPP:1024,1036
SD|McPherson|MISO:840;SWPP:638,886
SD|Meade|BHBA:49,72;SWPP:48,245,682,1218;SWPW:72
SD|Mellette|BHBA:770;SWPP:107,995,1213;SWPW:770
SD|Miner|MISO:307,891;SWPP:92,589,1024,1036
SD|Minnehaha|MISO:473,891;SWPP:1024,1036
SD|Moody|MISO:249,891,906;SWPP:204,1024
SD|Oglala Lakota|BHBA:770;SWPP:48,857,1218;SWPW:770
SD|Pennington|BHBA:49;SWPP:48,1218
SD|Perkins|MISO:840;SWPP:682
SD|Potter|MISO:840;SWPP:76
SD|Roberts|MISO:840,906;SWPP:559,773,1151,1225
SD|Sanborn|MISO:891;SWPP:92,589,881
SD|Spink|SWPP
SD|Stanley|SWPP
SD|Sully|SWPP
SD|Todd|BHBA:770;SWPP:107;SWPW:770
SD|Tripp|SWPP
SD|Turner|MISO:891;SWPP:415,550,881,1024,1036
SD|Union|MISO:825;SWPP:153,236,550,1036,1173
SD|Walworth|MISO:840;SWPP:76
SD|Yankton|SWPP
SD|Ziebach|SWPP
TN|Anderson|TVA
TN|Bedford|TVA
TN|Benton|TVA
TN|Bledsoe|TVA
TN|Blount|TVA
TN|Bradley|TVA
TN|Campbell|PJM:585;TVA:199,312,321
TN|Cannon|TVA
TN|Carroll|TVA
TN|Carter|TVA
TN|Cheatham|TVA
TN|Chester|TVA
TN|Claiborne|PJM:585;TVA:321,965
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
TN|Hawkins|PJM:764;TVA:719,965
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
TN|Pickett|PJM:1030;TVA:1180,1203
TN|Polk|TVA
TN|Putnam|TVA
TN|Rhea|TVA
TN|Roane|TVA
TN|Robertson|TVA
TN|Rutherford|TVA
TN|Scott|PJM:1030;TVA:955,1203
TN|Sequatchie|TVA
TN|Sevier|TVA
TN|Shelby|TVA
TN|Smith|TVA
TN|Stewart|TVA
TN|Sullivan|PJM:764;TVA:171,235,748
TN|Sumner|TVA
TN|Tipton|MISO:631;TVA:215,1046
TN|Trousdale|TVA
TN|Unicoi|TVA
TN|Union|TVA
TN|Van Buren|TVA
TN|Warren|TVA
TN|Washington|PJM:764;TVA:235,748,1095
TN|Wayne|TVA
TN|Weakley|TVA
TN|White|TVA
TN|Williamson|TVA
TN|Wilson|TVA
TX|Anderson|ERCO
TX|Andrews|ERCO:900;SWPP:802,1049
TX|Angelina|ERCO:724,900;MISO:742,1009
TX|Aransas|ERCO
TX|Archer|ERCO:1,660,738,900,1069,1159;SWPP:1045
TX|Armstrong|ERCO:687;SWPP:1049,1059
TX|Atascosa|ERCO
TX|Austin|ERCO
TX|Bailey|SWPP
TX|Bandera|ERCO
TX|Bastrop|ERCO
TX|Baylor|ERCO:1,466,900,1069,1159;SWPP:1045
TX|Bee|ERCO
TX|Bell|ERCO
TX|Bexar|ERCO
TX|Blanco|ERCO
TX|Borden|ERCO:42,900;SWPP:802,1049
TX|Bosque|ERCO
TX|Bowie|MISO:1041;SWPP:62,1048
TX|Brazoria|ERCO
TX|Brazos|ERCO:174,201,823,855,1068;MISO:634
TX|Brewster|ERCO
TX|Briscoe|ERCO:1,789;SWPP:1049,1059
TX|Brooks|ERCO
TX|Brown|ERCO
TX|Burleson|ERCO:32,55,174;MISO:181,634
TX|Burnet|ERCO
TX|Caldwell|ERCO
TX|Calhoun|ERCO
TX|Callahan|ERCO
TX|Cameron|ERCO
TX|Camp|SWPP
TX|Carson|SWPP
TX|Cass|MISO:1041;SWPP:62,1048,1181
TX|Castro|SWPP
TX|Chambers|ERCO:90;MISO:634
TX|Cherokee|ERCO
TX|Childress|ERCO:1,687,789,1031;SWPP:700,1031,1048
TX|Clay|ERCO
TX|Cochran|SWPP
TX|Coke|ERCO
TX|Coleman|ERCO
TX|Collin|ERCO
TX|Collingsworth|ERCO:687,789;SWPP:1048
TX|Colorado|ERCO
TX|Comal|ERCO
TX|Comanche|ERCO
TX|Concho|ERCO
TX|Cooke|ERCO
TX|Coryell|ERCO
TX|Cottle|ERCO:1,789,1031;SWPP:1031,1049
TX|Crane|ERCO
TX|Crockett|ERCO
TX|Crosby|ERCO:789,1031;SWPP:1031,1049
TX|Culberson|EPE:621;ERCO:900,985
TX|Dallam|PNM:1047;SWPP:986,1049,1157
TX|Dallas|ERCO
TX|Dawson|ERCO:900;SWPP:802,1049
TX|DeWitt|ERCO
TX|Deaf Smith|SWPP
TX|Delta|ERCO
TX|Denton|ERCO
TX|Dickens|ERCO:1,789,1031;SWPP:1031
TX|Dimmit|ERCO
TX|Donley|ERCO:687,789;SWPP:1048,1049
TX|Duval|ERCO
TX|Eastland|ERCO
TX|Ector|ERCO:275,900;SWPP:1049
TX|Edwards|ERCO
TX|El Paso|EPE:621;ERCO:985
TX|Ellis|ERCO
TX|Erath|ERCO
TX|Falls|ERCO:707,855,900;MISO:634
TX|Fannin|ERCO
TX|Fayette|ERCO
TX|Fisher|ERCO
TX|Floyd|ERCO:789,1031;SWPP:250,1031,1049
TX|Foard|ERCO:1,1031,1159;SWPP:1031,1045,1049
TX|Fort Bend|ERCO
TX|Franklin|ERCO:643,1069;SWPP:62,1048,1233
TX|Freestone|ERCO
TX|Frio|ERCO
TX|Gaines|ERCO:900;SWPP:783,802,1049
TX|Galveston|ERCO:90,1069;MISO:634
TX|Garza|ERCO:42,1031;SWPP:802,1031,1049
TX|Gillespie|ERCO
TX|Glasscock|ERCO
TX|Goliad|ERCO
TX|Gonzales|ERCO
TX|Gray|ERCO:687;SWPP:1048,1049
TX|Grayson|ERCO
TX|Gregg|SWPP
TX|Grimes|ERCO:823,1010;MISO:634
TX|Guadalupe|ERCO
TX|Hale|ERCO:789,1031;SWPP:778,1031,1049,1059
TX|Hall|ERCO:1,789,1031;SWPP:1031,1048
TX|Hamilton|ERCO
TX|Hansford|SWPP
TX|Hardeman|ERCO:1,1031;SWPP:700,1031,1045
TX|Hardin|MISO
TX|Harris|ERCO:90,1010;MISO:634
TX|Harrison|SWPP
TX|Hartley|PNM:1047;SWPP:986,1049
TX|Haskell|ERCO
TX|Hays|ERCO
TX|Hemphill|ERCO:687;SWPP:879,1049
TX|Henderson|ERCO
TX|Hidalgo|ERCO
TX|Hill|ERCO
TX|Hockley|ERCO:1031;SWPP:778,802,1031,1049
TX|Hood|ERCO
TX|Hopkins|ERCO:643,900;SWPP:1048,1233
TX|Houston|ERCO:724,900;MISO:634
TX|Howard|ERCO:900;SWPP:802
TX|Hudspeth|EPE:621;ERCO:985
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
TX|Kent|ERCO:1,42,900,1031;SWPP:1031
TX|Kerr|ERCO
TX|Kimble|ERCO
TX|King|ERCO:1,1031,1159;SWPP:1031
TX|Kinney|ERCO
TX|Kleberg|ERCO
TX|Knox|ERCO
TX|La Salle|ERCO
TX|Lamar|ERCO
TX|Lamb|ERCO:1031;SWPP:27,778,1031,1049
TX|Lampasas|ERCO
TX|Lavaca|ERCO
TX|Lee|ERCO
TX|Leon|ERCO:724,855,900;MISO:634
TX|Liberty|ERCO:90;MISO:339,634,1009
TX|Limestone|ERCO:854,855,900;MISO:634
TX|Lipscomb|SWPP
TX|Live Oak|ERCO
TX|Llano|ERCO
TX|Loving|ERCO
TX|Lubbock|ERCO:346,1031;SWPP:802,1031,1049
TX|Lynn|ERCO:900,1031;SWPP:802,1031,1049
TX|Madison|ERCO:724,823,855;MISO:634
TX|Marion|SWPP
TX|Martin|ERCO:900;SWPP:802
TX|Mason|ERCO
TX|Matagorda|ERCO
TX|Maverick|ERCO
TX|McCulloch|ERCO
TX|McLennan|ERCO
TX|McMullen|ERCO
TX|Medina|ERCO
TX|Menard|ERCO
TX|Midland|ERCO:900;SWPP:1049
TX|Milam|ERCO:32,55,707,900;MISO:634
TX|Mills|ERCO
TX|Mitchell|ERCO
TX|Montague|ERCO
TX|Montgomery|ERCO:90,823,1010;MISO:634,1009
TX|Moore|SWPP
TX|Morris|SWPP
TX|Motley|ERCO:1,789,1031;SWPP:1031,1049
TX|Nacogdoches|ERCO:105,900;MISO:595;SWPP:1000
TX|Navarro|ERCO
TX|Newton|MISO
TX|Nolan|ERCO
TX|Nueces|ERCO
TX|Ochiltree|SWPP
TX|Oldham|SWPP
TX|Orange|MISO
TX|Palo Pinto|ERCO
TX|Panola|MISO:595;SWPP:936,1000,1048
TX|Parker|ERCO
TX|Parmer|SWPP
TX|Pecos|ERCO
TX|Polk|MISO
TX|Potter|SWPP
TX|Presidio|ERCO
TX|Rains|ERCO:643,1069;SWPP:1048,1233
TX|Randall|ERCO:687;SWPP:1049,1059
TX|Reagan|ERCO
TX|Real|ERCO
TX|Red River|ERCO:777,900,1069;SWPP:62,1048
TX|Reeves|ERCO
TX|Refugio|ERCO
TX|Roberts|ERCO:687;SWPP:879,1049
TX|Robertson|ERCO:174,289,855,1069;MISO:634
TX|Rockwall|ERCO
TX|Runnels|ERCO
TX|Rusk|ERCO:105,900;MISO:595;SWPP:1000,1048,1181
TX|Sabine|MISO
TX|San Augustine|MISO
TX|San Jacinto|MISO
TX|San Patricio|ERCO
TX|San Saba|ERCO
TX|Schleicher|ERCO
TX|Scurry|ERCO
TX|Shackelford|ERCO
TX|Shelby|ERCO:502;MISO:595;SWPP:1000,1048
TX|Sherman|SWPP
TX|Smith|ERCO:105,900;SWPP:1048,1181,1233
TX|Somervell|ERCO
TX|Starr|ERCO
TX|Stephens|ERCO
TX|Sterling|ERCO
TX|Stonewall|ERCO:1,42,1031,1159;SWPP:1031
TX|Sutton|ERCO
TX|Swisher|ERCO:789;SWPP:505,1049,1059
TX|Tarrant|ERCO
TX|Taylor|ERCO
TX|Terrell|ERCO
TX|Terry|ERCO:900;SWPP:173,802,1049
TX|Throckmorton|ERCO
TX|Titus|ERCO:1069;SWPP:62,1048,1233
TX|Tom Green|ERCO
TX|Travis|ERCO
TX|Trinity|ERCO:724,900;MISO:634,1009
TX|Tyler|MISO
TX|Upshur|SWPP
TX|Upton|ERCO
TX|Uvalde|ERCO
TX|Val Verde|ERCO
TX|Van Zandt|ERCO:643,900,1069,1163;SWPP:1048,1233
TX|Victoria|ERCO
TX|Walker|ERCO:724,823;MISO:634,1009
TX|Waller|ERCO:90,291,823,1010;MISO:634
TX|Ward|ERCO
TX|Washington|ERCO:55,168,645;MISO:634
TX|Webb|ERCO
TX|Wharton|ERCO
TX|Wheeler|ERCO:687;SWPP:879,1048,1049
TX|Wichita|ERCO:1,900;SWPP:233,1045
TX|Wilbarger|ERCO:1,900,1159;SWPP:1045,1049
TX|Willacy|ERCO
TX|Williamson|ERCO
TX|Wilson|ERCO
TX|Winkler|ERCO
TX|Wise|ERCO
TX|Wood|ERCO:643,900;SWPP:1048,1181,1233
TX|Yoakum|SWPP
TX|Young|ERCO
TX|Zapata|ERCO
TX|Zavala|ERCO
UT|Beaver|PACE
UT|Box Elder|BPAT:974;PACE:65,931
UT|Cache|PACE
UT|Carbon|PACE
UT|Daggett|SWPW:64,841;WALC:1219
UT|Davis|PACE
UT|Duchesne|PACE:931;SWPW:841
UT|Emery|PACE
UT|Garfield|PACE:931;SWPW:669;WALC:1072
UT|Grand|PACE
UT|Iron|PACE:601,931,941,1126;SWPW:669
UT|Juab|NEVP:851;PACE:785,858,931
UT|Kane|SWPW
UT|Millard|NEVP:851;PACE:601,649,755,817,931,1109,1124
UT|Morgan|PACE
UT|Piute|PACE:931;SWPW:669
UT|Rich|PACE
UT|Salt Lake|PACE:386,931;WALC:1219
UT|San Juan|PACE:160,853,931;SWPW:629;WALC:1219
UT|Sanpete|PACE
UT|Sevier|PACE:376,931;SWPW:669
UT|Summit|PACE:931;SWPW:64
UT|Tooele|NEVP:851,1211;PACE:931
UT|Uintah|PACE:931;SWPW:841;WALC:1219
UT|Utah|PACE
UT|Wasatch|PACE:710,931;SWPW:841
UT|Washington|PACE:239,463,481,516,601,727,931;SWPW:669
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
VA|Bristol City|PJM:1202;TVA:66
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
VA|Dickenson|LGEE:759;PJM:20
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
VA|Lee|LGEE:759;TVA:965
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
VA|Russell|LGEE:759;PJM:20
VA|Salem City|PJM
VA|Scott|LGEE:759;PJM:20;TVA:66,965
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
VA|Washington|PJM:20;TVA:66
VA|Waynesboro City|PJM
VA|Westmoreland|PJM
VA|Williamsburg City|PJM
VA|Winchester City|PJM
VA|Wise|LGEE:759;PJM:20;TVA:965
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
WA|Adams|AVA:26;BPAT:41,56,733;GCPD:929
WA|Asotin|AVA:26,551;BPAT:733,914
WA|Benton|BPAT:39,56,442,915,922;PACW:931
WA|Chelan|BPAT:56;CHPD:916
WA|Clallam|BPAT
WA|Clark|BPAT
WA|Columbia|BPAT:565,733;PACW:931
WA|Cowlitz|BPAT:56,917,923;PACW:931
WA|Douglas|BPAT:56,213,859;DOPD:918;GCPD:929
WA|Ferry|AVA:26;BPAT:56,859,919
WA|Franklin|BPAT
WA|Garfield|AVA:551;BPAT:733;PACW:931
WA|Grant|AVA:26;BPAT:41,56,213;GCPD:929
WA|Grays Harbor|BPAT
WA|Island|BPAT:927;PSEI:972
WA|Jefferson|BPAT
WA|King|BPAT:56,367,1065;CHPD:916;PSEI:972;SCL:464;TPWR:498
WA|Kitsap|BPAT:56,930,947;PSEI:972
WA|Kittitas|BPAT:56,237,921;CHPD:916;GCPD:929;PSEI:972
WA|Klickitat|BPAT
WA|Lewis|BPAT:39,56,190,920,923;TPWR:498
WA|Lincoln|AVA:26;BPAT:41,56,733;GCPD:929
WA|Mason|BPAT:924,930;TPWR:498
WA|Okanogan|BPAT:56,213,859,896,919;CHPD:916;DOPD:925
WA|Pacific|BPAT
WA|Pend Oreille|AVA:26,926;BPAT:56,888
WA|Pierce|BPAT:56,367,626,776,895,923,930,940,947,1065,1092,1139;PSEI:972;TPWR:498,1130
WA|San Juan|BPAT
WA|Skagit|BPAT:56;PSEI:972
WA|Skamania|BPAT
WA|Snohomish|BPAT
WA|Spokane|AVA:26,194,767,837;BPAT:56,733,1187
WA|Stevens|AVA:26,195;BPAT:56,733
WA|Thurston|BPAT:56,190,920,923,1065;PSEI:972
WA|Wahkiakum|BPAT
WA|Walla Walla|BPAT:56,565,733;PACW:931
WA|Whatcom|BPAT:56,158,928;PSEI:496,972
WA|Whitman|AVA:26,551;BPAT:41,733
WA|Yakima|BPAT:39,56,922,1237;PACW:931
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
WY|Albany|BHBA:108;PACE:931;SWPW:80,715,1219,1224
WY|Big Horn|PACE:221,931,1084;SWPW:45,670,714,1219
WY|Campbell|BHBA:49,964;SWPW:269,964
WY|Carbon|PACE:931;PSCO:1238;SWPW:80,714,1219
WY|Converse|PACE:931;SWPW:868,1219
WY|Crook|BHBA:49,964;SWPW:269,964,1035
WY|Fremont|PACE:828,931;SWPW:714,1219
WY|Goshen|SWPW
WY|Hot Springs|PACE:931;SWPW:714,1219
WY|Johnson|BHBA:964;PACE:931;SWPW:45,714,840,964
WY|Laramie|BHBA:108;SWPW:426,715,1219,1224,1235
WY|Lincoln|BPAT:798;PACE:931;SWPW:64,1219
WY|Natrona|PACE:931;SWPW:714,1219
WY|Niobrara|SWPW
WY|Park|NWMT:37,882;PACE:931,1231;SWPW:45,200,431,670,714,1219
WY|Platte|PACE:931;SWPW:868,1105,1148,1219,1224,1235
WY|Sheridan|BHBA:964;NWMT:44;SWPW:45,840,964
WY|Sublette|BPAT:798;PACE:931
WY|Sweetwater|PACE:931;SWPW:64,1219
WY|Teton|BPAT:640,798;NWMT:882;SWPW:714
WY|Uinta|PACE:931;SWPW:64
WY|Washakie|PACE:931;SWPW:45,714,1219
WY|Weston|BHBA:49,964;SWPW:868,964
`;

let rows: readonly CountyRow[] | undefined;

/** Every county. Parsed on the first call. */
export function countyRows(): readonly CountyRow[] {
  if (rows) return rows;
  const names = UTILITIES.trim().split('\n');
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
