import { describe, expect, it } from "vitest";
import { SDK_VERSION } from "./index.js";

describe("@kosh/sdk", () => {
  it("links", () => {
    expect(SDK_VERSION).toBeTruthy();
  });
});
