/**
 * @fileoverview Builds everything the data tools read through, once per process: the request
 * budgets, the caches, the operators in use, EIA, the planner between them, and place names.
 * @module services/grid/grid-service
 */

import type { ServerConfig } from '@/config/server-config.js';
import { createEiaBudgets, createEiaService } from '@/services/eia/eia-service.js';
import { createPacers } from '@/services/net/pacers.js';
import { createOperatorBudgets } from '@/services/operators/operator-deps.js';
import { createOperatorRegistry, type OperatorRegistry } from '@/services/operators/registry.js';
import { createPlaceResolver } from '@/services/places/resolver.js';
import type { PlaceResolver } from '@/services/places/types.js';
import { createPlanner } from './planner.js';
import type { EiaService, Planner } from './types.js';

export interface GridService extends Disposable {
  readonly config: ServerConfig;
  /** Flows between neighbors, which no operator's feed has. */
  readonly eia: Pick<EiaService, 'flows'>;
  /** Prices, status, and wind and solar forecasts are read from here. */
  readonly operators: OperatorRegistry;
  readonly places: PlaceResolver;
  /** Demand and generation are read from here, never from an operator directly. */
  readonly planner: Planner;
}

function createGridService(config: ServerConfig): GridService {
  const pacers = createPacers();
  const operators = createOperatorRegistry(config, { budgets: createOperatorBudgets(), pacers });
  const eia = createEiaService({ apiKey: config.eiaApiKey, budgets: createEiaBudgets(), pacers });
  return {
    config,
    eia,
    operators,
    places: createPlaceResolver({ operators }),
    planner: createPlanner({ eia, operators }),
    [Symbol.dispose]: () => pacers[Symbol.dispose](),
  };
}

let service: GridService | undefined;

/** Call it in `setup()`. */
export function initGridService(config: ServerConfig): void {
  service = createGridService(config);
}

/** Call it in `teardown()`. Requests still waiting for a slot are refused. */
export function disposeGridService(): void {
  service?.[Symbol.dispose]();
  service = undefined;
}

export function getGridService(): GridService {
  if (!service) throw new Error('initGridService() has not run.');
  return service;
}
