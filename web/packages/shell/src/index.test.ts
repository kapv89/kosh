import { describe, expect, it } from "vitest";
import { SHELL_VERSION } from "./index.js";

describe("@kosh/shell", () => {
  it("links", () => {
    expect(SHELL_VERSION).toBeTruthy();
  });
});
