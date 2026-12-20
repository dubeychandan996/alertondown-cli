import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const VERSION = "1.3.0";
const DEFAULT_BASE_URL = "https://alertondown.com";

const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  amber: "\x1b[38;5;214m",
};

export function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  let passthrough = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") {
      passthrough = argv.slice(i + 1);
      break;
    }
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith("--")) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else if (arg === "-h") {
      flags.help = true;
    } else if (arg === "-v") {
      flags.version = true;
    } else {
      positionals.push(arg);
    }
  }
  return { command: positionals[0] || "help", args: positionals.slice(1), flags, passthrough };
}

export function renderWaterfallBars(stages) {
  const maxMs = Math.max(1, ...stages.map((s) => Number(s.ms) || 0));
  return stages
    .map((s) => {
      const ms = Math.max(0, Number(s.ms) || 0);
      const width = Math.max(1, Math.round((ms / maxMs) * 24));
      const bar = "█".repeat(width);
      return `  ${s.label.padEnd(10)} ${C.amber}${bar.padEnd(24)}${C.reset} ${C.bold}${ms}ms${C.reset}`;
    })
    .join("\n");
}

function unquote(val) {
  const s = val.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

function coerceScalar(raw) {
  const s = unquote(raw);
  if (s === "true") return true;
  if (s === "false") return false;
  if (/^\d+$/.test(s)) return Number(s);
  return s;
}

export function parseAlertOnDownYaml(content, filename = "alertondown.yaml") {
  const trimmed = content.trim();
  if (!trimmed) return [];
  if (filename.endsWith(".json") || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed);
    return (Array.isArray(parsed) ? parsed : parsed.monitors || []).map(normalizeMonitorSpec);
  }
  const lines = content.split(/\r?\n/);
  const items = [];
  let inMonitors = false;
  let current = null;
  for (const rawLine of lines) {
    const clean = rawLine.replace(/\s+#.*$/, "");
    if (!clean.trim() || clean.trim().startsWith("#")) continue;
    if (/^monitors\s*:\s*$/.test(clean.trim())) {
      inMonitors = true;
      continue;
    }
    if (!inMonitors) continue;
    if (!/^\s/.test(clean) && !clean.startsWith("-")) break;
    const itemMatch = clean.match(/^\s*-\s+(.*)$/);
    if (itemMatch) {
      if (current) items.push(current);
      current = {};
      const kv = itemMatch[1].trim().match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
      if (kv) current[kv[1]] = coerceScalar(kv[2]);
      continue;
    }
    const kv = clean.match(/^\s+([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (kv && current) current[kv[1]] = coerceScalar(kv[2]);
  }
  if (current) items.push(current);
  return items.map(normalizeMonitorSpec);
}

function normalizeMonitorSpec(entry) {
  const friendlyName = String(entry.friendlyName ?? entry.name ?? "").trim();
  const targetUrl = String(entry.targetUrl ?? entry.url ?? "").trim();
  const monitorType = String(entry.monitorType ?? entry.type ?? "http").trim();
  const intervalSec = entry.intervalSec !== undefined ? Number(entry.intervalSec) : 60;
  if (!friendlyName || !targetUrl) {
    throw new Error(`Every monitor entry must include 'name' and 'url' (got ${JSON.stringify(entry)})`);
  }
  return { friendlyName, targetUrl, monitorType, intervalSec };
}

export function printHelp(out = console.log) {
  out(`${C.bold}${C.amber}alertondown${C.reset} v${VERSION} — Global Uptime, 5-Stage HTTP Waterfalls & Monitoring-as-Code CLI

${C.bold}FREE DIAGNOSTIC COMMANDS (No signup or API key required)${C.reset}
  alertondown audit <url>          5-in-1 0–100 site health scorecard (--fail-under 80 for CI gate)
  alertondown check <url>          Live 5-stage HTTP waterfall (DNS / TCP / TLS / TTFB / Transfer)
  alertondown ssl <domain>         Inspect TLS version, issuer, SANs & certificate expiry countdown
  alertondown dns <domain>         Resolve A, AAAA, MX, NS, TXT plus SPF & DMARC validation
  alertondown propagate <domain>   6-resolver global DNS propagation sweep (--type A|AAAA|MX|TXT|NS|CNAME)
  alertondown email <domain>       0–100 email deliverability grader: MX, SPF, DKIM (--selector), DMARC & 10-RBL
  alertondown seo <url>            robots.txt bot simulator (Googlebot/GPTBot/ClaudeBot) & sitemap.xml audit (--path)
  alertondown rbl <host-or-ip>     Check 10 live DNSBL spam blocklists (Spamhaus, Barracuda, etc.)
  alertondown port <host> [ports]  Probe TCP ports (e.g. 80 443 22 5432) & measure handshake latency
  alertondown rdap <domain>        Live RDAP/WHOIS domain expiry countdown, registrar & nameservers
  alertondown headers <url>        Grade HTTP security headers (A+ to F) & detect SEO noindex traps
  alertondown redirects <url>      Trace 301/302/307/308 redirect chain, HTTPS upgrade & loops

${C.bold}CRON / DEAD-MAN'S-SWITCH WRAPPER (Healthchecks.io / Cronitor compatible)${C.reset}
  alertondown cron <token|url> -- <cmd...>   Ping /start, run command, report exit code & duration

${C.bold}WORKSPACE COMMANDS (Set ALERTONDOWN_API_KEY or pass --api-key)${C.reset}
  alertondown monitors             List workspace monitors with live status, latency & SLA
  alertondown incidents            List recent downtime incidents & root cause codes
  alertondown probe <monitorId>    Run an instant probe on an existing monitor
  alertondown pause <monitorId>    Pause a monitor during maintenance/deploys
  alertondown resume <monitorId>   Resume a paused monitor
  alertondown deploy --title "..." Record a CI/CD deploy marker (--version, --author, --monitor-id)
  alertondown sync [file]          Sync alertondown.yaml Monitoring-as-Code (--dry-run supported)

${C.bold}GLOBAL FLAGS${C.reset}
  --json                           Print raw JSON output for scripting & jq
  --base-url <url>                 Override API base URL (default: https://alertondown.com)
  --api-key <key>                  Override ALERTONDOWN_API_KEY environment variable

${C.dim}Docs: https://alertondown.com/docs/api · Generate keys: https://alertondown.com/integrations${C.reset}`);
}

async function apiFetch(fetchImpl, baseUrl, endpoint, { method = "GET", apiKey, body } = {}) {
  const headers = {
    "Content-Type": "application/json",
    "User-Agent": `alertondown-cli/${VERSION}`,
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const res = await fetchImpl(`${baseUrl.replace(/\/$/, "")}${endpoint}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(json?.error || `HTTP ${res.status} on ${method} ${endpoint}`);
  }
  return json;
}

export async function runCli(argv, { fetchImpl = fetch, env = process.env, cwd = process.cwd(), out = console.log } = {}) {
  const { command, args, flags, passthrough } = parseArgs(argv);

  if (flags.version || command === "version") {
    out(`alertondown v${VERSION}`);
    return 0;
  }
  if (flags.help || command === "help") {
    printHelp(out);
    return 0;
  }

  const baseUrl = String(flags["base-url"] || env.ALERTONDOWN_BASE_URL || DEFAULT_BASE_URL);
  const apiKey = String(flags["api-key"] || env.ALERTONDOWN_API_KEY || "").trim();
  const asJson = Boolean(flags.json);

  // 0. Dead-Man's-Switch Cron Wrapper (no API key required — uses monitor heartbeat token/URL)
  if (command === "cron" || command === "run") {
    const tokenOrUrl = args[0];
    const cmdParts = passthrough.length > 0 ? passthrough : args.slice(1);
    if (!tokenOrUrl || cmdParts.length === 0) {
      throw new Error("Usage: alertondown cron <heartbeat-token-or-url> -- <command...>");
    }
    const hbUrl = /^https?:\/\//i.test(tokenOrUrl)
      ? tokenOrUrl.replace(/\/+$/, "")
      : `${baseUrl.replace(/\/+$/, "")}/hb/${encodeURIComponent(tokenOrUrl)}`;

    const pingBestEffort = async (suffix, payload) => {
      try {
        await fetchImpl(`${hbUrl}${suffix}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "User-Agent": `alertondown-cli/${VERSION}` },
          body: JSON.stringify(payload),
        });
      } catch {
        // Never break the wrapped cron job if telemetry ping fails
      }
    };

    const startedAt = Date.now();
    await pingBestEffort("/start", { status: "start" });

    const [bin, ...cmdArgs] = cmdParts;
    const exitCode = await new Promise((resolve) => {
      const child = spawn(bin, cmdArgs, { stdio: "inherit", shell: Boolean(flags.shell), cwd });
      child.on("error", (err) => {
        out(`${C.red}✖${C.reset} Failed to spawn '${bin}': ${err.message}`);
        resolve(127);
      });
      child.on("close", (code, signal) => {
        if (typeof code === "number") resolve(code);
        else resolve(signal ? 128 : 1);
      });
    });

    const durationMs = Math.max(1, Date.now() - startedAt);
    if (exitCode === 0) {
      await pingBestEffort("", { status: "ok", exitCode: 0, durationMs });
      if (!flags.quiet) {
        out(`${C.green}✔${C.reset} Cron succeeded in ${durationMs}ms (heartbeat recorded)`);
      }
    } else {
      await pingBestEffort("/fail", {
        status: "fail",
        exitCode,
        durationMs,
        message: `Command '${bin}' exited with status ${exitCode} after ${durationMs}ms`,
      });
      if (!flags.quiet) {
        out(`${C.red}✖${C.reset} Cron failed with exit code ${exitCode} in ${durationMs}ms (incident triggered)`);
      }
    }
    return exitCode;
  }

  // 1a. 5-in-1 Site Health Audit (parallel live probes + optional --fail-under CI gate)
  if (command === "audit") {
    const rawTarget = args[0];
    if (!rawTarget) {
      throw new Error("Missing URL. Example: alertondown audit https://alertondown.com --fail-under 80");
    }
    const urlTarget = rawTarget.includes("://") ? rawTarget : `https://${rawTarget}`;
    const host = new URL(urlTarget).hostname;
    const callTool = async (mode, target) => {
      try {
        const r = await apiFetch(fetchImpl, baseUrl, "/api/v1/tools/check", {
          method: "POST",
          body: { mode, target },
        });
        return r.data || null;
      } catch {
        return null;
      }
    };
    const [httpData, sslData, hdrData, dnsData, rdapData] = await Promise.all([
      callTool("http", urlTarget),
      callTool("ssl", host),
      callTool("headers", urlTarget),
      callTool("dns", host),
      callTool("rdap", host),
    ]);

    const httpPts = httpData?.isUp ? (httpData.waterfall?.totalMs < 1500 ? 25 : 20) : 0;
    const sslPts = sslData?.authorized && (sslData.daysRemaining ?? 0) > 14 ? 20 : sslData?.authorized ? 14 : 0;
    const hdrPts = hdrData?.score !== undefined ? Math.round((Number(hdrData.score) / 100) * 25) : 0;
    const dnsPts =
      (dnsData?.records?.A?.length ? 5 : 0) +
      (dnsData?.emailSecurity?.hasSpf ? 5 : 0) +
      (dnsData?.emailSecurity?.hasDmarc ? 5 : 0);
    const rdapPts = rdapData?.daysUntilExpiry != null ? (rdapData.daysUntilExpiry > 30 ? 15 : 8) : 10;
    const score = Math.min(100, httpPts + sslPts + hdrPts + dnsPts + rdapPts);
    const grade = score >= 92 ? "A+" : score >= 82 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : "F";
    const summary = {
      target: urlTarget,
      host,
      score,
      grade,
      breakdown: { http: `${httpPts}/25`, ssl: `${sslPts}/20`, headers: `${hdrPts}/25`, dns: `${dnsPts}/15`, rdap: `${rdapPts}/15` },
      http: httpData,
      ssl: sslData,
      headers: hdrData,
      dns: dnsData,
      rdap: rdapData,
    };
    const failUnder = flags["fail-under"] !== undefined ? Number(flags["fail-under"]) : null;
    if (asJson) {
      out(JSON.stringify(summary, null, 2));
    } else {
      const color = score >= 82 ? C.green : score >= 65 ? C.yellow : C.red;
      out(`\n${C.bold}5-in-1 Site Health Audit · ${host}${C.reset}  ${color}[Grade ${grade} · ${score}/100]${C.reset}\n`);
      out(`  HTTP Waterfall : ${httpData?.isUp ? `${C.green}UP HTTP ${httpData.statusCode} (${httpData.waterfall?.totalMs ?? 0}ms)${C.reset}` : `${C.red}DOWN${C.reset}`}  ${C.dim}[${httpPts}/25]${C.reset}`);
      out(`  SSL / TLS      : ${sslData?.authorized ? `${C.green}${sslData.protocol} · ${sslData.daysRemaining}d left (Grade ${sslData.grade})${C.reset}` : `${C.red}Invalid/Missing${C.reset}`}  ${C.dim}[${sslPts}/20]${C.reset}`);
      out(`  Sec & SEO Hdrs : ${hdrData ? `Grade ${hdrData.grade} (${hdrData.score}/100)${hdrData.seoGuard?.noindexDetected ? ` · ${C.red}NOINDEX!${C.reset}` : " · Indexable"}` : "Unavailable"}  ${C.dim}[${hdrPts}/25]${C.reset}`);
      out(`  DNS / Email    : A=${dnsData?.records?.A?.length ?? 0} · SPF=${dnsData?.emailSecurity?.hasSpf ? "OK" : "Missing"} · DMARC=${dnsData?.emailSecurity?.hasDmarc ? "OK" : "Missing"}  ${C.dim}[${dnsPts}/15]${C.reset}`);
      out(`  RDAP Renewal   : ${rdapData?.daysUntilExpiry != null ? `${rdapData.daysUntilExpiry}d left (${rdapData.registrar || "Registrar"})` : "Not disclosed"}  ${C.dim}[${rdapPts}/15]${C.reset}\n`);
      if (failUnder !== null && Number.isFinite(failUnder) && score < failUnder) {
        out(`${C.red}✖ Audit score ${score} is below --fail-under ${failUnder}${C.reset}\n`);
      }
    }
    if (failUnder !== null && Number.isFinite(failUnder) && score < failUnder) return 2;
    return httpData?.isUp ? 0 : 2;
  }

  // 1. Public Zero-Signup Diagnostic Commands
  if (["check", "ssl", "dns", "propagate", "email", "seo", "rbl", "port", "rdap", "whois", "headers", "redirects"].includes(command)) {
    const target = args[0];
    if (!target) {
      throw new Error(`Missing target. Example: alertondown ${command} https://alertondown.com`);
    }
    const modeMap = {
      check: "http",
      ssl: "ssl",
      dns: "dns",
      propagate: "dns-propagation",
      email: "email-deliverability",
      seo: "seo-crawl",
      rbl: "blacklist",
      port: "port",
      rdap: "rdap",
      whois: "rdap",
      headers: "headers",
      redirects: "redirects",
    };
    const reqBody = { mode: modeMap[command], target };
    if (command === "propagate" && flags.type) {
      reqBody.recordType = String(flags.type).toUpperCase();
    }
    if (command === "email" && flags.selector) {
      reqBody.selector = String(flags.selector);
    }
    if (command === "seo" && flags.path) {
      reqBody.testPath = String(flags.path);
    }
    if (command === "port" && args.length > 1) {
      const parsedPorts = args
        .slice(1)
        .join(",")
        .split(/[,\s]+/)
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 65535)
        .slice(0, 8);
      if (parsedPorts.length > 0) reqBody.ports = parsedPorts;
    }
    const res = await apiFetch(fetchImpl, baseUrl, "/api/v1/tools/check", {
      method: "POST",
      body: reqBody,
    });
    if (asJson) {
      out(JSON.stringify(res, null, 2));
      return 0;
    }
    const d = res.data || {};
    if (command === "check") {
      const wf = d.waterfall || d;
      const statusCode = d.statusCode ?? d.httpStatus ?? "—";
      const totalMs = wf.totalMs ?? d.totalMs ?? 0;
      const badge = d.isUp ? `${C.green}● UP${C.reset}` : `${C.red}● DOWN${C.reset}`;
      out(`\n${C.bold}${d.targetUrl || target}${C.reset}  ${badge}  HTTP ${statusCode}${d.statusMessage ? ` ${d.statusMessage}` : ""}  (${totalMs}ms total)${d.resolvedIp ? `  ${C.dim}[${d.resolvedIp}]${C.reset}` : ""}\n`);
      out(
        renderWaterfallBars([
          { label: "DNS", ms: wf.dnsMs ?? 0 },
          { label: "TCP", ms: wf.tcpMs ?? 0 },
          { label: "TLS", ms: wf.tlsMs ?? 0 },
          { label: "TTFB", ms: wf.ttfbMs ?? 0 },
          { label: "Transfer", ms: wf.transferMs ?? 0 },
        ])
      );
      if (d.ssl?.validUntil) {
        out(`\n  ${C.dim}SSL:${C.reset} ${d.ssl.tlsVersion || d.ssl.protocol || "TLS"} · ${d.ssl.issuer || "Issuer"} · expires ${String(d.ssl.validUntil).slice(0, 10)}`);
      }
      if (d.headers?.server) {
        out(`  ${C.dim}Server:${C.reset} ${d.headers.server}${d.headers.hsts ? " · HSTS enabled" : ""}`);
      }
      out("");
      return d.isUp ? 0 : 2;
    }
    if (command === "ssl") {
      out(`\n${C.bold}SSL/TLS Certificate · ${d.hostname || target}${C.reset}${d.grade ? `  ${C.green}[Grade ${d.grade}]${C.reset}` : ""}`);
      out(`  Protocol : ${d.protocol || d.tlsVersion || "—"} (${d.cipher || "—"})`);
      out(`  Issuer   : ${d.issuer || "—"}${d.issuerCn ? ` (${d.issuerCn})` : ""}`);
      out(`  Subject  : ${d.subjectCn || "—"}`);
      out(`  SANs     : ${(d.subjectAltNames || []).join(", ") || "—"}`);
      out(`  Expires  : ${d.validUntil ? String(d.validUntil).slice(0, 10) : "—"} (${d.daysRemaining ?? "?"} days left)\n`);
      return 0;
    }
    if (command === "dns") {
      const rec = d.records || {};
      const emailSec = d.emailSecurity || {};
      out(`\n${C.bold}DNS & Email Auth · ${d.hostname || target}${C.reset}  ${C.dim}(${d.lookupMs ?? 0}ms)${C.reset}`);
      out(`  A     : ${(rec.A || d.a || []).join(", ") || "—"}`);
      out(`  AAAA  : ${(rec.AAAA || d.aaaa || []).join(", ") || "—"}`);
      out(`  MX    : ${(rec.MX || d.mx || []).map((m) => `${m.exchange} (${m.priority})`).join(", ") || "—"}`);
      out(`  NS    : ${(rec.NS || []).join(", ") || "—"}`);
      out(`  SPF   : ${emailSec.hasSpf ?? d.spf ? `${C.green}Valid${C.reset}` : `${C.yellow}Missing${C.reset}`}`);
      out(`  DMARC : ${emailSec.hasDmarc ?? d.dmarc ? `${C.green}Valid${C.reset}` : `${C.yellow}Missing${C.reset}`}\n`);
      return 0;
    }
    if (command === "rbl") {
      const listed = (d.checks || []).filter((c) => c.listed);
      out(`\n${C.bold}DNSBL Blacklist Scan · ${d.hostname || d.target || target} (${d.resolvedIp || d.ip || "—"})${C.reset}`);
      out(`  Status: ${listed.length === 0 ? `${C.green}Clean across ${(d.checks || []).length} blocklists${C.reset}` : `${C.red}Listed on ${listed.length} blocklist(s)${C.reset}`}\n`);
      for (const c of d.checks || []) {
        out(`  ${c.listed ? `${C.red}✖ LISTED${C.reset}` : `${C.green}✔ CLEAN ${C.reset}`}  ${c.list} ${C.dim}(${c.type || "RBL"})${C.reset}`);
      }
      out("");
      return listed.length === 0 ? 0 : 2;
    }
    if (command === "port") {
      out(`\n${C.bold}TCP Port Scan · ${d.hostname || target} (${d.resolvedIp || "—"})${C.reset}  ${C.green}[${d.openCount ?? 0}/${d.totalChecked ?? 0} OPEN]${C.reset}\n`);
      for (const r of d.results || []) {
        const badge = r.open ? `${C.green}✔ OPEN  ${C.reset}` : `${C.red}✖ CLOSED${C.reset}`;
        const detail = r.open ? `${r.latencyMs}ms handshake` : r.error || "unreachable";
        out(`  ${badge}  ${String(r.port).padEnd(6)} ${String(r.service || "").padEnd(16)} ${C.dim}${detail}${C.reset}`);
      }
      out("");
      return (d.openCount ?? 0) > 0 ? 0 : 2;
    }
    if (command === "rdap" || command === "whois") {
      out(`\n${C.bold}RDAP Domain Info · ${d.domain || target}${C.reset}  ${C.dim}(${d.lookupMs ?? 0}ms)${C.reset}`);
      out(`  Registrar   : ${d.registrar || "Unknown / Redacted"}`);
      out(`  Created     : ${d.createdAt ? String(d.createdAt).slice(0, 10) : "—"}`);
      out(`  Expires     : ${d.expiresAt ? String(d.expiresAt).slice(0, 10) : "—"} (${d.daysUntilExpiry ?? "?"} days left)`);
      out(`  DNSSEC      : ${d.dnssecSigned ? `${C.green}Signed${C.reset}` : `${C.yellow}Unsigned${C.reset}`}`);
      out(`  Nameservers : ${(d.nameservers || []).join(", ") || "—"}\n`);
      return 0;
    }
    if (command === "headers") {
      const noindex = Boolean(d.seoGuard?.noindexDetected);
      out(`\n${C.bold}HTTP Security & SEO Headers · ${d.hostname || target}${C.reset}  ${C.green}[Grade ${d.grade || "?"} · ${d.score ?? 0}/100]${C.reset}`);
      out(`  SEO Guard   : ${noindex ? `${C.red}⚠ noindex detected!${C.reset}` : `${C.green}Indexable (no noindex trap)${C.reset}`}`);
      if (d.leaks?.xPoweredBy) out(`  Leak        : ${C.yellow}X-Powered-By: ${d.leaks.xPoweredBy}${C.reset}`);
      out("");
      for (const c of d.checks || []) {
        const icon = c.status === "pass" ? `${C.green}✔${C.reset}` : c.status === "warn" ? `${C.yellow}!${C.reset}` : `${C.red}✖${C.reset}`;
        out(`  ${icon} ${c.header.padEnd(28)} ${C.dim}${c.present ? "present" : "missing"}${C.reset}`);
      }
      out("");
      return 0;
    }
    if (command === "redirects") {
      out(`\n${C.bold}HTTP Redirect Trace · ${d.initialUrl || target}${C.reset}  ${C.dim}(${d.redirectCount ?? 0} redirect(s), ${d.totalMs ?? 0}ms)${C.reset}\n`);
      for (const h of d.hops || []) {
        out(`  #${h.hop}  ${C.bold}HTTP ${h.statusCode}${C.reset}  ${h.url}  ${C.dim}(${h.durationMs}ms)${C.reset}`);
      }
      if (d.loopDetected) out(`\n  ${C.red}✖ Redirect loop detected!${C.reset}`);
      out(`  Final: ${d.finalUrl || target} ${d.upgradedToHttps ? `${C.green}(HTTPS enforced)${C.reset}` : ""}\n`);
      return d.loopDetected ? 2 : 0;
    }
    if (command === "propagate") {
      out(`\n${C.bold}Global DNS Propagation · ${d.hostname || target} (${d.recordType || "A"})${C.reset}  ${d.fullyPropagated ? `${C.green}[100% Synced · ${d.totalMs ?? 0}ms]${C.reset}` : `${C.yellow}[${d.synchronizedCount}/${d.totalResolvers} Consensus · ${d.totalMs ?? 0}ms]${C.reset}`}\n`);
      for (const r of d.resolvers || []) {
        const icon = r.status === "error" ? `${C.red}✖${C.reset}` : r.matchesConsensus ? `${C.green}✔${C.reset}` : `${C.yellow}!${C.reset}`;
        const val = (r.records || []).slice(0, 3).join(", ") || r.error || "No records";
        out(`  ${icon} ${String(r.name).padEnd(18)} ${String(r.ip).padEnd(15)} ${String(r.latencyMs + "ms").padStart(6)}  ${val}`);
      }
      out("");
      return 0;
    }
    if (command === "email") {
      const tone = (d.score ?? 0) >= 85 ? C.green : (d.score ?? 0) >= 65 ? C.yellow : C.red;
      out(`\n${C.bold}Email Deliverability Audit · ${d.hostname || target}${C.reset}  ${tone}[Grade ${d.grade || "?"} · ${d.score ?? 0}/100]${C.reset}\n`);
      out(`  MX    : ${(d.mx || []).map((m) => `${m.exchange} (${m.priority})`).join(", ") || "Missing"}`);
      out(`  SPF   : ${d.spf?.present ? `${C.green}Present${C.reset} (${d.spf.estimatedLookups}/10 lookups, ${d.spf.allMechanism || "no all"})` : `${C.red}Missing${C.reset}`}`);
      out(`  DMARC : ${d.dmarc?.present ? `${C.green}Present${C.reset} (p=${d.dmarc.policy || "none"})` : `${C.red}Missing${C.reset}`}`);
      out(`  DKIM  : ${d.dkim?.foundCount ? `${C.green}${d.dkim.found.map((x) => x.selector).join(", ")}${C.reset}` : `${C.yellow}None detected on common selectors${C.reset}`}`);
      out(`  10-RBL: ${d.rbl?.clean ? `${C.green}Clean (${d.rbl.totalChecked} checked)${C.reset}` : `${C.red}Listed on ${(d.rbl?.listedOn || []).join(", ")}${C.reset}`}`);
      if ((d.issues || []).length > 0) {
        out(`\n  ${C.yellow}Action Items:${C.reset}`);
        for (const iss of d.issues) out(`    - ${iss}`);
      }
      out("");
      return (d.score ?? 0) >= 60 ? 0 : 2;
    }
    if (command === "seo") {
      const tone = (d.score ?? 0) >= 85 ? C.green : (d.score ?? 0) >= 65 ? C.yellow : C.red;
      out(`\n${C.bold}robots.txt & sitemap.xml Audit · ${d.hostname || target} (${d.testPath || "/"})${C.reset}  ${tone}[Grade ${d.grade || "?"} · ${d.score ?? 0}/100]${C.reset}\n`);
      out(`  robots.txt : ${d.robots?.found ? `${C.green}HTTP ${d.robots.status} (${d.robots.ruleCount} rules)${C.reset}` : `${C.red}Missing / HTTP ${d.robots?.status}${C.reset}`}`);
      out(`  sitemap.xml: ${d.sitemap?.validXml ? `${C.green}HTTP ${d.sitemap.status} · ${d.sitemap.urlCount} URLs (${d.sitemap.kind})${C.reset}` : `${C.red}Invalid / HTTP ${d.sitemap?.status}${C.reset}`}\n`);
      for (const b of d.botResults || []) {
        const badge = b.allowed ? `${C.green}✔ ALLOWED${C.reset}` : `${C.red}✖ BLOCKED${C.reset}`;
        out(`  ${badge}  ${String(b.agent).padEnd(15)} ${C.dim}${b.matchedRule}${C.reset}`);
      }
      out("");
      return (d.score ?? 0) >= 60 ? 0 : 2;
    }
  }

  // 2. Authenticated Workspace Commands
  if (!apiKey) {
    throw new Error(
      `Command '${command}' requires ALERTONDOWN_API_KEY (or --api-key). Generate a free key at https://alertondown.com/integrations`
    );
  }

  if (command === "monitors") {
    const res = await apiFetch(fetchImpl, baseUrl, "/api/v1/monitors", { apiKey });
    const statusFilter = typeof flags.status === "string" ? flags.status.toLowerCase() : "all";
    const list = (res.monitors || []).filter((m) => (statusFilter === "all" ? true : m.status === statusFilter));
    if (asJson) {
      out(JSON.stringify(list, null, 2));
      return 0;
    }
    out(`\n${C.bold}AlertOnDown Monitors (${list.length})${C.reset}\n`);
    for (const m of list) {
      const icon = m.status === "up" ? `${C.green}UP    ${C.reset}` : m.status === "down" ? `${C.red}DOWN  ${C.reset}` : `${C.yellow}${String(m.status).toUpperCase().padEnd(6)}${C.reset}`;
      out(`  #${String(m.id).padEnd(4)} ${icon} ${String(m.lastLatencyMs ?? 0).padStart(4)}ms  ${m.friendlyName} ${C.dim}(${m.targetUrl})${C.reset}`);
    }
    out("");
    return 0;
  }

  if (command === "incidents") {
    const res = await apiFetch(fetchImpl, baseUrl, "/api/v1/incidents", { apiKey });
    const statusFilter = typeof flags.status === "string" ? flags.status.toLowerCase() : "all";
    const list = (res.incidents || []).filter((i) => (statusFilter === "all" ? true : i.status === statusFilter));
    if (asJson) {
      out(JSON.stringify(list, null, 2));
      return 0;
    }
    out(`\n${C.bold}Recent Incidents (${list.length})${C.reset}\n`);
    for (const inc of list.slice(0, 20)) {
      out(`  #${String(inc.id).padEnd(4)} [${String(inc.status).toUpperCase()}] ${inc.monitorName || ""} — ${inc.rootCauseSummary || inc.rootCauseCode || "Outage"}`);
    }
    out("");
    return 0;
  }

  if (command === "deploy") {
    const title = String(flags.title || args[0] || "").trim();
    if (!title) throw new Error('Pass a deploy title, e.g. alertondown deploy --title "Release v2.4.0"');
    const payload = {
      title,
      ...(flags.version ? { version: String(flags.version) } : {}),
      ...(flags.author ? { author: String(flags.author) } : {}),
      ...(flags["monitor-id"] ? { monitorId: Number(flags["monitor-id"]) } : {}),
    };
    const res = await apiFetch(fetchImpl, baseUrl, "/api/v1/deploys", { method: "POST", apiKey, body: payload });
    if (asJson) {
      out(JSON.stringify(res, null, 2));
    } else {
      out(`${C.green}✔${C.reset} Recorded deploy annotation #${res.id}: ${title}`);
    }
    return 0;
  }

  if (["pause", "resume", "probe"].includes(command)) {
    const id = Number(args[0]);
    if (!Number.isInteger(id) || id <= 0) throw new Error(`Provide a valid numeric monitorId: alertondown ${command} <id>`);
    const action = command === "probe" ? "check_now" : command;
    const res = await apiFetch(fetchImpl, baseUrl, `/api/v1/monitors/${id}/actions`, {
      method: "POST",
      apiKey,
      body: { action },
    });
    if (asJson) {
      out(JSON.stringify(res, null, 2));
      return 0;
    }
    if (command === "probe" && res.result) {
      const r = res.result;
      out(`\nMonitor #${id} ${r.isUp ? `${C.green}● UP${C.reset}` : `${C.red}● DOWN${C.reset}`} HTTP ${r.httpStatus ?? "—"} (${r.totalMs}ms)\n`);
      out(
        renderWaterfallBars([
          { label: "DNS", ms: r.dnsMs },
          { label: "TCP", ms: r.tcpMs },
          { label: "TLS", ms: r.tlsMs },
          { label: "TTFB", ms: r.ttfbMs },
          { label: "Transfer", ms: r.transferMs },
        ])
      );
      out("");
      return r.isUp ? 0 : 2;
    }
    out(`${C.green}✔${C.reset} Monitor #${id} -> ${res.status || command}`);
    return 0;
  }

  if (command === "sync") {
    const filePath = args[0] || "alertondown.yaml";
    const resolved = path.resolve(cwd, filePath);
    if (!fs.existsSync(resolved)) throw new Error(`Manifest file not found: ${resolved}`);
    const desired = parseAlertOnDownYaml(fs.readFileSync(resolved, "utf8"), filePath);
    const existingData = await apiFetch(fetchImpl, baseUrl, "/api/v1/monitors", { apiKey });
    const existing = existingData.monitors || [];
    const dryRun = Boolean(flags["dry-run"]);

    const summary = { dryRun, created: [], updated: [], unchanged: [] };
    for (const item of desired) {
      const match = existing.find(
        (m) =>
          m.friendlyName?.toLowerCase() === item.friendlyName.toLowerCase() ||
          (m.targetUrl === item.targetUrl && m.monitorType === item.monitorType)
      );
      if (!match) {
        if (!dryRun) {
          await apiFetch(fetchImpl, baseUrl, "/api/v1/monitors", { method: "POST", apiKey, body: item });
        }
        summary.created.push(item.friendlyName);
      } else if (
        match.friendlyName !== item.friendlyName ||
        match.targetUrl !== item.targetUrl ||
        Number(match.intervalSec) !== Number(item.intervalSec)
      ) {
        if (!dryRun) {
          await apiFetch(fetchImpl, baseUrl, `/api/v1/monitors/${match.id}`, {
            method: "PATCH",
            apiKey,
            body: { friendlyName: item.friendlyName, targetUrl: item.targetUrl, intervalSec: item.intervalSec },
          });
        }
        summary.updated.push(item.friendlyName);
      } else {
        summary.unchanged.push(item.friendlyName);
      }
    }

    if (asJson) {
      out(JSON.stringify(summary, null, 2));
    } else {
      out(
        `${C.green}✔${C.reset} Sync (${dryRun ? "dry-run" : "applied"}): ${summary.created.length} created, ${summary.updated.length} updated, ${summary.unchanged.length} unchanged`
      );
    }
    return 0;
  }

  throw new Error(`Unknown command '${command}'. Run 'alertondown --help' for usage.`);
}
