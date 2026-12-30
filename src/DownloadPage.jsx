import { useEffect, useState } from "react";
import {
  Apple,
  ArrowDownToLine,
  Laptop,
  Monitor,
  Smartphone,
} from "lucide-react";
import { detectPlatform, getReleaseAsset } from "./downloads";
import "./download.css";

const releaseUrl =
  "https://api.github.com/repos/HRJ2008/SNAPGRAM/releases/latest";
const platform = detectPlatform(navigator);

function DownloadLink({ asset, loading = false, label = "Download" }) {
  return asset ? (
    <a
      className="download-action"
      href={asset.browser_download_url}
      download
      aria-label={`${label} ${asset.name}`}
    >
      {label}
      <ArrowDownToLine size={17} aria-hidden="true" />
    </a>
  ) : (
    <button className="download-action unavailable" type="button" disabled>
      {loading ? "Checking…" : "Not available"}
    </button>
  );
}

function PlatformCard({
  name,
  icon: Icon,
  recommended,
  files,
  loading,
  children,
}) {
  return (
    <article
      className={"platform-card" + (recommended ? " recommended" : "")}
      aria-current={recommended ? "true" : undefined}
    >
      <div className="platform-heading">
        <span className="platform-icon">
          <Icon size={25} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="platform-details">
          <div className="platform-title">
            <h2>{name}</h2>
            {recommended && (
              <span className="recommended-label">Recommended</span>
            )}
          </div>
          {files.map(({ filename, label, asset }) => (
            <div className="download-file" key={filename}>
              <code>{filename}</code>
              {label && <span className="architecture">{label}</span>}
              <DownloadLink asset={asset} loading={loading} />
            </div>
          ))}
          {children}
        </div>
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
  const files = (names) =>
    names.map((file) => ({
      ...file,
      asset: release && getReleaseAsset(release, file.filename),
    }));

  return (
    <main className="download-page">
      <header className="download-header">
        <a className="download-brand" href="/" aria-label="Snapgram home">
          <img src="/snapgram.png" alt="" width="48" height="48" />
          <span>Snapgram</span>
        </a>
      </header>

      <section className="download-content" aria-labelledby="download-title">
        <div className="download-intro">
          <h1 id="download-title">Download Snapgram</h1>
          <p>Available on your favourite devices.</p>
        </div>

        <div className="release-status" aria-live="polite">
          {status === "empty" && (
            <p>
              Installers will appear here after the first verified GitHub
              release.
            </p>
          )}
          {status === "error" && (
            <div className="release-error" role="alert">
              <span>
                Couldn’t check GitHub Releases. Check your connection and try
                again.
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
              Latest stable release: {release.tag_name}
            </p>
          )}
        </div>

        <section className="platform-list" aria-label="Snapgram downloads">
          <PlatformCard
            name="Android"
            icon={Smartphone}
            recommended={platform === "android"}
            loading={loading}
            files={files([
              {
                filename: "Snapgram-Android.apk",
                label: "Universal · Android 8+",
              },
            ])}
          />
          <PlatformCard
            name="Windows"
            icon={Monitor}
            recommended={platform === "windows"}
            loading={loading}
            files={files([{ filename: "Snapgram-Setup.exe" }])}
          />
          <PlatformCard
            name="macOS"
            icon={Laptop}
            recommended={platform === "macos"}
            loading={loading}
            files={files([
              { filename: "Snapgram-macOS-arm64.dmg", label: "Apple Silicon" },
              { filename: "Snapgram-macOS-x64.dmg", label: "Intel" },
            ])}
          />
          <PlatformCard
            name="iPhone"
            icon={Apple}
            recommended={platform === "iphone"}
            files={[]}
          >
            <div className="download-file iphone-file">
              <span>Add Snapgram to your Home Screen from Safari.</span>
              <a className="download-action" href="/">
                Open Snapgram
              </a>
            </div>
          </PlatformCard>
        </section>

        <footer className="download-footer">
          <span>
            iPhone installation: open Snapgram in Safari, tap Share, then Add to
            Home Screen.
          </span>
        </footer>
      </section>
    </main>
  );
}
