const repository = "HRJ2008/SNAPGRAM";

export function detectPlatform({
  userAgent = "",
  platform = "",
  maxTouchPoints = 0,
} = {}) {
  const agent = userAgent.toLowerCase();
  const system = platform.toLowerCase();
  if (
    /iphone|ipad|ipod/.test(agent) ||
    system === "iphone" ||
    system === "ipad" ||
    system === "ipod" ||
    (system === "macintel" && maxTouchPoints > 1)
  )
    return "iphone";
  if (/android/.test(agent) || system === "android") return "android";
  if (/windows/.test(agent) || system.startsWith("win")) return "windows";
  if (/macintosh|mac os x/.test(agent) || system.startsWith("mac"))
    return "macos";
  return null;
}

export function getReleaseAsset(release, name) {
  if (
    !release ||
    release.draft !== false ||
    release.prerelease !== false ||
    typeof release.tag_name !== "string" ||
    !Array.isArray(release.assets)
  )
    return null;

  const asset = release.assets.find(
    (candidate) =>
      candidate &&
      candidate.name === name &&
      candidate.state === "uploaded" &&
      Number.isSafeInteger(candidate.size) &&
      candidate.size > 0,
  );
  if (!asset) return null;

  const expectedUrl =
    `https://github.com/${repository}/releases/download/` +
    `${encodeURIComponent(release.tag_name)}/${encodeURIComponent(name)}`;
  return asset.browser_download_url === expectedUrl ? asset : null;
}
