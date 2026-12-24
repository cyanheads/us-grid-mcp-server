/**
 * @fileoverview The clock on the wall at an instant, for files a test writes the way a source labels
 * them. It asks the runtime directly, so that no label goes through the code under test.
 * @module tests/helpers/local-time
 */

export const EASTERN = 'America/New_York';
export const CENTRAL = 'America/Chicago';
export const PACIFIC = 'America/Los_Angeles';

const formats = new Map<string, Intl.DateTimeFormat>();

export interface LocalTime {
  /** `2026-11-01` */
  date: string;
  hour: number;
  minute: number;
  second: number;
  /** `11/01/2026` */
  usDate: string;
  /** `EST` or `EDT`. */
  zone: string;
}

export function localTime(ms: number, timeZone: string): LocalTime {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short',
    });
    formats.set(timeZone, format);
  }
  const parts = new Map(format.formatToParts(ms).map(({ type, value }) => [type, value]));
  const at = (type: Intl.DateTimeFormatPartTypes) => parts.get(type) ?? '';
  return {
    date: `${at('year')}-${at('month')}-${at('day')}`,
    usDate: `${at('month')}/${at('day')}/${at('year')}`,
    hour: Number(at('hour')),
    minute: Number(at('minute')),
    second: Number(at('second')),
    zone: at('timeZoneName'),
  };
}

/** The instant a local day begins. The hours tried are those of the zones from Eastern to Pacific. */
export function dayStart(date: string, timeZone: string): number {
  for (let hour = 4; hour <= 8; hour++) {
    const ms = Date.parse(`${date}T0${hour}:00:00Z`);
    const local = localTime(ms, timeZone);
    if (local.date === date && local.hour === 0) return ms;
  }
  throw new Error(`No midnight found on ${date} in ${timeZone}`);
}

/** The date a number of days later. */
export const dateAfter = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export const two = (value: number): string => String(value).padStart(2, '0');
