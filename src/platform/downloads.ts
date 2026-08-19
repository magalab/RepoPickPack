type DownloadDelta = Parameters<
  Parameters<typeof browser.downloads.onChanged.addListener>[0]
>[0];

export async function waitForBrowserDownload(
  downloadId: number,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    await browser.downloads.cancel(downloadId).catch(() => undefined);
    throw new DOMException("Download cancelled", "AbortError");
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error): void => {
      if (settled) return;
      settled = true;
      browser.downloads.onChanged.removeListener(onChanged);
      signal?.removeEventListener("abort", onAbort);
      if (error) reject(error);
      else resolve();
    };
    const onChanged = (delta: DownloadDelta): void => {
      if (delta.id !== downloadId || !delta.state?.current) return;
      if (delta.state.current === "complete") finish();
      else if (delta.state.current === "interrupted") {
        finish(new Error("Browser download was interrupted."));
      }
    };
    const onAbort = (): void => {
      void browser.downloads.cancel(downloadId).catch(() => undefined);
      finish(new DOMException("Download cancelled", "AbortError"));
    };
    browser.downloads.onChanged.addListener(onChanged);
    signal?.addEventListener("abort", onAbort, { once: true });
    void browser.downloads
      .search({ id: downloadId })
      .then((items) => {
        const item = items[0];
        if (item?.state === "complete") finish();
        else if (item?.state === "interrupted") {
          finish(new Error(item.error ?? "Browser download was interrupted."));
        }
      })
      .catch((error: unknown) =>
        finish(
          error instanceof Error
            ? error
            : new Error("Unable to inspect browser download."),
        ),
      );
  });
}
