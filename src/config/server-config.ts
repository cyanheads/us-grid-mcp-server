/**
 * @fileoverview This server's own environment variables. Every one is optional, and a blank value
 * reads as unset.
 * @module config/server-config
 */

import { z } from '@cyanheads/mcp-ts-core';
import { normalizeEnv, parseEnvConfig } from '@cyanheads/mcp-ts-core/config';
import type { OperatorId } from '@/services/grid/types.js';
import { OPERATOR_IDS, parseOperatorId } from '@/services/operators/operator-ids.js';

/** A blank array or number must not silently remove a filter. Text fields opt in individually. */
export const inputHandling = { blankAsUnset: false } as const;

/** `parseEnvConfig` drops an empty string. A value of only spaces needs the same treatment. */
const trimmed = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === 'string' ? value.trim() || undefined : value), schema);

const disabledMarkets = z
  .string()
  .default('')
  .transform((text, ctx): ReadonlySet<OperatorId> => {
    const disabled = new Set<OperatorId>();
    for (const name of text.split(',')) {
      if (name.trim() === '') continue;
      const id = parseOperatorId(name);
      if (id) disabled.add(id);
      else {
        ctx.addIssue({
          code: 'custom',
          message: `"${name.trim()}" is not an operator. Use any of: ${OPERATOR_IDS.join(', ')}.`,
        });
      }
    }
    return disabled;
  });

const ServerConfigSchema = z.object({
  eiaApiKey: trimmed(z.string().optional()).describe('EIA API v2 key.'),
  isoneUsername: trimmed(z.string().optional()).describe('ISO Express username.'),
  isonePassword: z
    .preprocess(
      (value) => (typeof value === 'string' && !value.trim() ? undefined : value),
      z.string().optional(),
    )
    .describe('ISO Express password.'),
  pjmApiKey: trimmed(z.string().optional()).describe('PJM Data Miner 2 key.'),
  disabledMarkets: trimmed(disabledMarkets).describe('Operators switched off.'),
  dataframeDropEnabled: trimmed(z.stringbool().default(false)).describe(
    'Whether usgrid_dataframe_drop is registered.',
  ),
});

const ENV_NAMES = {
  eiaApiKey: 'EIA_API_KEY',
  isoneUsername: 'ISONE_USERNAME',
  isonePassword: 'ISONE_PASSWORD',
  pjmApiKey: 'PJM_API_KEY',
  disabledMarkets: 'USGRID_DISABLED_MARKETS',
  dataframeDropEnabled: 'USGRID_DATAFRAME_DROP_ENABLED',
} as const satisfies Record<keyof ServerConfig, string>;

export type ServerConfig = z.infer<typeof ServerConfigSchema>;

let config: ServerConfig | undefined;

/**
 * Parsed once per process. Call it in `setup()`, so that a bad value stops startup.
 *
 * @throws {McpError} `ConfigurationError` naming each bad variable.
 */
export function getServerConfig(): ServerConfig {
  config ??= parseEnvConfig(ServerConfigSchema, ENV_NAMES);
  return config;
}

const DropGateSchema = z.object({
  dataframeDropEnabled: ServerConfigSchema.shape.dataframeDropEnabled.catch(false),
});

/**
 * Read at import, before startup errors are caught, so a bad value reads as off here.
 * `getServerConfig()` in `setup()` then reports it.
 */
export function isDataframeDropEnabled(): boolean {
  return parseEnvConfig(DropGateSchema, {
    dataframeDropEnabled: ENV_NAMES.dataframeDropEnabled,
  }).dataframeDropEnabled;
}

/** `CANVAS_PROVIDER_TYPE` as the framework reads it: `undefined` when unset or blank. */
export function canvasProvider(): string | undefined {
  return normalizeEnv({ provider: process.env.CANVAS_PROVIDER_TYPE }).provider;
}

/**
 * Whether `stage: true` can store tables: on unless `CANVAS_PROVIDER_TYPE` is `none`, since the entry
 * point sets it to `duckdb` when it's unset. Read at import, like the gate above.
 */
export function isStagingEnabled(): boolean {
  return canvasProvider() !== 'none';
}
