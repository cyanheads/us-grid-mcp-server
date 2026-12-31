---
name: us-grid-guide
description: Checks to make before drawing conclusions from the usgrid_* tools (US wholesale power prices, demand, generation by fuel, CO₂, imports). Use when comparing places, markets, or periods, explaining a price jump or counting spikes, valuing a battery, saying what powers a region or what its customers pay, or combining several calls. Covers which price and demand areas match, import signs, negative prices, and what the server lacks.
license: Apache-2.0
metadata:
  author: cyanheads
  version: "1.1"
---

## Scope

Prices here are for wholesale energy at one place: energy, congestion, and losses, plus greenhouse gas costs in CAISO. Delivery, capacity charges, and a supplier's margin are not in them. So a price here is not what a home or business pays, and a lower one does not show that a site is cheaper to run. For bills, use the utility's tariff or EIA's monthly retail sales data.

The server has none of these. Name the missing one when an answer depends on it:

- Prices past the last day-ahead day, which is tomorrow at most.
- Curtailment, power plant and line outages, and which lines were full.
- Fuel prices, weather and emissions attributable to electricity consumption.
- An operator's alert status at a past time.

## Identifiers

- **Matching a price to its demand.** `usgrid_get_load` takes a price id. For a zone of NYISO, ISO New England, CAISO, or PJM (`N.Y.C.`, `.Z.MAINE`, `DLAP_SCE-APND`, `COMED`) it returns that zone's own demand. For an id of ERCOT, MISO, or SPP it returns the whole operator's.
- **Houston is two areas.** As text it is `LZ_HOUSTON` for a price and `ERCO:COAS` for demand. ERCOT's demand areas are not its load zones, so do not weight one by the other.
- **A power plant's node.** Operators shorten plant names in node ids: "Comanche Peak" finds nothing, and `CPSES` finds `ERCOT:CPSES_UNIT1`. Try the short form before saying a plant has no node. NYISO has zones only.
- **Zone or node.** A place name gives the zone where customers are priced. A plant or battery is priced at its node, so say so when a hub or zone stands in for it.
- **National and regional totals.** Use `US48` for the contiguous states and `usgrid_list_reference` with `topic: "regions"` for the 13 EIA regions. Keep the `EIA:` prefix. `NE` is Nebraska, `EIA:NE` is New England. Check `missing_authorities` before calling a peak a record. A region and one of its members overlap, so adding them counts the member twice.

## Gates

### Before comparing

- **Results of separate calls: check that `source` and `basis` match.** Notices compare only what is in one call. Texas yesterday comes from ERCOT and Texas a year ago from EIA, and neither result mentions the other. Send `source: "eia"` in both. The gap can be large: EIA counts batteries as they charge, so its midday demand for California can run over a third above CAISO's own.
- **EIA's fuel mix on both sides of July 2024: add `hydro` and `pumped_storage`.** Earlier hydro has pumped storage inside it. Two calls, one on each side, give no warning, and hydro seems to jump. Storage or geothermal that first shows up then is a new column, not new plants.
- **Real-time against day-ahead: send an `end` that has passed.** Without it, real time stops now and day-ahead runs on through its last published day, so the two means cover different hours. `mean_spread` in `days` uses shared minutes only.
- **Highs, lows, and time below zero in different markets: use hourly rows.** Summaries use each source's own interval, from 5 to 60 minutes. A 5-minute series reaches further and dips below zero more often than the same prices by the hour. Stage hourly rows and compare those.
- **Numbers of spikes: send the same `threshold` to every scan.** Without one, each scan keeps the most extreme 1% of its own intervals, at least 12 when available, plus ties. The counts then say nothing about which month or market was worse, and can point the wrong way.
- **CAISO western load points.** Ask for the dates you need. Day-ahead coverage changed on May 1, 2026. Seattle City Light had day-ahead prices on April 30, even though a current lookup can show real-time alone. The real-time price covers last-minute balancing. It cannot tell you the utility's total supply cost.

### Before concluding

