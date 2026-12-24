/**
 * @fileoverview Reads ERCOT's daily price pages: one HTML table with a row per interval and a column
 * per hub and load zone.
 * @module services/operators/ercot-page
 */

import { type WallTime, wallTime, wallToUtc } from '@/services/grid/clock.js';
import { numberAt } from '@/services/net/csv.js';
import { unexpectedReply } from '@/services/net/fetch.js';

export const ERCOT_ZONE = 'America/Chicago';

const MINUTE_MS = 60_000;
/** Real-time prices are for a quarter of an hour. */
const QUARTER_MS = 15 * MINUTE_MS;

const US_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** `12/22/2026` and minutes from its midnight, as every ERCOT price file writes a time. */
export function ercotWall(date: string, minuteOfDay: number, report: string): WallTime {
  const [, month, day, year] = US_DATE.exec(date) ?? [];
  if (year === undefined) throw unexpectedReply(report, `"${date.slice(0, 40)}" is not a date`);
  return wallTime(Number(year), Number(month), Number(day), 0, minuteOfDay);
}

/** The text of each cell of each row of the page's one table. Cells hold plain text only. */
function readTable(html: string, report: string): string[][] {
  const [, ...rows] = html.split('<tr');
  if (rows.length > 0 && !html.includes('</table>')) {
    throw unexpectedReply(report, 'the price table breaks off');
  }
  return rows.map((row) => {
    const [, ...cells] = row.split(/<t[hd](?=[\s>])/);
    return cells.map((cell) => {
      const from = cell.indexOf('>') + 1;
      const to = cell.indexOf('<', from);
      return cell
        .slice(from, to < 0 ? cell.length : to)
        .replaceAll('&nbsp;', ' ')
        .trim();
    });
  });
}

/** `2400`, `0115*` on the real-time page, and `1` to `24` on the day-ahead one. */
const LABEL = /^(\d{1,2})(\d{2})?(\*)?$/;

/**
 * Calls `onPrice` for every price on a page. Returns false for a page without a table because the
 * day-ahead market hasn't run. ERCOT also serves that page for past days, among them the day the
 * clocks go back.
 *
 * A real-time row is labeled with the end of its quarter hour, and `*` marks the second time a label
 * comes round in autumn. A day-ahead row is labeled with its hour, counted from 1.
 *
 * @throws {McpError} `reason: 'unexpected_reply'` or `'not_a_number'` for any other page.
 */
export function readPricePage(
  html: string,
  report: string,
  onPrice: (point: string, startMs: number, price: number) => void,
): boolean {
  const rows = readTable(html, report);
  const headerAt = rows.findIndex(([first]) => first === 'Oper Day');
  const header = rows[headerAt];
  if (!header) {
    if (html.includes('class="dataUnavailable"')) return false;
    throw unexpectedReply(report, 'the page has no price table');
  }
  const points = [...header.entries()].filter(([, name]) => /^(?:HB|LZ)_/.test(name));
  const isQuarterHour = header[1] === 'Interval Ending';
  if (points.length === 0 || (!isQuarterHour && header[1] !== 'Hour Ending')) {
    throw unexpectedReply(report, 'the price table has other columns');
  }
  for (const cells of rows.slice(headerAt + 1)) {
    const [date = '', label = ''] = cells;
    const [, hour, minute, repeated] = LABEL.exec(label) ?? [];
    if (hour === undefined || (minute !== undefined) !== isQuarterHour) {
      throw unexpectedReply(report, `"${label.slice(0, 40)}" is not an interval`);
    }
    const pass = repeated ? 'second' : 'first';
    const wallMinute = isQuarterHour ? Number(hour) * 60 + Number(minute) : (Number(hour) - 1) * 60;
    const labelMs = wallToUtc(ercotWall(date, wallMinute, report), ERCOT_ZONE, pass);
    const startMs = isQuarterHour ? labelMs - QUARTER_MS : labelMs;
    for (const [column, point] of points) {
      const price = numberAt(cells, column);
      if (price !== undefined) onPrice(point, startMs, price);
    }
  }
  return true;
}
