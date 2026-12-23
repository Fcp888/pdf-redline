import { describe, expect, it } from "vitest";
import {
  classifyPdfError,
  formatAppError,
  formatSessionError,
  hasPdfHeader,
  type T,
} from "../src/types";

const zh: T = (z) => z;
const en: T = (_z, e) => e;

describe("file validation and actionable errors", () => {
  it("detects valid %PDF- headers within the first 1024 bytes", () => {
    const direct = new TextEncoder().encode("%PDF-1.7\n");
    const prefixed = new Uint8Array(120);
    prefixed.set(new TextEncoder().encode("%PDF-1.4"), 64);
    const bad = new TextEncoder().encode("not a pdf file");
    const tooLate = new Uint8Array(1100);
    tooLate.set(new TextEncoder().encode("%PDF-1.7"), 1025);

    expect(hasPdfHeader(direct)).toBe(true);
    expect(hasPdfHeader(prefixed)).toBe(true);
    expect(hasPdfHeader(bad)).toBe(false);
    expect(hasPdfHeader(tooLate)).toBe(false);
  });

  it("classifies password, corrupt, and generic PDF errors", () => {
    const encrypted = Object.assign(new Error("Password required"), {
      name: "PasswordException",
    });
    const corrupt = Object.assign(new Error("Bad xref"), {
      name: "InvalidPDFException",
    });

    expect(classifyPdfError(encrypted).kind).toBe("encrypted");
    expect(classifyPdfError(corrupt, "scan.pdf")).toEqual({
      kind: "corrupt",
      detail: "scan.pdf: Bad xref",
    });
    expect(classifyPdfError(new Error("boom")).kind).toBe("generic");
  });

  it("formats actionable guidance in both Chinese and English", () => {
    expect(formatAppError({ kind: "empty", fileName: "a.pdf" }, zh)).toContain(
      "0 字节",
    );
    expect(formatAppError({ kind: "not-pdf", fileName: "doc.txt" }, en)).toContain(
      "%PDF-",
    );
    expect(
      formatAppError({ kind: "encrypted", detail: "need pw" }, zh),
    ).toContain("无密码副本");
  });

  it("explains session JSON syntax and page mismatch errors", () => {
    expect(formatSessionError(new SyntaxError("Unexpected token"), zh)).toContain(
      "有效的 JSON",
    );
    expect(
      formatSessionError(new Error("Session pair references page beyond PDF A."), en),
    ).toContain("beyond PDF A");
  });
});
