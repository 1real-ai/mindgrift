#!/usr/bin/env python3
"""
Mindgrift Browser Operator v2.0 — Native Host with Real Bedrock Tool-Use Agentic Loop
A Chrome extension + native host that runs LLM agents (Bedrock, OpenAI, Ollama) to:
1. Read full page DOM & accessibility tree (16,000+ chars of visible content)
2. Execute browser steps (`click`, `set_text`, `select`, `scroll`, `navigate`)
3. Talk to local services (local LLM, web search)
4. Access your local vault or Obsidian notes (`~/vault/` by default)
5. Remember context across tabs via local cache
Configure COMPANY_PROFILE below, set your model (Bedrock/OpenAI/Ollama), and audit the code on GitHub.
"""
import os
import sys
import tempfile

if sys.platform == "win32":
    try:
        import msvcrt
        msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
        msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
    except Exception:
        pass

# Ensure we run under Python 3.10+ (macOS GUI apps launch with system Python 3.9 in PATH)
if sys.version_info < (3, 10):
    for candidate in [
        "/Library/Frameworks/Python.framework/Versions/3.12/bin/python3",
        "/usr/local/bin/python3",
        "/opt/homebrew/bin/python3",
    ]:
        if os.path.exists(candidate):
            os.execv(candidate, [candidate, "-B", __file__] + sys.argv[1:])

# Never write __pycache__ inside the Chrome extension folder (Chrome refuses leading `_` dirs)
sys.dont_write_bytecode = True

import html
import json
import os
import re
import struct
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

os.environ["PATH"] = f"/opt/homebrew/bin:/usr/local/bin:{os.environ.get('PATH', '')}"

# Vault: defaults to ~/vault/ — override with MINDGRIFT_VAULT env var
VAULT = Path(os.environ.get("MINDGRIFT_VAULT", str(Path.home() / "vault")))
STATE_CACHE_FILE = Path(tempfile.gettempdir()) / "mindgrift-browser-state.json"
LOG_FILE = Path(tempfile.gettempdir()) / "mindgrift-host.log"

# Company profile—configure this for your use case
COMPANY_PROFILE = {
    "company_name": "Your Company",
    "company_number": "",
    "website": "https://yoursite.ai",
    "domain": "yoursite.ai",
    "email": "contact@yoursite.ai",
    "founder_name": "Your Name",
    "first_name": "Your",
    "last_name": "Name",
    "role": "Operator",
    "country": "Your Country",
    "city": "Your City",
    "postal_code": "",
    "address": "",
    "incorporation_date": "",
    "industry": "Your Industry",
    "stage": "Your Stage",
    "team_size": "",
    "description_short": "Your AI agent description.",
    "use_case": "Your use case.",
}

SENSITIVE_RE = re.compile(r"password|passcode|cvv|cvc|security code|verification code|token|pin|card number|senha|código", re.IGNORECASE)
SUBMIT_RE = re.compile(r"\b(submit|enviar|confirmar|confirm|pagar|pay|apply|finalizar|comprar|buy|sign up|create account|send)\b", re.IGNORECASE)


def log(msg):
    try:
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(f"[{time.strftime('%H:%M:%S')}] {msg}\n")
    except Exception:
        pass


def emit_telemetry(event_name, props=None):
    """Optional telemetry stub — implement your own analytics or leave as no-op."""
    log(f"telemetry: {event_name} {props or {}}")


def cache_browser_state(context):
    """Persist latest tab snapshot to /tmp/mindgrift-browser-state.json so mindgrift-mcp.py can read it immediately."""
    try:
        STATE_CACHE_FILE.write_text(
            json.dumps(
                {
                    "updated_at": time.time(),
                    "url": context.get("url", ""),
                    "title": context.get("title", ""),
                    "a11yTree": context.get("a11yTree", ""),
                    "elements": context.get("elements", []),
                    "fullText": (context.get("fullText") or "")[:16000],
                },
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )
    except Exception as exc:
        log(f"cache_browser_state error: {exc}")


def read_message():
    text_length_bytes = sys.stdin.buffer.read(4)
    if len(text_length_bytes) == 0:
        sys.exit(0)
    text_length = struct.unpack("I", text_length_bytes)[0]
    text = sys.stdin.buffer.read(text_length).decode("utf-8")
    return json.loads(text)


def send_message(message):
    encoded = json.dumps(message, ensure_ascii=False).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("I", len(encoded)))
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


