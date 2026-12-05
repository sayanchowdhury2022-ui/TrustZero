import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";

// Each application GET consumes one exact bootstrap entry. Once the baseline
// is complete, only Edge's favicon tuple can pass, even across hash navigation.
export async function auditGuideRequests(context, origin, config) {
  const pending = new Map([
    [origin + "/", "document"],
    [origin + "/art/mark.svg", "image"],
    [origin + "/art/orbits.svg", "image"],
    [origin + "/art/shield-still.svg", "image"]
  ]);
  const assets = await readdir(resolve(config.root, config.build.outDir, "assets"));
  for (const [suffix, type] of [[".js", "script"], [".css", "stylesheet"]]) {
    const entries = assets.filter(name => name.endsWith(suffix));
    assert.equal(entries.length, 1, "Expected one entry asset for " + type);
    pending.set(origin + "/assets/" + entries[0], type);
  }

  const requests = [];
  await context.route("**/*", route => {
    const request = route.request();
    const url = request.url(), method = request.method(), type = request.resourceType();
    const favicon = type === "other" && url === origin + "/art/mark.svg";
    const allowed = method === "GET" && (favicon || (pending.get(url) === type && pending.delete(url)));
    requests.push({method, type, url, allowed});
    return allowed ? route.continue() : route.abort();
  });

  function assertRequests() {
    assert.deepEqual(requests.filter(r => !r.allowed), [], "Unexpected guide request");
    assert.deepEqual([...pending], [], "Missing bootstrap request");
  }
  return {
    async beforeInteraction(page) {
      // networkidle can precede React mounting the artwork. Wait for the real
      // images to decode before checking the baseline and pressing a guide link.
      await page.locator(".hero-art").evaluate(() => Promise.all(Array.from(document.images, image => image.decode())));
      assertRequests();
    },
    assertRequests
  };
}
