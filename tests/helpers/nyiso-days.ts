/**
 * @fileoverview NYISO's site with every daily file of prices, demand, forecast, and fuel mix, written
 * when asked for. Prices are calm except where a test puts a spike, and every MW names its hour.
 * @module tests/helpers/nyiso-days
 */

import { utc } from './clock.js';
import { isoMinute, type Site } from './market.js';
import {
  type Answer,
  absent,
  dayOf,
  endsIn,
  forecastFile,
  fuelMixFile,
  LOAD_ZONES,
  loadFile,
  type Point,
  realTimeFile,
  sent,
  siteWith,
  startsIn,
} from './nyiso.js';

const FIVE_MIN = 300_000;

/** Prices that aren't the usual ones, by the start of the interval, such as `2026-12-10T14:05Z`. */
export type Spikes = Readonly<Record<string, Partial<Record<Point, number>>>>;

/** The usual price: 30 in the first zone, 31 in the next, and so on. */
const usual = (zone: Point): number => 30 + LOAD_ZONES.indexOf(zone);

/** `realtime_zone` for the intervals that end at these instants. */
export function priceFile(ends: readonly number[], spikes: Spikes, zones = LOAD_ZONES): string {
  const [header, ...lines] = realTimeFile(ends, zones).trimEnd().split('\r\n');
  const priced = lines.map((line, index) => {
    const at = isoMinute((ends[Math.floor(index / zones.length)] ?? 0) - FIVE_MIN);
    const zone = zones[index % zones.length] ?? 'WEST';
    const cells = line.split(',');
    cells[3] = (spikes[at]?.[zone] ?? usual(zone)).toFixed(2);
    return cells.join(',');
  });
  return `${[header, ...priced].join('\r\n')}\r\n`;
}

const utcHour = (ms: number): number => new Date(ms).getUTCHours();

/** 100 MW in each zone for every hour of the UTC day that has begun, so 1,100 in the system. */
const zoneMw = (labelMs: number): number => 100 * utcHour(labelMs - FIVE_MIN);
/** 1,000 MW for every hour of the UTC day, and 7. */
const forecastMw = (startMs: number): number => 1_000 * utcHour(startMs) + 7;
/** 50 MW of nuclear and 10 of wind for every hour of the UTC day. */
const fuelMw = (labelMs: number, fuel: string): number =>
  (fuel === 'Nuclear' ? 50 : 10) * utcHour(labelMs - FIVE_MIN);

/** The site at an instant. `others` go in place of files that it would have, or beside them. */
export function nyisoDays(
  now: string,
  spikes: Spikes = {},
  others: Readonly<Record<string, Answer>> = {},
): Site {
  const isPast = (ms: number) => ms <= utc(now);
  const fileFor = (name: string): Answer => {
    const [, digits = '', kind] = /^(\d{8})(\w+)\.csv$/.exec(name) ?? [];
    if (!kind) return absent;
    const day = dayOf(`${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`);
    if (!isPast(utc(day[0]))) return absent;
    switch (kind) {
      case 'isolf':
        return sent(forecastFile(startsIn(...day, 60), forecastMw));
      case 'pal':
        // Labeled from 00:00, where the day before ended, to 23:55.
        return sent(loadFile(startsIn(...day, 5).filter(isPast), zoneMw));
      case 'realtime_zone':
        return sent(priceFile(endsIn(...day, 5).filter(isPast), spikes));
      case 'rtfuelmix':
        return sent(fuelMixFile(endsIn(...day, 5).filter(isPast), fuelMw));
      default:
        return absent;
    }
  };
  return siteWith(
    new Proxy(others, { get: (given, name: string) => given[name] ?? fileFor(name) }),
  );
}
