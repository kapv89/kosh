import { describe, expect, it } from "vitest";
import { KOSHUI_VERSION } from "./index.js";

describe("@kosh/koshui", () => {
  it("links", () => {
    expect(KOSHUI_VERSION).toBeTruthy();
  });
});
