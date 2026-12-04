# AlertOnDown CLI (`@alertondown/cli`)

Zero-dependency terminal CLI for [AlertOnDown.com](https://alertondown.com):

- **Zero-Signup Terminal Diagnostics**: Run live 5-stage HTTP timing waterfalls (`DNS / TCP / TLS / TTFB / Transfer`), SSL/TLS expiry checks, DNS/SPF/DMARC lookups, and 10-RBL spam blacklist scans with **no account or API key required**.
- **Dead-Man's-Switch Cron Wrapper**: Wrap any cron job, backup, or ETL script with `alertondown cron <token> -- <command>` — automatically reports `/start`, execution duration, and non-zero `/fail` exit codes (Healthchecks.io / Cronitor compatible).
- **Workspace Operations & Monitoring-as-Code**: List monitors, review incidents, trigger instant probes, pause/resume during releases, post CI/CD deploy markers, and sync declarative `alertondown.yaml` files.

## Run Immediately (Zero Install)

```bash
# 5-stage HTTP timing waterfall (no signup required)
npx @alertondown/cli check https://alertondown.com

# Inspect SSL/TLS certificate & days remaining
npx @alertondown/cli ssl alertondown.com

# Live DNS + SPF + DMARC verification
npx @alertondown/cli dns alertondown.com

# Scan 10 live DNSBL spam blocklists
npx @alertondown/cli rbl alertondown.com
```

### Install Globally (npm or Homebrew)

```bash
npm install -g @alertondown/cli
# or via Homebrew:
brew install dubeychandan996/tap/alertondown
```

## Dead-Man's-Switch Cron Wrapper

Monitor any scheduled job in crontab, systemd, or GitHub Actions without writing curl scripts:

```bash
# Pass your AlertOnDown heartbeat token or full https://alertondown.com/hb/... URL
0 2 * * * alertondown cron hb_your_token -- pg_dump mydb > /backups/mydb.sql
```

`alertondown cron` pings `/start`, executes your command with inherited stdout/stderr, measures runtime, reports success or `/fail` with the exact exit code, and exits with your command's original status code.

## Workspace Commands & Monitoring-as-Code (`alertondown.yaml`)

Generate an API key for free at [alertondown.com/integrations](https://alertondown.com/integrations):

```bash
export ALERTONDOWN_API_KEY="aod_mcp_your_key_here"

# List monitors or incidents
alertondown monitors
alertondown incidents --status open

# Record a deploy marker & probe a monitor
alertondown deploy --title "Release v2.8.0" --version v2.8.0
alertondown probe 12

# Declarative Monitoring-as-Code sync
alertondown sync alertondown.yaml --dry-run
alertondown sync alertondown.yaml
```

Add `--json` to any command for clean JSON output piped to `jq`.

## Links

- Website & Free Plan (25 Monitors): [alertondown.com](https://alertondown.com)
- npm Package: [@alertondown/cli](https://www.npmjs.com/package/@alertondown/cli)
- TypeScript SDK: [dubeychandan996/alertondown-sdk](https://github.com/dubeychandan996/alertondown-sdk)
- REST API v1, OpenAPI 3.1 & OAuth 2.1 MCP Docs: [alertondown.com/docs/api](https://alertondown.com/docs/api)
- GitHub Action: [dubeychandan996/alertondown-action](https://github.com/dubeychandan996/alertondown-action)
- Multi-Agent MCP & Skills: [dubeychandan996/alertondown-mcp](https://github.com/dubeychandan996/alertondown-mcp)
- Terraform Provider: [dubeychandan996/terraform-provider-alertondown](https://github.com/dubeychandan996/terraform-provider-alertondown)
