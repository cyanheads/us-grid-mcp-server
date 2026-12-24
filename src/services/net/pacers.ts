/**
 * @fileoverview One request budget per upstream, shared by every caller in the process, and the
 * lock that keeps heavy parses apart. Build them once and dispose them together.
 * @module services/net/pacers
 */

import { JsonRpcErrorCode, McpError, rateLimited } from '@cyanheads/mcp-ts-core/errors';
import {
  createPacer,
  type Pacer,
  type PacerCooldownOptions,
  type PacerOptions,
  type PacerRunOptions,
} from '@cyanheads/mcp-ts-core/utils';

/** One upstream's request budget. */
export interface Upstream extends Disposable {
  /** Reads worth having under way at once. More would only wait in the queue. */
  readonly atOnce: number;
  /** Seconds until requests start again after a rate limit. 0 while they may. */
  cooldownSec(): number;
  /** Runs `task` when a slot opens. A wait that is refused rejects; `refusedWait` recognizes it. */
  run<T>(task: (signal: AbortSignal) => Promise<T>, options: PacerRunOptions): Promise<T>;
}

export interface Pacers extends Disposable {
  readonly caisoOasis: Upstream;
  readonly caisoOutlook: Upstream;
  readonly eiaApi: Upstream;
  readonly eiaFiles: Upstream;
  readonly ercot: Upstream;
  /** Runs one memory-heavy parse at a time, whichever source it came from. */
  readonly heavyParse: Pacer;
  readonly isone: Upstream;
  /** MISO's data API has a budget for each link. `link` is one of the API's fixed paths. */
  misoApi(link: string): Upstream;
  readonly misoFiles: Upstream;
  readonly nyiso: Upstream;
  readonly pjm: Upstream;
  readonly spp: Upstream;
}

/** A source's 429 closes its pacer for this long, or for as long as the reply asks up to the maximum. */
const COOLDOWN: PacerCooldownOptions = { baseMs: 60_000, maxMs: 600_000 };

interface UpstreamOptions extends PacerOptions {
  atOnce: number;
  /** The source drops connections, with no status, while it is limiting a client. */
  dropsWhenLimiting?: boolean;
}

/** A failure with no HTTP status: the connection was refused, reset, or cut. */
function isDroppedConnection(error: unknown): error is McpError {
  return (
    error instanceof McpError &&
    error.code === JsonRpcErrorCode.ServiceUnavailable &&
    error.data?.status === undefined
  );
}

function createUpstream({
  atOnce,
  dropsWhenLimiting = false,
  ...options
}: UpstreamOptions): Upstream {
  const pacer = createPacer({ cooldown: COOLDOWN, ...options });
  return {
    atOnce,
    cooldownSec: () => Math.ceil(pacer.cooldown.remainingMs / 1000),
    run(task, runOptions) {
      if (!dropsWhenLimiting) return pacer.run(task, runOptions);
      return pacer.run(async (signal) => {
        try {
          return await task(signal);
        } catch (error) {
          // Only a rate limit moves the pacer's gate, so a drop that follows one is reported as one.
          if (pacer.cooldown.consecutive > 0 && isDroppedConnection(error)) {
            throw rateLimited(`${options.name} is still limiting requests.`, {}, { cause: error });
          }
          throw error;
        }
      }, runOptions);
    },
    [Symbol.dispose]: () => pacer.dispose(),
  };
}

function createConcurrent(name: string, atOnce: number): Upstream {
  return createUpstream({ name, atOnce, maxConcurrent: atOnce });
}

/**
 * Builds every pacer. Published limits: CAISO OASIS one request per 5 seconds, MISO's data API one a
 * minute per link, PJM six a minute for non-members. The rest are chosen to be modest.
 */
export function createPacers(): Pacers {
  const upstreams = {
    caisoOasis: createUpstream({
      name: 'caiso-oasis',
      atOnce: 1,
      maxConcurrent: 1,
      minStartGapMs: 5_000,
      maxQueueDepth: 8,
      // About three minutes of silence cleared a 429.
      cooldown: { baseMs: 180_000, maxMs: 600_000 },
      dropsWhenLimiting: true,
    }),
    caisoOutlook: createConcurrent('caiso-outlook', 4),
    eiaApi: createUpstream({
      name: 'eia-api',
      atOnce: 2,
      maxConcurrent: 2,
      minStartGapMs: 200,
    }),
    eiaFiles: createConcurrent('eia-files', 2),
    ercot: createConcurrent('ercot', 4),
    isone: createConcurrent('iso-ne', 3),
    misoFiles: createConcurrent('miso-files', 4),
    nyiso: createConcurrent('nyiso', 3),
    pjm: createUpstream({ name: 'pjm', atOnce: 6, limits: [{ requests: 6, perMs: 60_000 }] }),
    spp: createConcurrent('spp', 6),
  };
  const heavyParse = createPacer({ name: 'heavy-parse', maxConcurrent: 1 });
  const misoLinks = new Map<string, Upstream>();
  return {
    ...upstreams,
    heavyParse,
    misoApi(link) {
      let upstream = misoLinks.get(link);
      if (!upstream) {
        upstream = createUpstream({
          name: 'miso-api',
          atOnce: 1,
          limits: [{ requests: 1, perMs: 60_000 }],
        });
        misoLinks.set(link, upstream);
      }
      return upstream;
    },
    [Symbol.dispose]() {
      for (const upstream of [...Object.values(upstreams), ...misoLinks.values()]) {
        upstream[Symbol.dispose]();
      }
      heavyParse.dispose();
    },
  };
}

/** A pacer's refusal: the request was never sent, and a slot should open in `retryAfterSec`. */
export interface RefusedWait {
  retryAfterSec: number;
}

/** What a pacer said when it refused to queue a request, or `undefined` for any other error. */
export function refusedWait(error: unknown): RefusedWait | undefined {
  if (!(error instanceof McpError) || error.data?.reason !== 'pacer_shed') return;
  const { retryAfter } = error.data;
  return { retryAfterSec: typeof retryAfter === 'number' ? Math.max(1, retryAfter) : 1 };
}
