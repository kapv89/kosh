import { describe, expect, it } from "vitest";
import { APP } from "./index.js";

describe("@kosh/app-web", () => {
  it("links", () => {
    expect(APP).toBeTruthy();
  });
});
