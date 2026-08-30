#!/usr/bin/env node
/**
 * Dev helper: POST to the internal recurring scheduler route.
 * Requires SCHEDULER_SECRET in env and a running app (pnpm dev).
 */
const secret = process.env.SCHEDULER_SECRET;
if (!secret) {
  console.error("SCHEDULER_SECRET is required");
  process.exit(1);
}

const baseUrl = process.env.APP_BASE_URL ?? "http://localhost:3000";
const url = `${baseUrl.replace(/\/$/, "")}/api/internal/recurring/run-all`;

const res = await fetch(url, {
  method: "POST",
  headers: { Authorization: `Bearer ${secret}` },
});

const body = await res.text();
console.log(res.status, body);
if (!res.ok) {
  process.exit(1);
}