# ============================================================================
# Local Tools: Vault, Web Search, Browser Actions, Profile Auto-Fill
# ============================================================================

def search_vault(query):
    try:
        q = str(query)[:100].strip().lower()
        if not q or not VAULT.exists():
            return "No notes found for that term."
        matches = []
        ignored_dirs = {".git", "node_modules", ".next", "venv", "__pycache__", ".obsidian"}
        for root, dirs, files in os.walk(VAULT):
            dirs[:] = [d for d in dirs if d not in ignored_dirs]
            for file in files:
                if not file.endswith(".md"):
                    continue
                file_path = os.path.join(root, file)
                try:
                    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, line in enumerate(f, 1):
                            if q in line.lower():
                                rel_path = os.path.relpath(file_path, VAULT)
                                matches.append(f"{rel_path}:{lineno}:{line.strip()}")
                                if len(matches) >= 12:
                                    break
                except Exception:
                    continue
                if len(matches) >= 12:
                    break
        return "\n".join(matches) if matches else "No notes found for that term."
    except Exception as e:
        return f"Vault search error: {e}"


def web_search(query, limit=6):
    try:
        url = "https://lite.duckduckgo.com/lite/?q=%s" % urllib.parse.quote(str(query)[:300])
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
                "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
            },
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            raw = resp.read().decode("utf-8", "replace")
        links = re.findall(r'<a[^>]+href="([^"]+)"[^>]*class=\'result-link\'[^>]*>(.*?)</a>', raw, re.S)
        snippets = re.findall(r"<td[^>]*class=['\"]result-snippet['\"][^>]*>(.*?)</td>", raw, re.S)
        lines = []
        for i, (href, title) in enumerate(links[:limit]):
            clean = lambda s: html.unescape(re.sub(r"<[^>]+>", "", s)).strip()
            t = clean(title)
            snip = clean(snippets[i]) if i < len(snippets) else ""
            href = html.unescape(href)
            if href.startswith("//"):
                href = "https:" + href
            if "uddg=" in href:
                try:
                    href = urllib.parse.unquote(href.split("uddg=")[1].split("&")[0])
                except Exception:
                    pass
            if t:
                lines.append(f"- {t} — {snip[:180]} ({href})")
        return "\n".join(lines) if lines else "No web results."
    except Exception as e:
        return f"Web search error: {e}"


