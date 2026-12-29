import assert from "node:assert/strict";
import { test } from "node:test";
import { detectPlatform, getReleaseAsset } from "../src/downloads.js";

test("detects mobile and desktop platforms including iPadOS", () => {
  assert.equal(detectPlatform({ userAgent: "iPhone" }), "iphone");
  assert.equal(
    detectPlatform({ platform: "MacIntel", maxTouchPoints: 5 }),
    "iphone",
  );
  assert.equal(detectPlatform({ userAgent: "Android 15" }), "android");
  assert.equal(detectPlatform({ platform: "Win32" }), "windows");
  assert.equal(
    detectPlatform({ userAgent: "Macintosh; Intel Mac OS X" }),
    "macos",
  );
  assert.equal(detectPlatform({ platform: "Linux x86_64" }), null);
});

test("exposes only uploaded, stable GitHub release assets from this repository", () => {
  const name = "Snapgram-Android.apk";
  const url =
    "https://github.com/HRJ2008/SNAPGRAM/releases/download/v1.2.3/" + name;
  const release = {
    tag_name: "v1.2.3",
    draft: false,
    prerelease: false,
    assets: [
      { name, state: "uploaded", size: 1200, browser_download_url: url },
    ],
  };
  assert.equal(getReleaseAsset(release, name), release.assets[0]);
  assert.equal(
    getReleaseAsset(
      { ...release, assets: [{ ...release.assets[0], size: 0 }] },
      name,
    ),
    null,
  );
  assert.equal(
    getReleaseAsset(
      {
        ...release,
        assets: [
          {
            ...release.assets[0],
            browser_download_url: "https://example.com/file",
          },
        ],
      },
      name,
    ),
    null,
  );
  assert.equal(getReleaseAsset({ ...release, prerelease: true }, name), null);
});
