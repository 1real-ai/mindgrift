# Contributing to Mindgrift

**English** | [Português (Brasil)](CONTRIBUTING.pt-BR.md)

## Quick Setup

```bash
# 1. Clone
git clone https://github.com/1real-ai/mindgrift.git
cd mindgrift

# 2. Install Python deps
pip3 install boto3

# 3. Configure AWS credentials
# Use the access key you received privately (never commit it):
aws configure --profile mindgrift
# Enter: Access Key ID, Secret Access Key, Region: us-east-1
# Windows: run install.bat instead of ./install.sh

# 4. Set env vars (add to ~/.zshrc)
export MINDGRIFT_VAULT="$HOME/vault"
export MINDGRIFT_AWS_PROFILE="mindgrift"
export MINDGRIFT_MODEL="us.anthropic.claude-haiku-4-5-20251001-v1:0"

# 5. Create vault if you don't have one
mkdir -p ~/vault

# 6. Install native host
chmod +x install.sh fix-native-host.sh jarvis-host.py
./install.sh

# 7. Load extension in Chrome
# chrome://extensions → Developer mode → Load unpacked → select this folder

# 8. Test
# Cmd+Shift+Y on any page
```

## Making Changes

```bash
# Create feature branch
git checkout -b feat/your-thing

# Edit, test locally (Cmd+Shift+Y, check /tmp/jarvis-host.log)

# Commit
git add -A
git commit -m "feat: description of change"

# Push + PR
git push origin feat/your-thing
# Open PR on GitHub
```

## Branch Naming

- `feat/` — new feature
- `fix/` — bug fix
- `docs/` — documentation only

## Key Files

| File | What it does |
|---|---|
| `jarvis-host.py` | Python native host — LLM calls, vault search, browser actions |
| `content.js` | Injected into every page — captures DOM, sidebar UI |
| `background.js` | Service worker — bridges extension ↔ native host |
| `manifest.json` | Chrome extension config |
| `sidebar.css` | Sidebar styling |
| `sidepanel.html` | Side panel HTML |

## Environment Variables

| Var | Default | What |
|---|---|---|
| `MINDGRIFT_VAULT` | `~/vault` | Path to your Markdown vault |
| `MINDGRIFT_AWS_PROFILE` | `mindgrift` | AWS CLI profile name |
| `MINDGRIFT_AWS_REGION` | `us-east-1` | AWS region for Bedrock |
| `MINDGRIFT_MODEL` | `us.anthropic.claude-haiku-4-5-*` | Bedrock model ID |

## Logs

```bash
tail -f /tmp/jarvis-host.log
```