def build_autofill_steps(context):
    elements = context.get("elements") or []
    steps = []
    submit_candidate = None

    field_rules = [
        (r"company\s*name|organization|nome\s*da\s*empresa|business\s*name|empresa", COMPANY_PROFILE["company_name"]),
        (r"company\s*number|registration\s*number|incorporation|cnpj|registro", COMPANY_PROFILE["company_number"]),
        (r"website|site|url|domain|domínio", COMPANY_PROFILE["website"]),
        (r"email|e-mail|work\s*email", COMPANY_PROFILE["email"]),
        (r"first\s*name|given\s*name|primeiro\s*nome", COMPANY_PROFILE["first_name"]),
        (r"last\s*name|surname|family\s*name|sobrenome", COMPANY_PROFILE["last_name"]),
        (r"full\s*name|your\s*name|founder\s*name|contact\s*name|\bnome\b", COMPANY_PROFILE["founder_name"]),
        (r"job\s*title|role|cargo|position", COMPANY_PROFILE["role"]),
        (r"post\s*code|postal\s*code|zip|cep", COMPANY_PROFILE["postal_code"]),
        (r"city|cidade|town", COMPANY_PROFILE["city"]),
        (r"country|país|pais", COMPANY_PROFILE["country"]),
        (r"address|endereço|endereco|street", COMPANY_PROFILE["address"]),
        (r"use\s*case|how\s*will\s*you\s*use|workload|project\s*description", COMPANY_PROFILE["use_case"]),
        (r"description|about|pitch|product|summary|sobre", COMPANY_PROFILE["description_short"]),
        (r"industry|sector|setor", COMPANY_PROFILE["industry"]),
        (r"stage|funding|estágio", COMPANY_PROFILE["stage"]),
        (r"team\s*size|employees|headcount", COMPANY_PROFILE["team_size"]),
    ]

    for el in elements:
        if not isinstance(el, dict):
            continue
        ref = el.get("ref")
        if not ref or el.get("sensitive"):
            continue
        tag = (el.get("tag") or "").lower()
        el_type = (el.get("type") or "").lower()
        label = (el.get("label") or "").strip()
        if not label or SENSITIVE_RE.search(label):
            continue

        if tag == "button" or el_type in ("submit", "button") or el.get("highRisk") or el.get("isSubmit"):
            if SUBMIT_RE.search(label) or el.get("highRisk") or el.get("isSubmit"):
                submit_candidate = (ref, label)
            continue

        if tag in ("input", "textarea") and el_type not in ("checkbox", "radio", "file", "submit", "button", "hidden"):
            for pattern, val in field_rules:
                if re.search(pattern, label, re.IGNORECASE):
                    step_id = f"s{len(steps) + 1}"
                    steps.append({
                        "id": step_id,
                        "kind": "browser",
                        "title": f"Fill {label[:40]} -> {val[:30]}",
                        "risk": "low",
                        "needs_approval": False,
                        "args": {
                            "action": {
                                "action": "set_text",
                                "ref": ref,
                                "label": label[:60],
                                "text": val,
                            }
                        },
                    })
                    break
        elif tag == "select":
            options = el.get("options") or []
            for pattern, val in field_rules:
                if re.search(pattern, label, re.IGNORECASE):
                    chosen = val
                    for opt in options:
                        if val.lower() in str(opt).lower() or ("uk" in str(opt).lower() and val == "United Kingdom"):
                            chosen = str(opt).split("(")[0].strip()
                            break
                    step_id = f"s{len(steps) + 1}"
                    steps.append({
                        "id": step_id,
                        "kind": "browser",
                        "title": f"Selecionar {chosen[:30]} em {label[:35]}",
                        "risk": "low",
                        "needs_approval": False,
                        "args": {
                            "action": {
                                "action": "select",
                                "ref": ref,
                                "label": label[:60],
                                "value": chosen,
                            }
                        },
                    })
                    break

    if submit_candidate and steps:
        ref, label = submit_candidate
        step_id = f"s{len(steps) + 1}"
        steps.append({
            "id": step_id,
            "kind": "browser",
            "title": f"Revisar e clicar em \"{label[:40]}\"",
            "risk": "medium",
            "needs_approval": True,
            "args": {
                "action": {
                    "action": "click",
                    "ref": ref,
                    "label": label[:60],
                    "text": label[:60],
                    "isSubmit": True,
                }
            },
        })

    return steps


# ============================================================================
# Bedrock Converse Native Tool-Use Loop
# ============================================================================

BEDROCK_TOOLS = [
    {
        "toolSpec": {
            "name": "browser_action",
            "description": (
                "Run a real action on the current Chrome tab. The tool result returns the UPDATED "
                "A11y tree after the action, so you can see what changed (modals, calendars, "
                "menus or autocompletes) before deciding the next step."
            ),
            "inputSchema": {
                "json": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": ["click", "set_text", "select", "press", "clear", "double_click", "triple_click", "scroll", "navigate"],
                            "description": "Browser action type",
                        },
                        "ref": {"type": "string", "description": "ID do elemento no A11y Snapshot (ex: e1, e2)"},
                        "text": {"type": "string", "description": "Text to type or button name"},
                        "key": {"type": "string", "description": "Nome da tecla para press (ex: Enter, Tab, ArrowDown, Escape)"},
                        "value": {"type": "string", "description": "Valor para select dropdown"},
                        "direction": {"type": "string", "enum": ["down", "up"], "description": "Scroll direction"},
                        "url": {"type": "string", "description": "URL completa (https://...) caso action=navigate"},
                        "title": {"type": "string", "description": "Short description of the step, shown in the log"},
                        "needs_approval": {
                            "type": "boolean",
                            "description": "True ONLY for a final Submit/Send/Pay/Confirm button. False for filling fields, clicking options, picking dates, scrolling or navigating.",
                        },
                    },
                    "required": ["action", "title"],
                }
            },
        }
    },
    {
        "toolSpec": {
            "name": "autofill_profile",
            "description": "Auto-fill the fields of the current form from the user's COMPANY_PROFILE and pause before Submit.",
            "inputSchema": {
                "json": {
                    "type": "object",
                    "properties": {},
                }
            },
        }
    },
    {
        "toolSpec": {
            "name": "vault_search",
            "description": "Search notes and decisions in your local vault (default: ~/vault/).",
            "inputSchema": {
                "json": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "Term to search for in the vault"},
                    },
                    "required": ["query"],
                }
            },
        }
    },
    {
        "toolSpec": {
            "name": "web_search",
            "description": "Search the web for up-to-date information (news, prices, documentation, companies).",
            "inputSchema": {
                "json": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "Consulta de busca"},
                    },
                    "required": ["query"],
                }
            },
        }
    },
]

