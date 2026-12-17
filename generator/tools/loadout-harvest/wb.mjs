#!/usr/bin/env node
// Workbench housekeeping for the loadout harvest / verify runs (harvest.mjs), so
// a run can go unattended (the scheduled addon-update task) without touching a
// Workbench someone else is using.
//
//   node wb.mjs status     Workbench processes: ours (command line names TS_LoadoutHarvest) or foreign.
//                          Exit 2 when a FOREIGN Workbench runs: another session or the user has it,
//                          so do not launch one (two Workbenches fight over the same profile and logs).
//   node wb.mjs mark       remember "now"; `wait` then ignores every log older than this
//   node wb.mjs wait [--timeout S]
//                          wait (default 1200 s) until the newest Workbench console.log written since
//                          `mark` holds "TSLS|END" (the runner's last line); exit 1 on timeout
//   node wb.mjs kill       stop OUR Workbench (command line names TS_LoadoutHarvest) and nothing else
//   node wb.mjs clean      kill + remove every temporary junction on record + delete the throwaway addon
//
// One unattended run (from the repo root):
//   wb.mjs status → harvest.mjs build|verify-build <set> [--with …] → audit.mjs junction <id> (mod sets)
//   → wb.mjs mark → wb_launch <TS_LoadoutHarvest>/addon.gproj → wb_open_resource Worlds/TS_LoadoutHarvest.ent
//   → wb_state → wb_play → wb.mjs wait → harvest.mjs collect|verify-collect <set> → wb.mjs clean
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");
const WB = "C:/Users/djdav/Documents/My Games/ArmaReforgerWorkbench";
const LOGS = join(WB, "logs");
const ADDON = join(WB, "addons", "TS_LoadoutHarvest");
const MARK = join(tmpdir(), "ts-loadout-harvest-mark.txt");
const OURS = "TS_LoadoutHarvest";

function processes() {
  const ps = `Get-CimInstance Win32_Process -Filter "Name like 'ArmaReforgerWorkbench%'" | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress`;
  const out = execSync(`powershell -NoProfile -Command "${ps.replace(/"/g, '\\"')}"`, { encoding: "utf8" }).trim();
  if (!out) return [];
  const list = [].concat(JSON.parse(out));
  return list.map((p) => ({ pid: p.ProcessId, ours: String(p.CommandLine ?? "").includes(OURS), cmd: String(p.CommandLine ?? "") }));
}

function kill() {
  const mine = processes().filter((p) => p.ours);
  for (const p of mine) {
    execSync(`powershell -NoProfile -Command "Stop-Process -Id ${p.pid} -Force"`);
    console.log(`stopped our Workbench ${p.pid}`);
  }
  if (!mine.length) console.log("no Workbench of ours running");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [cmd, ...args] = process.argv.slice(2);
switch (cmd) {
  case "status": {
    const ps = processes();
    for (const p of ps) console.log(`${p.ours ? "ours   " : "FOREIGN"} ${p.pid}  ${p.cmd.slice(0, 160)}`);
    if (!ps.length) console.log("no Workbench running");
    process.exit(ps.some((p) => !p.ours) ? 2 : 0);
  }
  case "mark":
    writeFileSync(MARK, String(Date.now()));
    console.log(`marked ${new Date().toISOString()}`);
    break;
  case "wait": {
    const i = args.indexOf("--timeout");
    const timeout = (i >= 0 ? Number(args[i + 1]) : 1200) * 1000;
    const since = existsSync(MARK) ? Number(readFileSync(MARK, "utf8")) : 0;
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const dirs = existsSync(LOGS)
        ? readdirSync(LOGS)
            .map((d) => join(LOGS, d))
            .filter((d) => statSync(d).isDirectory() && statSync(d).mtimeMs >= since)
            .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
        : [];
      const log = dirs.map((d) => join(d, "console.log")).find((f) => existsSync(f));
      if (log) {
        const text = readFileSync(log, "utf8");
        if (/TSLS\|END/.test(text)) {
          console.log(`END in ${log} (${(text.match(/TSLS\|/g) ?? []).length} TSLS lines, ${Math.round((Date.now() - t0) / 1000)} s)`);
          process.exit(0);
        }
      }
      await sleep(4000);
    }
    console.log("TIMEOUT: no TSLS|END (Workbench may have crashed or never entered Play; read the newest console.log)");
    process.exit(1);
  }
  case "kill":
    kill();
    break;
  case "clean":
    kill();
    await sleep(3000);
    console.log(execSync(`node "${join(REPO, ".claude/skills/addon-audit/scripts/audit.mjs")}" junction all --remove`, { encoding: "utf8" }).trim());
    if (existsSync(ADDON)) {
      rmSync(ADDON, { recursive: true, force: true });
      console.log(`deleted ${ADDON}`);
    }
    break;
  default:
    console.log("usage: wb.mjs status | mark | wait [--timeout S] | kill | clean");
    process.exit(cmd ? 1 : 0);
}
