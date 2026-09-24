import { describe, expect, it } from "vitest";
import { KOSHCHARTS_VERSION } from "./index.js";

describe("@kosh/koshcharts", () => {
  it("links", () => {
    expect(KOSHCHARTS_VERSION).toBeTruthy();
  });
});
