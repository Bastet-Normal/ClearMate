export async function recognizeImage(source: string) {
  const { createWorker } = await import("tesseract.js");
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const root = new URL(`${basePath}/`, window.location.origin);
  let timedOut = false;
  let timeout = 0;
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  const recognize = (async () => {
    worker = await createWorker("chi_sim", 1, {
      workerPath: new URL("ocr-runtime/worker.min.js", root).href,
      corePath: new URL("ocr-runtime/tesseract-core-lstm.wasm.js", root).href,
      langPath: new URL("ocr-data", root).href,
      workerBlobURL: false,
    });
    if (timedOut) {
      await worker.terminate();
      return "";
    }
    const result = await worker.recognize(source);
    return result.data.text.trim().slice(0, 20000);
  })();
  try {
    return await Promise.race([
      recognize,
      new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => {
          timedOut = true;
          reject(new Error("截图识别超时"));
        }, 35000);
      }),
    ]);
  } finally {
    window.clearTimeout(timeout);
    await worker?.terminate();
  }
}
