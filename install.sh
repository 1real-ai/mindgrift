#!/bin/bash
set -e

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

chmod +x jarvis-host.py setup-host.py fix-native-host.sh 2>/dev/null || true
python3 "$SCRIPT_DIR/setup-host.py" "$@"
