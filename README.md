# AlertOnDown CLI (`@alertondown/cli`)

Zero-dependency terminal CLI for [AlertOnDown.com](https://alertondown.com):

- **Zero-Signup Terminal Diagnostics**: Run a 5-in-1 0–100 site health audit (`--fail-under` CI gate), live 5-stage HTTP timing waterfalls, 6-resolver global DNS propagation, SPF/DKIM/DMARC/10-RBL email deliverability grading, `robots.txt` + `sitemap.xml` bot simulation, SSL expiry, TCP port checks, RDAP domain renewal, security headers, and redirect traces with **no account or API key required**.
- **Dead-Man's-Switch Cron Wrapper**: Wrap any cron job, backup, or ETL script with `alertondown cron <token> -- <command>` — automatically reports `/start`, execution duration, and non-zero `/fail` exit codes (Healthchecks.io / Cronitor compatible).
- **Workspace Operations & Monitoring-as-Code**: List monitors, review incidents, trigger instant probes, pause/resume during releases, post CI/CD deploy markers, and sync declarative `alertondown.yaml` files.

## Run Immediately (Zero Install)

```bash
# 5-in-1 0–100 site health audit (use --fail-under 80 as a CI/CD deploy gate)
npx @alertondown/cli audit https://alertondown.com --fail-under 80

# 5-stage HTTP timing waterfall (no signup required)
npx @alertondown/cli check https://alertondown.com

# 6-resolver global DNS propagation sweep (Cloudflare, Google, AdGuard, Control D, DNS.SB EU, Alibaba APAC)
npx @alertondown/cli propagate alertondown.com --type A

# 0–100 Email Deliverability Grader (MX, SPF, 12 DKIM selectors, DMARC & 10 RBLs)
npx @alertondown/cli email alertondown.com

# robots.txt rule simulator (Googlebot/GPTBot/ClaudeBot) & sitemap.xml validator
npx @alertondown/cli seo https://alertondown.com --path /status-pages

# Inspect SSL/TLS, TCP ports, RDAP domain renewal, security headers, redirects, or 10 RBLs
npx @alertondown/cli ssl alertondown.com
npx @alertondown/cli port alertondown.com 80 443
npx @alertondown/cli rdap alertondown.com
npx @alertondown/cli headers https://alertondown.com
npx @alertondown/cli redirects http://alertondown.com
npx @alertondown/cli rbl alertondown.com
```

### Install Globally (npm, Homebrew, or Docker)

```bash
npm install -g @alertondown/cli
# or via Homebrew:
brew install dubeychandan996/tap/alertondown
# or via Docker (multi-arch GHCR):
docker run --rm ghcr.io/dubeychandan996/alertondown-cli check https://alertondown.com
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
