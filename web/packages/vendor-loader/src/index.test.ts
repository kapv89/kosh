import { describe, expect, it } from "vitest";
import { VENDOR_LOADER_VERSION } from "./index.js";

describe("@kosh/vendor-loader", () => {
  it("links", () => {
    expect(VENDOR_LOADER_VERSION).toBeTruthy();
  });
});
