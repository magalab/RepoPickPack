import { describe, expect, it, vi } from "vitest";

import { fetchWithRetry } from "../src/core/retry";

describe("fetchWithRetry", () => {
  it("retries server failures and returns the successful response", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    const wait = vi.fn(() => Promise.resolve());
    const response = await fetchWithRetry(
      "https://example.test",
      {},
      { fetcher, wait },
    );
    expect(response.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledWith(400, undefined);
  });

  it("does not retry authentication failures", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("no", { status: 401 }));
    const response = await fetchWithRetry(
      "https://example.test",
      {},
      { fetcher },
    );
    expect(response.status).toBe(401);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("stops retrying when aborted", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(() => {
      controller.abort();
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });
    await expect(
      fetchWithRetry(
        "https://example.test",
        { signal: controller.signal },
        { fetcher },
      ),
    ).rejects.toThrow(/Aborted/);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
