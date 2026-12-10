import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  isPublicAppOriginRequest,
  requireSchedulerBearer,
  SchedulerAuthError,
} from "@/src/server/auth/scheduler-auth";

const ORIGINAL_ENV = { ...process.env };

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ORIGINAL_ENV);
}

describe("scheduler-auth", () => {
  beforeEach(() => {
    restoreEnv();
    process.env.SCHEDULER_SECRET = "test-scheduler-secret-value";
    process.env.APP_BASE_URL = "https://tracker.example.com";
    process.env.AUTH_URL = "https://tracker.example.com";
    Object.assign(process.env, { NODE_ENV: "test" });
  });

  afterEach(() => {
    restoreEnv();
  });

  it("detects public origin via Host", () => {
    const req = new Request("http://tracker.example.com/api/internal/recurring/run-all", {
      headers: { host: "tracker.example.com" },
    });
    expect(isPublicAppOriginRequest(req)).toBe(true);
  });

  it("detects public origin via X-Forwarded-Host", () => {
    const req = new Request("http://tracker:3000/api/internal/recurring/run-all", {
      headers: {
        host: "tracker:3000",
        "x-forwarded-host": "tracker.example.com",
      },
    });
    expect(isPublicAppOriginRequest(req)).toBe(true);
  });

  it("treats in-cluster Host as non-public", () => {
    const req = new Request("http://tracker:3000/api/internal/recurring/run-all", {
      headers: { host: "tracker:3000" },
    });
    expect(isPublicAppOriginRequest(req)).toBe(false);
  });

  it("accepts matching bearer on non-public host", () => {
    const req = new Request("http://tracker:3000/api/internal/recurring/run-all", {
      method: "POST",
      headers: {
        host: "tracker:3000",
        authorization: "Bearer test-scheduler-secret-value",
      },
    });
    expect(() => requireSchedulerBearer(req)).not.toThrow();
  });

  it("rejects wrong bearer with 401", () => {
    const req = new Request("http://localhost/api/internal/recurring/run-all", {
      method: "POST",
      headers: {
        host: "localhost",
        authorization: "Bearer wrong",
      },
    });
    try {
      requireSchedulerBearer(req);
      expect.unreachable("should throw");
    } catch (err) {
      expect(err).toBeInstanceOf(SchedulerAuthError);
      expect((err as SchedulerAuthError).status).toBe(401);
    }
  });

  it("returns 404 on public origin in production before bearer check", () => {
    Object.assign(process.env, { NODE_ENV: "production" });
    const req = new Request("https://tracker.example.com/api/internal/recurring/run-all", {
      method: "POST",
      headers: {
        host: "tracker.example.com",
        authorization: "Bearer test-scheduler-secret-value",
      },
    });
    try {
      requireSchedulerBearer(req);
      expect.unreachable("should throw");
    } catch (err) {
      expect(err).toBeInstanceOf(SchedulerAuthError);
      expect((err as SchedulerAuthError).status).toBe(404);
    }
  });

  it("allows in-cluster host in production with valid bearer", () => {
    Object.assign(process.env, { NODE_ENV: "production" });
    const req = new Request("http://tracker:3000/api/internal/recurring/run-all", {
      method: "POST",
      headers: {
        host: "tracker:3000",
        authorization: "Bearer test-scheduler-secret-value",
      },
    });
    expect(() => requireSchedulerBearer(req)).not.toThrow();
  });
});
