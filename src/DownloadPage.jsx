import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ArrowDownToLine,
  Laptop,
  CircleCheck,
  Smartphone,
} from "lucide-react";
import { detectPlatform, getReleaseAsset } from "./downloads";
import DownloadArtwork from "./DownloadArtwork";
import "./download.css";

const releaseUrl =
  "https://api.github.com/repos/HRJ2008/SNAPGRAM/releases/latest";
const platform = detectPlatform(navigator);

function WindowsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M2 2h9.25v9.25H2zM12.75 2H22v9.25h-9.25zM2 12.75h9.25V22H2zM12.75 12.75H22V22h-9.25z" />
    </svg>
  );
}

function AndroidIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M1 18a11 11 0 0 1 22 0z" />
      <path
        d="m4.5 4.5 3 5m12-5-3 5"
        stroke="currentColor"
        strokeLinecap="round"
      />
      <circle cx="7" cy="13.5" r="1.1" fill="white" />
      <circle cx="17" cy="13.5" r="1.1" fill="white" />
    </svg>
  );
}

const platforms = [
  {
    id: "windows",
    name: "Windows",
    icon: WindowsIcon,
    description: "64-bit · EXE",
    files: [{ filename: "Snapgram-Setup.exe" }],
  },
  {
    id: "android",
    name: "Android",
    icon: AndroidIcon,
    description: "Android 8+ · Universal APK",
    files: [{ filename: "Snapgram-Android.apk" }],
  },
  {
    id: "macos",
    name: "macOS",
    icon: Laptop,
    description: "Choose your Mac’s chip · DMG",
    files: [
      { filename: "Snapgram-macOS-arm64.dmg", label: "Apple Silicon" },
      { filename: "Snapgram-macOS-x64.dmg", label: "Intel" },
    ],
  },
  {
    id: "iphone",
    name: "iPhone",
    icon: Smartphone,
    description: "In Safari, tap Share → Add to Home Screen.",
    files: [],
  },
].sort((a, b) => Number(b.id === platform) - Number(a.id === platform));

function fileSize(bytes) {
  return bytes < 1e6
    ? Math.ceil(bytes / 1e3) + " KB"
    : Number((bytes / 1e6).toFixed(1)) + " MB";
}

function DownloadLink({ asset, loading, label }) {
  if (!asset)
    return (
      <button className="download-action unavailable" type="button" disabled>
        {label && label + " · "}
        {loading ? "Checking…" : "Not available"}
      </button>
    );
  return (
    <a
      className="download-action"
      href={asset.browser_download_url}
      download
      title={asset.name}
      aria-label={
        label
          ? `${label} ${fileSize(asset.size)} · Download ${asset.name}`
          : `Download ${asset.name}`
      }
    >
      <ArrowDownToLine size={18} aria-hidden="true" />
      {label || "Download"}{" "}
      {label && <small>{fileSize(asset.size)}</small>}
    </a>
  );
}

function PlatformCard({ device, release, loading }) {
  const { id, name, icon: Icon, description, files } = device;
  const recommended = platform === id;
  const downloads = files.map((file) => ({
    ...file,
    asset: getReleaseAsset(release, file.filename),
  }));
  const singleAsset = downloads.length === 1 && downloads[0].asset;
  return (
    <article
      className={"platform-card" + (recommended ? " recommended" : "")}
      aria-current={recommended ? "true" : undefined}
    >
      <div className="platform-heading">
        <span className={`platform-icon ${id}`} aria-hidden="true">
          <Icon />
        </span>
        <div>
          <div className="platform-title">
            <h2>{name}</h2>
            {recommended && (
              <span className="recommended-label">
                <CircleCheck size={14} aria-hidden="true" />
                Recommended
              </span>
            )}
          </div>
          <p>
            {description}
            {singleAsset && <span> · {fileSize(singleAsset.size)}</span>}
          </p>
        </div>
      </div>
      <div className="download-actions">
        {downloads.map((file) => (
          <DownloadLink key={file.filename} {...file} loading={loading} />
        ))}
        {id === "iphone" && (
          <a className="download-action" href="/">
            Open Snapgram <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}

export default function DownloadPage() {
  const [release, setRelease] = useState(null);
  const [status, setStatus] = useState("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    document.title = "Download Snapgram";
    const controller = new AbortController();

    async function loadRelease() {
      setStatus("loading");
      try {
        const response = await fetch(releaseUrl, {
          headers: { Accept: "application/vnd.github+json" },
          signal: controller.signal,
        });
        if (response.status === 404) {
          setRelease(null);
          setStatus("empty");
          return;
        }
        if (!response.ok)
          throw new Error(`Release check failed (${response.status}).`);

        const result = await response.json();
        if (
          !result ||
          result.draft !== false ||
          result.prerelease !== false ||
          typeof result.tag_name !== "string" ||
          !Array.isArray(result.assets)
        )
          throw new Error("The latest GitHub release is not a stable release.");
        setRelease(result);
        setStatus("ready");
      } catch {
        if (controller.signal.aborted) return;
        setStatus("error");
        setRelease(null);
      }
    }

    loadRelease();
    return () => controller.abort();
  }, [retry]);

  const loading = status === "loading";
  return (
    <main className="download-page">
      <header className="download-header">
        <a className="download-brand" href="/" aria-label="Snapgram home">
          <img src="/snapgram.png" alt="" width="48" height="48" />
          <span>Snapgram</span>
        </a>
        <a className="download-web" href="/">
          Open web app <ArrowUpRight size={17} aria-hidden="true" />
        </a>
      </header>

      <section className="download-content" aria-labelledby="download-title">
        <div className="download-intro">
          <div className="download-copy">
            <div className="release-status" aria-live="polite">
              {loading && <p>Checking for updates…</p>}
              {status === "empty" && (
                <p>
                  Installers will appear here after the first verified GitHub
                  release.
                </p>
              )}
              {status === "error" && (
                <div className="release-error" role="alert">
                  <span>
                    Couldn’t check GitHub Releases. Check your connection and
                    try again.
                  </span>
                  <button
                    type="button"
                    onClick={() => setRetry((value) => value + 1)}
                  >
                    Retry
                  </button>
                </div>
              )}
              {status === "ready" && release?.tag_name && (
                <p className="release-version">
                  Latest stable release · {release.tag_name}
                </p>
              )}
            </div>

            <h1 id="download-title">
              Download <em>Snapgram</em>
            </h1>
            <p>Keep your conversations going on your phone or computer.</p>
          </div>
          <DownloadArtwork />
        </div>
        <section className="platform-list" aria-label="Snapgram downloads">
          {platforms.map((device) => (
            <PlatformCard
              key={device.id}
              device={device}
              release={release}
              loading={loading}
            />
          ))}
        </section>
        <footer className="download-footer">
          <span>© 2026 Snapgram</span>
          <a href="https://github.com/HRJ2008/SNAPGRAM/releases">
            GitHub Releases <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </footer>
      </section>
    </main>
  );
}
