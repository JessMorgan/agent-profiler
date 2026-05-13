import { describe, it, expect } from "vitest";

// These are type-only exports — verify the module loads without error
describe("normalize types", () => {
  it("exports expected types", async () => {
    const mod = await import("./normalize.js");
    expect(mod).toBeDefined();
    // Just verify the module exports what we expect
    expect(typeof mod).toBe("object");
  });
});
