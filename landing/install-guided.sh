#!/usr/bin/env bash
# mindgrift guided installer — https://mindgrift.1real.ai
set -e

# ── Colors ──
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; DIM='\033[2m'; RESET='\033[0m'

ok()    { echo -e "${GREEN}✓${RESET} $1"; }
info()  { echo -e "${CYAN}→${RESET} $1"; }
warn()  { echo -e "${YELLOW}⚠${RESET} $1"; }
err()   { echo -e "${RED}✗${RESET} $1"; exit 1; }
step()  { echo -e "\n${BOLD}${CYAN}[$1]${RESET} ${BOLD}$2${RESET}"; }
dim()   { echo -e "${DIM}  $1${RESET}"; }

echo ""
echo -e "${BOLD}  🧠 mindgrift installer${RESET}"
echo -e "${DIM}  https://mindgrift.1real.ai${RESET}"
echo ""

# ── OS detection ──
OS="unknown"
if [[ "$OSTYPE" == "darwin"* ]]; then OS="mac"
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then OS="linux"
else err "Unsupported OS: $OSTYPE. See https://mindgrift.1real.ai/local-setup.html"; fi
ok "OS detected: $OS"

# ── Prerequisites check ──
step "1/6" "Checking prerequisites"

check_cmd() {
  local cmd="$1" install_hint="$2"
  if command -v "$cmd" &>/dev/null; then
    ok "$cmd found: $(command -v $cmd)"
  else
    warn "$cmd not found."
    echo -e "  ${DIM}Install: $install_hint${RESET}"
    echo -e "  ${DIM}Then re-run this script.${RESET}"
    exit 1
  fi
}

check_cmd git  "https://git-scm.com/downloads"
check_cmd python3 "https://www.python.org/downloads/"

