/**
 * @fileoverview Builds the operator modules this deployment uses.
 * @module services/operators/registry
 */

import type { ServerConfig } from '@/config/server-config.js';
import type { OperatorId, OperatorModule } from '@/services/grid/types.js';
import type { Pacers } from '@/services/net/pacers.js';
import { createCaiso } from './caiso.js';
import { createErcot } from './ercot.js';
import { createIsone } from './isone.js';
import { createMiso } from './miso.js';
import { createNyiso } from './nyiso.js';
import type { OperatorBudgets } from './operator-deps.js';
import { OPERATOR_IDS } from './operator-ids.js';
import { createPjm } from './pjm.js';
import { createSpp } from './spp.js';

export interface RegistryDeps {
  readonly budgets: OperatorBudgets;
  readonly pacers: Pacers;
}

/** The modules in use. An operator that is switched off, or PJM without a key, has no entry. */
export type OperatorRegistry = ReadonlyMap<OperatorId, OperatorModule>;

export function createOperatorRegistry(
  {
    disabledMarkets,
    pjmApiKey,
    isoneUsername,
    isonePassword,
  }: Pick<ServerConfig, 'disabledMarkets' | 'pjmApiKey' | 'isoneUsername' | 'isonePassword'>,
  deps: RegistryDeps,
): OperatorRegistry {
  const builders: Record<OperatorId, () => OperatorModule | undefined> = {
    CAISO: () => createCaiso(deps),
    ERCOT: () => createErcot(deps),
    MISO: () => createMiso(deps),
    NYISO: () => createNyiso(deps),
    'ISO-NE': () =>
      createIsone({
        ...deps,
        ...(isoneUsername &&
          isonePassword && {
            account: { username: isoneUsername, password: isonePassword },
          }),
      }),
    SPP: () => createSpp(deps),
    PJM: () => (pjmApiKey === undefined ? undefined : createPjm({ ...deps, apiKey: pjmApiKey })),
  };
  const operators = new Map<OperatorId, OperatorModule>();
  for (const id of OPERATOR_IDS) {
    const operator = disabledMarkets.has(id) ? undefined : builders[id]();
    if (operator) operators.set(id, operator);
  }
  return operators;
}
