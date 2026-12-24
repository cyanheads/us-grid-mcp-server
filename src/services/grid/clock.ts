/**
 * @fileoverview The only place wall-clock time becomes UTC, and UTC becomes local text. A zone is
 * an IANA name, or `EST` for the markets that keep Eastern Standard Time all year.
 * @module services/grid/clock
 */

import type { Span } from './types.js';

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const DAY_MS = 24 * 60 * MINUTE_MS;

declare const wallBrand: unique symbol;

/**
 * A clock reading without a zone, held as the epoch milliseconds the same digits would have in UTC.
 * Adding to it moves the reading, not the instant: across a clock change the two differ, so convert
 * an interval's end first and subtract its length from the UTC result.
 */
export type WallTime = number & { readonly [wallBrand]: true };

/** Which of the two instants a repeated autumn reading means. */
export type ClockPass = 'first' | 'second';

/** `month` is 1–12. Hour 24 is midnight at the end of the day. */
export function wallTime(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): WallTime {
  return Date.UTC(year, month - 1, day, hour, minute, second) as WallTime;
}

/** A reading on a `YYYY-MM-DD` date, counted in minutes from midnight. 1440 is the next midnight. */
export function wallOnDate(date: string, minuteOfDay = 0): WallTime {
  return (Date.parse(date) + minuteOfDay * MINUTE_MS) as WallTime;
}

/** One UTC day of a zone: a single offset, or two around a clock change. */
interface OffsetDay {
  afterMs: number;
  beforeMs: number;
  /** The first instant that has `afterMs`. */
  changeMs: number;
}

/** About 20 years at one zone. The map is emptied when it fills. */
const MAX_CACHED_DAYS = 7500;

class ZoneOffsets {
  readonly #days = new Map<number, OffsetDay>();
  readonly #format: Intl.DateTimeFormat;

  constructor(zone: string) {
    this.#format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
  }

  /** What to add to a UTC instant to get the wall reading. */
  at(ms: number): number {
    const dayIndex = Math.floor(ms / DAY_MS);
    let day = this.#days.get(dayIndex);
    if (!day) {
      day = this.#readDay(dayIndex * DAY_MS);
      if (this.#days.size >= MAX_CACHED_DAYS) this.#days.clear();
      this.#days.set(dayIndex, day);
    }
    return ms < day.changeMs ? day.beforeMs : day.afterMs;
  }

  #readDay(startMs: number): OffsetDay {
    const beforeMs = this.#ask(startMs);
    const afterMs = this.#ask(startMs + DAY_MS);
    if (beforeMs === afterMs) return { beforeMs, afterMs, changeMs: startMs };
    let low = 0;
    let high = DAY_MS / MINUTE_MS;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (this.#ask(startMs + middle * MINUTE_MS) === beforeMs) low = middle;
      else high = middle;
    }
    return { beforeMs, afterMs, changeMs: startMs + high * MINUTE_MS };
  }

  #ask(ms: number): number {
    const digits = { year: 0, month: 1, day: 1, hour: 0, minute: 0, second: 0 };
    for (const { type, value } of this.#format.formatToParts(ms)) {
      if (type in digits) digits[type as keyof typeof digits] = Number(value);
    }
    const { year, month, day, hour, minute, second } = digits;
    return wallTime(year, month, day, hour, minute, second) - ms;
  }
}

const zones = new Map<string, ZoneOffsets>();

/** Zone names come from bundled tables and operator modules, never from a caller. */
function offsetsOf(zone: string): ZoneOffsets {
  let offsets = zones.get(zone);
  if (!offsets) {
    offsets = new ZoneOffsets(zone);
    zones.set(zone, offsets);
  }
  return offsets;
}

/** Both instants a reading can mean: the same one twice, except in a repeated hour. */
function instantsOf(wall: WallTime, zone: string): { first: number; second: number } {
  const offsets = offsetsOf(zone);
  // Clock changes are months apart, so a day to each side gives the offsets around this reading.
  const before = wall - offsets.at(wall - DAY_MS);
  const after = wall - offsets.at(wall + DAY_MS);
  if (before === after) return { first: before, second: before };
  const isBeforeReal = offsets.at(before) === wall - before;
  const isAfterReal = offsets.at(after) === wall - after;
  if (isBeforeReal && isAfterReal) return { first: before, second: after };
  // A skipped reading matches neither, and keeps the offset in force before the change.
  const only = isAfterReal ? after : before;
  return { first: only, second: only };
}

/**
 * The UTC instant of a wall reading. `pass` matters only for a reading that happens twice. One that
 * never happens, in the hour skipped in spring, is read with the offset in force before the change.
 */
export function wallToUtc(wall: WallTime, zone: string, pass: ClockPass = 'first'): number {
  return instantsOf(wall, zone)[pass];
}

/**
 * UTC instants for a file that doesn't mark its repeated hour. Each label, in file order, takes the
 * earliest instant that matches it and is later than the one before. A label with no such instant, a
 * duplicate or one out of order, gives `undefined` and doesn't move the sequence.
 *
 * Pass the labels of one location: a file that lists every location per interval repeats each label.
 */
export function walkLabels(labels: readonly WallTime[], zone: string): (number | undefined)[] {
  const instants: (number | undefined)[] = [];
  let previousMs = Number.NEGATIVE_INFINITY;
  for (const label of labels) {
    const { first, second } = instantsOf(label, zone);
    const instant = first > previousMs ? first : second;
    const isLater = instant > previousMs;
    instants.push(isLater ? instant : undefined);
    if (isLater) previousMs = instant;
  }
  return instants;
}

/** The wall reading at an instant. */
export function wallAt(ms: number, zone: string): WallTime {
  return (ms + offsetsOf(zone).at(ms)) as WallTime;
}

/** `YYYY-MM-DD` of a wall reading. */
export function wallDate(wall: WallTime): string {
  return new Date(wall).toISOString().slice(0, 10);
}

/** The local calendar date at an instant, `YYYY-MM-DD`. */
export function localDate(ms: number, zone: string): string {
  return wallDate(wallAt(ms, zone));
}

/** Calendar arithmetic on a `YYYY-MM-DD` date. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The UTC span of a local day, given as `YYYY-MM-DD`: 23, 24, or 25 hours. */
export function dayBounds(date: string, zone: string): Span {
  return {
    startMs: wallToUtc(wallOnDate(date), zone),
    endMs: wallToUtc(wallOnDate(date, DAY_MS / MINUTE_MS), zone),
  };
}

/** Every local date that a span touches, oldest first. */
export function localDates(span: Span, zone: string): string[] {
  const dates: string[] = [];
  if (span.endMs <= span.startMs) return dates;
  const last = localDate(span.endMs - 1, zone);
  for (let date = localDate(span.startMs, zone); date <= last; date = addDays(date, 1)) {
    dates.push(date);
  }
  return dates;
}

/** `2026-11-01T06:15:00Z`. A fraction of a second is dropped. */
export function utcIso(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

/** `2026-11-01T01:15:00-05:00`. The offset tells the two passes of a repeated hour apart. */
export function localIso(ms: number, zone: string): string {
  const offsetMinutes = Math.round(offsetsOf(zone).at(ms) / MINUTE_MS);
  const size = Math.abs(offsetMinutes);
  const hours = String(Math.trunc(size / 60)).padStart(2, '0');
  const minutes = String(size % 60).padStart(2, '0');
  const digits = new Date(wallAt(ms, zone)).toISOString().slice(0, 19);
  return `${digits}${offsetMinutes < 0 ? '-' : '+'}${hours}:${minutes}`;
}
