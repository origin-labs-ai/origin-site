import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const root = process.cwd();
const assetsDir = join(root, "public", "sites", "anthropic");
const tarball = join(root, "sites-assets.tar");
const url =
  process.env.ASSETS_TARBALL_URL ||
  "https://github.com/origin-labs-ai/origin-site/releases/download/assets-v1/sites.tar";
const requireAssets = process.env.REQUIRE_SITE_ASSETS === "1";
const skipDownload = process.env.SKIP_SITE_ASSETS_DOWNLOAD === "1";

function hasAssets() {
  if (!existsSync(assetsDir)) return false;
  try {
    return statSync(assetsDir).isDirectory() && readdirSync(assetsDir).length > 0;
  } catch {
    return false;
  }
}

function handleAssetFailure(message, exitCode = 1) {
  rmSync(tarball, { force: true });

  if (requireAssets) {
    console.error(message);
    console.error(
      "REQUIRE_SITE_ASSETS=1 is set, so the build is stopping because the captured site assets are required.",
    );
    process.exit(exitCode);
  }

  console.warn(`Warning: ${message}`);
  console.warn(
    "Continuing without the optional captured site assets. Any page elements that reference /sites/anthropic/ may not display until the assets archive is published.",
  );
  console.warn(
    "To make missing assets a hard error, set REQUIRE_SITE_ASSETS=1. To skip this download intentionally, set SKIP_SITE_ASSETS_DOWNLOAD=1.",
  );
}

if (hasAssets()) {
  console.log("Heavy assets already present, skipping download");
  process.exit(0);
}

if (skipDownload) {
  console.warn("SKIP_SITE_ASSETS_DOWNLOAD=1; skipping captured site assets");
  process.exit(0);
}

console.log(`Downloading heavy assets from ${url}`);
mkdirSync(join(root, "public", "sites"), { recursive: true });

const download = spawnSync(
  "curl",
  [
    "-fL",
    "--retry",
    "3",
    "--retry-delay",
    "2",
    "--connect-timeout",
    "30",
    "-o",
    tarball,
    url,
  ],
  { cwd: root, stdio: "inherit" },
);

if (download.error || download.status !== 0) {
  handleAssetFailure(
    `Asset download failed${download.error ? `: ${download.error.message}` : ""}`,
    typeof download.status === "number" && download.status !== 0
      ? download.status
      : 1,
  );
  process.exit(0);
}

if (!existsSync(tarball) || statSync(tarball).size === 0) {
  handleAssetFailure("Asset download returned an empty archive");
  process.exit(0);
}

console.log(`Downloaded ${(statSync(tarball).size / 1024 / 1024).toFixed(1)} MB`);

const extract = spawnSync("tar", ["-xf", tarball, "-C", "public"], {
  cwd: root,
  stdio: "inherit",
});
rmSync(tarball, { force: true });

if (extract.error || extract.status !== 0) {
  handleAssetFailure(
    `Failed to extract asset tarball${extract.error ? `: ${extract.error.message}` : ""}`,
    typeof extract.status === "number" && extract.status !== 0
      ? extract.status
      : 1,
  );
  process.exit(0);
}

if (!hasAssets()) {
  handleAssetFailure("Assets were not extracted to public/sites/anthropic");
  process.exit(0);
}

console.log("Heavy assets ready");
