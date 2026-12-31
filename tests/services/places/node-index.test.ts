/**
 * @fileoverview Names that only the operators' location lists have, over cuts of the real lists of
 * 2026-12-23 and 24: exact IDs, words, misses, more matches than fit, and lists that don't load. Then
 * the search over everything, whose every id has to work as typed back.
 * @module tests/services/places/node-index
 */

import { describe, expect, it } from 'vitest';
import type { OperatorId } from '@/services/grid/types.js';
import type { PlaceMatch } from '@/services/places/types.js';
import { restoreClockAfterEach, startCall } from '../../helpers/clock.js';
import { fixtureBytes } from '../../helpers/fixtures.js';
import type { Site } from '../../helpers/market.js';
import { brief, openPlaces, type Places } from '../../helpers/places.js';
import { csv, dropped, rejection, status } from '../../helpers/upstream.js';
import { buildZip } from '../../helpers/zip.js';

restoreClockAfterEach();

const zipReply = (files: Parameters<typeof buildZip>[0]) =>
  new Response(buildZip(files), { headers: { 'content-type': 'application/zip' } });

/** Hubs, zones, and groups of nodes, 57 of them with `UNITS` in the name. */
const APNODES = new TextDecoder().decode(fixtureBytes('caiso-apnode-20261223.csv'));

const pnode = (id: string, since = '2015-07-23') =>
  `${id},,${id},,${since}T00:00:00,2030-12-31T23:59:59,${since}T07:00:00-00:00,2031-01-01T07:59:59-00:00,N,,,,,`;
const PNODES = [
  'PNODE_ID,PNODE_TYPE,DESCRIPTION,COMMENTS,EFF_START_DT,EFF_END_DT,EFF_START_DT_GMT,EFF_END_DT_GMT,CB_NODE_FLAG,MAX_CB_MW,MAX_CB_MW_EFF_START_DT,MAX_CB_MW_EFF_END_DT,MAX_CB_MW_EFF_START_DT_GMT,MAX_CB_MW_EFF_END_DT_GMT',
  ...[
    ...['0096WD_7_N001', 'CLARK_GNODE 4', 'CLARK_GNODE14', 'OAKLAND_1_N001', 'AKRON_LNODERON'],
    ...['HUGHESBH_LNODEGILLETTE', 'CONDA_LNODED1', 'LONGMEAD_LNODEDOW'],
    ...['BPAT_COBH-APND', 'BPAT_MIDCREMOTE-APND'],
  ].map((id) => pnode(id)),
].join('\n');

const ERCOT_FILES = {
  CCP_Resource_Names: 'CCP_NAME,LOGICALREOURCENODENAME\nBASTEN_CC1,BASTEN_CC1\n',
  Hub_Name_AND_DC_Ties: 'NAME\nDC_E\nHB_HOUSTON\nHB_WEST\n',
  NOIE_Mapping:
    'PHYSICAL_LOAD,NOIE,VOLTAGE_NAME,SUBSTATION,ELECTRICAL_BUS\nAMD_T1X,LZ_AEN,138,ADVANCE,AMDX\n',
  Resource_Node_to_Unit: 'RESOURCE_NODE,UNIT_SUBSTATION,UNIT_NAME\nAMISTAD_ALL,AMISTAD,AMISTAG1\n',
  Settlement_Points:
    'ELECTRICAL_BUS,NODE_NAME,PSSE_BUS_NAME,VOLTAGE_LEVEL,SUBSTATION,SETTLEMENT_LOAD_ZONE,RESOURCE_NODE,HUB_BUS_NAME,HUB,PSSE_BUS_NUMBER\nAMISTAD_V_A,G138,AMISTAD8,138,AMISTAD,LZ_SOUTH,AMISTAD_ALL,,,5798\n',
};
const ERCOT_LIST = {
  ListDocsByRptTypeRes: {
    DocumentList: [
      {
        Document: {
          ReportTypeID: '10008',
          Extension: 'zip',
          FriendlyName: 'CIM_Dec_ML2_1_12152026_SP_List_and_EB_Mapping',
          ConstructedName:
            'RPT.00010008.0000000000000000.20261209.000412021.CIM_Dec_ML2_1_12152026_SP_List_and_EB_Mapping.zip',
          DocID: '1308312103',
          PublishDate: '2026-12-09T00:04:10-06:00',
        },
      },
    ],
  },
};

