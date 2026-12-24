/**
 * @fileoverview Sixty-odd places as people type them, through the three tools that take a place: each
 * is in the grid region it belongs to, and all three tools say so. The expected regions and markets
 * are general knowledge of who runs which grid, not the server's own tables.
 * @module tests/mcp-server/tools/definitions/place-names
 */

import { describe, expect, it } from 'vitest';
import { findLocationsTool } from '@/mcp-server/tools/definitions/find-locations.tool.js';
import { getLoadTool } from '@/mcp-server/tools/definitions/get-load.tool.js';
import { getPricesTool } from '@/mcp-server/tools/definitions/get-prices.tool.js';
import { restoreClockAfterEach } from '../../../helpers/clock.js';
import { status } from '../../../helpers/upstream.js';
import { type Grid, HOSTS, openGrid } from '../../../helpers/whole-grid.js';

restoreClockAfterEach();

/** Before any source begins, so an answer names the place and needs no data. */
const LONG_AGO = { end: '1990-01-01', start: '1990-01-01' };

/** The bundled tables answer for every name here, also while no operator sends its list of nodes. */
const noLists = (): Grid =>
  openGrid(
    '2026-12-23T23:33:10Z',
    Object.fromEntries(
      [
        HOSTS.caisoOasis,
        HOSTS.spp,
        'api.pjm.com',
        'docs.misoenergy.org',
        'www.ercot.com',
        'www.iso-ne.com',
      ].map((host) => [host, status(404)]),
    ),
    { pjmApiKey: 'MADE-UP-KEY' },
  );

interface Region {
  authority: string;
  id: string;
}

interface Entry {
  candidates?: { id: string }[];
  location?: { id: string; market: string };
  outcome: string;
  region?: Region;
  requested: string;
}

interface Match {
  id: string;
  market?: string;
  region?: Region;
}

async function askAll(name: string) {
  const grid = noLists();
  const load = await grid.run(getLoadTool, { ...LONG_AGO, regions: [name] });
  const price = await grid.run(getPricesTool, {
    ...LONG_AGO,
    locations: [name],
    market_type: 'real_time',
  });
  const search = await grid.run(findLocationsTool, { query: name });
  const only = (list: unknown): Entry => {
    const [first, ...others] = list as Entry[];
    if (!first || others.length > 0) throw new Error(`${name} has ${others.length + 1} results.`);
    return first;
  };
  return {
    load: only(load.structured.results),
    matches: search.structured.matches as Match[],
    price: only(price.structured.results),
  };
}

/** Each price point's market, by the authority that runs the grid there. */
const MARKETS: Readonly<Record<string, string>> = {
  CISO: 'CAISO',
  ERCO: 'ERCOT',
  ISNE: 'ISO-NE',
  MISO: 'MISO',
  NYIS: 'NYISO',
  PJM: 'PJM',
  SWPP: 'SPP',
};

describe('a place with one price zone', () => {
  it.each([
    // California: PG&E in the north, SDG&E around San Diego.
    ['San Francisco', 'CISO:PGAE'],
    ['san josé', 'CISO:PGAE'],
    ['Oakland, CA', 'CISO:PGAE'],
    ['Fresno, California', 'CISO:PGAE'],
    ['San Diego', 'CISO:SDGE'],
    // Texas, by ERCOT's weather zones.
    ['Houston', 'ERCO:COAS'],
    ['Dallas', 'ERCO:NCEN'],
    ['Ft. Worth', 'ERCO:NCEN'],
    ['Austin, Texas', 'ERCO:SCEN'],
    ['San Antonio, TX', 'ERCO:SCEN'],
    ['Corpus Christi', 'ERCO:SOUT'],
    // New York, zones A to K.
    ['NYC', 'NYIS:ZONJ'],
    ['Brooklyn', 'NYIS:ZONJ'],
    ['Long Island', 'NYIS:ZONK'],
    ['Albany, NY', 'NYIS:ZONF'],
    ['buffalo', 'NYIS:ZONA'],
    ['Syracuse, N.Y.', 'NYIS:ZONC'],
    // New England, a zone per state and three in Massachusetts.
    ['Portland, Maine', 'ISNE:4001'],
    ['Manchester, NH', 'ISNE:4002'],
    ['Burlington, Vermont', 'ISNE:4003'],
    ['Hartford, CT', 'ISNE:4004'],
    ['Providence', 'ISNE:4005'],
    ['Worcester, MA', 'ISNE:4007'],
    ['Boston', 'ISNE:4008'],
    // PJM, by utility.
    ['Chicago', 'PJM:CE'],
    ['Philly', 'PJM:PE'],
    ['Pittsburgh', 'PJM:DUQ'],
    ['Washington, D.C.', 'PJM:PEP'],
    ['Baltimore', 'PJM:BC'],
    ['Newark, NJ', 'PJM:PS'],
    ['Richmond, VA', 'PJM:DOM'],
    ['Cleveland, OH', 'PJM:ATSI'],
    ['Columbus, Ohio', 'PJM:AEP'],
  ])('%s is in %s', async (name, id) => {
    const { load, matches, price } = await askAll(name);
    const [authority = ''] = id.split(':');
    expect(load.region).toMatchObject({ authority, id });
    expect(price.location?.market).toBe(MARKETS[authority]);
    // The search leads to the same point, and says the same of where it is.
    const own = matches.find((match) => match.id === price.location?.id);
    expect(own).toMatchObject({ market: MARKETS[authority], region: { authority } });
    expect(matches[0]?.region?.authority).toBe(authority);
  });
});