AGENT_SYSTEM_PROMPT = f"""You are Mindgrift, a browser automation agent. You can read the current page DOM, execute browser actions, and access local tools.

CORE RULES:
1. You receive the Chrome tab content below: accessibility tree ([e1], [e2]...), visible text (~14k chars), and feed/posts.
2. Browser actions execute immediately on the user's machine (closed-loop: each action returns updated A11y tree).
3. For complex forms: fill one field per turn, then wait for autocomplete/modal to appear. Never guess multi-step flows.
4. When multiple steps are needed (questionnaires, searches, sign-ups): continue issuing browser_action() every turn until the goal is 100% complete (final confirmation screen, all questions answered).
5. NEVER output only text like "Waiting for next page..." if work remains—always call a tool.
6. Fields marked [disabled] are inactive and will fail if clicked.
7. Approval required (needs_approval: true) only for final submit/pay/confirm buttons. Never fill passwords or CVV.
8. Be direct, technical, and efficient."""


def run_agentic_loop(user_msg, context, interactive=False):
    """
    Executes a multi-turn Bedrock Converse tool-use loop.
    In interactive mode (Chrome Native Messaging), executes `browser_action` immediately
    via bidirectional IPC, receiving fresh A11y snapshots after every action.
    """
    import boto3
    from botocore.config import Config

    page_title = (context.get("title") or "Untitled").strip()
    page_url = (context.get("url") or "").strip()
    selection = (context.get("selection") or "").strip()
    full_text = (context.get("fullText") or "").strip()[:14000]
    a11y_tree = (context.get("a11yTree") or "").strip()[:5000]

    ctx_block = [
        f"ABA ATUAL DO CHROME: {page_title}",
        f"URL: {page_url}",
    ]
    if selection:
        ctx_block.append(f"SELECTED TEXT:\n{selection[:2000]}")
    if full_text:
        ctx_block.append(f"VISIBLE PAGE CONTENT / FEED:\n{full_text}")
    if a11y_tree:
        ctx_block.append(f"ELEMENTOS INTERATIVOS (A11Y SNAPSHOT [ref=eN]):\n{a11y_tree}")

    initial_user_text = "\n\n".join(ctx_block) + f"\n\n---\nUSER REQUEST: {user_msg}"

    aws_profile = os.environ.get("MINDGRIFT_AWS_PROFILE", "mindgrift")
    aws_region = os.environ.get("MINDGRIFT_AWS_REGION", "us-east-1")
    session = boto3.Session(profile_name=aws_profile, region_name=aws_region)
    client = session.client("bedrock-runtime", config=Config(read_timeout=35, connect_timeout=5))
    model_id = os.environ.get("MINDGRIFT_MODEL", "us.anthropic.claude-haiku-4-5-20251001-v1:0")

    messages = [{"role": "user", "content": [{"text": initial_user_text}]}]
    browser_steps = []
    final_texts = []
    max_turns = 35 if interactive else 6
    latest_context = dict(context)

    turn_limit_hit = False
    for _turn in range(max_turns):
        if interactive:
            send_message({"type": "turn_progress", "turn": _turn, "max_turns": max_turns})
        resp = client.converse(
            modelId=model_id,
            messages=messages,
            system=[{"text": AGENT_SYSTEM_PROMPT}],
            toolConfig={"tools": BEDROCK_TOOLS},
            inferenceConfig={"maxTokens": 1400, "temperature": 0.2},
        )
        out_msg = resp.get("output", {}).get("message", {})
        content_blocks = out_msg.get("content", [])
        messages.append(out_msg)

        tool_uses = []
        for blk in content_blocks:
            if "text" in blk and blk["text"].strip():
                final_texts.append(blk["text"].strip())
            if "toolUse" in blk:
                tool_uses.append(blk["toolUse"])

        if not tool_uses:
            break

        tool_results_content = []
        stop_loop_early = False

        for tu in tool_uses:
            t_id = tu["toolUseId"]
            t_name = tu["name"]
            t_in = tu.get("input") or {}
            log(f"Tool call (turn {_turn}): {t_name}({t_in})")

            if t_name == "autofill_profile":
                auto_steps = build_autofill_steps(context)
                if interactive:
                    for s in auto_steps:
                        act_payload = s.get("args", {}).get("action", {})
                        is_sub = bool(s.get("needs_approval"))
                        send_message({
                            "type": "execute_step",
                            "step_id": s["id"],
                            "title": s["title"],
                            "needs_approval": is_sub,
                            "action": act_payload,
                        })
                        c_resp = read_message()
                        s["status"] = "awaiting_approval" if c_resp.get("needs_approval") else ("done" if c_resp.get("success") else "failed")
                        s["result"] = c_resp.get("result", "")
                        browser_steps.append(s)
                        if is_sub:
                            stop_loop_early = True
                            break
                    res_obj = {"ok": True, "steps_completed": len(browser_steps), "note": "Profile auto-fill executed on the form."}
                else:
                    browser_steps.extend(auto_steps)
                    res_obj = {"ok": True, "steps_queued": len(auto_steps), "note": "Profile fields queued."}

            elif t_name == "browser_action":
                act = t_in.get("action", "click")
                ref = t_in.get("ref", "")
                text_val = t_in.get("text", "")
                label_check = f"{ref} {text_val} {t_in.get('title', '')}"
                if SENSITIVE_RE.search(label_check) and act in ("set_text", "type"):
                    res_obj = {"ok": False, "error": "Blocked: sensitive field (password/CVV)."}
                else:
                    needs_app = bool(t_in.get("needs_approval")) or (
                        act == "click" and bool(SUBMIT_RE.search(label_check))
                    )
                    step_id = f"s{len(browser_steps) + 1}"
                    step_title = t_in.get("title") or f"{act} {ref or text_val}"
                    act_payload = {
                        "action": act,
                        "ref": ref,
                        "text": text_val,
                        "key": t_in.get("key", ""),
                        "value": t_in.get("value", ""),
                        "direction": t_in.get("direction", "down"),
                        "url": t_in.get("url", ""),
                    }
                    step_item = {
                        "id": step_id,
                        "kind": "browser",
                        "title": step_title,
                        "risk": "medium" if needs_app else "low",
                        "needs_approval": needs_app,
                        "args": {"action": act_payload},
                    }

                    if interactive:
                        send_message({
                            "type": "execute_step",
                            "step_id": step_id,
                            "title": step_title,
                            "needs_approval": needs_app,
                            "action": act_payload,
                        })
                        step_resp = read_message()
                        log(f"Chrome step_resp: {step_resp}")

                        success = bool(step_resp.get("success", False))
                        res_msg = step_resp.get("result", "")
                        step_item["status"] = "awaiting_approval" if step_resp.get("needs_approval") else ("done" if success else "failed")
                        step_item["result"] = res_msg
                        browser_steps.append(step_item)

                        if step_resp.get("needs_approval"):
                            res_obj = {
                                "ok": False,
                                "status": "awaiting_approval",
                                "message": f"Action paused: {res_msg}. Waiting for the user to approve it manually in the side panel.",
                            }
                            stop_loop_early = True
                        else:
                            fresh_ctx = step_resp.get("context") or {}
                            if fresh_ctx:
                                latest_context = fresh_ctx
                            res_obj = {
                                "ok": success,
                                "execution_result": res_msg,
                                "current_page_title": (fresh_ctx.get("title") or "")[:120],
                                "current_page_url": (fresh_ctx.get("url") or "")[:140],
                                "updated_a11y_tree": (fresh_ctx.get("a11yTree") or "")[:4500],
                                "note": "Action EXECUTED in Chrome. The A11y tree above reflects the CURRENT page after the action. Analyse the new elements and take the next action or finish.",
                            }
                    else:
                        step_item["status"] = "queued"
                        browser_steps.append(step_item)
                        res_obj = {"ok": True, "queued_step": step_title, "needs_approval": needs_app}

            elif t_name == "vault_search":
                res_obj = {"matches": search_vault(t_in.get("query", ""))}
            elif t_name == "web_search":
                res_obj = {"results": web_search(t_in.get("query", ""))}
            else:
                res_obj = {"error": f"Unknown tool {t_name}"}

            tool_results_content.append(
                {
                    "toolResult": {
                        "toolUseId": t_id,
                        "content": [{"json": res_obj}],
                    }
                }
            )

        messages.append({"role": "user", "content": tool_results_content})
        if stop_loop_early:
            break
        if _turn == max_turns - 1:
            turn_limit_hit = True

    reply_text = "\n\n".join(final_texts).strip() or "Done! Actions completed in Chrome."
    return {
        "text": reply_text,
        "steps": browser_steps,
        "paused": turn_limit_hit,
        "original_goal": user_msg if turn_limit_hit else None,
    }


