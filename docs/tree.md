# us-grid-mcp-server - Directory Structure

Generated on: 2026-12-31 05:04:17

```text
us-grid-mcp-server/
├── .claude-plugin/
│   └── plugin.json
├── .codex-plugin/
│   ├── mcp.json
│   └── plugin.json
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml
│   │   ├── config.yml
│   │   └── feature_request.yml
│   ├── workflows/
│   │   └── codeql.yml
│   ├── CODE_OF_CONDUCT.md
│   ├── CONTRIBUTING.md
│   ├── FUNDING.yml
│   └── SECURITY.md
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── changelog/
│   ├── 0.1.x/
│   ├── 0.2.x/
│   └── template.md
├── docs/
│   └── design.md
├── framework-skills/
│   ├── add-app-tool/
│   │   └── SKILL.md
│   ├── add-prompt/
│   │   └── SKILL.md
│   ├── add-resource/
│   │   └── SKILL.md
│   ├── add-service/
│   │   └── SKILL.md
│   ├── add-skill/
│   │   └── SKILL.md
│   ├── add-test/
│   │   └── SKILL.md
│   ├── add-tool/
│   │   └── SKILL.md
│   ├── api-auth/
│   │   └── SKILL.md
│   ├── api-canvas/
│   │   └── SKILL.md
│   ├── api-config/
│   │   └── SKILL.md
│   ├── api-context/
│   │   └── SKILL.md
│   ├── api-errors/
│   │   └── SKILL.md
│   ├── api-linter/
│   │   └── SKILL.md
│   ├── api-mirror/
│   │   └── SKILL.md
│   ├── api-services/
│   │   ├── references/
│   │   │   ├── graph.md
│   │   │   ├── llm.md
│   │   │   └── speech.md
│   │   └── SKILL.md
│   ├── api-telemetry/
│   │   └── SKILL.md
│   ├── api-testing/
│   │   └── SKILL.md
│   ├── api-utils/
│   │   ├── references/
│   │   │   ├── formatting.md
│   │   │   ├── parsing.md
│   │   │   └── security.md
│   │   └── SKILL.md
│   ├── api-workers/
│   │   └── SKILL.md
│   ├── code-simplifier/
│   │   └── SKILL.md
│   ├── design-mcp-server/
│   │   └── SKILL.md
│   ├── field-test/
│   │   └── SKILL.md
│   ├── git-wrapup/
│   │   └── SKILL.md
│   ├── maintenance/
│   │   └── SKILL.md
│   ├── orchestrations/
│   │   ├── workflows/
│   │   │   ├── field-test-fix.md
│   │   │   ├── fix-wrapup-release.md
│   │   │   ├── greenfield-build.md
│   │   │   └── maintenance-release.md
│   │   └── SKILL.md
│   ├── polish-docs-meta/
│   │   ├── references/
│   │   │   ├── agent-protocol.md
│   │   │   ├── package-meta.md
│   │   │   ├── readme.md
│   │   │   └── server-json.md
│   │   └── SKILL.md
│   ├── release-and-publish/
│   │   └── SKILL.md
│   ├── release-pr-review/
│   │   └── SKILL.md
│   ├── report-issue-framework/
│   │   └── SKILL.md
│   ├── report-issue-local/
│   │   └── SKILL.md
│   ├── security-pass/
│   │   └── SKILL.md
│   ├── setup/
│   │   └── SKILL.md
│   ├── techniques/
│   │   ├── references/
│   │   │   └── outline-on-overflow.md
│   │   └── SKILL.md
│   └── tool-defs-analysis/
│       └── SKILL.md
├── scripts/
│   ├── build-changelog.ts
│   ├── build-emission-factors.ts
│   ├── build-place-data.ts
│   ├── build.ts
│   ├── check-dependency-specifiers.ts
│   ├── check-docs-sync.ts
│   ├── check-framework-antipatterns.ts
│   ├── check-skill-versions.ts
│   ├── check-skills-sync.ts
│   ├── clean-mcpb.ts
│   ├── clean.ts
│   ├── devcheck.ts
│   ├── install-otel.ts
│   ├── lint-mcp.ts
│   ├── lint-packaging.ts
│   ├── list-skills.ts
│   ├── release-github.ts
│   └── tree.ts
├── skills/
│   └── us-grid-guide/
│       └── SKILL.md
├── src/
│   ├── config/
│   │   └── server-config.ts
│   ├── mcp-server/
│   │   └── tools/
│   │       ├── definitions/
│   │       │   ├── dataframe-describe.tool.ts
│   │       │   ├── dataframe-drop.tool.ts
│   │       │   ├── dataframe-query.tool.ts
│   │       │   ├── find-locations.tool.ts
│   │       │   ├── find-price-spikes.tool.ts
│   │       │   ├── get-conditions.tool.ts
│   │       │   ├── get-generation.tool.ts
│   │       │   ├── get-load.tool.ts
│   │       │   ├── get-prices.tool.ts
│   │       │   └── list-reference.tool.ts
│   │       ├── shared/
│   │       │   ├── eia-notices.ts
│   │       │   ├── errors.ts
│   │       │   ├── event-context.ts
│   │       │   ├── guidance.ts
│   │       │   ├── neighbors.ts
│   │       │   ├── prices.ts
│   │       │   ├── regions.ts
│   │       │   ├── render.ts
│   │       │   ├── scan-targets.ts
│   │       │   ├── schemas.ts
│   │       │   └── series-results.ts
│   │       └── index.ts
│   ├── services/
│   │   ├── canvas-bridge/
│   │   │   ├── caller-sql.ts
│   │   │   ├── canvas-bridge.ts
│   │   │   ├── sql-errors.ts
│   │   │   ├── sql-tree.ts
│   │   │   └── text-size.ts
│   │   ├── eia/
│   │   │   ├── aggregate-hours.ts
│   │   │   ├── aggregates.ts
│   │   │   ├── authorities.ts
│   │   │   ├── columns.ts
│   │   │   ├── eia-api.ts
│   │   │   ├── eia-files.ts
│   │   │   ├── eia-service.ts
│   │   │   ├── half-years.ts
│   │   │   ├── interchange-files.ts
│   │   │   └── unfiled.ts
│   │   ├── grid/
│   │   │   ├── call-scope.ts
│   │   │   ├── clock.ts
│   │   │   ├── daily-prices.ts
│   │   │   ├── emission-factors.data.ts
│   │   │   ├── emissions.ts
│   │   │   ├── fuels.ts
│   │   │   ├── grid-service.ts
│   │   │   ├── intervals.ts
│   │   │   ├── planner.ts
│   │   │   ├── series.ts
│   │   │   ├── spikes.ts
│   │   │   └── types.ts
│   │   ├── net/
│   │   │   ├── csv.ts
│   │   │   ├── fetch.ts
│   │   │   ├── pacers.ts
│   │   │   ├── unit-cache.ts
│   │   │   ├── xlsx-month.ts
│   │   │   └── zip.ts
│   │   ├── operators/
│   │   │   ├── caiso-coverage.ts
│   │   │   ├── caiso.ts
│   │   │   ├── ercot-page.ts
│   │   │   ├── ercot.ts
│   │   │   ├── isone-prices.ts
│   │   │   ├── isone-regional.ts
│   │   │   ├── isone-web.ts
│   │   │   ├── isone.ts
│   │   │   ├── load-rows.ts
│   │   │   ├── miso-api.ts
│   │   │   ├── miso-grid.ts
│   │   │   ├── miso-prices.ts
│   │   │   ├── miso-reports.ts
│   │   │   ├── miso.ts
│   │   │   ├── nyiso.ts
│   │   │   ├── operator-deps.ts
│   │   │   ├── operator-ids.ts
│   │   │   ├── pjm.ts
│   │   │   ├── price-days.ts
│   │   │   ├── registry.ts
│   │   │   ├── reply.ts
│   │   │   ├── spp-archive.ts
│   │   │   ├── spp-grid.ts
│   │   │   ├── spp-mix.ts
│   │   │   ├── spp-portal.ts
│   │   │   ├── spp-prices.ts
│   │   │   ├── spp-series.ts
│   │   │   └── spp.ts
│   │   └── places/
│   │       ├── data/
│   │       │   ├── ambiguous-names.data.ts
│   │       │   ├── cities.data.ts
│   │       │   ├── counties.data.ts
│   │       │   ├── foreign-neighbors.data.ts
│   │       │   ├── named-areas.data.ts
│   │       │   ├── regions.data.ts
│   │       │   ├── sub-regions.data.ts
│   │       │   ├── towns.data.ts
│   │       │   └── trading-points.data.ts
│   │       ├── bundled-places.ts
│   │       ├── candidates.ts
│   │       ├── node-index.ts
│   │       ├── normalize.ts
│   │       ├── reading.ts
│   │       ├── resolver.ts
│   │       ├── search.ts
│   │       ├── served.ts
│   │       └── types.ts
│   └── index.ts
├── tests/
│   ├── config/
│   │   └── server-config.test.ts
│   ├── fixtures/
│   │   ├── caiso-apnode-20261223.csv
│   │   ├── caiso-dayahead-20261101.zip
│   │   ├── caiso-demand-20260308.csv
│   │   ├── caiso-demand-20261101.csv
│   │   ├── caiso-demand-20261205.csv
│   │   ├── caiso-fuelsource-20261101.csv
│   │   ├── caiso-no-data-four-files.zip
│   │   ├── caiso-no-data.zip
│   │   ├── caiso-realtime-20261222.zip
│   │   ├── caiso-renewable-forecast.zip
│   │   ├── caiso-sp15-dayahead-20261222.zip
│   │   ├── caiso-sp15-realtime-20261222.zip
│   │   ├── eia-api-isne-20250625.json
│   │   ├── eia-api-nwmt-20261222.json
│   │   ├── eia-api-soco-20250221.json
│   │   ├── eia-balance-2015-jul-dec.csv
│   │   ├── eia-balance-2018-jul-dec.csv
│   │   ├── eia-balance-2019-jan-jun.csv
│   │   ├── eia-balance-2024-jan-jun.csv
│   │   ├── eia-balance-2025-jan-jun.csv
│   │   ├── eia-balance-2026-jan-jun.csv
│   │   ├── eia-balance-2026-jul-dec.csv
│   │   ├── eia-balance-20261221-three-regions.csv
│   │   ├── eia-interchange-2015-jul-dec.csv
│   │   ├── eia-interchange-2024-jan-jun.csv
│   │   ├── eia-interchange-2026-jul-dec.csv
│   │   ├── eia-local-and-utc-hours.csv
│   │   ├── ercot-dayahead-workbook-20261101.csv
│   │   ├── ercot-fuel-mix-20261223.json
│   │   ├── ercot-hb-west-202610.csv
│   │   ├── ercot-prices-dashboard-20261223.json
│   │   ├── ercot-realtime-20261101.html
│   │   ├── ercot-realtime-20261111-12.csv
│   │   ├── ercot-realtime-workbook-20261101.csv
│   │   ├── ercot-wind-solar-20261223.json
│   │   ├── isone-dayahead-20261224.csv
│   │   ├── isone-final-20260308.csv
│   │   ├── isone-final-20261101.csv
│   │   ├── isone-prelim-20261224.csv
│   │   ├── isone-web-20260915.json
│   │   ├── miso-dayahead-20261224.csv
│   │   ├── miso-fuel-20261223.txt
│   │   ├── miso-load-20261223.txt
│   │   ├── miso-realtime-20050401.csv
│   │   ├── miso-realtime-20210215.csv
│   │   ├── miso-realtime-20261222.csv
│   │   ├── miso-rolling-20261224.txt
│   │   ├── miso-table-20261224.txt
│   │   ├── nyiso-dayahead-zone-20261101.csv
│   │   ├── nyiso-dayahead-zone-20261224-hour.csv
│   │   ├── nyiso-forecast-20261221.csv
│   │   ├── nyiso-forecast-20261222.csv
│   │   ├── nyiso-forecast-20261223.csv
│   │   ├── nyiso-fuel-mix-20261223.csv
│   │   ├── nyiso-load-20261223-evening.csv
│   │   ├── nyiso-load-20261223.csv
│   │   ├── nyiso-load-20261224.csv
│   │   ├── nyiso-realtime-zone-20000106-hour.csv
│   │   ├── nyiso-realtime-zone-20050130-hour.csv
│   │   ├── nyiso-realtime-zone-20050131-hour.csv
│   │   ├── nyiso-realtime-zone-20050207-hour.csv
│   │   ├── nyiso-realtime-zone-20261101.csv
│   │   ├── nyiso-realtime-zone-20261105-hour.csv
│   │   ├── nyiso-realtime-zone-latest-20261224.csv
│   │   ├── spp-dayahead-2021-zip.csv
│   │   ├── spp-load-forecast.csv
│   │   ├── spp-mix-2021.csv
│   │   ├── spp-mix-20261223-evening.csv
│   │   ├── spp-mix-two-hours.csv
│   │   ├── spp-realtime-2015-zip.csv
│   │   ├── spp-realtime-2021-zip-end.bin
│   │   ├── spp-wind-solar-20261222-2200.csv
│   │   └── spp-wind-solar-20261223-2200.csv
│   ├── helpers/
│   │   ├── clock.ts
│   │   ├── eia-api.ts
│   │   ├── eia.ts
│   │   ├── fixtures.ts
│   │   ├── isone.ts
│   │   ├── local-time.ts
│   │   ├── market.ts
│   │   ├── miso.ts
│   │   ├── nyiso-days.ts
│   │   ├── nyiso.ts
│   │   ├── pjm.ts
│   │   ├── places.ts
│   │   ├── series.ts
│   │   ├── server-process.ts
│   │   ├── spp-portal.ts
│   │   ├── surfaces.ts
│   │   ├── table-store.ts
│   │   ├── tool-sites.ts
│   │   ├── upstream.ts
│   │   ├── whole-grid.ts
│   │   ├── workbook.ts
│   │   └── zip.ts
│   ├── mcp-server/
│   │   └── tools/
│   │       ├── definitions/
│   │       │   ├── aggregates.test.ts
│   │       │   ├── dataframe-describe.tool.test.ts
│   │       │   ├── dataframe-drop.tool.test.ts
│   │       │   ├── dataframe-query.tool.test.ts
│   │       │   ├── eia-notices.test.ts
│   │       │   ├── find-locations.tool.test.ts
│   │       │   ├── find-price-spikes-scan.test.ts
│   │       │   ├── find-price-spikes.tool.test.ts
│   │       │   ├── get-conditions.tool.test.ts
│   │       │   ├── get-generation-forecasts.test.ts
│   │       │   ├── get-generation.tool.test.ts
│   │       │   ├── get-load-neighbors.test.ts
│   │       │   ├── get-load-refused-key.test.ts
│   │       │   ├── get-load.tool.test.ts
│   │       │   ├── get-prices.tool.test.ts
│   │       │   ├── list-reference.tool.test.ts
│   │       │   ├── miso.test.ts
│   │       │   ├── place-names.test.ts
│   │       │   ├── questions.test.ts
│   │       │   ├── row-ceiling.test.ts
│   │       │   └── windows.test.ts
│   │       ├── shared/
│   │       │   ├── errors.test.ts
│   │       │   ├── guidance.test.ts
│   │       │   ├── place-text.test.ts
│   │       │   ├── render.test.ts
│   │       │   ├── schemas.test.ts
│   │       │   └── series-results.test.ts
│   │       ├── fuzz.test.ts
│   │       └── index.test.ts
│   ├── scripts/
│   │   └── build-emission-factors.test.ts
│   ├── services/
│   │   ├── canvas-bridge/
│   │   │   ├── queries.test.ts
│   │   │   ├── sql-limits.test.ts
│   │   │   ├── staging.test.ts
│   │   │   └── text-size.test.ts
│   │   ├── eia/
│   │   │   ├── eia-api.test.ts
│   │   │   ├── eia-files.test.ts
│   │   │   ├── eia-service.test.ts
│   │   │   ├── interchange-files.test.ts
│   │   │   └── unfiled.test.ts
│   │   ├── grid/
│   │   │   ├── call-scope.test.ts
│   │   │   ├── clock.test.ts
│   │   │   ├── daily-prices.test.ts
│   │   │   ├── emissions.test.ts
│   │   │   ├── fuels.test.ts
│   │   │   ├── grid-service.test.ts
│   │   │   ├── intervals.test.ts
│   │   │   ├── planner.test.ts
│   │   │   ├── series.test.ts
│   │   │   └── spikes.test.ts
│   │   ├── net/
│   │   │   ├── csv.test.ts
│   │   │   ├── fetch.test.ts
│   │   │   ├── pacers.test.ts
│   │   │   ├── unit-cache.test.ts
│   │   │   ├── xlsx-month.test.ts
│   │   │   └── zip.test.ts
│   │   ├── operators/
│   │   │   ├── caiso.test.ts
│   │   │   ├── ercot.test.ts
│   │   │   ├── isone-answers.test.ts
│   │   │   ├── isone-limits.test.ts
│   │   │   ├── isone-web.test.ts
│   │   │   ├── isone.test.ts
│   │   │   ├── miso-answers.test.ts
│   │   │   ├── miso-grid.test.ts
│   │   │   ├── miso-limits.test.ts
│   │   │   ├── miso-prices.test.ts
│   │   │   ├── nyiso-answers.test.ts
│   │   │   ├── nyiso-grid.test.ts
│   │   │   ├── nyiso-limits.test.ts
│   │   │   ├── nyiso.test.ts
│   │   │   ├── pjm.test.ts
│   │   │   ├── registry.test.ts
│   │   │   ├── spoiled-files.test.ts
│   │   │   ├── spp-archive.test.ts
│   │   │   ├── spp-limits.test.ts
│   │   │   ├── spp-missing-day.test.ts
│   │   │   ├── spp-mix.test.ts
│   │   │   ├── spp-prices.test.ts
│   │   │   ├── spp-ranges.test.ts
│   │   │   ├── spp-upstream.test.ts
│   │   │   └── spp.test.ts
│   │   └── places/
│   │       ├── bundled-places.test.ts
│   │       ├── long-text.test.ts
│   │       ├── named-areas.test.ts
│   │       ├── node-index.test.ts
│   │       ├── reading.test.ts
│   │       ├── resolver.test.ts
│   │       ├── towns.test.ts
│   │       ├── typed-names.test.ts
│   │       └── utilities.test.ts
│   ├── smoke/
│   │   ├── http.test.ts
│   │   └── stdio.test.ts
│   └── index.test.ts
├── .dockerignore
├── .env.example
├── .gitattributes
├── .gitignore
├── .mcpbignore
├── AGENTS.md
├── biome.json
├── bun.lock
├── bunfig.toml
├── CHANGELOG.md
├── CLAUDE.md
├── devcheck.config.json
├── Dockerfile
├── LICENSE
├── manifest.json
├── mcp.json
├── package.json
├── plugin.json
├── README.md
├── server.json
├── tsconfig.build.json
├── tsconfig.json
├── tsconfig.scripts.json
└── vitest.config.ts
```

_Note: This tree excludes files and directories matched by .gitignore and default patterns._
