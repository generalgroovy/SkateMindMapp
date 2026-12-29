"""Assemble the packaged web app with the Android SDK, JDK and Python 3.10+."""

import argparse
import ast
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import zipfile

SRC = Path(__file__).resolve().parent
ROOT = SRC.parent
PACKAGE = "io.github.generalgroovy.skatetree"
# Public signing certificate of the original 1.3 APK. Never generate a replacement silently.
CERTIFICATE = "7c7a1eaedbc1b65dfd10fea041d3d479ea0e2f1563a2c049ef4a2c89423679dd"
SDK = Path(os.environ.get("ANDROID_HOME", "sdk"))
TOOLS = Path(os.environ.get("SKATETREE_TOOLS", SDK / "build-tools/36.0.0"))
ANDROID = Path(os.environ.get("SKATETREE_PLATFORM", SDK / "platforms/android-36/android.jar"))
LOCAL = Path(os.environ.get("LOCALAPPDATA", Path.home() / ".android"))
KEYS = Path(os.environ.get("SKATETREE_KEYS", LOCAL / "SkateTree/signing"))
EXT = ".exe" if os.name == "nt" else ""
AAPT = TOOLS / ("aapt2" + EXT)
ALIGN = TOOLS / ("zipalign" + EXT)
MIME = {
    ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
    ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2",
    ".webmanifest": "application/manifest+json",
}


def java(name):
    exe = Path(os.environ.get("JAVA_HOME", "")) / "bin" / (name + EXT)
    return exe if exe.is_file() else name


def run(*args, capture=False):
    return subprocess.run(args, check=True, text=True, stdout=subprocess.PIPE if capture else None).stdout


def stage_assets(tmp):
    # The worker's string list is the single source of truth for both builds.
    # Parse literals only, without executing any JS during a signed build.
    worker = (ROOT / "sw.js").read_text(encoding="utf-8")
    match = re.search(r"const assets\s*=\s*(\[.*?\])\.map\(", worker, re.S)
    if not match:
        raise SystemExit("Expected a literal asset list in sw.js.")
    files = ast.literal_eval(match[1])
    if not files or files[0] != "./" or len(set(files)) != len(files):
        raise SystemExit("Invalid asset list in sw.js.")
    files[0] = "index.html"
    cases = []
    for name in files:
        mime = MIME.get(Path(name).suffix)
        if not mime or not re.fullmatch(r"(?:fonts/)?[a-zA-Z0-9_-]+\.[a-z0-9]+", name):
            raise SystemExit(f"Unsupported web asset: {name}")
        cases.append(f'case "{name}": return "{mime}";')
    # Include redistribution notices in the APK without exposing them as web routes.
    files += ["fonts/OFL-Archivo.txt", "fonts/OFL-Barlow.txt"]
    for name in files:
        source = ROOT / name
        if source.resolve() != source or not source.is_file():
            raise SystemExit(f"Missing or redirected asset: {name}")
        destination = tmp / "assets" / name
        destination.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(source, destination)
    (tmp / "PackagedAssets.java").write_text(
        f"package {PACKAGE};\nfinal class PackagedAssets {{\n"
        "static String mime(String path) { switch (path) {\n"
        + "\n".join(cases) + "\ndefault: return null;\n} }\n}\n",
        encoding="utf-8",
    )
    return files


def assemble(tmp):
    classes = tmp / "classes"
    classes.mkdir()
    run(AAPT, "compile", "--dir", SRC / "res", "-o", tmp / "res.zip")
    run(AAPT, "link", "-I", ANDROID, "--manifest", SRC / "AndroidManifest.xml",
        "-A", tmp / "assets", "-o", tmp / "base.apk", tmp / "res.zip")
    run(java("javac"), "--release", "11", "-encoding", "UTF-8", "-classpath", ANDROID,
        "-d", classes, SRC / "MainActivity.java", SRC / "BackupIO.java",
        tmp / "PackagedAssets.java", SRC / "tests/BackupIOTest.java")
    run(java("java"), "-ea", "-cp", classes, PACKAGE + ".BackupIOTest")
    production = sorted(p for p in classes.rglob("*.class") if not p.name.startswith("BackupIOTest"))
    run(java("java"), "-cp", TOOLS / "lib/d8.jar", "com.android.tools.r8.D8",
        "--lib", ANDROID, "--min-api", "26", "--output", tmp, *production)
    with zipfile.ZipFile(tmp / "base.apk") as base, zipfile.ZipFile(tmp / "combined.apk", "w") as apk:
        # Fixed timestamps keep the archive independent of the local build time.
        for item in base.infolist():
            apk.writestr(zipfile.ZipInfo(item.filename), base.read(item), compress_type=item.compress_type)
        apk.writestr(zipfile.ZipInfo("classes.dex"), (tmp / "classes.dex").read_bytes())
    aligned = tmp / "aligned.apk"
    run(ALIGN, "-f", "4", tmp / "combined.apk", aligned)
    return aligned


def sign(tmp, aligned):
    key, password = KEYS / "development.p12", KEYS / "development.pass"
    if not key.is_file() or not password.is_file():
        raise SystemExit("Restore both original private signing files or use --check.")
    signer = [java("java"), "-jar", TOOLS / "lib/apksigner.jar"]
    signed = tmp / "SkateTree.apk"
    run(*signer, "sign", "--ks", key, "--ks-pass", "file:" + str(password), "--out", signed, aligned)
    report = run(*signer, "verify", "--verbose", "--print-certs", signed, capture=True).splitlines()
    if f"Signer #1 certificate SHA-256 digest: {CERTIFICATE}" not in report or "Number of signers: 1" not in report:
        raise SystemExit("Certificate mismatch. This APK cannot update SkateTree 1.3.")
    print("Verified original signing certificate:", CERTIFICATE)
    return signed


def verify(apk, files):
    run(ALIGN, "-c", "4", apk)
    info = run(AAPT, "dump", "badging", apk, capture=True)
    if f"package: name='{PACKAGE}'" not in info or "uses-permission" in info:
        raise SystemExit("Unexpected Android package identity or permissions.")
    with zipfile.ZipFile(apk) as archive:
        assets = [s for s in archive.namelist() if s.startswith("assets/")]
        if sorted(assets) != sorted("assets/" + name for name in files):
            raise SystemExit("Packaged file list differs from the release assets.")
        for name in files:
            if archive.read("assets/" + name) != (ROOT / name).read_bytes():
                raise SystemExit(f"Changed during build: {name}. Run again.")
    print(info.splitlines()[0])
    print(f"Verified alignment, zero permissions and {len(files)} bundled assets.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Build and test without keys or output files.")
    options = parser.parse_args()
    if not ANDROID.is_file() or not (TOOLS / "lib/d8.jar").is_file():
        raise SystemExit("Set ANDROID_HOME to an SDK with platform 36 and build-tools 36.0.0.")
    with tempfile.TemporaryDirectory() as work:
        tmp = Path(work)
        files = stage_assets(tmp)
        apk = assemble(tmp)
        if not options.check:
            apk = sign(tmp, apk)
        verify(apk, files)
        if not options.check:
            output = ROOT / "SkateTree.apk"
            with tempfile.TemporaryDirectory(dir=ROOT) as publish:
                staged = Path(publish) / output.name
                shutil.copyfile(apk, staged)
                staged.replace(output)
            print("Signed", output, "SHA-256", hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
