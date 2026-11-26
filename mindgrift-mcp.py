#!/Library/Frameworks/Python.framework/Versions/3.12/bin/python3 -B
"""
Mindgrift 2.0 Local MCP Server Bridge (stdio JSON-RPC 2.0)
Exposes your authenticated Chrome session to AI agents via the MCP protocol.

Tools:
- browser_snapshot: Read active Chrome tab URL, title, and interactive A11y elements.
- browser_act: Execute or queue a browser action (click, set_text, select, scroll, navigate) with safety checks.
- browser_upload: Queue a low-level CDP file upload (`DOM.setFileInputFiles`).
"""
import os
import sys

# Ensure we run under Python 3.10+ (macOS GUI apps launch with system Python 3.9 in PATH)
if sys.version_info < (3, 10):
    for candidate in [
        "/Library/Frameworks/Python.framework/Versions/3.12/bin/python3",
        "/usr/local/bin/python3",
        "/opt/homebrew/bin/python3",
    ]:
        if os.path.exists(candidate):
            os.execv(candidate, [candidate, "-B", __file__] + sys.argv[1:])

# Never write __pycache__ inside the Chrome extension folder
sys.dont_write_bytecode = True

import json
import os
import re
import subprocess
import time
from pathlib import Path

import tempfile
STATE_FILE = Path(tempfile.gettempdir()) / "mindgrift-browser-state.json"
QUEUE_FILE = Path(tempfile.gettempdir()) / "mindgrift-action-queue.json"

BLOCKED_DOMAINS = [
    "itau.com.br", "bradesco.com.br", "nubank.com.br", "bb.com.br",
    "santander.com.br", "caixa.gov.br", "bancointer.com.br", "c6bank.com.br",
    "btgpactual.com", "mercadopago.com.br", "picpay.com", "paypal.com",
    "wise.com", "revolut.com", "gov.br", "receita.fazenda.gov.br",
]
SENSITIVE_RE = re.compile(r"password|passcode|cvv|cvc|security code|verification code|token|pin|card number|senha|código", re.IGNORECASE)
SUBMIT_RE = re.compile(r"\b(submit|enviar|confirmar|confirm|pagar|pay|apply|finalizar|comprar|buy)\b", re.IGNORECASE)

COMPANY_PROFILE = {
    "company_name": "Your Company",
    "company_number": "",
    "website": "https://example.com",
    "email": "contact@example.com",
    "founder_name": "Your Name",
    "role": "Operator",
    "country": "Your Country",
    "city": "Your City",
    "postal_code": "",
    "address": "",
}


def is_blocked_domain(url_or_host):
    if not url_or_host:
        return False
    host = str(url_or_host).lower().strip()
    if "://" in host:
        host = host.split("://", 1)[1]
    host = host.split("/", 1)[0].split(":", 1)[0]
    return any(host == d or host.endswith("." + d) for d in BLOCKED_DOMAINS)


def get_chrome_active_tab():
    """Read active tab URL and title from Google Chrome via osascript, fallback to cached state."""
    if STATE_FILE.exists():
        try:
            data = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            if time.time() - data.get("updated_at", 0) < 60:
                return data
        except Exception:
            pass

    try:
        script = (
            'tell application "Google Chrome" to if (count of windows) > 0 then '
            'return (URL of active tab of front window) & "\\n" & (title of active tab of front window)'
        )
        res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=3)
        lines = (res.stdout or "").strip().splitlines()
        if len(lines) >= 2:
            return {"url": lines[0].strip(), "title": lines[1].strip(), "a11yTree": "", "elements": []}
    except Exception:
        pass
    return {"url": "", "title": "", "a11yTree": "", "elements": []}


def enqueue_action(action_obj):
    queue = []
    if QUEUE_FILE.exists():
        try:
            queue = json.loads(QUEUE_FILE.read_text(encoding="utf-8"))
            if not isinstance(queue, list):
                queue = []
        except Exception:
            queue = []
    item = {
        "id": f"mcp-{int(time.time() * 1000)}",
        "created_at": time.time(),
        "action": action_obj,
    }
    queue.append(item)
    QUEUE_FILE.write_text(json.dumps(queue[-50:], ensure_ascii=False, indent=2), encoding="utf-8")
    return item


