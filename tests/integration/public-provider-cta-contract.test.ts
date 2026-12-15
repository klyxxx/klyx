import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

function read(relativePath: string) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("KLYX public assistant entry CTA", () => {
  it("keeps the public entry actionable through one universal account path", () => {
    const source = read("app/components/PublicHomeContent.tsx");

    expect(source).toContain('href="/signup"');
    expect(source).toContain("<PublicSessionActions />");
    expect(source).not.toContain('href="/signup?type=provider"');
    expect(source).not.toContain('href="/signup?type=client"');
    expect(source).not.toContain('t("providerLabel")');
  });
});
