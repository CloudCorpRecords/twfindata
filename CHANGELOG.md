# Changelog

## 0.1.0 (2026-12-08)

- First release: a forwarding client for the hosted com.fininfostation/tw-finance MCP server (v1.0.0). All captured tools are answered locally for tools/list, and every tools/call is forwarded upstream over a streamable-HTTP JSON-RPC session (initialize, notifications/initialized, tools/call, honouring the Mcp-Session-Id header when the upstream issues one).
- Tools: `search`, `fetch`, `taiwan_market_overview`, `etf_lookup`, `etf_price_history`, `fund_lookup`, `fund_nav_history`, `market_sentiment`, `business_climate`, `fx_rates`, `data_catalog`, `data_point`, `data_series`, `data_table`, `data_query` — the full captured surface, 15 of 15 tools.
- Upstream results pass through verbatim, including the isError flag; upstream failures surface as `twfindata error:` text results.
- One bin serves the CLI (one subcommand per tool, plus `--version`) and the stdio MCP server (`mcp` subcommand). The registry record declares no headers on the remote, so no auth header is ever sent.
