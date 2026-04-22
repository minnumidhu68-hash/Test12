
import { useState } from "react";

const BOT_URL_PLACEHOLDER = typeof window !== "undefined"
  ? window.location.origin
  : "https://your-app.replit.app";

const SCRIPT = (botUrl: string) => `#!/data/data/com.termux/files/usr/bin/bash
# =============================================
# WINGO AUTO-RESULT FETCHER FOR TERMUX
# Fetches result every 30s → sends to Telegram
# =============================================

BOT_TOKEN="8736213677:AAE7rJjOkOSe6yyAxYDMAAd_DTMkmr-89LA"
BOT_URL="${botUrl}"
CHAT_ID=""   # <-- fill this in (get it from /start command)

# How long each period is (seconds)
PERIOD=30

# ---- Colors ----
RED='\\033[0;31m'
GRN='\\033[0;32m'
YEL='\\033[1;33m'
NC='\\033[0m'

echo -e "\${YEL}============================="
echo "  WINGO AUTO-RESULT BOT"
echo "=============================${NC}"
echo "Bot URL : $BOT_URL"
echo "Period  : ${PERIOD}s"
echo ""

# ---- Get your Chat ID (run once) ----
get_chat_id() {
  echo -e "\${YEL}Fetching your chat ID from Telegram...${NC}"
  UPDATES=$(curl -s "https://api.telegram.org/bot$BOT_TOKEN/getUpdates")
  CHAT_ID=$(echo "$UPDATES" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
  if [ -n "$CHAT_ID" ]; then
    echo -e "\${GRN}Your Chat ID: $CHAT_ID${NC}"
    echo "Set CHAT_ID=\"$CHAT_ID\" in this script"
  else
    echo -e "\${RED}No chat ID found. Send /start to your bot first, then re-run.${NC}"
  fi
}

# ---- Send message to Telegram ----
send_telegram() {
  local msg="$1"
  if [ -n "$CHAT_ID" ]; then
    curl -s -X POST "https://api.telegram.org/bot$BOT_TOKEN/sendMessage" \\
      -H "Content-Type: application/json" \\
      -d "{\\"chat_id\\":\\"$CHAT_ID\\",\\"text\\":\\"$msg\\",\\"parse_mode\\":\\"Markdown\\"}" \\
      > /dev/null 2>&1
  fi
}

# ---- Submit result to bot API (triggers Telegram broadcast) ----
submit_result() {
  local num="$1"
  local period="$2"
  echo -e "\${GRN}Submitting result: $num (period $period)${NC}"
  curl -s -X POST "$BOT_URL/api/wingo/result" \\
    -H "Content-Type: application/json" \\
    -d "{\\"number\\":$num}" \\
    > /dev/null 2>&1
}

# ---- Try ar-lottery01.com API ----
fetch_ar_lottery() {
  local result
  result=$(curl -s -X POST "https://ar-lottery01.com/api/webapi/GetNoaverageEmerdList" \\
    -H "Content-Type: application/json" \\
    -H "User-Agent: Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36" \\
    -H "Accept: application/json, text/plain, */*" \\
    -H "Accept-Language: en-US,en;q=0.9" \\
    -H "Origin: https://ar-lottery01.com" \\
    -H "Referer: https://ar-lottery01.com/" \\
    -d '{"pageSize":5,"pageNo":1,"typeId":1,"language":0,"action":0}' \\
    --max-time 8 2>/dev/null)
  echo "$result"
}

# ---- Try tc-lottery style API (common Wingo clone API) ----
fetch_tc_style() {
  local site="$1"
  local typeid="$2"
  local result
  result=$(curl -s -X POST "https://$site/api/webapi/GetNoaverageEmerdList" \\
    -H "Content-Type: application/json" \\
    -H "User-Agent: Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36" \\
    -H "Accept: application/json" \\
    -H "Origin: https://$site" \\
    -H "Referer: https://$site/" \\
    -d "{\\"pageSize\\":5,\\"pageNo\\":1,\\"typeId\\":$typeid,\\"language\\":0,\\"action\\":0}" \\
    --max-time 8 2>/dev/null)
  echo "$result"
}

# ---- Parse number from JSON response ----
parse_number() {
  local json="$1"
  # Try to extract number field from most common Wingo API responses
  local num
  num=$(echo "$json" | grep -oP '"number":\\s*"?\\K[0-9]+' | head -1)
  if [ -z "$num" ]; then
    num=$(echo "$json" | grep -oP '"numberStr":\\s*"\\K[0-9]+' | head -1)
  fi
  if [ -z "$num" ]; then
    num=$(echo "$json" | grep -oP '"nums":\\s*"?\\K[0-9]+' | head -1)
  fi
  if [ -z "$num" ]; then
    num=$(echo "$json" | grep -oP '"num":\\s*"?\\K[0-9]+' | head -1)
  fi
  echo "$num"
}

# ---- Parse period/issue from JSON ----
parse_period() {
  local json="$1"
  local period
  period=$(echo "$json" | grep -oP '"issueNumber":\\s*"?\\K[0-9]+' | head -1)
  if [ -z "$period" ]; then
    period=$(echo "$json" | grep -oP '"issue":\\s*"?\\K[0-9]+' | head -1)
  fi
  if [ -z "$period" ]; then
    period=$(echo "$json" | grep -oP '"periodNumber":\\s*"?\\K[0-9]+' | head -1)
  fi
  echo "$period"
}

# ---- Main loop ----
main() {
  # If no CHAT_ID set, auto-detect it
  if [ -z "$CHAT_ID" ]; then
    get_chat_id
    if [ -z "$CHAT_ID" ]; then
      echo -e "\${RED}Please set CHAT_ID in this script and re-run.${NC}"
      exit 1
    fi
  fi

  echo -e "\${GRN}Starting auto-fetch loop...${NC}"
  send_telegram "🤖 *Wingo Auto-Fetcher Started!*\\nFetching results every ${PERIOD}s automatically."

  local last_period=""
  local fail_count=0

  while true; do
    echo -e "\${YEL}--- Fetching result... ---${NC}"
    local found=""
    local num=""
    local period_id=""

    # Strategy 1: ar-lottery01.com
    local resp
    resp=$(fetch_ar_lottery)
    num=$(parse_number "$resp")
    period_id=$(parse_period "$resp")

    # Strategy 2: Fallback sites (add your site here)
    if [ -z "$num" ]; then
      for site_type in "ssgame7.com:1" "tcmantrimall.com:1" "bigdaddy.game:1"; do
        local site="\${site_type%%:*}"
        local typeid="\${site_type##*:}"
        resp=$(fetch_tc_style "$site" "$typeid")
        num=$(parse_number "$resp")
        period_id=$(parse_period "$resp")
        [ -n "$num" ] && break
      done
    fi

    if [ -n "$num" ] && [ "$period_id" != "$last_period" ]; then
      # New result found
      last_period="$period_id"
      fail_count=0
      echo -e "\${GRN}Result: $num (period: $period_id)${NC}"
      submit_result "$num" "$period_id"
    elif [ -z "$num" ]; then
      fail_count=$((fail_count + 1))
      echo -e "\${RED}No result fetched (attempt $fail_count)${NC}"
      if [ $fail_count -eq 5 ]; then
        send_telegram "⚠️ *Auto-fetcher warning:* Could not get result 5 times in a row.\\nPlease submit manually: /result <number>"
        fail_count=0
      fi
    else
      echo -e "  Same period ($period_id), skipping..."
    fi

    # Wait until next 30s window
    local now
    now=$(date +%s)
    local wait_secs=$(( PERIOD - (now % PERIOD) ))
    echo "  Sleeping ${wait_secs}s until next period..."
    sleep "$wait_secs"
  done
}

main
`;

