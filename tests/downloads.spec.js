import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const releaseUrl =
  "https://api.github.com/repos/HRJ2008/SNAPGRAM/releases/latest";
const asset = (name) => ({
  name,
  state: "uploaded",
  size: 2048,
  browser_download_url:
    "https://github.com/HRJ2008/SNAPGRAM/releases/download/v1.2.3/" + name,
});

test("download page lists verified assets and recommends the detected OS", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "platform", { value: "Win32" });
    Object.defineProperty(navigator, "userAgent", { value: "Windows" });
  });
  await page.route(releaseUrl, (route) =>
    route.fulfill({
      json: {
        tag_name: "v1.2.3",
        draft: false,
        prerelease: false,
        assets: [
          asset("Snapgram-Android.apk"),
          asset("Snapgram-Setup.exe"),
          asset("Snapgram-macOS-arm64.dmg"),
          asset("Snapgram-macOS-x64.dmg"),
        ],
      },
    }),
  );
  await page.goto("/downloads");
  await expect(
    page.getByRole("link", { name: "Download Snapgram-Android.apk" }),
  ).toHaveAttribute("href", asset("Snapgram-Android.apk").browser_download_url);
  await expect(
    page.getByRole("heading", { name: "Download Snapgram" }),
  ).toBeVisible();
  await expect(page.locator(".platform-card")).toHaveCount(4);
  await expect(page.locator(".platform-card").first()).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect(
    page.getByRole("link", { name: /Apple Silicon 3 KB/ }),
  ).toHaveAttribute(
    "href",
    asset("Snapgram-macOS-arm64.dmg").browser_download_url,
  );
  await expect(page.locator(".platform-card[aria-current=true] h2")).toHaveText(
    "Windows",
  );
  await expect(
    page.getByRole("link", { name: "Download Snapgram-Setup.exe" }),
  ).toHaveAttribute(
    "href",
    "https://github.com/HRJ2008/SNAPGRAM/releases/download/v1.2.3/Snapgram-Setup.exe",
  );
  await expect(
    page.getByRole("link", { name: "Open Snapgram" }),
  ).toHaveAttribute("href", "/");
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map((violation) => [
      violation.id,
      violation.nodes.map((node) => [node.target, node.failureSummary]),
    ]),
  ).toEqual([]);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("download page never links to missing release assets", async ({
  page,
}) => {
  await page.route(releaseUrl, (route) => route.fulfill({ status: 404 }));
  await page.goto("/download");
  await expect(page.locator(".release-status")).toContainText(
    "after the first verified GitHub release",
  );
  await expect(page.locator(".download-action.unavailable")).toHaveCount(4);
  await expect(
    page.locator(".download-action.unavailable").first(),
  ).toBeDisabled();
});