describe('a place in the western real-time market', () => {
  it.each([
    ['Seattle', 'SCL'],
    ['Spokane', 'AVA'],
    ['Las Vegas', 'NEVP'],
    ['Salt Lake City', 'PACE'],
    ['Albuquerque', 'PNM'],
    ['El Paso', 'EPE'],
    ['Boise', 'IPCO'],
    ['Tucson', 'TEPC'],
  ])('%s has the demand of %s and a price at CAISO', async (name, id) => {
    const { load, matches, price } = await askAll(name);
    expect(load.region?.id).toBe(id);
    expect(price.location).toMatchObject({ id: `ELAP_${id}-APND`, market: 'CAISO' });
    expect(matches[0]).toMatchObject({ id: price.location?.id, region: { id } });
  });
});

describe('a place whose market has hubs and no zones', () => {
  it.each([
    ['New Orleans', 'MISO:8910', 'LOUISIANA.HUB'],
    ['Detroit', 'MISO:0027', 'MICHIGAN.HUB'],
    ['Twin Cities', 'MISO:0001', 'MINN.HUB'],
    ['Indianapolis', 'MISO:0006', 'INDIANA.HUB'],
    ['Little Rock', 'MISO:8910', 'ARKANSAS.HUB'],
    ['Oklahoma City', 'SWPP:OKGE', 'SPPSOUTH_HUB'],
    ['Tulsa', 'SWPP:CSWS', 'SPPSOUTH_HUB'],
    ['Omaha', 'SWPP:OPPD', 'SPPNORTH_HUB'],
  ])('%s is in %s, and the caller picks a hub', async (name, id, hub) => {
    const { load, matches, price } = await askAll(name);
    expect(load.region?.id).toBe(id);
    expect(price.outcome).toBe('ambiguous');
    expect(price.candidates?.map((candidate) => candidate.id)).toContain(hub);
    expect(matches[0]?.region?.id).toBe(id);
  });
});

describe('a place without a market', () => {
  it.each([
    ['Miami', 'FPL'],
    ['Tampa', 'TEC'],
    ['Jacksonville, FL', 'JEA'],
    ['Atlanta', 'SOCO'],
    ['Birmingham, AL', 'SOCO'],
    ['Nashville', 'TVA'],
    ['Memphis', 'TVA'],
    ['Charlotte', 'DUK'],
    ['Winston–Salem', 'DUK'],
    ['Raleigh', 'CPLE'],
    ['Denver', 'PSCO'],
    ['Louisville', 'LGEE'],
  ])('%s has the demand of %s, and is told that no one sets a price there', async (name, id) => {
    const { load, matches, price } = await askAll(name);
    expect(load.region?.id).toBe(id);
    expect(price).toMatchObject({ outcome: 'no_market', region: { id } });
    expect(matches[0]?.region?.id).toBe(id);
  });
});

describe('a place that two utilities share', () => {
  it.each([
    ['Los Angeles', ['CISO:SCE', 'LDWP'], ['DLAP_SCE-APND', 'ELAP_LADWP-APND']],
    ['Portland, OR', ['PGE', 'PACW'], ['ELAP_PGE-APND', 'ELAP_PACW-APND']],
    ['Phoenix', ['AZPS', 'SRP'], ['ELAP_AZPS-APND', 'ELAP_SRP-APND']],
  ])('%s asks which, in both tools', async (name, regions, points) => {
    const { load, price } = await askAll(name);
    expect([load.outcome, price.outcome]).toEqual(['ambiguous', 'ambiguous']);
    expect(load.candidates?.map(({ id }) => id)).toEqual(regions);
    expect(price.candidates?.map(({ id }) => id)).toEqual(points);
  });
});
