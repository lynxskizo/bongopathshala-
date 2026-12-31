#!/usr/bin/env python3
"""Patch Capacitor's generated android/app/build.gradle with:
1) Dynamic versionCode & versionName (matching shared/appVersion.ts)
2) Optional persistent signing keystore from environment variables so Android allows
   in-place upgrades WITHOUT uninstalling the previous app.
"""
import os
import re
import sys
from pathlib import Path


def read_app_version(repo_root: Path) -> str:
    app_ver_file = repo_root / "shared" / "appVersion.ts"
    if app_ver_file.exists():
        match = re.search(r"APP_VERSION\s*=\s*['\"]([^'\"]+)['\"]", app_ver_file.read_text(encoding="utf-8"))
        if match:
            return match.group(1)
    return "2.5.0"


def patch_gradle(gradle_path: str) -> None:
    path = Path(gradle_path)
    if not path.exists():
        raise FileNotFoundError(f"build.gradle not found at {gradle_path}")

    repo_root = Path.cwd()
    version_name = os.environ.get("APP_VERSION_NAME") or read_app_version(repo_root)
    version_code = int(os.environ.get("APP_VERSION_CODE") or "101")

    content = path.read_text(encoding="utf-8")

    # Bump versionCode & versionName cleanly
    content = re.sub(r"\bversionCode\s+\d+", f"versionCode {version_code}", content, count=1)
    content = re.sub(r"\bversionName\s+[\"'][^\"']+[\"']", f'versionName "{version_name}"', content, count=1)

    ks_path = os.environ.get("ANDROID_KEYSTORE_PATH", "").strip()
    ks_pass = os.environ.get("ANDROID_KEYSTORE_PASSWORD", "").strip()
    key_alias = os.environ.get("ANDROID_KEY_ALIAS", "").strip()
    key_pass = os.environ.get("ANDROID_KEY_PASSWORD", "").strip() or ks_pass

    if ks_path and ks_pass and key_alias and Path(ks_path).exists():
        signing_block = f"""
    signingConfigs {{
        persistent {{
            storeFile file("{ks_path.replace(chr(92), '/')}")
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword (System.getenv("ANDROID_KEY_PASSWORD") ?: System.getenv("ANDROID_KEYSTORE_PASSWORD"))
        }}
    }}
"""
        if "signingConfigs {" not in content:
            content = re.sub(
                r"(android\s*\{)",
                r"\1" + signing_block,
                content,
                count=1,
            )
        # Attach persistent signingConfig to both release and debug build types if present
        if "buildTypes {" in content:
            content = re.sub(
                r"(release\s*\{)",
                r"\1\n            signingConfig signingConfigs.persistent",
                content,
                count=1,
            )
            if re.search(r"debug\s*\{", content):
                content = re.sub(
                    r"(debug\s*\{)",
                    r"\1\n            signingConfig signingConfigs.persistent",
                    content,
                    count=1,
                )
            else:
                content = re.sub(
                    r"(buildTypes\s*\{)",
                    r"\1\n        debug {\n            signingConfig signingConfigs.persistent\n        }",
                    content,
                    count=1,
                )
        print(f"Patched build.gradle with versionCode={version_code}, versionName={version_name}, persistent signing=ENABLED")
    else:
        print(f"Patched build.gradle with versionCode={version_code}, versionName={version_name}, persistent signing=DISABLED (debug fallback)")

    path.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: patch_build_gradle.py <android/app/build.gradle>")
    patch_gradle(sys.argv[1])
