#!/usr/bin/env python3
"""
setup-host.py — Cross-platform Native Messaging Host installer for Mindgrift.
Works natively on Windows (Registry HKCU), macOS, and Linux without WSL or virtual machines.
"""
import json
import os
import sys
from pathlib import Path

MANIFEST_NAME = "com.jarvis.host"


def find_chrome_ext_id(base_dirs):
    for base in base_dirs:
        if not base.exists():
            continue
        # Check Default and Profile 1..20
        profiles = list(base.glob("Default")) + list(base.glob("Profile *"))
        for prof in profiles:
            for pref_name in ["Secure Preferences", "Preferences"]:
                pref_file = prof / pref_name
                if not pref_file.exists():
                    continue
                try:
                    data = json.loads(pref_file.read_text(encoding="utf-8", errors="ignore"))
                    settings = data.get("extensions", {}).get("settings", {})
                    for ext_id, ext_data in settings.items():
                        path = str(ext_data.get("path", "")).lower()
                        name = str(ext_data.get("manifest", {}).get("name", "")).lower()
                        if "chrome-extension" in path or "mindgrift" in name or "mind" in name:
                            return ext_id
                except Exception:
                    pass
    return None


def main():
    script_dir = Path(__file__).resolve().parent
    host_py = script_dir / "jarvis-host.py"

    print("🧠 Mindgrift Native Host — Cross-Platform Installer")
    print(f"OS: {sys.platform} | Python: {sys.version.split()[0]}")
    print(f"Folder: {script_dir}\n")

    # 1. Detect extension ID in browser preferences
    candidate_bases = []
    if sys.platform == "win32":
        local_app = Path(os.environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local")))
        candidate_bases.append(local_app / "Google" / "Chrome" / "User Data")
        candidate_bases.append(local_app / "Microsoft" / "Edge" / "User Data")
        candidate_bases.append(local_app / "BraveSoftware" / "Brave-Browser" / "User Data")
    elif sys.platform == "darwin":
        candidate_bases.append(Path.home() / "Library" / "Application Support" / "Google" / "Chrome")
        candidate_bases.append(Path.home() / "Library" / "Application Support" / "BraveSoftware" / "Brave-Browser")
        candidate_bases.append(Path.home() / "Library" / "Application Support" / "Microsoft Edge")
    else:  # linux
        candidate_bases.append(Path.home() / ".config" / "google-chrome")
        candidate_bases.append(Path.home() / ".config" / "chromium")
        candidate_bases.append(Path.home() / ".config" / "BraveSoftware" / "Brave-Browser")

    ext_id = find_chrome_ext_id(candidate_bases)
    if ext_id:
        print(f"✅ Extension ID detected: {ext_id}")
        allowed_origins = [f"chrome-extension://{ext_id}/"]
    else:
        print("⚠️ Extension not detected in Chrome yet.")
        print("   If not loaded: open chrome://extensions → Developer mode → Load unpacked (select this folder).")
        print("   You can re-run this setup after loading to lock the extension ID.")
        allowed_origins = []

    # 2. Windows Native Setup (Registry HKCU + .bat launcher)
    if sys.platform == "win32":
        bat_launcher = script_dir / "mindgrift-host.bat"
        # Generate launcher using the exact current Python interpreter
        bat_content = f"@echo off\r\n\"{sys.executable}\" \"%~dp0jarvis-host.py\" %*\r\n"
        bat_launcher.write_text(bat_content, encoding="ascii")
        print(f"✅ Created Windows launcher: {bat_launcher}")

        manifest_path = script_dir / f"{MANIFEST_NAME}.json"
        manifest_data = {
            "name": MANIFEST_NAME,
            "description": "Mindgrift Chrome Extension Native Host",
            "path": str(bat_launcher),
            "type": "stdio",
            "allowed_origins": allowed_origins,
        }
        manifest_path.write_text(json.dumps(manifest_data, indent=2), encoding="utf-8")
        print(f"✅ Manifest written: {manifest_path}")

        # Register in Windows Registry (HKCU - no admin/UAC needed)
        reg_targets = [
            r"Software\Google\Chrome\NativeMessagingHosts",
            r"Software\Microsoft\Edge\NativeMessagingHosts",
            r"Software\BraveSoftware\Brave-Browser\NativeMessagingHosts",
        ]
        registered = 0
        try:
            import winreg
            for reg_base in reg_targets:
                key_path = f"{reg_base}\\{MANIFEST_NAME}"
                try:
                    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key_path) as key:
                        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, str(manifest_path))
                    registered += 1
                except Exception:
                    pass
            print(f"✅ Registered in Windows Registry (HKCU) across {registered} browser targets.")
        except Exception:
            # Fallback to reg.exe
            cmd = f'reg add "HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\{MANIFEST_NAME}" /ve /t REG_SZ /d "{manifest_path}" /f'
            os.system(cmd)
            print("✅ Registered in Windows Registry via reg add.")

    # 3. macOS Setup (~/Library/Application Support/Google/Chrome/NativeMessagingHosts)
    elif sys.platform == "darwin":
        host_py.chmod(0o755)
        targets = [
            Path.home() / "Library" / "Application Support" / "Google" / "Chrome" / "NativeMessagingHosts",
            Path.home() / "Library" / "Application Support" / "BraveSoftware" / "Brave-Browser" / "NativeMessagingHosts",
            Path.home() / "Library" / "Application Support" / "Microsoft Edge" / "NativeMessagingHosts",
        ]
        for host_dir in targets:
            if host_dir.parent.exists():
                host_dir.mkdir(parents=True, exist_ok=True)
                manifest_path = host_dir / f"{MANIFEST_NAME}.json"
                manifest_data = {
                    "name": MANIFEST_NAME,
                    "description": "Mindgrift Chrome Extension Native Host",
                    "path": str(host_py),
                    "type": "stdio",
                    "allowed_origins": allowed_origins,
                }
                manifest_path.write_text(json.dumps(manifest_data, indent=2), encoding="utf-8")
                print(f"✅ Registered manifest: {manifest_path}")

    # 4. Linux Setup (~/.config/google-chrome/NativeMessagingHosts)
    else:
        host_py.chmod(0o755)
        targets = [
            Path.home() / ".config" / "google-chrome" / "NativeMessagingHosts",
            Path.home() / ".config" / "chromium" / "NativeMessagingHosts",
            Path.home() / ".config" / "BraveSoftware" / "Brave-Browser" / "NativeMessagingHosts",
        ]
        for host_dir in targets:
            if host_dir.parent.exists() or "google-chrome" in str(host_dir):
                host_dir.mkdir(parents=True, exist_ok=True)
                manifest_path = host_dir / f"{MANIFEST_NAME}.json"
                manifest_data = {
                    "name": MANIFEST_NAME,
                    "description": "Mindgrift Chrome Extension Native Host",
                    "path": str(host_py),
                    "type": "stdio",
                    "allowed_origins": allowed_origins,
                }
                manifest_path.write_text(json.dumps(manifest_data, indent=2), encoding="utf-8")
                print(f"✅ Registered manifest: {manifest_path}")

    print("\n🎉 Mindgrift Host installation complete!")
    if ext_id:
        print("👉 In Chrome, click Reload (↻) on the Mindgrift card at chrome://extensions")
        shortcut = "Ctrl+Shift+Y" if sys.platform == "win32" else "Cmd+Shift+Y"
        print(f"👉 Press {shortcut} on any webpage to open Mindgrift.\n")
    else:
        print("👉 Once loaded in chrome://extensions, run this script again to pair.\n")


if __name__ == "__main__":
    main()