- **Why a price jumped: read `prices_at_peak` first.** High at one place and normal elsewhere means power could not reach that place, and the region's demand and fuels do not explain it. High everywhere points to the whole region, so then read demand against forecast, wind, and solar. Report either as what happened alongside, since outages and full lines are not here.
- **What a negative price means.** Sellers paid to keep running. A negative `congestion` part says power was stuck at that place. A negative `energy` part says the whole market had too much. ERCOT has no parts, so compare its hubs. Hours below zero do not show that wind or solar was curtailed, or how much. At best they are a hint.
- **"It never happened."** `none_found` covers the places in `scanned.locations`, which are hubs and zones unless you named a node. Where real-time prices are hourly, a short spike is averaged away. EIA's demand starts in July 2015, so a record here is a record since then.
- **What powers a region.** Fuel shares are of power made inside it, not power used. New England, New York, and California often import. Read `usgrid_get_load` with `include_neighbors` before saying what a region ran on. The fuel behind an import is not known. A neighbor's own mix is only a hint.
- **New England in 2026.** Check which report supplied each measurement. On several days from January 16 through December 23, EIA reported more net exports and generation than ISO-NE. The discrepancy can reverse the sign of interchange and affect estimates of CO₂. Keep the warning when combining calls. A registered ISO Express feed can supply the load while EIA still supplies the neighbor flows.
- **No price for a place.** `price_not_covered` means a market price exists, at `official_url`. `no_market` means there is none to find. Do not fill in with another market's hub: `ILLINOIS.HUB` is MISO's, and Chicago is in PJM. `NYISO:PJM` is New York's price at the border, not a PJM price.

### Before quoting a number

- **A mean from several calls.** The summary of a `partial` result covers only what that call read. Weight each mean by its `minutes_covered`, add `negative_minutes`, and take the outer minimum and maximum.
- **CO₂ per MWh.** Use the summary for the full window. Intensity weights each interval by positive production, so battery charging never cancels generation. A mean of the hourly rates gives low-output hours too much weight. The estimate counts coal, gas and oil, with dual-fuel units treated as gas. A fuel filter leaves it unchanged. Missing estimates are unknown.
- **After a failed refresh.** Check the publication time in the notice. If only the retrieval time is known, it tells you when the server fetched the file. Even a recent copy can lack the latest hours.
- **The sign of imports.** `imports_mw` is above zero for an import. `net_interchange_mw` and flows to neighbors are above zero for an export. They come from different sources and do not match hour for hour, so use one of them throughout.
- **What a customer or supplier paid on average.** Means are by time. Prices tend to be high when demand is, so a mean weighted by demand is often higher. See "Price weighted by demand" below.

## Workflows

**Staged tables.** With `stage` set to true, the result names its table in `dataset.name`. Read the columns with `usgrid_dataframe_describe`, then query with `usgrid_dataframe_query`. Every call makes a new table. Join them by name, and put the parts of a long window together with `UNION ALL`. Tables expire, at `dataset.expires_at` or sooner. A server that does not list those two tools stores no tables, so page through hourly rows and do the sums yourself.

**Price weighted by demand.** Stage hourly prices and hourly demand for the same dates. The tables share no place id, so pair them by hand, and only zones that have their own demand (Identifiers). Leave out `GROUP BY` and `location_id` for one price over all of them.

```sql
SELECT location_id, sum(p.price * l.demand_mw) / sum(l.demand_mw) AS usd_per_mwh
FROM df_prices AS p
JOIN (VALUES ('N.Y.C.', 'NYIS:ZONJ'), ('LONGIL', 'NYIS:ZONK')) AS pair(location_id, region_id) USING (location_id)
JOIN df_load AS l USING (region_id, interval_start)
WHERE p.market_type = 'day_ahead' GROUP BY location_id
```

**What a battery would have earned.** The daily high minus the daily low overstates it. Each is one interval, too short to fill or empty a battery, and the high often comes before the low. Stage hourly prices and charge before selling. This is for 4 hours of storage that returns 85% of its power, in USD for each MW of size:

```sql
WITH h AS (SELECT local_date, interval_start AS t, price FROM df_prices WHERE market_type = 'day_ahead'),
r AS (SELECT s.local_date, s.t AS split, h.price, h.t >= s.t AS sells,
        row_number() OVER (PARTITION BY s.t, h.t >= s.t ORDER BY CASE WHEN h.t >= s.t THEN -h.price ELSE h.price END) AS n
      FROM h AS s JOIN h USING (local_date)),
d AS (SELECT local_date, split, sum(price) FILTER (sells) - sum(price) FILTER (NOT sells) / 0.85 AS usd
      FROM r WHERE n <= 4 GROUP BY ALL HAVING count(*) = 8)
SELECT local_date, greatest(max(usd), 0) AS usd_per_mw FROM d GROUP BY local_date ORDER BY local_date
```

Run it for one location and one market at a time. It picks hours after seeing every price, so real-time results are a ceiling. Do not add the day-ahead and real-time totals: the same power is sold once.
