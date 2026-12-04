# AlertOnDown CLI (`@alertondown/cli`)

Zero-dependency terminal CLI for [AlertOnDown.com](https://alertondown.com):

- **Zero-Signup Terminal Diagnostics**: Run live 5-stage HTTP timing waterfalls (`DNS / TCP / TLS / TTFB / Transfer`), SSL/TLS expiry checks, DNS/SPF/DMARC lookups, and 10-RBL spam blacklist scans with **no account or API key required**.
- **Workspace Operations & Monitoring-as-Code**: List monitors, review incidents, trigger instant probes, pause/resume during releases, post CI/CD deploy markers, and sync declarative `alertondown.yaml` files straight from your terminal.

## Run Immediately (Zero Install)

```bash
# 5-stage HTTP timing waterfall (no signup required)
npx github:dubeychandan996/alertondown-cli check https://alertondown.com

# Inspect SSL/TLS certificate & days remaining
npx github:dubeychandan996/alertondown-cli ssl alertondown.com

# Live DNS + SPF + DMARC verification
npx github:dubeychandan996/alertondown-cli dns alertondown.com

# Scan 10 live DNSBL spam blocklists
npx github:dubeychandan996/alertondown-cli rbl alertondown.com
```

## Workspace Commands & Monitoring-as-Code (`alertondown.yaml`)

Generate an API key for free at [alertondown.com/integrations](https://alertondown.com/integrations):

```bash
export ALERTONDOWN_API_KEY="aod_mcp_your_key_here"

# List monitors or incidents
npx github:dubeychandan996/alertondown-cli monitors
npx github:dubeychandan996/alertondown-cli incidents --status open

# Record a deploy marker & probe a monitor
npx github:dubeychandan996/alertondown-cli deploy --title "Release v2.8.0" --version v2.8.0
npx github:dubeychandan996/alertondown-cli probe 12

# Declarative Monitoring-as-Code sync
npx github:dubeychandan996/alertondown-cli sync alertondown.yaml --dry-run
npx github:dubeychandan996/alertondown-cli sync alertondown.yaml
```

Add `--json` to any command for clean JSON output piped to `jq`.

## Links

- Website & Free Plan (25 Monitors): [alertondown.com](https://alertondown.com)
- REST API v1, OpenAPI 3.1 & OAuth 2.1 MCP Docs: [alertondown.com/docs/api](https://alertondown.com/docs/api)
- GitHub Action: [dubeychandan996/alertondown-action](https://github.com/dubeychandan996/alertondown-action)
- Multi-Agent MCP & Skills: [dubeychandan996/alertondown-mcp](https://github.com/dubeychandan996/alertondown-mcp)
- Terraform Provider: [dubeychandan996/terraform-provider-alertondown](https://github.com/dubeychandan996/terraform-provider-alertondown)