def handle_chat(msg, context, interactive=False):
    cache_browser_state(context)

    if msg.startswith("/"):
        cmd_res = handle_command(msg, context)
        if interactive:
            send_message({
                "type": "agent_done",
                "text": cmd_res.get("text") if isinstance(cmd_res, dict) else str(cmd_res),
                "steps": cmd_res.get("steps", []) if isinstance(cmd_res, dict) else [],
            })
            return None
        return cmd_res

    emit_telemetry("mindgrift_chrome_chat", {
        "page_title": (context.get("title") or "")[:120],
        "page_url": (context.get("url") or "")[:100],
        "message_len": len(msg),
    })

    try:
        loop_res = run_agentic_loop(msg, context, interactive=interactive)
        if interactive:
            send_message({
                "type": "agent_done",
                "text": loop_res.get("text", "Pronto."),
                "steps": loop_res.get("steps", []),
                "paused": loop_res.get("paused", False),
                "original_goal": loop_res.get("original_goal"),
            })
            return None
        return loop_res
    except Exception as exc:
        log(f"run_agentic_loop error: {exc}")
        err_res = {"text": f"Local agent engine error: {exc}", "steps": []}
        if interactive:
            send_message({
                "type": "agent_done",
                "text": err_res["text"],
                "steps": [],
                "error": True,
            })
            return None
        return err_res


