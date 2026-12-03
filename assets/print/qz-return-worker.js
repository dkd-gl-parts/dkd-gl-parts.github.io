"use strict";

// This worker has its own response CSP. Only the local QZ endpoint receives data.
importScripts("../../vendor/qz-tray-2.3.0.js");

let discovered = null;
let sent = false;
function isPlq(row) {
  const model = (String(row.name) + " " + String(row.driver || "")).normalize("NFKC");
  return /\bPLQ[\s\-‐‑–－]*50S\b/i.test(model);
}

self.onmessage = async function (event) {
  const request = event.data;
  try {
    if (request.action === "discover" && discovered === null) {
      discovered = [];
      qz.security.setCertificatePromise(resolve => resolve(null));
      await qz.websocket.connect({
        host: ["localhost"], usingSecure: true, usingSurf: false,
        port: { secure: [8181], insecure: [] }, retries: 0
      });
      const rows = await qz.printers.details();
      discovered = [...new Set(rows.filter(row => row && typeof row.name === "string" &&
        row.name.length > 0 && row.name.length <= 256 && isPlq(row)).map(row => row.name))];
      self.postMessage({ state: "devices", names: discovered });
      return;
    }
    if (request.action !== "print" || sent || !discovered || !discovered.includes(request.name)) throw Error("queue");
    const { width, height, image } = request;
    if (![width, height].every(size => Number.isFinite(size) && size >= 20 && size <= 500) ||
        typeof image !== "string" || !image.startsWith("iVBORw0KGgo") || image.length > 8000000) throw Error("sheet");
    sent = true;
    const config = qz.configs.create(request.name, {
      copies: 1, units: "mm", size: { width, height, custom: true }, margins: 0, colorType: "grayscale",
      interpolation: "nearest-neighbor", scaleContent: true, jobName: "D-CATS 返送用複写伝票"
    });
    await qz.print(config, [{ type: "pixel", format: "image", flavor: "base64", data: image }]);
    self.postMessage({ state: "spooled" });
  } catch (error) {
    const denied = /denied|declined|blocked|cancelled|canceled/i.test(String(error && (error.message || error)));
    self.postMessage({ state: denied ? "denied" : (sent ? "uncertain" : "unavailable") });
  }
};
