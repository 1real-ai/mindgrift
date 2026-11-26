#!/bin/bash
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

echo "🔍 Chrome extensions installed:"
echo ""

python3 << 'EOF'
import json
import glob
import os

chrome_dir = os.path.expanduser("~/Library/Application Support/Google/Chrome")
prefs_files = glob.glob(f"{chrome_dir}/*/Preferences")

for prefs_file in prefs_files:
    profile = os.path.basename(os.path.dirname(prefs_file))
    try:
        with open(prefs_file) as f:
            prefs = json.load(f)
            exts = prefs.get('extensions', {}).get('settings', {})
            if not exts:
                continue

            print(f"\n[{profile}]")
            for ext_id, ext_data in exts.items():
                manifest = ext_data.get('manifest', {})
                name = manifest.get('name', 'Unknown')
                path = ext_data.get('path', '')
                state = ext_data.get('state', 0)

                # Skip disabled
                if state == 0:
                    continue

                print(f"  {ext_id}")
                print(f"    Nome: {name}")
                if path:
                    print(f"    Path: {path}")
    except Exception as e:
        pass
EOF

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Paste the mindgrift extension ID here and press Enter:"
read -r EXT_ID

if [ -z "$EXT_ID" ]; then
  echo "❌ Nenhum ID fornecido"
  exit 1
fi

HOST_MANIFEST="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.jarvis.host.json"

cat > "$HOST_MANIFEST" <<EOFMANIFEST
{
  "name": "com.jarvis.host",
  "description": "Mindgrift Chrome Extension Native Host",
  "path": "$SCRIPT_DIR/jarvis-host.py",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://$EXT_ID/"
  ]
}
EOFMANIFEST

echo "✅ Native host atualizado com ID: $EXT_ID"
echo ""
echo "Reload the extension: chrome://extensions → reload"
echo "Teste: Cmd+Shift+Y"
