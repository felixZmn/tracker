import { describe, expect, it } from "vitest";
import {
  SanitizeError,
  containsDangerousPayload,
  escapeHtml,
  sanitizeOptionalText,
  sanitizeText,
  stripHtml,
} from "@/src/server/api/sanitize";

describe("sanitize", () => {
  it("detects script and event-handler payloads", () => {
    expect(containsDangerousPayload('<script>alert(1)</script>')).toBe(true);
    expect(containsDangerousPayload('javascript:alert(1)')).toBe(true);
    expect(containsDangerousPayload('<img src=x onerror=alert(1)>')).toBe(true);
    expect(containsDangerousPayload("Groceries")).toBe(false);
  });

  it("strips HTML tags", () => {
    expect(stripHtml("Hello <b>world</b>")).toBe("Hello world");
  });

  it("escapes HTML entities", () => {
    expect(escapeHtml(`a < b & "c"`)).toBe("a &lt; b &amp; &quot;c&quot;");
  });

  it("sanitizes safe titles", () => {
    expect(sanitizeText("  Weekly groceries  ")).toBe("Weekly groceries");
  });

  it("rejects script payloads in title/description/name fields", () => {
    expect(() => sanitizeText('<script>alert("xss")</script>')).toThrow(SanitizeError);
    expect(() => sanitizeText('Click <img src=x onerror=alert(1)>')).toThrow(SanitizeError);
    expect(() => sanitizeText("javascript:void(0)")).toThrow(SanitizeError);
  });

  it("rejects empty and oversized text", () => {
    expect(() => sanitizeText("   ")).toThrow(/empty/);
    expect(() => sanitizeText("x".repeat(501))).toThrow(/max length/);
  });

  it("sanitizes optional description", () => {
    expect(sanitizeOptionalText(null)).toBeUndefined();
    expect(sanitizeOptionalText("  ")).toBeUndefined();
    expect(sanitizeOptionalText(" Note ")).toBe("Note");
  });
});
