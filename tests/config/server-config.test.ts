/**
 * @fileoverview This server's settings when they are missing, blank, oddly spelled, or wrong.
 * @module tests/config/server-config
 */

import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const NAMES = [
  'EIA_API_KEY',
  'ISONE_USERNAME',
  'ISONE_PASSWORD',
  'PJM_API_KEY',
  'USGRID_DISABLED_MARKETS',
  'USGRID_DATAFRAME_DROP_ENABLED',
] as const;

type Settings = Partial<Record<(typeof NAMES)[number], string>>;

/** The settings are read once per process, so each test loads the module afresh. */
async function load(settings: Settings = {}) {
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
  return await import('@/config/server-config.js');
}

const parse = async (settings?: Settings) => (await load(settings)).getServerConfig();

beforeEach(() => {
  vi.resetModules();
  // Whatever the machine that runs the tests has set, in its shell or in this repo's .env.
  vi.spyOn(process, 'loadEnvFile').mockReturnValue(undefined);
  for (const name of NAMES) vi.stubEnv(name, '');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('getServerConfig', () => {
  const DEFAULTS = {
    eiaApiKey: undefined,
    pjmApiKey: undefined,
    disabledMarkets: new Set(),
    dataframeDropEnabled: false,
  };

  it.each([
    ['absent', undefined],
    ['blank', ''],
    ['only spaces', '  \t '],
    ['a placeholder that a client did not fill in', '\u0024{user_config.value}'],
  ])('takes defaults when every setting is %s', async (_, value) => {
    for (const name of NAMES) vi.stubEnv(name, value);
    expect(await parse()).toEqual(DEFAULTS);
  });

  it('trims the keys', async () => {
    expect(await parse({ EIA_API_KEY: ' abc123\n', PJM_API_KEY: 'def456 ' })).toMatchObject({
      eiaApiKey: 'abc123',
      pjmApiKey: 'def456',
    });
  });

  it('preserves spaces in an ISO Express password', async () => {
    expect(await parse({ ISONE_USERNAME: ' test ', ISONE_PASSWORD: ' example ' })).toMatchObject({
      isoneUsername: 'test',
      isonePassword: ' example ',
    });
  });

  it.each([
    ['PJM', ['PJM']],
    ['pjm, Iso-ne', ['PJM', 'ISO-NE']],
    ['ISO NE,isone,ISO–NE,ISO\u2011NE', ['ISO-NE']],
    [' ,CAISO,, ', ['CAISO']],
    [
      'caiso,ercot,miso,nyiso,isone,spp,pjm',
      ['CAISO', 'ERCOT', 'MISO', 'NYISO', 'ISO-NE', 'SPP', 'PJM'],
    ],
  ])('switches off %j', async (text, markets) => {
    const { disabledMarkets } = await parse({ USGRID_DISABLED_MARKETS: text });
    expect([...disabledMarkets]).toEqual(markets);
  });

  it.each([
    ['true', true],
    ['TRUE', true],
    [' yes ', true],
    ['1', true],
    ['on', true],
    ['false', false],
    ['0', false],
    ['No', false],
  ])('reads the drop tool switch %j', async (text, isEnabled) => {
    const settings = { USGRID_DATAFRAME_DROP_ENABLED: text };
    expect((await parse(settings)).dataframeDropEnabled).toBe(isEnabled);
    expect((await load(settings)).isDataframeDropEnabled()).toBe(isEnabled);
  });

  it('names every unknown market and lists the known ones', async () => {
    const { getServerConfig } = await load({ USGRID_DISABLED_MARKETS: 'PJM, Texas ,ISO_NE' });
    expect(getServerConfig).toThrow(
      expect.objectContaining({ code: JsonRpcErrorCode.ConfigurationError }),
    );
    expect(getServerConfig).toThrow(/USGRID_DISABLED_MARKETS.*"Texas" is not an operator/);
    expect(getServerConfig).toThrow(/"ISO_NE" is not an operator/);
    expect(getServerConfig).toThrow('CAISO, ERCOT, MISO, NYISO, ISO-NE, SPP, PJM');
  });

  it('refuses a switch that is neither on nor off, by the name of its variable', async () => {
    const settings = { USGRID_DATAFRAME_DROP_ENABLED: 'maybe' };
    const { getServerConfig, isDataframeDropEnabled } = await load(settings);
    // Read while the tools are defined, before an error could be shown.
    expect(isDataframeDropEnabled()).toBe(false);
    expect(getServerConfig).toThrow('USGRID_DATAFRAME_DROP_ENABLED');
  });

  it('is parsed once', async () => {
    const { getServerConfig } = await load({ EIA_API_KEY: 'first' });
    const config = getServerConfig();
    vi.stubEnv('EIA_API_KEY', 'second');
    expect(getServerConfig()).toBe(config);
  });
});
