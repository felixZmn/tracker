import { describe, expect, it } from "vitest";
import {
  SanitizeError,
  containsDangerousPayload,
  escapeHtml,
  sanitizeOptionalText,
  sanitizeText,
  stripHtml,
} from "@/src/server/api/sanitize";
import { buildInviteEmailHtml } from "@/src/server/services/invite-service";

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

  it("escapes HTML entities for HTML output contexts", () => {
    expect(escapeHtml(`a < b & "c"`)).toBe("a &lt; b &amp; &quot;c&quot;");
  });

  it("sanitizes safe titles as plain text", () => {
    expect(sanitizeText("  Weekly groceries  ")).toBe("Weekly groceries");
  });

  it("preserves ampersands and punctuation without HTML-escaping", () => {
    expect(sanitizeText("Currywurst & Co")).toBe("Currywurst & Co");
    expect(sanitizeText(`a < b & "c" 'd'`)).toBe(`a < b & "c" 'd'`);
  });

  it("rejects script payloads in title/description/name fields", () => {
    expect(() => sanitizeText('<script>alert("xss")</script>')).toThrow(SanitizeError);
    expect(() => sanitizeText('Click <img src=x onerror=alert(1)>')).toThrow(SanitizeError);
    expect(() => sanitizeText("javascript:void(0)")).toThrow(SanitizeError);
  });

  it("strips remaining tags from otherwise safe text", () => {
    expect(sanitizeText("Hello <b>world</b>")).toBe("Hello world");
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

describe("buildInviteEmailHtml", () => {
  it("escapes the household name in the HTML body", () => {
    const html = buildInviteEmailHtml(`Tom & Jerry <3`, "https://example.com/invites/tok");
    expect(html).toContain("<strong>Tom &amp; Jerry &lt;3</strong>");
    expect(html).not.toContain("<strong>Tom & Jerry <3</strong>");
    expect(html).toContain('href="https://example.com/invites/tok"');
  });
});