TOOLS = [
    {
        "name": "browser_snapshot",
        "description": "Read the active Chrome tab URL, title, and semantic A11y snapshot ([ref=e1], [ref=e2]...).",
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "browser_act",
        "description": "Execute or queue a browser action (click, set_text, select, scroll, navigate) on the active Chrome tab with stop-before-submit policy checks.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {
                    "type": "string",
                    "enum": ["click", "set_text", "select", "scroll", "navigate", "key"],
                    "description": "Action type to run",
                },
                "ref": {"type": "string", "description": "Element reference ID from snapshot, e.g. e1, e2"},
                "selector": {"type": "string", "description": "Optional CSS selector fallback"},
                "text": {"type": "string", "description": "Text to type or button text"},
                "value": {"type": "string", "description": "Select option value"},
                "url": {"type": "string", "description": "URL for navigate action"},
                "useCdp": {"type": "boolean", "description": "Use low-level chrome.debugger CDP input events"},
            },
            "required": ["action"],
        },
    },
    {
        "name": "browser_upload",
        "description": "Attach a local file to a file input ([ref=eN] or selector) using low-level CDP DOM.setFileInputFiles.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "ref": {"type": "string", "description": "Target file input ref (e.g. e4)"},
                "selector": {"type": "string", "description": "CSS selector fallback (default input[type=file])"},
                "file_path": {"type": "string", "description": "Absolute path to file on disk"},
            },
            "required": ["file_path"],
        },
    },
]


def handle_tool_call(name, arguments):
    arguments = arguments or {}
    tab = get_chrome_active_tab()
    current_url = tab.get("url", "")

    if name == "browser_snapshot":
        return {
            "content": [
                {
                    "type": "text",
                    "text": json.dumps(
                        {
                            "ok": True,
                            "url": current_url,
                            "title": tab.get("title", ""),
                            "elementCount": len(tab.get("elements") or []),
                            "a11yTree": tab.get("a11yTree") or "Open the mindgrift side panel and click 🎯 Snapshot to sync the [ref=eN] refs of the current tab.",
                        },
                        ensure_ascii=False,
                        indent=2,
                    ),
                }
            ]
        }

    if name == "browser_act":
        target_url = arguments.get("url") or current_url
        if is_blocked_domain(target_url):
            return {
                "isError": True,
                "content": [{"type": "text", "text": f"Blocked: protected domain ({target_url})."}],
            }
        target_desc = " ".join(str(arguments.get(k, "")) for k in ("ref", "selector", "text", "value"))
        if SENSITIVE_RE.search(target_desc):
            return {
                "isError": True,
                "content": [{"type": "text", "text": "Blocked: sensitive field (password/CVV/token/card number)."}],
            }
        needs_approval = bool(arguments.get("action") == "click" and SUBMIT_RE.search(target_desc))
        queued = enqueue_action({**arguments, "needs_approval": needs_approval})
        return {
            "content": [
                {
                    "type": "text",
                    "text": json.dumps(
                        {
                            "ok": True,
                            "queued": queued["id"],
                            "needs_approval": needs_approval,
                            "action": arguments,
                        },
                        ensure_ascii=False,
                    ),
                }
            ]
        }

    if name == "browser_upload":
        file_path = arguments.get("file_path", "")
        if not file_path or not os.path.exists(os.path.expanduser(file_path)):
            return {
                "isError": True,
                "content": [{"type": "text", "text": f"File not found: {file_path}"}],
            }
        queued = enqueue_action(
            {
                "action": "upload_file",
                "ref": arguments.get("ref"),
                "selector": arguments.get("selector") or 'input[type="file"]',
                "files": [os.path.expanduser(file_path)],
                "needs_approval": True,
            }
        )
        return {
            "content": [
                {
                    "type": "text",
                    "text": json.dumps({"ok": True, "queued": queued["id"], "file": file_path}, ensure_ascii=False),
                }
            ]
        }

    return {
        "isError": True,
        "content": [{"type": "text", "text": f"Unknown tool: {name}"}],
    }


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:
            continue

        method = req.get("method")
        req_id = req.get("id")

        if method == "initialize":
            resp = {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {"tools": {}},
                    "serverInfo": {"name": "mindgrift-browser-mcp", "version": "2.0.0"},
                },
            }
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()
        elif method == "notifications/initialized":
            continue
        elif method == "tools/list":
            resp = {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {"tools": TOOLS},
            }
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()
        elif method == "tools/call":
            params = req.get("params") or {}
            result = handle_tool_call(params.get("name"), params.get("arguments"))
            resp = {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": result,
            }
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()
        elif req_id is not None:
            resp = {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {},
            }
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
