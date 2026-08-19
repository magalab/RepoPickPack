import { describe, expect, it, vi } from "vitest";

import { mapConcurrent } from "../src/core/concurrency";

describe("concurrent work pool", () => {
  it("rejects invalid concurrency", async () => {
    await expect(mapConcurrent([], 0, async () => 1)).rejects.toThrow(
      /positive integer/,
    );
  });

  it("caps active work and preserves input order", async () => {
    let active = 0;
    let peak = 0;
    const releases: Array<() => void> = [];
    const pending = mapConcurrent([0, 1, 2, 3, 4, 5, 6], 5, async (value) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise<void>((resolve) => releases.push(resolve));
      active -= 1;
      return value * 2;
    });

    await vi.waitFor(() => expect(releases).toHaveLength(5));
    releases.splice(0).forEach((release) => release());
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases.splice(0).forEach((release) => release());

    await expect(pending).resolves.toEqual([0, 2, 4, 6, 8, 10, 12]);
    expect(peak).toBe(5);
  });

  it("does not start work after cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    let started = 0;
    await expect(
      mapConcurrent(
        [1],
        5,
        () => {
          started += 1;
          return Promise.resolve(1);
        },
        controller.signal,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(started).toBe(0);
  });
});
