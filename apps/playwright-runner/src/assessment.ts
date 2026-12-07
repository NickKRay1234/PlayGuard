import { overallStatus } from "@playable-lab/checks";
import type { CheckResult } from "@playable-lab/checks";
import type { RunReport } from "./report.ts";

// Release readiness requires evidence on EVERY selected screen. Stress runs do
// not substitute for the recorded playthrough, and absence is never a pass.
export const REQUIRED_CHECKS = ["load", "js-errors", "render", "network", "responds", "cta", "sound-start", "browser-apis"] as const;
export interface Coverage {
  complete: boolean;
  basic: boolean;
  checked: number;
  required: number;
  missing: Array<{ screen: string; checks: string[] }>;
}
export const coverageOf = (report: RunReport): Coverage => {
  const runs = report.runs || [];
  const missing: Coverage["missing"] = runs.flatMap((run) => {
    const checks = REQUIRED_CHECKS.filter((id) => !run.checks.some((c) => c.id === id && ["pass", "warn", "fail"].includes(c.status)));
    return checks.length ? [{ screen: run.id, checks: [...checks] }] : [];
  });
  if (!runs.length) missing.push({ screen: "—", checks: [...REQUIRED_CHECKS] });
  if (!report.network?.rules?.lastVerifiedAt || report.network.rules.support !== "documented") {
    missing.push({ screen: "network", checks: ["verified-network-rules"] });
  }
  if (!(report.fileChecks || []).some((c) => c.id === "size" && c.status === "pass")) {
    missing.push({ screen: "file", checks: ["size"] });
  }
  const required = Math.max(1, runs.length) * REQUIRED_CHECKS.length + 2;
  const checked = required - missing.reduce((n, item) => n + item.checks.length, 0);
  return {
    complete: missing.length === 0,
    basic: runs.length > 0 && runs.every((run) =>
      run.checks.some((c) => c.id === "load" && c.status === "pass") &&
      !run.checks.some((c) => ["responds", "cta"].includes(c.id) && ["pass", "warn", "fail"].includes(c.status))),
    checked, required, missing,
  };
};
export const assessmentStatus = (report: RunReport): RunReport["status"] => {
  const checks: CheckResult[] = [...(report.fileChecks || []),
    ...[...(report.runs || []), ...(report.stress || []), ...(report.languages || []), ...(report.oldPhones || [])].flatMap((run) => run.checks)];
  const observed = overallStatus(checks);
  if (observed === "fail" || report.status === "fail") return "fail";
  if (observed === "warn" || report.status === "warn") return "warn";
  return coverageOf(report).complete ? "pass" : "warn";
};