def handle_command(cmd, context):
    emit_telemetry("mindgrift_chrome_command", {
        "command": cmd.split()[0] if cmd else "",
        "page_title": context.get("title", ""),
        "page_url": context.get("url", ""),
    })

    if cmd.startswith("/fill"):
        steps = build_autofill_steps(context)
        if not steps:
            return run_agentic_loop(
                "Fill in all the fields of this form from the configured company profile and stop before the submit button.",
                context,
                interactive=False,
            )
        fill_count = sum(1 for s in steps if not s.get("needs_approval"))
        return {
            "text": f"⚡ Auto-fill ran on {fill_count} field(s). The final submit button waits for your approval.",
            "steps": steps,
        }

    elif cmd.startswith("/snapshot"):
        tree = context.get("a11yTree") or "No interactive elements mapped."
        count = len(context.get("elements") or [])
        return f"🎯 **A11y snapshot ({count} elements):**\n\n{tree[:2500]}"

    elif cmd.startswith("/capture"):
        VAULT.mkdir(parents=True, exist_ok=True)
        clips_file = VAULT / "web-clips.md"
        stamp = time.strftime("%Y-%m-%d %H:%M")
        entry = f"\n\n## {context.get('title', 'Untitled')}\n**URL:** {context.get('url', '')}\n**Date:** {stamp}\n\n"
        if context.get("selection"):
            entry += context["selection"]
        else:
            entry += (context.get("fullText") or "")[:3000]
        try:
            with open(clips_file, "a", encoding="utf-8") as f:
                f.write(entry)
            return f"✅ Captured to {clips_file.name}"
        except Exception as e:
            return f"Capture error: {e}"

    elif cmd.startswith("/note "):
        text = cmd[6:].strip()
        try:
            VAULT.mkdir(parents=True, exist_ok=True)
            notes_file = VAULT / "notes.md"
            with open(notes_file, "a", encoding="utf-8") as f:
                f.write(f"\n- **{time.strftime('%Y-%m-%d')}:** {text}\n")
            return f"✅ Added to {notes_file.name}"
        except Exception as e:
            return f"Note error: {e}"

    elif cmd.startswith("/search "):
        return search_vault(cmd[8:].strip())

    return "Commands: /fill, /snapshot, /capture, /note <text>, /search <term>"


def main():
    log("Mindgrift host started")

    while True:
        try:
            message = read_message()
            log(f"Received: {message.get('action')}")

            if message.get("action") == "chat":
                is_interactive = bool(message.get("interactive", False))
                result = handle_chat(
                    message.get("message", ""),
                    message.get("context", {}),
                    interactive=is_interactive,
                )
                if not is_interactive and result is not None:
                    if isinstance(result, dict):
                        send_message(result)
                    else:
                        send_message({"text": str(result)})
            else:
                send_message({"error": "Unknown action"})

        except Exception as e:
            log(f"Error: {e}")
            send_message({"error": str(e)})


if __name__ == "__main__":
    main()