PYTHON_VER=$(python3 -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')
PYTHON_MAJ=$(echo "$PYTHON_VER" | cut -d. -f1)
PYTHON_MIN=$(echo "$PYTHON_VER" | cut -d. -f2)
if [[ "$PYTHON_MAJ" -lt 3 ]] || { [[ "$PYTHON_MAJ" -eq 3 ]] && [[ "$PYTHON_MIN" -lt 9 ]]; }; then
  err "Python 3.9+ required, you have $PYTHON_VER. Download from https://www.python.org/downloads/"
fi
ok "Python $PYTHON_VER — good"

# ── Choose install directory ──
step "2/6" "Choosing install location"

DEFAULT_DIR="$HOME/Desktop/mindgrift"
if [[ "$OS" == "linux" ]]; then DEFAULT_DIR="$HOME/mindgrift"; fi

read -rp "$(echo -e "  Install directory [${DIM}$DEFAULT_DIR${RESET}]: ")" INSTALL_DIR
INSTALL_DIR="${INSTALL_DIR:-$DEFAULT_DIR}"
INSTALL_DIR="${INSTALL_DIR/#\~/$HOME}"

if [[ -d "$INSTALL_DIR" ]]; then
  warn "Directory exists: $INSTALL_DIR"
  read -rp "  Overwrite? (existing code will be replaced) [y/N]: " OVERWRITE
  if [[ ! "$OVERWRITE" =~ ^[Yy] ]]; then echo "Cancelled."; exit 0; fi
fi

ok "Will install to: $INSTALL_DIR"

# ── Clone repo ──
step "3/6" "Downloading mindgrift"
dim "Cloning from github.com/1real-ai/mindgrift"

PARENT_DIR="$(dirname "$INSTALL_DIR")"
BASE_NAME="$(basename "$INSTALL_DIR")"

mkdir -p "$PARENT_DIR"
if [[ -d "$INSTALL_DIR/.git" ]]; then
  info "Already cloned — pulling latest changes"
  git -C "$INSTALL_DIR" pull origin main 2>&1 | sed 's/^/  /'
else
  git clone https://github.com/1real-ai/mindgrift.git "$INSTALL_DIR" 2>&1 | sed 's/^/  /'
fi
ok "Code downloaded"

EXT_DIR="$INSTALL_DIR"

# ── Python dependencies ──
step "4/6" "Installing Python dependencies"
dim "Installing into virtualenv — no system-wide changes"

VENV_DIR="$INSTALL_DIR/.venv"
if [[ ! -d "$VENV_DIR" ]]; then
  python3 -m venv "$VENV_DIR"
fi

"$VENV_DIR/bin/pip" install --quiet --upgrade pip
if [[ -f "$EXT_DIR/requirements.txt" ]]; then
  "$VENV_DIR/bin/pip" install --quiet -r "$EXT_DIR/requirements.txt"
  ok "Dependencies installed from requirements.txt"
else
  "$VENV_DIR/bin/pip" install --quiet anthropic openai google-generativeai requests
  ok "Common AI SDK dependencies installed"
fi

# ── Native host ──
step "5/6" "Installing native host"
dim "This lets Chrome talk to your local vault — no network access required"
dim "What it does: registers a JSON manifest with Chrome that points to jarvis-host.py"
dim "What it does NOT do: install anything system-wide or require sudo"

HOST_MANIFEST_DIR=""
if [[ "$OS" == "mac" ]]; then
  HOST_MANIFEST_DIR="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
  # Also support Chromium
  CHROMIUM_DIR="$HOME/Library/Application Support/Chromium/NativeMessagingHosts"
elif [[ "$OS" == "linux" ]]; then
  HOST_MANIFEST_DIR="$HOME/.config/google-chrome/NativeMessagingHosts"
  CHROMIUM_DIR="$HOME/.config/chromium/NativeMessagingHosts"
fi

mkdir -p "$HOST_MANIFEST_DIR"
[[ -n "$CHROMIUM_DIR" ]] && mkdir -p "$CHROMIUM_DIR"

WRAPPER_SCRIPT="$HOME/.local/bin/mindgrift-host"
mkdir -p "$(dirname "$WRAPPER_SCRIPT")"
cat > "$WRAPPER_SCRIPT" << WRAPPER_EOF
#!/usr/bin/env bash
exec "$VENV_DIR/bin/python" "$EXT_DIR/jarvis-host.py" "\$@"
WRAPPER_EOF
chmod +x "$WRAPPER_SCRIPT"

MANIFEST_JSON=$(cat <<MANIFEST_EOF
{
  "name": "com.mindgrift.host",
  "description": "mindgrift native host",
  "path": "$WRAPPER_SCRIPT",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://*/"]
}
MANIFEST_EOF
)

echo "$MANIFEST_JSON" > "$HOST_MANIFEST_DIR/com.mindgrift.host.json"
[[ -n "$CHROMIUM_DIR" ]] && echo "$MANIFEST_JSON" > "$CHROMIUM_DIR/com.mindgrift.host.json"

ok "Native host registered"
dim "Manifest path: $HOST_MANIFEST_DIR/com.mindgrift.host.json"

# ── Config ──
step "6/6" "Configuration"

CONFIG_FILE="$EXT_DIR/jarvis-host.py"
if [[ -f "$CONFIG_FILE" ]]; then
  echo ""
  echo -e "  ${BOLD}Which AI provider will you use?${RESET}"
  echo -e "  ${GREEN}1${RESET}) Google Gemini   ${DIM}(free — 1,500 req/day)${RESET}"
  echo -e "  ${GREEN}2${RESET}) Groq            ${DIM}(free — 14,400 req/day, fast)${RESET}"
  echo -e "  ${GREEN}3${RESET}) GitHub Models   ${DIM}(free with GitHub account)${RESET}"
  echo -e "  ${GREEN}4${RESET}) Anthropic Claude${DIM}(\$5 credit for new accounts)${RESET}"
  echo -e "  ${GREEN}5${RESET}) Ollama          ${DIM}(100% local, no key needed)${RESET}"
  echo -e "  ${DIM}6) Skip — I'll configure manually${RESET}"
  echo ""
  read -rp "  Choice [1-6]: " PROVIDER_CHOICE

  case "$PROVIDER_CHOICE" in
    1)
      echo ""
      echo -e "  ${DIM}Get your free Gemini key at: aistudio.google.com → Get API Key → Create API key${RESET}"
      echo -e "  ${DIM}Key starts with: AIzaSy${RESET}"
      read -rsp "  Paste your Gemini key (hidden): " GEMINI_KEY; echo ""
      if [[ -n "$GEMINI_KEY" ]]; then
        sed -i.bak "s|^PROVIDER.*|PROVIDER = \"google\"|" "$CONFIG_FILE"
        sed -i.bak "s|^GOOGLE_API_KEY.*|GOOGLE_API_KEY = \"$GEMINI_KEY\"|" "$CONFIG_FILE"
        sed -i.bak "s|^MODEL.*|MODEL = \"gemini-2.0-flash-lite\"|" "$CONFIG_FILE"
        rm -f "$CONFIG_FILE.bak"
        ok "Gemini configured"
      fi ;;
    2)
      echo ""
      echo -e "  ${DIM}Get your free Groq key at: console.groq.com → API Keys → Create API Key${RESET}"
      read -rsp "  Paste your Groq key (hidden): " GROQ_KEY; echo ""
      if [[ -n "$GROQ_KEY" ]]; then
        sed -i.bak "s|^PROVIDER.*|PROVIDER = \"groq\"|" "$CONFIG_FILE"
        sed -i.bak "s|^GROQ_API_KEY.*|GROQ_API_KEY = \"$GROQ_KEY\"|" "$CONFIG_FILE"
        sed -i.bak "s|^MODEL.*|MODEL = \"llama-3.1-8b-instant\"|" "$CONFIG_FILE"
        rm -f "$CONFIG_FILE.bak"
        ok "Groq configured"
      fi ;;
    3)
      echo ""
      echo -e "  ${DIM}Get your GitHub token at: github.com/settings/personal-access-tokens/new${RESET}"
      echo -e "  ${DIM}Token starts with: github_pat_${RESET}"
      read -rsp "  Paste your GitHub token (hidden): " GH_TOKEN; echo ""
      if [[ -n "$GH_TOKEN" ]]; then
        sed -i.bak "s|^PROVIDER.*|PROVIDER = \"github\"|" "$CONFIG_FILE"
        sed -i.bak "s|^GITHUB_TOKEN.*|GITHUB_TOKEN = \"$GH_TOKEN\"|" "$CONFIG_FILE"
        sed -i.bak "s|^MODEL.*|MODEL = \"gpt-4o-mini\"|" "$CONFIG_FILE"
        rm -f "$CONFIG_FILE.bak"
        ok "GitHub Models configured"
      fi ;;
    4)
      echo ""
      echo -e "  ${DIM}Get your Claude key at: console.anthropic.com → API Keys → Create Key${RESET}"
      read -rsp "  Paste your Anthropic key (hidden): " ANT_KEY; echo ""
      if [[ -n "$ANT_KEY" ]]; then
        sed -i.bak "s|^PROVIDER.*|PROVIDER = \"anthropic\"|" "$CONFIG_FILE"
        sed -i.bak "s|^ANTHROPIC_API_KEY.*|ANTHROPIC_API_KEY = \"$ANT_KEY\"|" "$CONFIG_FILE"
        sed -i.bak "s|^MODEL.*|MODEL = \"claude-haiku-4-5-20251001\"|" "$CONFIG_FILE"
        rm -f "$CONFIG_FILE.bak"
        ok "Anthropic configured"
      fi ;;
    5)
      sed -i.bak "s|^PROVIDER.*|PROVIDER = \"ollama\"|" "$CONFIG_FILE"
      sed -i.bak "s|^MODEL.*|MODEL = \"llama3.2\"|" "$CONFIG_FILE"
      rm -f "$CONFIG_FILE.bak"
      ok "Ollama configured — make sure Ollama is running: ollama serve"
      ;;
    *) info "Skipping — edit $CONFIG_FILE manually" ;;
  esac
fi

# ── Done ──
echo ""
echo -e "${GREEN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "${GREEN}${BOLD}  ✓ mindgrift installed!${RESET}"
echo -e "${GREEN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo ""
echo -e "${BOLD}Next step: load the extension in Chrome${RESET}"
echo ""
echo -e "  1. Open Chrome and go to: ${CYAN}chrome://extensions${RESET}"
echo -e "  2. Toggle ${BOLD}Developer mode${RESET} ON (top right)"
echo -e "  3. Click ${BOLD}Load unpacked${RESET}"
echo -e "  4. Select: ${DIM}$EXT_DIR${RESET}"
echo ""
echo -e "  Then press ${BOLD}Cmd+Shift+Y${RESET} (Mac) or ${BOLD}Ctrl+Shift+Y${RESET} (Linux) on any page."
echo ""
echo -e "  Full guide: ${CYAN}https://mindgrift.1real.ai/local-setup.html${RESET}"
echo -e "  Free API key: ${CYAN}https://mindgrift.1real.ai/guide.html${RESET}"
echo ""
