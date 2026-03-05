# datafast CLI

TypeScript CLI wrapper for the DataFast API (`https://datafa.st/api/v1`).

Package name: `@wedreamlabs/datafast-cli`

## Install

### Local development

```bash
npm install
npm run build
npm link
```

Then run:

```bash
datafast --help
```

### Via npx

```bash
npx @wedreamlabs/datafast-cli overview
```

## Auth

`datafast` loads your bearer token in this order:

1. `DATAFAST_API_KEY` environment variable (override)
2. macOS Keychain entry:
   - service: `datafast-api`
   - account: `datafast`

Set Keychain value:

```bash
security add-generic-password -a datafast -s datafast-api -w '<YOUR_TOKEN>' -U
```

## Global options

- `--json`: print raw JSON output for all commands

## Commands

### `datafast overview [options]`

Site overview stats.

Options:
- `--period <today|yesterday|7d|30d|90d|all>` (default: `30d`)
- `--timezone <tz>` (default: `Europe/Rome`)
- `--fields <list>` comma-separated fields

Examples:

```bash
datafast overview
datafast overview --period 7d --fields visitors,sessions,revenue,conversion_rate
datafast overview --period all --json
```

### `datafast timeseries [options]`

Time series data with table + sparkline charts.

Options:
- `--period <today|yesterday|7d|30d|90d>` (default: `30d`)
- `--interval <hour|day|week|month>` (auto-detected if omitted)
- `--fields <list>` (default: `visitors,sessions`)
- `--timezone <tz>` (default: `Europe/Rome`)
- Filters:
  - `--country`
  - `--device`
  - `--referrer`
  - `--page`
  - `--utm-source`
  - `--utm-medium`
  - `--utm-campaign`

Examples:

```bash
datafast timeseries
datafast timeseries --period today --fields visitors,sessions,revenue --interval hour
datafast timeseries --period 7d --country IT --device mobile
datafast timeseries --json
```

### `datafast live`

Real-time visitor count.

Example:

```bash
datafast live
```

### `datafast visitors <id>`

Details for a specific visitor.

Example:

```bash
datafast visitors dfa_visitor_123
```

### `datafast top [options]`

Top pages, referrers, countries, or devices (from dedicated analytics breakdown endpoints).

Options:
- `--type <pages|referrers|countries|devices>` (default: `pages`)
- `--period <7d|30d|90d>` (default: `30d`)
- `--limit <n>` (default: `10`)
- `--timezone <tz>` (default: `Europe/Rome`)
- `--debug` include endpoint/query/raw response in output

Examples:

```bash
datafast top
datafast top --type referrers --period 7d --limit 5
datafast top --type countries --period 90d --json
datafast top --type pages --period 30d --json --debug
```

## Development

```bash
npm run dev -- --help
npm run typecheck
npm run build
```
