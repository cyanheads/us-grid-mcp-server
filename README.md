<div align="center">
  <h1>@cyanheads/us-grid-mcp-server</h1>
  <p><b>Get US wholesale electricity prices, demand, forecasts, and generation by fuel from grid operators (CAISO, ERCOT, MISO, NYISO, ISO-NE, SPP) and the EIA via MCP. STDIO or Streamable HTTP.</b>
  <div>9 Tools (+1 opt-in)</div>
  </p>
</div>

<div align="center">

[![Version](https://img.shields.io/badge/Version-0.2.1-blue.svg?style=flat-square)](./CHANGELOG.md) [![License](https://img.shields.io/badge/License-Apache%202.0-orange.svg?style=flat-square)](./LICENSE) [![Docker](https://img.shields.io/badge/Docker-ghcr.io-2496ED?style=flat-square&logo=docker&logoColor=white)](https://github.com/users/cyanheads/packages/container/package/us-grid-mcp-server) [![MCP SDK](https://img.shields.io/badge/MCP%20SDK-^2.6.0-green.svg?style=flat-square)](https://modelcontextprotocol.io/) [![npm](https://img.shields.io/npm/v/@cyanheads/us-grid-mcp-server?style=flat-square&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cyanheads/us-grid-mcp-server) [![TypeScript](https://img.shields.io/badge/TypeScript-^7.1.2-3178C6.svg?style=flat-square)](https://www.typescriptlang.org/) [![Bun](https://img.shields.io/badge/Bun-v1.5.0-blueviolet.svg?style=flat-square)](https://bun.sh/)

</div>

<div align="center">

[![Install in Claude Desktop](https://img.shields.io/badge/Install_in-Claude_Desktop-D97757?style=for-the-badge&logo=anthropic&logoColor=white)](https://github.com/cyanheads/us-grid-mcp-server/releases/latest/download/us-grid-mcp-server.mcpb) [![Install in Codex](https://img.shields.io/badge/Install_in-Codex-000000?style=for-the-badge&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU%2BT3BlbkFJPC90aXRsZT48cGF0aCBmaWxsPSJ3aGl0ZSIgZD0iTTIyLjI4MTkgOS44MjExYTUuOTg0NyA1Ljk4NDcgMCAwIDAtLjUxNTctNC45MTA4IDYuMDQ2MiA2LjA0NjIgMCAwIDAtNi41MDk4LTIuOUE2LjA2NTEgNi4wNjUxIDAgMCAwIDQuOTgwNyA0LjE4MThhNS45ODQ3IDUuOTg0NyAwIDAgMC0zLjk5NzcgMi45IDYuMDQ2MiA2LjA0NjIgMCAwIDAgLjc0MjcgNy4wOTY2IDUuOTggNS45OCAwIDAgMCAuNTExIDQuOTEwNyA2LjA1MSA2LjA1MSAwIDAgMCA2LjUxNDYgMi45MDAxQTUuOTg0NyA1Ljk4NDcgMCAwIDAgMTMuMjU5OSAyNGE2LjA1NTcgNi4wNTU3IDAgMCAwIDUuNzcxOC00LjIwNTggNS45ODk0IDUuOTg5NCAwIDAgMCAzLjk5NzctMi45MDAxIDYuMDU1NyA2LjA1NTcgMCAwIDAtLjc0NzUtNy4wNzI5em0tOS4wMjIgMTIuNjA4MWE0LjQ3NTUgNC40NzU1IDAgMCAxLTIuODc2NC0xLjA0MDhsLjE0MTktLjA4MDQgNC43NzgzLTIuNzU4MmEuNzk0OC43OTQ4IDAgMCAwIC4zOTI3LS42ODEzdi02LjczNjlsMi4wMiAxLjE2ODZhLjA3MS4wNzEgMCAwIDEgLjAzOC4wNTJ2NS41ODI2YTQuNTA0IDQuNTA0IDAgMCAxLTQuNDk0NSA0LjQ5NDR6bS05LjY2MDctNC4xMjU0YTQuNDcwOCA0LjQ3MDggMCAwIDEtLjUzNDYtMy4wMTM3bC4xNDIuMDg1MiA0Ljc4MyAyLjc1ODJhLjc3MTIuNzcxMiAwIDAgMCAuNzgwNiAwbDUuODQyOC0zLjM2ODV2Mi4zMzI0YS4wODA0LjA4MDQgMCAwIDEtLjAzMzIuMDYxNUw5Ljc0IDE5Ljk1MDJhNC40OTkyIDQuNDk5MiAwIDAgMS02LjE0MDgtMS42NDY0ek0yLjM0MDggNy44OTU2YTQuNDg1IDQuNDg1IDAgMCAxIDIuMzY1NS0xLjk3MjhWMTEuNmEuNzY2NC43NjY0IDAgMCAwIC4zODc5LjY3NjVsNS44MTQ0IDMuMzU0My0yLjAyMDEgMS4xNjg1YS4wNzU3LjA3NTcgMCAwIDEtLjA3MSAwbC00LjgzMDMtMi43ODY1QTQuNTA0IDQuNTA0IDAgMCAxIDIuMzQwOCA3Ljg3MnptMTYuNTk2MyAzLjg1NThMMTMuMTAzOCA4LjM2NCAxNS4xMTkyIDcuMmEuMDc1Ny4wNzU3IDAgMCAxIC4wNzEgMGw0LjgzMDMgMi43OTEzYTQuNDk0NCA0LjQ5NDQgMCAwIDEtLjY3NjUgOC4xMDQydi01LjY3NzJhLjc5Ljc5IDAgMCAwLS40MDctLjY2N3ptMi4wMTA3LTMuMDIzMWwtLjE0Mi0uMDg1Mi00Ljc3MzUtMi43ODE4YS43NzU5Ljc3NTkgMCAwIDAtLjc4NTQgMEw5LjQwOSA5LjIyOTdWNi44OTc0YS4wNjYyLjA2NjIgMCAwIDEgLjAyODQtLjA2MTVsNC44MzAzLTIuNzg2NmE0LjQ5OTIgNC40OTkyIDAgMCAxIDYuNjgwMiA0LjY2ek04LjMwNjUgMTIuODYzbC0yLjAyLTEuMTYzOGEuMDgwNC4wODA0IDAgMCAxLS4wMzgtLjA1NjdWNi4wNzQyYTQuNDk5MiA0LjQ5OTIgMCAwIDEgNy4zNzU3LTMuNDUzN2wtLjE0Mi4wODA1TDguNzA0IDUuNDU5YS43OTQ4Ljc5NDggMCAwIDAtLjM5MjcuNjgxM3ptMS4wOTc2LTIuMzY1NGwyLjYwMi0xLjQ5OTggMi42MDY5IDEuNDk5OHYyLjk5OTRsLTIuNTk3NCAxLjQ5OTctMi42MDY3LTEuNDk5N1oiLz48L3N2Zz4%3D)](https://developers.openai.com/codex/mcp) [![Install in GitHub Copilot](https://img.shields.io/badge/Install_in-GitHub_Copilot-000000?style=for-the-badge&logo=githubcopilot&logoColor=white)](https://vscode.dev/redirect?url=vscode:mcp/install?%7B%22name%22%3A%22us-grid-mcp-server%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40cyanheads%2Fus-grid-mcp-server%22%5D%7D)

[![Framework](https://img.shields.io/badge/Built%20on-@cyanheads/mcp--ts--core-67E8F9?style=flat-square)](https://www.npmjs.com/package/@cyanheads/mcp-ts-core)

</div>

<div align="center">

**Public Hosted Server:** [https://us-grid.caseyjhand.com/mcp](https://us-grid.caseyjhand.com/mcp)

</div>

---

## Overview

Current and historical wholesale power prices from six US grid operators, plus demand and generation by fuel across the lower 48. Ask for the price in Houston right now, last week's Texas price spikes, or the solar share of California's generation. No API key needed.

PJM prices need your own PJM key. Some operators restrict commercial use or redistribution: see [Source terms](#source-terms).

### Tools

| Tool | Description |
|:---|:---|
| `usgrid_get_conditions` | A region's grid right now: demand against forecast, today's peak, fuel mix, hub prices, and operator status |
| `usgrid_get_prices` | Real-time and day-ahead locational marginal prices (LMPs) at places, hubs, zones, or nodes, now or over a window |
| `usgrid_find_price_spikes` | When and where prices were highest or lowest, with demand and generation beside each event |
| `usgrid_get_load` | Demand, demand forecasts, forecast error, net interchange, and optional flows to each neighbor |
| `usgrid_get_generation` | Generation by fuel, shares, estimated CO₂ and optional wind and solar forecasts |
| `usgrid_find_locations` | What a name could mean: hubs, zones, nodes, and the regions that serve a place |
| `usgrid_list_reference` | Regions, trading points, fuel names, data history, source terms, and a glossary |
| `usgrid_dataframe_describe` | Columns, units, and expiry of tables saved with `stage: true` |
| `usgrid_dataframe_query` | Run SQL over those tables |
| `usgrid_dataframe_drop` | Remove a saved table; opt-in via `USGRID_DATAFRAME_DROP_ENABLED=true` |

## Capability reference

### `usgrid_get_conditions` <sub>tool</sub>

- `regions`: grid operators, states, cities, counties, or U.S. Energy Information Administration (EIA) codes. A place inside a region gets the whole region's conditions
- Returns `demand`, `peak`, `generation`, `prices`, and `status` blocks with separate outcomes and timestamps where available. ERCOT, NYISO and the registered ISO-NE service report status

---

### `usgrid_get_prices` <sub>tool</sub>

- `locations`: places, hubs, zones, or node IDs. `market_type` is `real_time`, `day_ahead`, or `both` (default)
- Without `start` and `end`, returns the latest interval. Over a window, `interval` makes rows `hourly` (default) or `native`
- Prices are in USD/MWh, with `energy`, `congestion`, `loss`, and `ghg` parts where published. `summary` covers the whole window: mean, `min`, `max`, and time below zero
- `include_days` adds each local day's mean, low, and high, and with both markets how far real time came in above or below day-ahead
- CAISO changed day-ahead coverage on May 1, 2026. For a historical price, send the dates even if a node or western load point has no day-ahead price today

---

### `usgrid_find_price_spikes` <sub>tool</sub>

- `where`: markets or places. A place scans its whole market, except a western utility's area, such as Seattle, which is scanned alone. `only_named: true` scans only the places you name
- Scans `real_time` (default) or `day_ahead` prices, over the last 7 days unless you send dates. `direction` is `high` (default) or `low`
- Without a `threshold`, events come from the most extreme 1% of intervals, at least 12 when available, plus ties. A window that mixes hourly and shorter prices, as MISO's does up to today, is ranked by clock hour. `limit` is 5 events a market by default, up to 50
- Each event has its peak, every scanned location's price at that moment, and demand and generation around it, which don't show what caused the price

---

### `usgrid_get_load` <sub>tool</sub>

- `regions` accepts places and sub-regions such as Chicago or New York City. For demand and generation, use `US48` for the Lower 48 or a prefixed EIA region such as `EIA:FLA`. See `usgrid_list_reference` with `topic: "regions"` for the full list. Without dates, load runs through the last forecast hour
- Rows carry `demand_mw`, day-ahead and latest forecasts, `error_mw`, and `net_interchange_mw` where available. EIA can supply missing demand alongside the operator's forecast. `summary` gives the peak, the forecast peak and the mean error
- Forecasts reach 5 to 7 days ahead in ERCOT, NYISO, and SPP. `source: "eia"` reads every region from EIA, to compare them on one basis
- `include_neighbors` adds a balancing authority's hourly imports from and exports to each neighbor, from 2015-07 to a day or two ago
- Check `missing_authorities` before comparing regional totals. A partial sum can leave out an authority that usually reports. Flows to neighbors are available only for individual balancing authorities

---

### `usgrid_get_generation` <sub>tool</sub>

- `regions`: a place inside a region gets the whole region's generation. Without dates, returns the latest interval. `source: "eia"` works here too
- Rows give MW by fuel, with storage negative while charging. `summary` has each fuel's average and share, and average net imports where the operator lists them (CAISO and MISO)
- Where EIA's fuels don't add up to EIA's own total, `eia_total_mw` gives that total beside them
- `fuels` keeps only the fuels you name. `include_forecast` adds wind and solar forecasts for CAISO, ERCOT, and SPP
- `co2_tonnes` and `co2_lb_per_mwh` estimate emissions at local plants using annual EIA factors. Rows, summaries and staged tables use all fuels even with a `fuels` filter. Imported power is excluded. A missing estimate means the data cannot establish it

---

### `usgrid_find_locations` <sub>tool</sub>

- `query`: a name, part of a name, or an ID. `market` and `types` filter; `limit` defaults to 25, up to 500
- Each match has an `id` that works as input, its market and grid region, and `available`, the tools that have data for it
- For CAISO, `market_types` checks the last full real-time hour and the latest expected day-ahead prices. The search can take longer while the server downloads both reports. See `notice` for the dates and any report the server couldn't verify. An empty list doesn't rule out prices on other dates

---

### `usgrid_list_reference` <sub>tool</sub>

- `topic`: `regions`, `trading_points`, `fuels`, `history`, `terms`, or `glossary`; optional `market`
- Answers from bundled tables, without calling a source

---

### `usgrid_dataframe_describe` <sub>tool</sub>

- Optional `name`; without it, lists every saved table. Over HTTP with auth `none`, callers share one table store, so the name is required
- Returns each table's columns with types and units, row count, the request behind it, and expiry

---

### `usgrid_dataframe_query` <sub>tool</sub>

- `sql`: one DuckDB `SELECT`. Joins, aggregates, window functions, and CTEs work; writes, files, and system catalogs are refused
- `limit` defaults to 100 rows, up to 10,000 rows or 8 MB a page. Page with `offset` and an `ORDER BY`

---

### `usgrid_dataframe_drop` <sub>tool</sub>

- `name`: the table to remove. `dropped` is false when no table has that name
- Off by default, since tables expire on their own

## Features

Built on [`@cyanheads/mcp-ts-core`](https://github.com/cyanheads/mcp-ts-core): stdio and Streamable HTTP transports, pluggable auth (`none` / `jwt` / `oauth`), swappable storage (`in-memory`, `filesystem`, `Supabase`, `Cloudflare KV/R2/D1`), structured logging with optional OpenTelemetry tracing.

Grid-specific:

- Ask by place: "Houston", "Zone J", "Cook County, IL", "Seattle City Light", or an exact node ID. A price lookup finds the zone that place's load pays. ZIP codes and coordinates don't work
- One format for every operator: the same fuel names, and intervals labeled by their start in UTC and market-local time. A bare date means the market's local day
- SQL over results: `stage: true` on the price, load, and generation tools saves every row read as a DuckDB table, named in `dataset`. The Claude Desktop bundle leaves this out

Agent-friendly output:

- Provenance: `sources` names each report behind the numbers, its URL, when it was read, and whether it is preliminary or final. `basis` separates measurements, market results, and forecasts
- If EIA's refresh fails, a notice identifies any file reused within 24 hours of retrieval. The newest hours may be missing
- For January 16 through December 23, 2026, check the notice on New England interchange, generation and related CO₂ estimates. The EIA files and ISO-NE reports disagree on several days
- Partial failure: each place or region has its own `outcome`, and `guidance` says what to do next
- Missing time: `gaps` lists every stretch without data and the `reason`. An EIA 0 that its other figures don't bear out counts as missing. When EIA stands in for a missing hour of an operator's demand or generation, `sources` says so
- Ambiguity: a name with several real matches returns `candidates`; call again with the `id` of one
- A bundled skill, `us-grid-guide` (`skill://us-grid-guide/SKILL.md`): the checks to make before comparing places or periods, or explaining a price

### Coverage

| Market | Prices since | Real-time interval | Demand since | Generation since | Newest demand and generation |
|:---|:---|:---|:---|:---|:---|
| CAISO | 39 months ago | 5 minutes | 2015-07 | 2018-06 | Minutes ago |
| ERCOT | 2010-12 | 15 minutes | 2015-07 | 2018-07 | Minutes ago |
| MISO | 2005-04 | 5 minutes today, hourly before | 2015-07 | 2018-07 | Minutes ago |
| NYISO | 1999-11 | 5 minutes | 2015-07 | 2016-01 | Minutes ago |
| ISO New England | 2015-11 day-ahead, 2017-06 real-time | 1 hour, 5 minutes with ISO Express where complete | 2015-07 | 2018-07 | 2 days ago without credentials, minutes with ISO Express |
| SPP | 2014-03 | 5 minutes | 2015-07 | 2011-01 | Minutes ago |
| PJM | 2 years ago, with `PJM_API_KEY` | 5 minutes today, hourly before | 2015-07 | 2018-07 | 2 days ago |
| Western utilities in CAISO's real-time market | Up to 39 months ago | 5 minutes | 2015-07 | 2018-07 | 2 days ago |
| Rest of the lower 48 | No market price | None | 2015-07 | 2018-07 | 2 days ago |

- CAISO, ERCOT, MISO, NYISO, SPP and, with ISO Express, ISO New England supply their own recent demand and generation. EIA supplies older dates and every other area, by the hour
- A free `EIA_API_KEY` cuts "2 days ago" to about 2 hours for demand and 1 day for generation
- Without that key, ERCOT and MISO can also have a gap of a day or so, because their own feeds go back only to yesterday (only today for MISO demand)
- Day-ahead prices include tomorrow once the operator posts them. Real-time prices appear within minutes, or up to 30 for CAISO. ISO New England's public hourly files cover the last completed hour
- Demand for sub-regions such as Chicago starts in 2018-07 and runs 2 to 11 days behind. New York's zones are minutes behind
- ERCOT nodes other than hubs and load zones go back only 7 days in real time and 31 days day-ahead
- Some hours of SPP generation from earlier in the day can be missing until SPP updates its yearly file
- PJM price support is written to PJM's documentation and unverified against the live service
- An [ISO Express account](https://www.iso-ne.com/participate/applications-status-changes/access-software-systems#data-feeds) enables ISO-NE demand, tie flows, fuel mix, forecasts, grid status and five-minute prices. The registered feeds were tested with public chart records and simulated responses. Access with a live account remains unverified

`usgrid_list_reference` with topic `history` lists each source's start date, delay, and how much one call can read.

### Limits

| What | Limit |
|:---|:---|
| Places or regions | The first 10 distinct ones a call; the rest come back in `deferred` |
| Rows | 24 a series by default, up to 1,000; `next_offset` pages through the rest |
| One call | 45 seconds or 120,000 rows; `next_start` says where to resume. To finish an incomplete spike scan, send the same call again |
| CAISO prices | Requests are spaced 5 seconds apart for all callers, including coverage checks in location searches. A rate limit pauses both. Put several locations in one call |
| SPP real-time prices | About 3 days a call, or 1 of the last 5 days |
| NYISO prices | Zones and interfaces, no individual nodes |
| Saved tables | Up to 24 hours; the store keeps the newest 200, with up to 2,000,000 rows in all |

### Source terms

Credit each source named in a result, and read its own terms before you redistribute the data. This server is independent of all of these organizations.

| Source | Credit | Reuse |
|:---|:---|:---|
| [CAISO](https://www.caiso.com/privacy-terms-of-use) | California ISO | Permitted with credit |
| [ERCOT](https://www.ercot.com/help/terms) | ERCOT | Raw public data may be used and redistributed |
| [MISO](https://www.misoenergy.org/meet-miso/legal-and-privacy) | MISO | Website notice restricts redistribution and automated access; MISO also offers these prices through a public data API |
| [NYISO](https://www.nyiso.com/legal-notice) | NYISO | Notice grants no license, and bars republishing images and video |
| [ISO-NE](https://www.iso-ne.com/legal-privacy) | ISO New England | Notice warns that duplication or non-personal use may violate copyright |
| [SPP](https://portal.spp.org/terms-of-use) | Southwest Power Pool | Copying and distribution permitted with citation; commercial use needs SPP's written authorization |
| PJM | PJM Interconnection | Non-members are limited to internal use and may not republish |
| [EIA](https://www.eia.gov/about/copyrights_reuse.php) | U.S. Energy Information Administration | Public domain; EIA asks for acknowledgment |

## Getting started

Connect to the hosted instance, no install:

```sh
claude mcp add --transport http us-grid-mcp-server https://us-grid.caseyjhand.com/mcp
```

Or run it locally. Add it to Claude Code:

```sh
claude mcp add us-grid-mcp-server -- npx -y @cyanheads/us-grid-mcp-server
```

For other clients, add this to the MCP config file:

```json
{
  "mcpServers": {
    "us-grid-mcp-server": {
      "command": "npx",
      "args": ["-y", "@cyanheads/us-grid-mcp-server"]
    }
  }
}
```

Then ask, for example:

- "What are wholesale power prices in Houston and Boston right now?"
- "When did Texas prices spike last week, and how much wind was running?"
- "How far apart were day-ahead and real-time prices in New York City yesterday?"
- "What share of California's generation was solar in June?"

Optional keys and an ISO Express account add data. Pass a setting with `-e EIA_API_KEY=your-key` after the server name, or in an `env` block.

- `EIA_API_KEY` ([free](https://www.eia.gov/opendata/register.php)): fresher demand and generation for PJM, New England, and other areas without a public operator feed
- `PJM_API_KEY` (your own Data Miner 2 key): PJM prices. PJM bars non-members from republishing its data, so leave it unset on a server other people use
- `ISONE_USERNAME` and `ISONE_PASSWORD` together enable the registered New England feeds. Without the pair, the server uses the public hourly prices and EIA

For Docker or a source build, see [Running the server](#running-the-server).

## Configuration

| Variable | Description | Default |
|:---|:---|:---|
| `EIA_API_KEY` | EIA API key, for fresher demand and generation. | — |
| `PJM_API_KEY` | PJM Data Miner 2 key, for PJM prices. | — |
| `ISONE_USERNAME` | ISO Express username. Requires `ISONE_PASSWORD` for the registered feeds. | — |
| `ISONE_PASSWORD` | ISO Express password. Requires `ISONE_USERNAME`. | — |
| `USGRID_DISABLED_MARKETS` | Comma-separated operators to switch off: `CAISO`, `ERCOT`, `MISO`, `NYISO`, `ISO-NE`, `SPP`, `PJM`. Their demand and generation then come from EIA. | — |
| `USGRID_DATAFRAME_DROP_ENABLED` | `true` registers `usgrid_dataframe_drop`. | `false` |
| `CANVAS_PROVIDER_TYPE` | Table engine behind `stage`: `duckdb`, or `none` to turn off saved tables and the `usgrid_dataframe_*` tools. | `duckdb` |
| `MCP_TRANSPORT_TYPE` | Transport: `stdio` or `http`. | `stdio` |
| `MCP_HTTP_PORT` | HTTP server port. | `3010` |
| `MCP_SESSION_MODE` | HTTP session mode: `stateless`, `stateful`, or `auto`. | `stateless` |
| `MCP_AUTH_MODE` | Authentication: `none`, `jwt`, or `oauth`. | `none` |
| `MCP_LOG_LEVEL` | Log level (`debug`, `info`, `warning`, `error`, etc.). | `info` |
| `LOG_TOOL_FAILURE_PAYLOADS` | Log each failed tool call's arguments and result, redacted by key name and capped at `LOG_TOOL_FAILURE_PAYLOAD_MAX_BYTES` (default `16384`). A secret inside a free-form value is not redacted. | `false` |
| `OTEL_ENABLED` | Enable [OpenTelemetry instrumentation](https://github.com/cyanheads/mcp-ts-core/tree/main/docs/telemetry) (spans, metrics, completion logs). | `false` |
| `MCP_USAGE_REPORTING` | **Off unless set to `true`.** Opt in to a daily summary of tool-call counts, failure types, and latency, sent to the server's author. Never includes argument values, results, or error messages. Respects `DO_NOT_TRACK`. See [Usage reports](#usage-reports). | unset (off) |

See [`.env.example`](./.env.example) for the full list of optional overrides.

### Usage reports

Usage reports (telemetry) are **off by default**. Nothing is sent unless you set `MCP_USAGE_REPORTING=true`, and `DO_NOT_TRACK` is respected: any value other than `0`, `false`, `no`, or `off` keeps reports off.

When on, the server sends a summary to `https://telemetry.cyanheads.com/v1/reports` once a day and at shutdown: tool-call counts, failure types, latency, the server and runtime versions, OS, and CPU architecture. It identifies the install only by a keyed hash of a random ID and never includes argument values, results, error messages, environment values, or hostnames. Set `MCP_USAGE_REPORTING_ENDPOINT` to use your own receiver. [Full report format](https://github.com/cyanheads/mcp-ts-core/blob/main/framework-skills/api-telemetry/SKILL.md#usage-reports).

## Running the server

### Local development

Requires [Bun v1.5.0](https://bun.sh/) or higher (or Node.js v24+).

- **Clone and install:**

  ```sh
  git clone https://github.com/cyanheads/us-grid-mcp-server.git
  cd us-grid-mcp-server && bun install
  cp .env.example .env   # every variable is optional
  ```

- **Build and run:**

  ```sh
  bun run rebuild
  bun run start:http   # or start:stdio; HTTP listens at http://localhost:3010/mcp
  ```

- **Run checks and tests:**

  ```sh
  bun run devcheck     # Lint, format, typecheck, security
  bun run test         # Vitest test suite
  bun run lint:mcp     # Validate MCP definitions against spec
  ```

### Docker

```sh
docker run --rm -p 3010:3010 ghcr.io/cyanheads/us-grid-mcp-server:latest
```

The image defaults to HTTP transport on port 3010, stateless session mode, and logs to `/var/log/us-grid-mcp-server`. To run it over stdio from an MCP client, use `"command": "docker"` with `"args": ["run", "-i", "--rm", "-e", "MCP_TRANSPORT_TYPE=stdio", "ghcr.io/cyanheads/us-grid-mcp-server:latest"]`. To build locally, `docker build -t us-grid-mcp-server .`; OpenTelemetry peer dependencies are installed by default — build with `--build-arg OTEL_ENABLED=false` to omit them.

## Project structure

| Directory | Purpose |
|:---|:---|
| `src/index.ts` | `createApp()` entry point: registers the tools and starts the grid service and table store. |
| `src/config` | Server environment variable parsing and validation with Zod. |
| `src/mcp-server/tools` | Tool definitions (`definitions/*.tool.ts`), shared schemas and texts, and the registration list. |
| `src/services/operators` | One module per grid operator. |
| `src/services/eia` | EIA's half-year files and API. |
| `src/services/grid` | Clocks, intervals, fuels, emissions factors, source selection, and price spikes. |
| `src/services/places` | Place resolution and the bundled place tables. |
| `src/services/net` | Fetching, request pacing, caching, and file readers. |
| `src/services/canvas-bridge` | Tables saved with `stage`, and the limits on SQL. |
| `skills` | The published skill, for agents that use the server. |
| `scripts` | Build, devcheck, and lint tooling, plus the place-table builder. |
| `tests` | Unit and integration tests, mirroring the `src/` structure. |
| `docs` | Design and directory tree. |

## Development guide

See [`CLAUDE.md`](./CLAUDE.md) and [`AGENTS.md`](./AGENTS.md) for development guidelines and architectural rules. The short version:

- Handlers throw, framework catches — no `try/catch` in tool logic
- Use `ctx.log` for logging, `ctx.state` for storage
- Register new tools in `src/mcp-server/tools/index.ts`
- Read each source into the shared types, and never fill a missing value: report it in `gaps`

## Contributing

Issues are welcome. Run checks and tests before submitting:

```sh
bun run devcheck
bun run test
```

## License

Apache-2.0 — see [LICENSE](LICENSE) for details.