const INSTALL_STEPS = [
  {
    step: "1",
    title: "Install Termux from F-Droid",
    desc: "Do NOT use Play Store version — it's outdated. Download from f-droid.org/packages/com.termux",
    cmd: null,
  },
  {
    step: "2",
    title: "Install required packages",
    desc: "Open Termux and run these commands:",
    cmd: `pkg update -y && pkg install -y curl jq termux-api`,
  },
  {
    step: "3",
    title: "Enable Wake Lock",
    desc: "Prevents Termux from being killed in background:",
    cmd: `termux-wake-lock`,
  },
  {
    step: "4",
    title: "Get your Chat ID",
    desc: "First send /start to your Telegram bot, then run:",
    cmd: `curl -s "https://api.telegram.org/bot8736213677:AAE7rJjOkOSe6yyAxYDMAAd_DTMkmr-89LA/getUpdates" | grep -o '"id":[0-9]*' | head -1`,
  },
  {
    step: "5",
    title: "Create & run the script",
    desc: "Copy the script below, paste it, edit CHAT_ID, save and run:",
    cmd: `nano ~/wingo_auto.sh\n# paste script, edit CHAT_ID=, then:\nchmod +x ~/wingo_auto.sh\nbash ~/wingo_auto.sh`,
  },
  {
    step: "6",
    title: "Run in background (optional)",
    desc: "Keep running even if Termux window closes:",
    cmd: `nohup bash ~/wingo_auto.sh > ~/wingo.log 2>&1 &\ntail -f ~/wingo.log`,
  },
];