const misoLine = (id: string, type: string) => `${id},${type},LMP${',18.4'.repeat(24)}`;
const MISO_FILE = [
  'Day Ahead Market ExPost LMPs',
  '12/24/2026',
  '',
  ',,,All Hours-Ending are Eastern Standard Time (EST)',
  `Node,Type,Value,${Array.from({ length: 24 }, (_, hour) => `HE ${hour + 1}`).join(',')}`,
  misoLine('AMIL.IP.AZ', 'Hub'),
  misoLine('AMMO.CALLAWAY1', 'Gennode'),
  misoLine('ARKANSAS.HUB', 'Hub'),
  misoLine('CE', 'Interface'),
  misoLine('DECO.PUTNMP11', 'Gennode'),
  misoLine('EES.CONCORDIA', 'Loadzone'),
  misoLine('MISOSPLIT_1', 'Loadzone'),
  misoLine('WEC.OAKCREKC5', 'Gennode'),
  '',
].join('\r\n');

const ISONE_FILE = `"C","Day-Ahead Energy Market Hourly LMP Report"
"C","Filename: WW_DALMP_ISO_20261224.csv"
"C","Report for: 12/24/2026 - 12/24/2026"
"C","Report generated: 12/23/2026 13:09:32 EST"
"H","Date","Hour Ending","Location ID","Location Name","Location Type","Locational Marginal Price","Energy Component","Congestion Component","Marginal Loss Component"
"H","Date","HE","String","String","String","Number","Number","Number","Number"
"D","12/24/2026","01","4000",".H.INTERNAL_HUB","HUB",26.95,26.62,0.03,0.3
"D","12/24/2026","01","4001",".Z.MAINE","LOAD ZONE",25.45,26.62,-0.27,-0.9
"D","12/24/2026","01","4014",".I.SHOREHAM138 99","EXT. NODE",26.17,26.62,0.03,-0.48
"D","12/24/2026","01","4342","LD.SALEM   23","NETWORK NODE",27.06,26.62,0.03,0.41
"D","12/24/2026","01","4391","LD.OAK_HILL34.5","NETWORK NODE",26.96,26.62,0.03,0.31
"D","12/24/2026","01","46951","UN.OAKFIELD34.5OAKW","NETWORK NODE",25.15,26.62,0.03,-1.5
"T","8 lines"
`;

const SPP_FILE = `Interval,GMTIntervalEnd,Settlement Location,Pnode,LMP,MLC,MCC,MEC,BAA
12/23/2026 23:00:00,12/24/2026 05:00:00,MISOSPLIT_1,MISOSPLIT_1,7.5065,-0.6045,-9.2682,17.3792,SPP
12/23/2026 23:00:00,12/24/2026 05:00:00,NPPD.MEAN.CALLAWAYGEN,NPPDCALAWAYUNCALLAWAY_RA,6.5938,-1.7808,-9.0046,17.3792,SPP
12/23/2026 23:00:00,12/24/2026 05:00:00,OKGEREDBUD1,OKGEREDBUDUNREDBUD1,14.1,-0.8794,-2.0969,17.3791,SPP
12/23/2026 23:00:00,12/24/2026 05:00:00,SPPNORTH_HUB,SPPNORTH_H,14.4028,-0.8794,-2.0969,17.3791,SPP
`;

