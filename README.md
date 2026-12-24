<div align="center">
  <h1>@cyanheads/us-grid-mcp-server</h1>
  <p><b>Get US wholesale electricity prices, demand, forecasts, and generation by fuel from grid operators and the EIA via MCP. STDIO or Streamable HTTP.</b>
  <div>9 Tools (+1 opt-in)</div>
  </p>
</div>

<div align="center">

[![Version](https://img.shields.io/badge/Version-0.1.1-blue.svg?style=flat-square)](./CHANGELOG.md) [![License](https://img.shields.io/badge/License-Apache%202.0-orange.svg?style=flat-square)](./LICENSE) [![Docker](https://img.shields.io/badge/Docker-ghcr.io-2496ED?style=flat-square&logo=docker&logoColor=white)](https://github.com/users/cyanheads/packages/container/package/us-grid-mcp-server) [![MCP SDK](https://img.shields.io/badge/MCP%20SDK-^2.5.0-green.svg?style=flat-square)](https://modelcontextprotocol.io/) [![npm](https://img.shields.io/npm/v/@cyanheads/us-grid-mcp-server?style=flat-square&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cyanheads/us-grid-mcp-server) [![TypeScript](https://img.shields.io/badge/TypeScript-^7.1.2-3178C6.svg?style=flat-square)](https://www.typescriptlang.org/) [![Bun](https://img.shields.io/badge/Bun-v1.4.4-blueviolet.svg?style=flat-square)](https://bun.sh/)

</div>

<div align="center">

[![Install in Claude Desktop](https://img.shields.io/badge/Install_in-Claude_Desktop-D97757?style=for-the-badge&logo=anthropic&logoColor=white)](https://github.com/cyanheads/us-grid-mcp-server/releases/latest/download/us-grid-mcp-server.mcpb) [![Install in Codex](https://img.shields.io/badge/Install_in-Codex-000000?style=for-the-badge&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU%2BT3BlbkFJPC90aXRsZT48cGF0aCBmaWxsPSJ3aGl0ZSIgZD0iTTIyLjI4MTkgOS44MjExYTUuOTg0NyA1Ljk4NDcgMCAwIDAtLjUxNTctNC45MTA4IDYuMDQ2MiA2LjA0NjIgMCAwIDAtNi41MDk4LTIuOUE2LjA2NTEgNi4wNjUxIDAgMCAwIDQuOTgwNyA0LjE4MThhNS45ODQ3IDUuOTg0NyAwIDAgMC0zLjk5NzcgMi45IDYuMDQ2MiA2LjA0NjIgMCAwIDAgLjc0MjcgNy4wOTY2IDUuOTggNS45OCAwIDAgMCAuNTExIDQuOTEwNyA2LjA1MSA2LjA1MSAwIDAgMCA2LjUxNDYgMi45MDAxQTUuOTg0NyA1Ljk4NDcgMCAwIDAgMTMuMjU5OSAyNGE2LjA1NTcgNi4wNTU3IDAgMCAwIDUuNzcxOC00LjIwNTggNS45ODk0IDUuOTg5NCAwIDAgMCAzLjk5NzctMi45MDAxIDYuMDU1NyA2LjA1NTcgMCAwIDAtLjc0NzUtNy4wNzI5em0tOS4wMjIgMTIuNjA4MWE0LjQ3NTUgNC40NzU1IDAgMCAxLTIuODc2NC0xLjA0MDhsLjE0MTktLjA4MDQgNC43NzgzLTIuNzU4MmEuNzk0OC43OTQ4IDAgMCAwIC4zOTI3LS42ODEzdi02LjczNjlsMi4wMiAxLjE2ODZhLjA3MS4wNzEgMCAwIDEgLjAzOC4wNTJ2NS41ODI2YTQuNTA0IDQuNTA0IDAgMCAxLTQuNDk0NSA0LjQ5NDR6bS05LjY2MDctNC4xMjU0YTQuNDcwOCA0LjQ3MDggMCAwIDEtLjUzNDYtMy4wMTM3bC4xNDIuMDg1MiA0Ljc4MyAyLjc1ODJhLjc3MTIuNzcxMiAwIDAgMCAuNzgwNiAwbDUuODQyOC0zLjM2ODV2Mi4zMzI0YS4wODA0LjA4MDQgMCAwIDEtLjAzMzIuMDYxNUw5Ljc0IDE5Ljk1MDJhNC40OTkyIDQuNDk5MiAwIDAgMS02LjE0MDgtMS42NDY0ek0yLjM0MDggNy44OTU2YTQuNDg1IDQuNDg1IDAgMCAxIDIuMzY1NS0xLjk3MjhWMTEuNmEuNzY2NC43NjY0IDAgMCAwIC4zODc5LjY3NjVsNS44MTQ0IDMuMzU0My0yLjAyMDEgMS4xNjg1YS4wNzU3LjA3NTcgMCAwIDEtLjA3MSAwbC00LjgzMDMtMi43ODY1QTQuNTA0IDQuNTA0IDAgMCAxIDIuMzQwOCA3Ljg3MnptMTYuNTk2MyAzLjg1NThMMTMuMTAzOCA4LjM2NCAxNS4xMTkyIDcuMmEuMDc1Ny4wNzU3IDAgMCAxIC4wNzEgMGw0LjgzMDMgMi43OTEzYTQuNDk0NCA0LjQ5NDQgMCAwIDEtLjY3NjUgOC4xMDQydi01LjY3NzJhLjc5Ljc5IDAgMCAwLS40MDctLjY2N3ptMi4wMTA3LTMuMDIzMWwtLjE0Mi0uMDg1Mi00Ljc3MzUtMi43ODE4YS43NzU5Ljc3NTkgMCAwIDAtLjc4NTQgMEw5LjQwOSA5LjIyOTdWNi44OTc0YS4wNjYyLjA2NjIgMCAwIDEgLjAyODQtLjA2MTVsNC44MzAzLTIuNzg2NmE0LjQ5OTIgNC40OTkyIDAgMCAxIDYuNjgwMiA0LjY2ek04LjMwNjUgMTIuODYzbC0yLjAyLTEuMTYzOGEuMDgwNC4wODA0IDAgMCAxLS4wMzgtLjA1NjdWNi4wNzQyYTQuNDk5MiA0LjQ5OTIgMCAwIDEgNy4zNzU3LTMuNDUzN2wtLjE0Mi4wODA1TDguNzA0IDUuNDU5YS43OTQ4Ljc5NDggMCAwIDAtLjM5MjcuNjgxM3ptMS4wOTc2LTIuMzY1NGwyLjYwMi0xLjQ5OTggMi42MDY5IDEuNDk5OHYyLjk5OTRsLTIuNTk3NCAxLjQ5OTctMi42MDY3LTEuNDk5N1oiLz48L3N2Zz4%3D)](https://developers.openai.com/codex/mcp) [![Install in GitHub Copilot](https://img.shields.io/badge/Install_in-GitHub_Copilot-000000?style=for-the-badge&logo=githubcopilot&logoColor=white)](https://vscode.dev/redirect?url=vscode:mcp/install?%7B%22name%22%3A%22us-grid-mcp-server%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40cyanheads%2Fus-grid-mcp-server%22%5D%7D)

[![Framework](https://img.shields.io/badge/Built%20on-@cyanheads/mcp--ts--core-67E8F9?style=flat-square)](https://www.npmjs.com/package/@cyanheads/mcp-ts-core)

</div>

---

## Overview

US wholesale electricity data from the grid operators and the U.S. Energy Information Administration (EIA). Look up the price at a place, hub, or node, find when prices spiked, and follow demand, forecasts, and generation by fuel for grid regions. No API key required.

Data results name the operator and report their numbers came from.

### Tools

| Tool | Description |
|:---|:---|
| `usgrid_get_conditions` | What the grid is doing now in a region: demand against forecast, today's peak, fuel mix, hub prices, operator status |
| `usgrid_get_prices` | Wholesale prices at places, hubs, zones, or node IDs, now or over a window |
| `usgrid_find_price_spikes` | When and where prices were most extreme, with demand and generation beside each event |
| `usgrid_get_load` | Demand, demand forecasts, forecast error, and net interchange |
| `usgrid_get_generation` | Generation by fuel, with optional wind and solar forecasts |
| `usgrid_find_locations` | What a name could mean: hubs, zones, nodes, and the regions that serve a place |
| `usgrid_list_reference` | Regions, trading points, fuel names, data history, source terms, and a glossary |
| `usgrid_dataframe_describe` | Columns, row count, and expiry of staged tables |
| `usgrid_dataframe_query` | Run one SELECT over staged tables |
| `usgrid_dataframe_drop` | Remove a staged table; opt-in via `USGRID_DATAFRAME_DROP_ENABLED=true` |

### Coverage

| Source | Prices | Demand and generation |
|:---|:---|:---|
| CAISO, ERCOT, MISO, NYISO, SPP | Yes | From the operator |
| ISO New England | Yes | From EIA |
| PJM | Only with `PJM_API_KEY` | From EIA |
| EIA | No | Every balancing authority in the lower 48 |

- Prices are read from the operators. PJM's price reading is built from PJM's documentation and hasn't been checked against the live service.
- EIA publishes demand and generation by the hour, with sub-regions for demand only. It also serves the hours before an operator's own feed begins.
- CAISO, ERCOT, and SPP publish wind and solar forecasts. ERCOT and NYISO publish a grid status.
- Alaska and Hawaii are not covered.

How far back each source goes, and how soon new data appears:

| Source | Prices from | Demand from | Generation from | Delay |
|:---|:---|:---|:---|:---|
| CAISO | 39 months ago | 2018-06 | 2018-06 | Minutes; real-time prices within 30 minutes |
| ERCOT | 2010-12-01 for hubs and load zones; other points keep 7 days (real-time) or 31 days (day-ahead) | Yesterday | Yesterday | Minutes |
| MISO | 2005-04-01; 5-minute for today, hourly before | Today | Yesterday | Minutes; hourly file the next day |
| NYISO | 1999-11-18 | 2018-06 | 2016-01 | Minutes |
| ISO New England | 2017-06-30 real-time, 2015-11-30 day-ahead | EIA | EIA | The last completed hour |
| SPP | 2014-03-01 | 2017-01-01 | 2011-01-01 | Minutes; some hours for generation older than 2 hours |
| PJM (with key) | Two years back | EIA | EIA | Minutes |
| EIA | None | 2015-07-01; sub-regions 2018-07-01 | 2018-07-01 | About 2 days without a key; with one, about 2 hours for demand and 1 day for generation |

EIA's sub-region demand runs 2 to 11 days behind, by area. Day-ahead prices for tomorrow appear once the operator posts them. `usgrid_list_reference` with topic `history` gives the detail, including how much one call can read.

### Places, limits, and outcomes

**Places.** Send a name ("Houston"), a hub or zone ("SP15", "Zone J"), an exact node ID, a county or town with its state ("Cook County, IL"), or a utility ("Seattle City Light"). For prices, a place resolves to the zone its load pays. A name with several real matches returns `ambiguous` with up to 50 candidates; call again with the `id` of one. ZIP codes and coordinates can't be looked up.

**Limits.**

- A call reads the first 10 distinct places or regions and returns the rest in `deferred`. A name has up to 200 characters.
- Price, demand, and generation rows default to 24 a series, up to 1,000. `next_offset` pages them.
- `usgrid_find_price_spikes` returns 5 events a market by default, up to 50. Without dates it scans today and the six days before, plus tomorrow's day-ahead prices once published.
- A call has 45 seconds and a ceiling of 120,000 rows. When it stops early, `next_start` says where to go on. A spike scan that runs out of time is finished by sending the same call again.
- Requests to CAISO for prices are spaced 5 seconds apart for all callers of one server, so put several locations in one call.
- SPP real-time prices read about three days a call, or one of the last five days.

**Outcomes.** Each location or region reports its own `outcome`, so one can fail while others succeed: `ok`, `partial`, `no_data`, `ambiguous`, `not_found`, `price_not_covered`, `no_market`, `needs_eia_key`, `forecast_not_published`, `upstream_unavailable`, `none_found` (no price passed a spike threshold), or `not_published` (a conditions block no source has). `guidance` says what to do next.

**Gaps.** Missing time is listed in `gaps` with a reason: `not_published_yet`, `before_history`, `missing_upstream`, `needs_eia_key`, `upstream_unavailable`, `key_rejected`, `time_budget`, or `row_ceiling`.

### Staged tables and SQL

Set `stage: true` on `usgrid_get_prices`, `usgrid_get_load`, or `usgrid_get_generation` to store every row read as one DuckDB table. The result's `dataset` field names it. Read its columns with `usgrid_dataframe_describe`, then query it with `usgrid_dataframe_query`. A table lives for up to 24 hours; `expires_at` gives the time. The store keeps the 200 newest tables, with up to 2,000,000 rows in all.

A query is one SELECT. A page holds up to 10,000 rows and 8 MB, a query has 45 seconds, and two run at a time over all callers. Writes, files, and system catalogs are refused, and so are some functions by name and statements whose functions lengthen a text too far.

`CANVAS_PROVIDER_TYPE=none` turns staging off. The Claude Desktop bundle has no tables. Over HTTP with auth `none`, callers share one table store, so `usgrid_dataframe_describe` needs a table name.

### Source terms

Credit each source named in a result. Some limit reuse, so read the source's own terms before you redistribute its data.

| Source | Credit | Reuse |
|:---|:---|:---|
| [CAISO](https://www.caiso.com/privacy-terms-of-use) | California ISO | Permitted with credit |
| [ERCOT](https://www.ercot.com/help/terms) | ERCOT | Raw public data may be used and redistributed |
| [MISO](https://www.misoenergy.org/meet-miso/legal-and-privacy) | MISO | The website notice restricts redistribution and automated access. MISO also offers these prices through a public data API, at most one request a minute per link |
| [NYISO](https://www.nyiso.com/legal-notice) | NYISO | The notice grants no license. It bars republishing images and video |
| [ISO-NE](https://www.iso-ne.com/legal-privacy) | ISO New England | The notice warns that duplication or non-personal use may violate copyright |
| [SPP](https://portal.spp.org/terms-of-use) | Southwest Power Pool | Copying and distribution permitted with citation. Commercial use needs SPP's written authorization |
| PJM | PJM Interconnection | PJM limits non-members to internal use, and they may not republish |
| [EIA](https://www.eia.gov/about/copyrights_reuse.php) | U.S. Energy Information Administration | Public domain; EIA asks for acknowledgment |

This server is independent of all of these organizations.

## Capability reference

### `usgrid_get_conditions` <sub>tool</sub>

- `regions`: grid operators, states, cities, counties, or EIA codes; a place inside a region gets the whole region's conditions
- Returns `demand`, `peak` (today), `generation`, `prices` (real-time and day-ahead at the region's hubs or main points), and `status` blocks, each with its own `outcome` and time

---

### `usgrid_get_prices` <sub>tool</sub>

- `locations` (up to 50 entries, 10 read), `market_type` `real_time`, `day_ahead`, or `both` (default), optional `start` and `end`; without them, the latest interval
- Each result has a `summary` of the whole window (mean, `min`, `max`, time below zero) and a page of `rows` in USD/MWh, with `energy`, `congestion`, `loss`, and `ghg` where the operator publishes them
- `interval` `hourly` (default) or `native` sets the row length; a bare date means the market's local day

---

### `usgrid_find_price_spikes` <sub>tool</sub>

- `where` takes up to 10 markets or places; a place scans its whole market. A western utility outside CAISO, such as "Seattle", is scanned alone at its one load point
- `direction` `high` (default) or `low`, optional `threshold`; without one, events are the most extreme 1% of intervals, and at least 12
- Each event has its peak, every scanned location's price at that moment, and demand and generation for that hour and the one before (`include_context`, default on). These conditions don't say what caused the price

---

### `usgrid_get_load` <sub>tool</sub>

- `regions` including sub-regions such as Chicago or New York City; without dates, today through the last forecast hour
- Rows carry `demand_mw`, day-ahead and latest forecasts, `error_mw`, and `net_interchange_mw` (from EIA only); `summary` gives the peak and mean forecast error
- `source: "eia"` reads every region on one basis

---

### `usgrid_get_generation` <sub>tool</sub>

- `regions` and an optional window; without dates, the latest interval. A sub-region gets its parent authority's generation
- Rows give MW by fuel, with storage negative while charging; `summary` gives each fuel's average and share; `fuels` filters them
- `include_forecast` adds wind and solar forecasts where published; `source: "eia"` compares regions on one basis

---

### `usgrid_find_locations` <sub>tool</sub>

- `query` is a name, part of a name, or an ID; `market` and `types` filter; `limit` defaults to 25, up to 500
- Each match has an `id` that works as input, its market and grid region, and `available`, the tools that have data for it

---

### `usgrid_list_reference` <sub>tool</sub>

- `topic`: `regions`, `trading_points`, `fuels`, `history`, `terms`, or `glossary`; optional `market`
- Reads bundled tables and this server's settings, with no call to a source

---

### `usgrid_dataframe_describe` <sub>tool</sub>

- Optional `name`; without it, lists every staged table
- Returns each table's columns with types and units, row count, the request behind it, and expiry

---

### `usgrid_dataframe_query` <sub>tool</sub>

- `sql` is one DuckDB SELECT; joins, aggregates, window functions, and CTEs work
- `limit` defaults to 100, up to 10,000; page with `offset` and an `ORDER BY`

---

### `usgrid_dataframe_drop` <sub>tool</sub>

- `name` of the table to remove; `dropped` is false when no table has that name
- Off unless `USGRID_DATAFRAME_DROP_ENABLED=true`; tables also expire on their own

## Features

Built on [`@cyanheads/mcp-ts-core`](https://github.com/cyanheads/mcp-ts-core): stdio and Streamable HTTP transports, pluggable auth (`none` / `jwt` / `oauth`), swappable storage (`in-memory`, `filesystem`, `Supabase`, `Cloudflare KV/R2/D1`), structured logging with optional OpenTelemetry tracing.

Grid-specific:

- One schema for seven operators' formats and clocks; intervals are labeled by their start, in UTC and local time
- Plain place names resolve to price points and balancing authorities
- One request budget per source, shared by all callers, with results cached in memory

Agent-friendly output:

- Provenance: `sources` names each report, its URL, when it was read, its `basis`, and whether it is preliminary or final
- Partial failure: per-item `outcome`, `guidance`, and `gaps`, so missing time is listed and not filled in
- Ambiguity is returned as `candidates`, not guessed

## Getting started

Add it to Claude Code:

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

No key is needed. Two optional keys add data:

- `EIA_API_KEY` ([free](https://www.eia.gov/opendata/register.php)) adds the most recent hours, about the last two days, of demand and generation for regions without a public operator feed.
- `PJM_API_KEY` (your own Data Miner 2 key) turns on PJM prices. PJM limits non-members to internal use and bars republishing, so leave it unset on a server other people use.

For Docker or a source build, see [Running the server](#running-the-server).

## Configuration

| Variable | Description | Default |
|:---|:---|:---|
| `EIA_API_KEY` | EIA API key. Adds the most recent hours of demand and generation for regions without a public operator feed. | — |
| `PJM_API_KEY` | PJM Data Miner 2 key. Turns on PJM prices. | — |
| `USGRID_DISABLED_MARKETS` | Comma-separated operators to switch off: `CAISO`, `ERCOT`, `MISO`, `NYISO`, `ISO-NE`, `SPP`, `PJM`. Their demand and generation then come from EIA. | — |
| `USGRID_DATAFRAME_DROP_ENABLED` | `true` registers `usgrid_dataframe_drop`. | `false` |
| `CANVAS_PROVIDER_TYPE` | Table engine; `none` turns staging off. | `duckdb` |
| `MCP_TRANSPORT_TYPE` | Transport: `stdio` or `http`. | `stdio` |
| `MCP_HTTP_PORT` | HTTP server port. | `3010` |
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

Requires [Bun v1.4.4](https://bun.sh/) or higher (or Node.js v24+).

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
| `src/services/grid` | Clocks, intervals, fuels, source selection, and price spikes. |
| `src/services/places` | Place resolution and the bundled place tables. |
| `src/services/net` | Fetching, request pacing, caching, and file readers. |
| `src/services/canvas-bridge` | Staged tables and the limits on SQL. |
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