export default function TermuxSetupPage({ botUrl }: { botUrl?: string }) {
  const [copied, setCopied] = useState(false);
  const [stepCopied, setStepCopied] = useState<string | null>(null);
  const url = botUrl || BOT_URL_PLACEHOLDER;
  const script = SCRIPT(url);

  const copy = (text: string, key: string) => {
    navigator.clipboard.writeText(text).then(() => {
      if (key === "script") {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        setStepCopied(key);
        setTimeout(() => setStepCopied(null), 2000);
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-gray-900 border border-yellow-700/60 rounded-xl p-4">
        <p className="text-xs text-yellow-400 font-bold uppercase tracking-wider mb-1">How it works</p>
        <p className="text-xs text-gray-400 leading-relaxed">
          Termux runs a shell script on your phone that fetches the result from the lottery site every 30 seconds using your mobile internet — then automatically sends it to your Telegram bot, which broadcasts it to all subscribers.
        </p>
      </div>

      {INSTALL_STEPS.map(s => (
        <div key={s.step} className="bg-gray-900 border border-gray-700 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <span className="bg-yellow-400 text-gray-900 text-xs font-black w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5">
              {s.step}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white mb-1">{s.title}</p>
              <p className="text-xs text-gray-500 mb-2">{s.desc}</p>
              {s.cmd && (
                <div className="relative">
                  <pre className="bg-gray-950 rounded-lg p-3 text-xs text-green-400 overflow-x-auto whitespace-pre-wrap break-all">
                    {s.cmd}
                  </pre>
                  <button
                    onClick={() => copy(s.cmd!, s.step)}
                    className="absolute top-2 right-2 text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 px-2 py-1 rounded transition-all"
                  >
                    {stepCopied === s.step ? "✓" : "Copy"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ))}

      {/* Full script */}
      <div className="bg-gray-900 border border-green-700/60 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-sm font-bold text-green-400">wingo_auto.sh — Full Script</p>
            <p className="text-xs text-gray-500">Edit CHAT_ID before running</p>
          </div>
          <button
            onClick={() => copy(script, "script")}
            className={`text-xs px-4 py-2 rounded-lg font-bold transition-all ${
              copied
                ? "bg-green-600 text-white"
                : "bg-gray-700 hover:bg-gray-600 text-gray-300"
            }`}
          >
            {copied ? "✓ Copied!" : "Copy Script"}
          </button>
        </div>
        <pre className="bg-gray-950 rounded-lg p-3 text-xs text-green-400 overflow-x-auto max-h-64 whitespace-pre-wrap">
          {script.substring(0, 1200)}...
        </pre>
        <p className="text-xs text-gray-600 mt-2">Click "Copy Script" to get the full version</p>
      </div>

      <div className="bg-gray-900 border border-blue-800/50 rounded-xl p-4">
        <p className="text-xs text-blue-400 font-bold mb-2">If auto-fetch fails</p>
        <p className="text-xs text-gray-400">
          Some sites block even mobile requests. In that case, just send the result manually to your Telegram bot:
        </p>
        <div className="mt-2 bg-gray-950 rounded-lg p-3 text-xs text-yellow-400 font-mono">
          /result 5
        </div>
        <p className="text-xs text-gray-500 mt-1">Replace 5 with the actual number that appeared.</p>
      </div>
    </div>
  );
}
