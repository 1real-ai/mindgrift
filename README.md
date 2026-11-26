# mindgrift

**English** | [Português (Brasil)](README.pt-BR.md)

**Your browser's second brain**

> **What is mindgrift?** mindgrift is an open-source Chrome extension with a small local Python helper. Press `Cmd+Shift+Y` on any web page to ask an AI about it. It also searches your own folder of Markdown or Obsidian notes (your "vault"), so the answers reflect what you already know. Choose where your data goes: fully local, your own API keys, or (planned) hosted and encrypted.

🔒 **Choose your trust level:** 100% local | BYO keys | Hosted encrypted

**Quick facts**

| | |
|---|---|
| Licence | MIT |
| Works on | macOS, Windows & Linux + Chrome + Python 3.9+ (100% native) |
| Cost | Free software. With your own key you pay only your AI provider. A local model via Ollama costs nothing. |
| Your notes | A folder on your own computer |
| Hosted version | Planned (Level 3, $9/month). Not available yet. |
| Built for | People and UK small businesses who want control over where their data goes |
| Site | [mindgrift.1real.ai](https://mindgrift.1real.ai) |

![The mindgrift side panel filling in a contact form step by step](landing/assets/demo-fill-en.gif)

*Real screenshots of the extension running in Chrome: the side panel plans six steps and fills in a test contact form.*

---

## What It Does

- **`Cmd+Shift+Y`** on any page → sidebar opens
- Ask questions → Claude reads page + searches your vault
- **`/fill`** → fill the form from your `COMPANY_PROFILE`, stops before submit
- **`/capture`** → saves to vault
- **`/note <text>`** → appends to `notes.md`
- **`/search <term>`** → greps vault

Cross-references every query with your Obsidian/Markdown vault. Claude knows what you knew yesterday.

---

## ⚠️ Before You Start

The extension requires:
1. **macOS, Windows, or Linux** (1-click native install)
2. **Python 3.9+**
3. **Local vault** (Obsidian, Markdown folder, or similar at `~/vault/` by default)
4. **LLM** (Ollama local, or API keys for Claude/OpenAI/Gemini—your choice)

If you don't have a vault, start with an empty `~/vault/` folder—the extension will create notes there.

## Trust Levels

### 🔒 Level 1: Paranoid (100% Local)

Everything on your Mac. Zero network calls (except to your chosen LLM).

```
Browser → Native Host (Python) → Your Vault (local) → Ollama/LM Studio
```

**Cost:** Free  
**Your data:** `~/vault/`  
**Our access:** Zero

---

### 🔑 Level 2: BYO Keys

Vault stays local. Use your API keys.

```
Browser → Native Host → Your Vault (local) → OpenAI/Anthropic/Gemini (your keys)
```

**Cost:** Free + your LLM costs  
**Your data:** Local vault → Your LLM (direct API)  
**Our access:** Zero (we're not in the middle)

---

### ☁️ Level 3: Hosted (Coming Dec 2026)

Encrypted sync. You pick storage.

```
Browser → mindgrift API → Your Drive/OneDrive (encrypted) → Your LLM
```

**Cost:** $9/mo (includes 1k Haiku queries)  
**Your data:** Encrypted in YOUR Google Drive/OneDrive  
**Our access:** Can't decrypt (key in YOUR keychain)

---

## Install (Level 1 & 2)

![Animated walkthrough of the six install steps](landing/assets/install-walkthrough-en.gif)

*The six install steps, from our [local setup guide](https://mindgrift.1real.ai/local-setup.html). These are screenshots of the guide pages, not of the extension itself.*

### Prerequisites

- Python 3.9+
- boto3: `pip3 install boto3`
- Vault: Obsidian or Markdown folder (defaults to `~/vault/`)

### 1. Clone

```bash
git clone https://github.com/1real-ai/mindgrift.git
cd mindgrift
```

### 2. Install Native Host

- **macOS / Linux:**
  ```bash
  ./install.sh
  ```
- **Windows (100% Native, no WSL needed):**
  Double-click `install.bat` (or run `install.bat` in CMD/PowerShell). This automatically creates the launcher and registers `com.jarvis.host` in your Windows Registry (`HKCU`).

### 3. Configure LLM

Need a free API key first? The [API key guide](https://mindgrift.1real.ai/guide.html) walks you through Google Gemini, GitHub Models, Groq and Anthropic, and tests your key live.

![Animated tour of the API key guide](landing/assets/api-key-wizard-en.gif)


**Option A: Local (Ollama)**

```bash
# Install Ollama
brew install ollama

# Pull model
ollama pull llama3.2

# Edit jarvis-host.py
# Change MODEL_ID to "llama3.2"
# Change call_bedrock() to call ollama API (localhost:11434)
```

**Option B: AWS Bedrock**

```bash
# Create IAM user with Bedrock access
aws iam create-user --user-name mindgrift
aws iam attach-user-policy --user-name mindgrift \
  --policy-arn arn:aws:iam::aws:policy/AmazonBedrockFullAccess

# Create access key
aws iam create-access-key --user-name mindgrift

# Add to ~/.aws/credentials
[mindgrift]
aws_access_key_id = AKIA...
aws_secret_access_key = ...
region = us-east-1
```

Set env vars (add to `~/.zshrc`):
```bash
export MINDGRIFT_AWS_PROFILE="mindgrift"
export MINDGRIFT_AWS_REGION="us-east-1"
export MINDGRIFT_MODEL="us.anthropic.claude-sonnet-4-5-20250929-v1:0"
```

**Option C: OpenAI/Anthropic**

Edit `jarvis-host.py` to call OpenAI/Anthropic API instead of Bedrock.

### 4. Load Extension in Chrome

1. Open `chrome://extensions`
2. Enable "Developer mode" (top right)
3. Click "Load unpacked"
4. Select the `mindgrift` folder you cloned
5. Copy the extension ID (e.g., `opiefdoineaodmpdajhehjdfkamlihgh`)

### 5. Fix Native Host Permissions

```bash
nano ~/Library/Application\ Support/Google/Chrome/NativeMessagingHosts/com.jarvis.host.json
```

Replace `allowed_origins` with your extension ID:

```json
{
  "name": "com.jarvis.host",
  "description": "mindgrift Native Host",
  "path": "/path/to/mindgrift/jarvis-host.py",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://YOUR_EXTENSION_ID_HERE/"
  ]
}
```

### 6. Test

Open any page → Press `Cmd+Shift+Y` → Sidebar opens

Type: "What is this page about?"

---

## Usage

### Keyboard Shortcuts

- **`Cmd+Shift+Y`** — Toggle sidebar

### Vision Modes

- **👁️ Vision (cheap)** — DOM snapshot, extracts visible text (~$0.015/query)
- **📸 Photo (expensive)** — Screenshot + vision API (~$0.08/query)

### Commands

Type in chat:

- **`/capture`** — Saves the page to `web-clips.md` in your vault folder
- **`/note <text>`** — Appends a dated line to `notes.md` in your vault folder
- **`/search <term>`** — Greps vault for term

### Context

- **Selected text** → Asks about selection
- **No selection** → Asks about whole page + searches vault

---

## Architecture

```
┌──────────────┐
│  Chrome Tab  │
│ (any page)   │
└──────┬───────┘
       │ Cmd+Shift+Y
       ↓
┌──────────────┐      Native         ┌─────────────┐
│   Sidebar    │ ←─── Messaging ───→ │ Python Host │
│   (JS/CSS)   │                     │ jarvis-host │
└──────────────┘                     └──────┬──────┘
                                            │
                                   ┌────────┼────────┐
                                   ↓        ↓        ↓
                               Your Vault  LLM    Memory
                               (local MD)         Search
```

**Files:**

- `manifest.json` — Extension config
- `content.js` — Injects sidebar, captures context
- `background.js` — Bridges extension ↔ native host
- `sidebar.css` — Dark theme
- `jarvis-host.py` — Python bridge (vault + LLM)

---

## Security

### Where Your Data Lives

**Level 1 (Local):**
- Everything on your Mac
- Zero network calls to us
- Audit: read `jarvis-host.py` — no `1real.ai` calls

**Level 2 (BYO Keys):**
- Vault never uploaded
- Direct API calls to OpenAI/Anthropic (your keys)
- We're not in the middle

**Level 3 (Hosted, coming Dec 2026):**
- AES-256 client-side encryption
- Key stored in YOUR keychain
- Designed so the hosted service only stores encrypted data

Full security model: [mindgrift.1real.ai/security](https://mindgrift.1real.ai/security.html)

---

## Troubleshooting

### Sidebar doesn't open

1. Check extension loaded: `chrome://extensions`
2. Check native host: `cat ~/Library/Application\ Support/Google/Chrome/NativeMessagingHosts/com.jarvis.host.json`
3. Verify extension ID matches `allowed_origins`

### "Specified native messaging host not found"

Native host manifest wrong. Run:

```bash
./show-extension-id.sh
```

Follow prompts to update manifest.

### "No module named 'boto3'"

```bash
pip3 install boto3
```

### Messages don't get responses

Check logs:

```bash
tail -f /tmp/jarvis-host.log
```

---

## Costs (Level 2: BYO Keys)

### Bedrock (AWS)

- Sonnet 4.5: $3/M input tokens, $15/M output
- Typical query: 5k tokens ≈ **$0.075**
- Vision query: 10k tokens ≈ **$0.15**

### OpenAI

- GPT-4: $10/M input, $30/M output
- Typical query ≈ **$0.20**

### Anthropic

- Claude Sonnet: $3/M input, $15/M output
- Typical query ≈ **$0.09**

**Economic vision** (DOM snapshot) is 5x cheaper than screenshot.

---

## vs Claude Chrome Extension

| Feature | Claude Chrome | mindgrift |
|---|---|---|
| **Data stays local?** | ❌ All to Anthropic | ✓ Level 1 = 100% local |
| **BYO keys?** | ❌ Claude PRO only | ✓ Any LLM |
| **Vault integration?** | ❌ | ✓ Obsidian/Markdown |
| **Open source?** | ❌ | ✓ Full stack |
| **Choose storage?** | ❌ | ✓ Drive/OneDrive/local |
| **Economic vision?** | ❌ | ✓ DOM snapshot 5x cheaper |

---

## For UK small businesses

mindgrift is designed so that you decide where client, staff and project information goes:

- **Level 1 (100% local)** keeps your notes and questions on your own computer, which may help you limit where personal data is processed.
- **Level 2 (your own keys)** sends only the page text and relevant notes for a question, straight to the AI provider you chose, using your own account. We are not in the middle.
- You can read the code, see exactly what is sent, and keep working notes in plain Markdown files you already own.

This is general information, not legal advice. Whether a particular use meets UK GDPR depends on your circumstances. See the [ICO's guidance](https://ico.org.uk/for-organisations/) or ask a qualified adviser.

---

## FAQ

**What is mindgrift?**
An open-source Chrome extension with a local Python helper. Press `Cmd+Shift+Y` on any page to ask an AI about it, with answers that also draw on your own Markdown or Obsidian notes.

**Is it free?**
Levels 1 and 2 are free, MIT-licensed software. With your own API key you pay only your AI provider, and a local model through Ollama costs nothing. Level 3 (hosted, planned at $9/month) is not available yet.

**Where is my data stored?**
In Levels 1 and 2 your notes stay in a folder on your own computer. In Level 2, the page text and relevant notes go straight to the AI provider you chose, using your key. Our servers are not in that path.

**Can a UK small business use it with client information?**
Level 1 keeps everything on your own machine, which may help limit where client and staff information goes. Whether a use meets UK GDPR depends on your circumstances. This is not legal advice; check the ICO's guidance or ask a qualified adviser.

**Which AI models can I use?**
A local model through Ollama, or your own API key. The [key guide](https://mindgrift.1real.ai/guide.html) covers Google Gemini, GitHub Models, Groq and Anthropic. AWS Bedrock is described above.

**What do I need to run it?**
A computer (Mac, Windows, or Linux) with Chrome, Python 3.9 or newer, and a folder for your notes.

**How do I install it?**
Follow the [local setup guide](https://mindgrift.1real.ai/local-setup.html), or see the Install section above.

**How much does each question cost with my own key?**
Roughly $0.01 with a text snapshot of the page and roughly $0.08 with a screenshot. These are estimates; provider prices change.

**How is it different from the Claude Chrome extension?**
You pick your own AI provider or run a local model, it searches your local notes, and it is open source under the MIT licence.

---

## Roadmap

- [x] Level 1 & 2 (self-hosted)
- [x] Chrome extension + native host
- [x] Vault integration
- [x] Economic vision (DOM snapshot)
- [x] Security model documentation
- [ ] Level 3 (hosted, encrypted)
- [ ] Firefox extension
- [ ] Team vaults
- [ ] Mobile app

---

## Contributing

PRs welcome. Open source, no tracking, no bullshit.

1. Fork repo
2. Create branch: `git checkout -b feature/your-thing`
3. Commit: `git commit -m 'Add your thing'`
4. Push: `git push origin feature/your-thing`
5. Open PR

---

## License

MIT

---

## Links

- **Landing:** [mindgrift.1real.ai](https://mindgrift.1real.ai)
- **Security:** [mindgrift.1real.ai/security](https://mindgrift.1real.ai/security.html)
- **GitHub:** [github.com/1real-ai/mindgrift](https://github.com/1real-ai/mindgrift)
- **Company:** [1REAL.ai](https://1real.ai)

---

Built by [1REAL.ai](https://1real.ai) • Made for power users who remember everything