const LISTS: Record<string, Site> = {
  'caiso.com': ({ searchParams }) =>
    zipReply([
      {
        name: 'list.csv',
        text: searchParams.get('queryname') === 'ATL_PNODE' ? PNODES : APNODES,
      },
    ]),
  'ercot.com': ({ pathname }) =>
    pathname.includes('IceDocList')
      ? Response.json(ERCOT_LIST)
      : zipReply(
          Object.entries(ERCOT_FILES).map(([name, text]) => ({
            name: `SP_List_EB_Mapping/${name}_12032026_151409.csv`,
            text,
          })),
        ),
  'misoenergy.org': csv(MISO_FILE),
  'iso-ne.com': csv(ISONE_FILE),
  'spp.org': csv(SPP_FILE),
};

const open = (changes: Record<string, Site> = {}): Places =>
  openPlaces({ sites: { ...LISTS, ...changes } });

const HOSTS = [
  'docs.misoenergy.org',
  'oasis.caiso.com',
  'portal.spp.org',
  'www.ercot.com',
  'www.iso-ne.com',
];
const hostsOf = (places: Places) => [...new Set(places.asked())].sort();

describe('an exact ID', () => {
  it.each([
    ['AMMO.CALLAWAY1', 'MISO:AMMO.CALLAWAY1'],
    ['ammo.callaway1', 'MISO:AMMO.CALLAWAY1'],
    ['0096WD_7_N001', 'CAISO:0096WD_7_N001'],
    // An ID with a space, which isn't the one without it.
    ['CLARK_GNODE 4', 'CAISO:CLARK_GNODE 4'],
    [' clark_gnode\u00a0 4 ', 'CAISO:CLARK_GNODE 4'],
    ['CLARK_GNODE14', 'CAISO:CLARK_GNODE14'],
    // Three spaces, which a page or a chat shows as one.
    ['LD.SALEM   23', 'ISO-NE:LD.SALEM   23'],
    ['LD.SALEM 23', 'ISO-NE:LD.SALEM   23'],
    ['ISO-NE:LD.SALEM 23', 'ISO-NE:LD.SALEM   23'],
    ['AZPS_PALOVERDE500–APND', 'CAISO:AZPS_PALOVERDE500-APND'],
    ['AMISTAD_ALL', 'ERCOT:AMISTAD_ALL'],
    ['NPPD.MEAN.CALLAWAYGEN', 'SPP:NPPD.MEAN.CALLAWAYGEN'],
  ])('%j is %s', async (text, expected) => {
    const answer = await open().resolve(text, 'price');
    expect(brief(answer)).toBe(expected);
    expect(answer).toMatchObject({ matchedOn: 'id' });
    expect(answer).not.toHaveProperty('note');
  });

  it('that two markets have is both of them', async () => {
    const places = open();
    expect(brief(await places.resolve('MISOSPLIT_1', 'price'))).toBe(
      'one of MISO:MISOSPLIT_1, SPP:MISOSPLIT_1',
    );
    expect(brief(await places.resolve('SPP:MISOSPLIT_1', 'price'))).toBe('SPP:MISOSPLIT_1');
  });

  it('of a border point needs its market in front', async () => {
    const places = open();
    expect(brief(await places.resolve('MISO:CE', 'price'))).toBe('MISO:CE');
    // ComEd's own area has that code too.
    expect(await places.resolve('CE', 'price')).toMatchObject({
      kind: 'ambiguous',
      candidates: [{ id: 'MISO:CE' }, { id: 'PJM:CE' }],
      guidance: expect.stringContaining('needs its market in front'),
    });
    expect(brief(await places.resolve('H Q', 'price'))).toBe('one of NYISO:H Q');
  });

  it('that no list has goes to the operator its shape or its prefix names', async () => {
    const places = open();
    expect(await places.resolve('LZ_NOPE', 'price')).toMatchObject({
      kind: 'point',
      point: { id: 'LZ_NOPE', market: 'ERCOT', type: 'node' },
      note: "ERCOT's location list has no such id.",
    });
    // The shape says where to look, so nobody else was asked.
    expect(hostsOf(places)).toEqual(['www.ercot.com']);
    expect(await places.resolve('miso:amil.nope', 'price')).toMatchObject({
      point: { id: 'AMIL.NOPE', market: 'MISO' },
    });
    expect(hostsOf(places)).toEqual(['docs.misoenergy.org']);
  });
});

describe('words', () => {
  it.each([
    // Four states have a town of this name.
    [
      'Callaway',
      'one of Callaway, FL, Callaway, MD, Callaway, MN, Callaway, NE, MISO:AMMO.CALLAWAY1, SPP:NPPD.MEAN.CALLAWAYGEN',
    ],
    ['Amistad', 'one of Amistad, TX, ERCOT:AMISTAD_ALL'],
    // One hit is still a guess about a name in another state.
    ['hill oak', 'one of ISO-NE:LD.OAK_HILL34.5'],
    // The state isn't part of any node's name.
    ['Hill Oak, Maine', 'one of ISO-NE:LD.OAK_HILL34.5'],
    ['MISO:Callaway', 'one of MISO:AMMO.CALLAWAY1'],
  ])('%s: %s', async (text, expected) => {
    const answer = await open().resolve(text, 'price');
    expect(brief(answer)).toBe(expected);
    expect(answer).toMatchObject({
      guidance: expect.stringContaining('may be anywhere in their market'),
    });
  });

  it.each([
    // An owner's code runs into the name in SPP's IDs, and `LNODE` in CAISO's.
    ['Redbud plant', 'not_found no_match'],
    ['OKGE Redbud', 'one of SPP:OKGEREDBUD1'],
    ['Hughes Gillette', 'one of CAISO:HUGHESBH_LNODEGILLETTE'],
    // The California-Oregon Border, which CAISO's list calls `COBH`.
    ['COB', 'one of BPAT_COBH-APND'],
    // Mid-Columbia, which it calls `MIDC`.
    ['Mid-C', 'one of BPAT_MIDCREMOTE-APND'],
    ['Mid-Columbia', 'one of BPAT_MIDCREMOTE-APND'],
    // Two words that run together there.
    ['Palo Verde 500', 'one of AZPS_PALOVERDE500-APND'],
  ])('%s starts where a word of the ID starts: %s', async (text, expected) => {
    expect(brief(await open().resolve(text, 'price'))).toBe(expected);
  });

  it('don’t match inside a word, and short ones need a whole word', async () => {
    const places = open();
    const ids = async (text: string) =>
      (await places.search(text)).matches
        .filter(({ matchedOn }) => matchedOn === 'node_name')
        .map(({ id }) => id);
    // AMIL.IP.AZ, DECO.PUTNMP11, and EES.CONCORDIA have these letters in them.
    for (const text of ['LIPA', 'TNMP', 'Oncor', 'Con Ed']) {
      expect([text, await ids(text)]).toEqual([text, []]);
    }
    expect(await ids('mead')).not.toContain('CAISO:LONGMEAD_LNODEDOW');
    expect(await ids('concordia')).toEqual(['MISO:EES.CONCORDIA']);
  });

  it('in a state are looked for in the markets that serve it', async () => {
    const places = open();
    expect(brief(await places.resolve('Hill Oak, Vermont', 'price'))).toBe(
      'one of ISO-NE:LD.OAK_HILL34.5',
    );
    expect(hostsOf(places)).toEqual(['www.iso-ne.com']);
    expect(brief(await places.resolve('Hill Oak, Missouri', 'price'))).toBe('not_found no_match');
    // No market serves Alabama's authorities.
    expect(brief(await places.resolve('Oak Hill plant, Alabama', 'price'))).toBe(
      'not_found no_match',
    );
  });

  it('are not looked for when the text is a utility in full', async () => {
    const places = open();
    expect(brief(await places.resolve('Portland General', 'price'))).toBe('CAISO:ELAP_PGE-APND');
    // The hub in Indiana and Duke's zone in Ohio only share words with it.
    expect(await places.resolve('Duke Energy Indiana', 'price')).toMatchObject({
      candidates: expect.arrayContaining([expect.objectContaining({ id: 'INDIANA.HUB' })]),
      total: 8,
    });
    expect(places.asked()).toEqual([]);
  });

  it('that more than 50 locations have give the first 50 and the count', async () => {
    const answer = await open().resolve('units', 'price');
    if (answer.kind !== 'ambiguous') throw new Error(brief(answer));
    expect(answer.total).toBe(57);
    expect(answer.candidates).toHaveLength(50);
    const ids = answer.candidates.map(({ id }) => id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(50);
  });

  it('that no location has all of are a miss, and so are single letters', async () => {
    const places = open();
    // `ARKANSAS.HUB` has each of these letters somewhere.
    for (const text of ['Xyzzyville', 'Callaway Xyzzyville', 'b a r k', 'A-1']) {
      expect(await places.resolve(text, 'price')).toMatchObject({
        kind: 'not_found',
        why: 'no_match',
        guidance: expect.stringMatching(/usgrid_find_locations.*topic "trading_points"\.$/),
      });
    }
  });

  it.each([
    ['98101', 'not_a_name'],
    ['47.6, -122.3', 'not_a_name'],
    ['Lower 48', 'whole_country'],
    ['United States', 'whole_country'],
    // `COLUSA_2_PL1X3-APND` has these three letters.
    ['U.S.A.', 'whole_country'],
  ])('%s is still %s', async (text, why) => {
    expect(brief(await open().resolve(text, 'price'))).toBe(`not_found ${why}`);
  });
});

describe('the lists', () => {
  it('are left alone for a name the bundled tables have, and for a region', async () => {
    const places = open();
    // `LD.SALEM   23` isn't what this means.
    expect(brief(await places.resolve('Salem, MA', 'price'))).toBe('ISO-NE:.Z.NEMASSBOST');
    expect(brief(await places.resolve('Callaway gen', 'region'))).toBe('not_found no_match');
    expect(places.asked()).toEqual([]);
  });

  it('are read once a day', async () => {
    const places = open();
    await places.resolve('Callaway', 'price');
    expect(hostsOf(places)).toEqual(HOSTS);
    await places.resolve('Amistad', 'price');
    await places.search('oak');
    expect(places.asked()).toEqual([]);
  });

  it('answer without the one that didn’t load, and name it', async () => {
    const places = open({ 'misoenergy.org': status(404), 'spp.org': dropped });
    const note =
      "The location list of MISO and SPP couldn't be loaded, so nodes there weren't checked.";
    expect(await places.resolve('0096WD_7_N001', 'price')).toMatchObject({
      point: { id: '0096WD_7_N001' },
      note,
    });
    expect(await places.resolve('Oakfield', 'price')).toMatchObject({
      candidates: expect.arrayContaining([
        expect.objectContaining({ id: 'ISO-NE:UN.OAKFIELD34.5OAKW' }),
      ]),
      guidance: expect.stringContaining(note),
    });
    expect(await places.resolve('Callaway gen', 'price')).toMatchObject({
      kind: 'not_found',
      guidance: expect.stringContaining(note),
    });
    // Towns, whose names a node could have too.
    expect(await places.resolve('Yazoo City', 'price')).toMatchObject({
      kind: 'ambiguous',
      guidance: expect.stringContaining(note),
    });
    expect(await places.resolve('Valdosta', 'price')).toMatchObject({
      kind: 'no_market',
      region: { key: 'SOCO', note: expect.stringContaining(note) },
    });
    // Nobody could say that MISO has no such node.
    expect(await places.resolve('MISO:AMMO.CALLAWAY1', 'price')).toMatchObject({
      point: { id: 'AMMO.CALLAWAY1', market: 'MISO' },
      note: "The location list of MISO couldn't be loaded, so nodes there weren't checked.",
    });
  });

  it('are no longer waited for once the caller has left', async () => {
    const { call, leave } = startCall();
    const places = open({
      'misoenergy.org': () => {
        leave();
        return dropped();
      },
    });
    expect(await rejection(places.resolve('Callaway', 'price', call))).toMatchObject({
      name: 'AbortError',
    });
  });
});

describe('a search', () => {
  const find = async (
    text: string,
    filter: Parameters<Places['search']>[1] = {},
    places = open(),
  ) => {
    const { matches, notChecked } = await places.search(text, filter);
    expect(notChecked).toEqual([]);
    return matches;
  };
  const short = ({ id, matchedOn, region }: PlaceMatch) =>
    `${id} ${matchedOn} ${region ? region.key : 'no region'}`;

  it('lists every step’s matches, the surest first', async () => {
    expect((await find('Callaway')).map(short)).toEqual([
      'FPC city FPC',
      'FPL city FPL',
      'MISO city MISO',
      'PJM city PJM',
      'SOCO city SOCO',
      'SWPP city SWPP',
      // A cooperative in Missouri.
      'AECI utility AECI',
      'MISO:AMMO.CALLAWAY1 node_name MISO',
      'SPP:NPPD.MEAN.CALLAWAYGEN node_name no region',
    ]);
    const houston = await find('Houston');
    expect(houston.map(({ id, matchedOn }) => [id, matchedOn]).slice(0, 2)).toEqual([
      ['LZ_HOUSTON', 'city'],
      ['HB_HOUSTON', 'node_name'],
    ]);
    // Then the Houstons of other states, and Houston County's cooperative in Texas.
    expect(new Set(houston.slice(2).map(({ matchedOn }) => matchedOn))).toEqual(
      new Set(['city', 'utility']),
    );
  });

  it.each<[text: string, line: string]>([
    // A node's area is known where its market's list has no other authority's nodes.
    ['AMISTAD_ALL', 'ERCOT:AMISTAD_ALL id ERCO'],
    ['WEC.OAKCREKC5', 'MISO:WEC.OAKCREKC5 id MISO'],
    ['LD.OAK_HILL34.5', 'ISO-NE:LD.OAK_HILL34.5 id ISNE'],
    // CAISO's and SPP's lists have the neighbors' nodes too, and don't say which.
    ['0096WD_7_N001', 'CAISO:0096WD_7_N001 id no region'],
    ['CLARK_GNODE 4', 'CAISO:CLARK_GNODE 4 id no region'],
    ['AZPS_PALOVERDE500-APND', 'AZPS_PALOVERDE500-APND id no region'],
    ['NPPD.MEAN.CALLAWAYGEN', 'SPP:NPPD.MEAN.CALLAWAYGEN id no region'],
    // Every bundled point's area is known, whichever list it is in.
    ['ELAP_SCL-APND', 'ELAP_SCL-APND id SCL'],
    ['DLAP_SCE-APND', 'DLAP_SCE-APND id CISO:SCE'],
    ['TH_SP15_GEN-APND', 'TH_SP15_GEN-APND id CISO'],
    ['SPPNORTH_HUB', 'SPPNORTH_HUB id SWPP'],
    ['SWPW_HUB', 'SWPW_HUB id SWPW'],
    ['LONGIL', 'LONGIL id NYIS:ZONK'],
    ['HB_WEST', 'HB_WEST id ERCO'],
    ['.Z.MAINE', '.Z.MAINE id ISNE:4001'],
    ['COMED', 'COMED id PJM:CE'],
  ])('for %s has its region, or says nothing about it', async (text, line) => {
    const [first] = await find(text);
    expect(first && short(first)).toBe(line);
    if (line.endsWith('no region')) expect(first).not.toHaveProperty('region');
  });

  it('keeps to a market, by its filter or by a prefix, and to types', async () => {
    const places = open();
    // The town in Minnesota, then the node.
    const inMiso = ['MISO', 'MISO:AMMO.CALLAWAY1'];
    expect((await find('Callaway', { market: 'MISO' }, places)).map(({ id }) => id)).toEqual(
      inMiso,
    );
    expect((await find('MISO:Callaway', {}, places)).map(({ id }) => id)).toEqual(inMiso);
    expect(hostsOf(places)).toEqual(['docs.misoenergy.org']);
    const types = async (text: string, ...wanted: ('hub' | 'load_zone' | 'node')[]) =>
      (await find(text, { types: wanted }, places)).map(({ id }) => id);
    expect(await types('west', 'hub')).toEqual([
      'HB_WEST',
      'SWPW_HUB',
      'WEST INT HUB',
      'WESTERN HUB',
    ]);
    // An ID, then what the ambiguous name lists, then a word: Western and Central Massachusetts.
    expect(await types('west', 'load_zone')).toEqual(['NYISO:WEST', 'LZ_WEST', '.Z.WCMASS']);
    // Regions have no type, so a filter leaves them out.
    expect(await types('Harris County, TX', 'hub', 'load_zone', 'node')).toEqual([]);
  });

  it('shows each authority of a county with its utilities', async () => {
    const matches = await find('Harris County, TX');
    expect(matches.map(({ id, matchedName, matchedOn }) => [id, matchedName, matchedOn])).toEqual([
      ['ERCO', 'Harris County, TX', 'county'],
      ['MISO', 'Harris County, TX', 'county'],
    ]);
    expect(matches[1]?.utilities).toEqual([expect.stringMatching(/Entergy Texas/)]);
  });

  it('puts the authorities of a state in ID order', async () => {
    const matches = await find('Georgia');
    expect(matches.map(({ id, matchedOn }) => `${id} ${matchedOn}`)).toEqual([
      'DUK county',
      'SEPA county',
      'SOCO county',
      'TVA county',
      // Georgia, Vermont.
      '.Z.VERMONT city',
      'ISNE city',
      'ISNE:4003 city',
    ]);
  });

  it('names the lists it couldn’t check', async () => {
    const places = open({ 'misoenergy.org': status(404) });
    const { matches, notChecked } = await places.search('NPPD Callaway');
    expect(notChecked).toEqual<OperatorId[]>(['MISO']);
    expect(matches.map(({ id }) => id)).toEqual(['SPP:NPPD.MEAN.CALLAWAYGEN']);
  });

  it('has nothing for less than two letters', async () => {
    const places = open();
    expect(await places.search(' — a')).toEqual({ matches: [], notChecked: [] });
    expect(places.asked()).toEqual([]);
  });

  it('prints ids that each work as typed back, and are the same place', async () => {
    const places = openPlaces({
      pjmApiKey: 'TEST-KEY',
      sites: { ...LISTS, 'pjm.com': status(404) },
    });
    const wrong: string[] = [];
    let count = 0;
    for (const text of [
      ...['west', 'north', 'south', 'hub', 'oak', 'units', 'salem', 'clark', 'split', 'amistad'],
      ...[
        'Houston',
        'Portland',
        'Springfield',
        'Maine',
        'SC',
        'LA',
        'ME',
        'CE',
        'PJM',
        'SPP',
        'APS',
      ],
      ...['Harris County, TX', 'Ontario', 'Duke Energy', 'Zone J', 'Long Island', 'H Q', 'OVEC'],
    ]) {
      for (const { id, market, name, type } of (await places.search(text)).matches) {
        count += 1;
        const answer = await places.resolve(id, type ? 'price' : 'region');
        if (type) {
          const same =
            answer.kind === 'point' && answer.point.market === market && answer.point.name === name;
          if (!same) wrong.push(`${text}: ${id} gives ${brief(answer)}`);
        } else if (
          answer.kind !== 'region' ||
          `EIA:${answer.region.key}`.slice(-id.length) !== id
        ) {
          wrong.push(`${text}: ${id} gives ${brief(answer)}`);
        }
      }
    }
    expect(count).toBeGreaterThan(150);
    expect(wrong).toEqual([]);
  });
});
