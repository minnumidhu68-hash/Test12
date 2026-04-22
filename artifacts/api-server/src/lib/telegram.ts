
import TelegramBot from "node-telegram-bot-api";
import { logger } from "./logger";
import { state } from "./state";
import { runEnsemble, numberToColor, numberToSize } from "./algorithms";
import type { PeriodResult } from "./algorithms";

const PERIOD_MS = 30_000;
const EPOCH = new Date("2020-01-01T00:00:00Z").getTime();

export function getCurrentPeriod(): number {
  return Math.floor((Date.now() - EPOCH) / PERIOD_MS) + 1;
}

export function getSecondsUntilNext(): number {
  const elapsed = (Date.now() - EPOCH) % PERIOD_MS;
  return Math.ceil((PERIOD_MS - elapsed) / 1000);
}

let bot: TelegramBot | null = null;

// ─── Emoji helpers ────────────────────────────────────────────────────────────

function colorEmoji(c: string): string {
  if (c === "Red") return "🔴";
  if (c === "Green") return "🟢";
  return "🟣";
}

function sizeEmoji(s: string): string {
  return s === "Big" ? "⬆️ BIG" : "⬇️ SMALL";
}

function outcomeEmoji(o: string): string {
  return o === "win" ? "✅ WIN" : "❌ LOSS";
}

function colorBar(confidence: number): string {
  const filled = Math.round(confidence * 10);
  return "█".repeat(filled) + "░".repeat(10 - filled);
}

function getStreak(): string {
  const settled = state.predictions.filter(p => p.outcome);
  if (settled.length === 0) return "0";
  const last = settled[settled.length - 1].outcome!;
  let count = 0;
  for (let i = settled.length - 1; i >= 0; i--) {
    if (settled[i].outcome === last) count++;
    else break;
  }
  return `${count}${last === "win" ? "🔥 WIN" : "💀 LOSS"}`;
}

// ─── Message formatters ───────────────────────────────────────────────────────

function formatPredictionMsg(period: number, color: string, size: string, confidence: number): string {
  const secsLeft = getSecondsUntilNext();
  return [
    `╔══════════════════════╗`,
    `  🎯 *WINGO PREDICTION*`,
    `╚══════════════════════╝`,
    ``,
    `📌 *Period:* \`${period}\``,
    `⏱ *Time Left:* ${secsLeft}s`,
    ``,
    `🎨 *Color →* ${colorEmoji(color)} *${color}*`,
    `📏 *Size →* ${sizeEmoji(size)}`,
    ``,
    `📊 *Confidence:* ${(confidence * 100).toFixed(1)}%`,
    `\`${colorBar(confidence)}\``,
    ``,
    `💡 _27-Algorithm Ensemble Engine_`,
  ].join("\n");
}

function formatResultMsg(period: number, number: number, color: string, size: string, outcome: string, profitLoss: number): string {
  const pl = profitLoss >= 0 ? `+₹${profitLoss.toFixed(2)}` : `-₹${Math.abs(profitLoss).toFixed(2)}`;
  const settled = state.predictions.filter(p => p.outcome);
  const wins = settled.filter(p => p.outcome === "win").length;
  const winRate = settled.length > 0 ? (wins / settled.length * 100).toFixed(1) : "0.0";
  return [
    `╔══════════════════════╗`,
    `  📢 *RESULT*`,
    `╚══════════════════════╝`,
    ``,
    `📌 *Period:* \`${period}\``,
    `🔢 *Number:* *${number}*`,
    `🎨 *Color:* ${colorEmoji(color)} *${color}*`,
    `📏 *Size:* ${sizeEmoji(size)}`,
    ``,
    `${outcomeEmoji(outcome)}`,
    `💰 *P&L:* \`${pl}\``,
    `💼 *Balance:* ₹${state.balance.toFixed(2)}`,
    `📈 *Win Rate:* ${winRate}% (${wins}/${settled.length})`,
  ].join("\n");
}

function formatStatsMsg(): string {
  const settled = state.predictions.filter(p => p.outcome);
  const wins = settled.filter(p => p.outcome === "win").length;
  const losses = settled.length - wins;
  const winRate = settled.length > 0 ? (wins / settled.length * 100).toFixed(1) : "0.0";
  const totalPL = settled.reduce((a, b) => a + b.profitLoss, 0);
  const streak = getStreak();
  const pending = state.predictions.filter(p => !p.outcome).length;
  return [
    `╔══════════════════════╗`,
    `  📊 *BOT STATISTICS*`,
    `╚══════════════════════╝`,
    ``,
    `✅ *Wins:*      ${wins}`,
    `❌ *Losses:*    ${losses}`,
    `⏳ *Pending:*   ${pending}`,
    `📈 *Win Rate:*  ${winRate}%`,
    ``,
    `💰 *Total P&L:* ${totalPL >= 0 ? "+" : ""}₹${totalPL.toFixed(2)}`,
    `💼 *Balance:*   ₹${state.balance.toFixed(2)}`,
    `🎲 *Bet Amount:* ₹${state.betAmount}`,
    ``,
    `🔥 *Streak:*    ${streak}`,
    `🤖 *Status:*    ${state.isRunning ? "🟢 Running" : "🔴 Stopped"}`,
    `📋 *History:*   ${state.history.length} periods`,
  ].join("\n");
}

function formatHistoryMsg(): string {
  const recent = state.predictions.filter(p => p.outcome).slice(-10).reverse();
  if (recent.length === 0) {
    return `📋 *No history yet.*\nSubmit results with /result <number>`;
  }
  const lines = [
    `╔══════════════════════╗`,
    `  📋 *LAST ${recent.length} PREDICTIONS*`,
    `╚══════════════════════╝`,
    ``,
  ];
  for (const rec of recent) {
    const pred = rec.prediction;
    const ce = colorEmoji(pred.color);
    const ae = rec.actual ? colorEmoji(rec.actual.color) : "?";
    const oe = outcomeEmoji(rec.outcome!);
    const pl = rec.profitLoss >= 0 ? `+₹${rec.profitLoss.toFixed(0)}` : `-₹${Math.abs(rec.profitLoss).toFixed(0)}`;
    lines.push(
      `${oe} P\`${pred.period}\` ${ce}${pred.color}→${ae}${rec.actual?.color ?? "?"} \`${pl}\``
    );
  }
  return lines.join("\n");
}

function formatHelpMsg(): string {
  return [
    `╔══════════════════════╗`,
    `  🤖 *WINGO BOT HELP*`,
    `╚══════════════════════╝`,
    ``,
    `*📡 Subscription*`,
    `/start — Subscribe & receive live predictions`,
    `/stop  — Stop receiving predictions`,
    ``,
    `*🎯 Predictions*`,
    `/predict — Get prediction for current period`,
    `/toggle  — Pause / Resume the prediction engine`,
    ``,
    `*📥 Results*`,
    `/result <0-9> — Submit last period result`,
    `_Example: /result 5_`,
    ``,
    `*📊 Statistics*`,
    `/stats   — Win rate, balance, streak`,
    `/history — Last 10 prediction outcomes`,
    ``,
    `*⚙️ Settings*`,
    `/setbet <amount> — Change your bet size`,
    `/reset          — Reset all stats & history`,
    `/chatid         — Show your Chat ID`,
    ``,
    `*📱 Termux Auto-Fetch*`,
    `/termux — Step-by-step Termux setup guide`,
    `/script — Get the full auto-fetch bash script`,
    ``,
    `_27-Algorithm Ensemble Engine 🔬_`,
  ].join("\n");
}

// ─── Broadcast helpers ────────────────────────────────────────────────────────

async function broadcastToAll(text: string, opts?: TelegramBot.SendMessageOptions): Promise<void> {
  if (!bot) return;
  for (const chatId of state.subscribedChats) {
    try {
      await bot.sendMessage(chatId, text, { parse_mode: "Markdown", ...opts });
    } catch (err: any) {
      logger.warn({ chatId, err: err.message }, "Failed to send to chat");
      if (err.message?.includes("blocked") || err.message?.includes("not found")) {
        state.subscribedChats.delete(chatId);
      }
    }
  }
}

// ─── Termux setup messages ────────────────────────────────────────────────────

function he(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function getTermuxGuide(token: string): string {
  const getIdCmd = `curl -s "https://api.telegram.org/bot${token}/getUpdates" | grep -o '"id":[0-9]*' | head -1`;
  return [
    `╔══════════════════════╗`,
    `  📱 <b>TERMUX AUTO-SETUP</b>`,
    `╚══════════════════════╝`,
    ``,
    `Run this script on your phone to auto-fetch lottery results every 30s and send them to this bot automatically.`,
    ``,
    `<b>Step 1 — Install Termux</b>`,
    `Download from F-Droid (NOT Play Store):`,
    `f-droid.org/packages/com.termux`,
    ``,
    `<b>Step 2 — Install packages</b>`,
    `<pre>pkg update -y &amp;&amp; pkg install -y curl termux-api</pre>`,
    ``,
    `<b>Step 3 — Enable Wake Lock</b> (keeps Termux alive 24/7)`,
    `<pre>termux-wake-lock</pre>`,
    ``,
    `<b>Step 4 — Get your Chat ID</b>`,
    `First send /start to this bot, then run:`,
    `<pre>${he(getIdCmd)}</pre>`,
    `Or just send /chatid to this bot — it shows your ID instantly.`,
    ``,
    `<b>Step 5 — Create the script</b>`,
    `<pre>nano ~/wingo_auto.sh</pre>`,
    `Paste the script (send /script to get it), set your CHAT_ID, then:`,
    `<pre>chmod +x ~/wingo_auto.sh\nbash ~/wingo_auto.sh</pre>`,
    ``,
    `<b>Step 6 — Run in background</b>`,
    `<pre>nohup bash ~/wingo_auto.sh &gt; ~/wingo.log 2&gt;&amp;1 &amp;\ntail -f ~/wingo.log</pre>`,
    ``,
    `📩 Send /script to get the full bash script.`,
    `📩 Send /chatid to get your Chat ID instantly.`,
  ].join("\n");
}

function getScript(token: string, appUrl: string): string[] {
  const script = `#!/data/data/com.termux/files/usr/bin/bash
# =============================================
# WINGO AUTO-RESULT FETCHER FOR TERMUX
# Fetches result every 30s → sends to Telegram
# =============================================

BOT_TOKEN="${token}"
BOT_URL="${appUrl}"
CHAT_ID=""   # <-- paste your Chat ID here (use /chatid in the bot)
PERIOD=30

RED='\\033[0;31m'; GRN='\\033[0;32m'; YEL='\\033[1;33m'; NC='\\033[0m'

echo -e "\${YEL}===== WINGO AUTO-FETCHER =====${NC}"

send_tg() {
  [ -z "$CHAT_ID" ] && return
  curl -s -X POST "https://api.telegram.org/bot$BOT_TOKEN/sendMessage" \\
    -H "Content-Type: application/json" \\
    -d "{\\"chat_id\\":\\"$CHAT_ID\\",\\"text\\":\\"$1\\",\\"parse_mode\\":\\"Markdown\\"}" > /dev/null
}

submit() {
  curl -s -X POST "$BOT_URL/api/wingo/result" \\
    -H "Content-Type: application/json" \\
    -d "{\\"number\\":$1}" > /dev/null
}

fetch_ar() {
  curl -s -X POST "https://ar-lottery01.com/api/webapi/GetNoaverageEmerdList" \\
    -H "Content-Type: application/json" \\
    -H "User-Agent: Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Mobile Safari/537.36" \\
    -H "Origin: https://ar-lottery01.com" \\
    -d '{"pageSize":5,"pageNo":1,"typeId":1,"language":0,"action":0}' \\
    --max-time 8 2>/dev/null
}

fetch_site() {
  curl -s -X POST "https://$1/api/webapi/GetNoaverageEmerdList" \\
    -H "Content-Type: application/json" \\
    -H "User-Agent: Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Mobile Safari/537.36" \\
    -H "Origin: https://$1" \\
    -d "{\\"pageSize\\":5,\\"pageNo\\":1,\\"typeId\\":$2,\\"language\\":0,\\"action\\":0}" \\
    --max-time 8 2>/dev/null
}

parse_num() { echo "$1" | grep -oP '"number":\\s*"?\\K[0-9]+' | head -1; }
parse_per() { echo "$1" | grep -oP '"issueNumber":\\s*"?\\K[0-9]+' | head -1; }

if [ -z "$CHAT_ID" ]; then
  UPD=$(curl -s "https://api.telegram.org/bot$BOT_TOKEN/getUpdates")
  CHAT_ID=$(echo "$UPD" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
  [ -z "$CHAT_ID" ] && echo -e "\${RED}Send /start to bot first, then re-run${NC}" && exit 1
  echo -e "\${GRN}Auto-detected Chat ID: $CHAT_ID${NC}"
fi

send_tg "🤖 *Wingo Auto-Fetcher Started!* Fetching every ${PERIOD}s."
echo -e "\${GRN}Running... Press Ctrl+C to stop${NC}"

LAST=""
FAILS=0

while true; do
  RESP=$(fetch_ar)
  NUM=$(parse_num "$RESP")
  PER=$(parse_per "$RESP")

  if [ -z "$NUM" ]; then
    for ST in "ssgame7.com:1" "tcmantrimall.com:1" "bigdaddy.game:1"; do
      S="\${ST%%:*}"; T="\${ST##*:}"
      RESP=$(fetch_site "$S" "$T")
      NUM=$(parse_num "$RESP"); PER=$(parse_per "$RESP")
      [ -n "$NUM" ] && break
    done
  fi

  if [ -n "$NUM" ] && [ "$PER" != "$LAST" ]; then
    LAST="$PER"; FAILS=0
    echo -e "\${GRN}✓ Result: $NUM (period $PER)${NC}"
    submit "$NUM"
  elif [ -z "$NUM" ]; then
    FAILS=$((FAILS+1))
    echo -e "\${RED}✗ No result (attempt $FAILS)${NC}"
    [ $FAILS -eq 5 ] && send_tg "⚠️ Auto-fetch failed 5x. Submit manually: /result <number>" && FAILS=0
  else
    echo "  Same period ($PER), waiting..."
  fi

  NOW=$(date +%s)
  WAIT=$(( PERIOD - (NOW % PERIOD) ))
  echo "  Next fetch in ${WAIT}s..."
  sleep "$WAIT"
done`;

  // Split into chunks ≤ 4000 chars for Telegram's limit
  const chunks: string[] = [];
  const lines = script.split("\n");
  let chunk = "```bash\n";
  for (const line of lines) {
    if ((chunk + line + "\n```").length > 4000) {
      chunks.push(chunk + "```");
      chunk = "```bash\n" + line + "\n";
    } else {
      chunk += line + "\n";
    }
  }
  if (chunk.trim().length > 8) chunks.push(chunk + "```");
  return chunks;
}

// ─── Core logic ───────────────────────────────────────────────────────────────

export function registerResult(number: number): void {
  const period = getCurrentPeriod() - 1;
  const color = numberToColor(number);
  const size = numberToSize(number);
  const result: PeriodResult = { period, color, size, number };

  state.history.push(result);
  if (state.history.length > 300) state.history = state.history.slice(-300);

  // Match against pending prediction
  const pending = state.predictions.find(p => !p.outcome && p.prediction.period === period + 1);
  if (pending) {
    const colorWin = pending.prediction.color === color;
    const sizeWin = pending.prediction.size === size;
    const win = colorWin && sizeWin;
    let profitLoss: number;

    if (win) {
      profitLoss = pending.betAmount * 1.9;
    } else if (colorWin || sizeWin) {
      profitLoss = -pending.betAmount * 0.5;
    } else {
      profitLoss = -pending.betAmount;
    }

    pending.actual = result;
    pending.outcome = win ? "win" : "loss";
    pending.profitLoss = profitLoss;
    state.balance = Math.max(0, state.balance + profitLoss);

    broadcastToAll(formatResultMsg(period, number, color, size, pending.outcome, profitLoss));
  }

  // Generate next prediction
  if (state.isRunning) {
    generateAndBroadcastPrediction();
  }
}

export function generateAndBroadcastPrediction(): void {
  const period = getCurrentPeriod();
  if (period === state.lastPredictionPeriod) return;
  state.lastPredictionPeriod = period;

  const pred = runEnsemble(state.history, period + 1);
  state.predictions.push({ prediction: pred, betAmount: state.betAmount, profitLoss: 0, notifiedAt: Date.now() });
  if (state.predictions.length > 500) state.predictions = state.predictions.slice(-500);

  broadcastToAll(formatPredictionMsg(pred.period, pred.color, pred.size, pred.confidence));
}

// ─── Bot start & command registration ────────────────────────────────────────

export function startBot(): void {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    logger.warn("TELEGRAM_BOT_TOKEN not set — Telegram bot disabled");
    return;
  }

  bot = new TelegramBot(token, { polling: true });
  logger.info("Telegram bot started with polling");

  // Register commands in Telegram's menu
  bot.setMyCommands([
    { command: "start",   description: "Subscribe to live predictions" },
    { command: "predict", description: "Get current period prediction" },
    { command: "result",  description: "Submit result: /result 5 (0-9)" },
    { command: "stats",   description: "Win rate, balance & streak" },
    { command: "history", description: "Last 10 prediction outcomes" },
    { command: "setbet",  description: "Set bet amount: /setbet 50" },
    { command: "toggle",  description: "Pause / Resume prediction engine" },
    { command: "reset",   description: "Reset all stats and history" },
    { command: "chatid",  description: "Show your Chat ID" },
    { command: "termux",  description: "Termux auto-fetch setup guide" },
    { command: "script",  description: "Get the full Termux bash script" },
    { command: "stop",    description: "Unsubscribe from predictions" },
    { command: "help",    description: "Show all commands" },
  ]).then(() => logger.info("Bot commands registered with Telegram"))
    .catch(e => logger.warn({ e }, "Failed to register bot commands"));

  // ── /start ────────────────────────────────────────────────────────────────
  bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    state.subscribedChats.add(chatId);
    const name = msg.from?.first_name ?? "Trader";
    const welcome = [
      `╔══════════════════════╗`,
      `  🤖 *WINGO PREDICTION BOT*`,
      `╚══════════════════════╝`,
      ``,
      `Welcome, *${name}*! 👋`,
      `You are now *subscribed* to live predictions.`,
      ``,
      `Send /help to see all available commands.`,
      ``,
      `🔬 _27-Algorithm Ensemble Engine_`,
      `⚡ _30-second Wingo color predictions_`,
    ].join("\n");
    bot!.sendMessage(chatId, welcome, { parse_mode: "Markdown" });
  });

  // ── /stop ─────────────────────────────────────────────────────────────────
  bot.onText(/\/stop/, (msg) => {
    state.subscribedChats.delete(msg.chat.id);
    bot!.sendMessage(msg.chat.id,
      `⏹️ *Unsubscribed.*\nYou won't receive predictions anymore.\nSend /start to re-subscribe.`,
      { parse_mode: "Markdown" }
    );
  });

  // ── /help ─────────────────────────────────────────────────────────────────
  bot.onText(/\/help/, (msg) => {
    bot!.sendMessage(msg.chat.id, formatHelpMsg(), { parse_mode: "Markdown" });
  });

  // ── /predict ──────────────────────────────────────────────────────────────
  bot.onText(/\/predict/, (msg) => {
    const chatId = msg.chat.id;
    state.subscribedChats.add(chatId);
    const period = getCurrentPeriod();
    const pred = runEnsemble(state.history, period + 1);
    state.lastPredictionPeriod = period;
    state.predictions.push({ prediction: pred, betAmount: state.betAmount, profitLoss: 0, notifiedAt: Date.now() });
    bot!.sendMessage(chatId, formatPredictionMsg(pred.period, pred.color, pred.size, pred.confidence), { parse_mode: "Markdown" });
  });

  // ── /result <n> ───────────────────────────────────────────────────────────
  bot.onText(/\/result(?:\s+(\d))?/, (msg, match) => {
    const chatId = msg.chat.id;
    const numStr = match?.[1];
    if (!numStr || isNaN(parseInt(numStr))) {
      bot!.sendMessage(chatId, `❌ Usage: \`/result 5\`\nEnter the winning number (0-9)`, { parse_mode: "Markdown" });
      return;
    }
    const num = parseInt(numStr);
    if (num < 0 || num > 9) {
      bot!.sendMessage(chatId, `❌ Number must be between *0-9*`, { parse_mode: "Markdown" });
      return;
    }
    registerResult(num);
    const color = numberToColor(num);
    const size = numberToSize(num);
    bot!.sendMessage(chatId,
      `✅ Result *${num}* (${colorEmoji(color)} ${color}, ${sizeEmoji(size)}) registered!`,
      { parse_mode: "Markdown" }
    );
  });

  // ── /stats ────────────────────────────────────────────────────────────────
  bot.onText(/\/stats/, (msg) => {
    bot!.sendMessage(msg.chat.id, formatStatsMsg(), { parse_mode: "Markdown" });
  });

  // ── /history ──────────────────────────────────────────────────────────────
  bot.onText(/\/history/, (msg) => {
    bot!.sendMessage(msg.chat.id, formatHistoryMsg(), { parse_mode: "Markdown" });
  });

  // ── /setbet <amount> ──────────────────────────────────────────────────────
  bot.onText(/\/setbet(?:\s+(\d+(?:\.\d+)?))?/, (msg, match) => {
    const chatId = msg.chat.id;
    const amtStr = match?.[1];
    if (!amtStr || isNaN(parseFloat(amtStr))) {
      bot!.sendMessage(chatId, `❌ Usage: \`/setbet 50\`\nCurrent bet: ₹${state.betAmount}`, { parse_mode: "Markdown" });
      return;
    }
    const amt = parseFloat(amtStr);
    if (amt <= 0) {
      bot!.sendMessage(chatId, `❌ Bet amount must be greater than 0`, { parse_mode: "Markdown" });
      return;
    }
    state.betAmount = amt;
    bot!.sendMessage(chatId, `✅ Bet amount updated to *₹${amt}*`, { parse_mode: "Markdown" });
  });

  // ── /toggle ───────────────────────────────────────────────────────────────
  bot.onText(/\/toggle/, (msg) => {
    state.isRunning = !state.isRunning;
    const status = state.isRunning ? "🟢 *RUNNING*" : "🔴 *PAUSED*";
    bot!.sendMessage(msg.chat.id,
      `🔄 Prediction engine is now ${status}\n_Use /toggle again to switch_`,
      { parse_mode: "Markdown" }
    );
    if (state.isRunning) {
      generateAndBroadcastPrediction();
    }
  });

  // ── /reset ────────────────────────────────────────────────────────────────
  bot.onText(/\/reset/, (msg) => {
    state.predictions = [];
    state.history = [];
    state.balance = 1000;
    state.lastPredictionPeriod = 0;
    bot!.sendMessage(msg.chat.id,
      `🔄 *All data has been reset.*\nBalance: ₹1000 | History cleared.`,
      { parse_mode: "Markdown" }
    );
  });

  // ── /chatid ───────────────────────────────────────────────────────────────
  bot.onText(/\/chatid/, (msg) => {
    bot!.sendMessage(msg.chat.id,
      `🆔 Your Chat ID: \`${msg.chat.id}\`\n_Use this in the Termux auto-scraper script_`,
      { parse_mode: "Markdown" }
    );
  });

  // ── /termux ───────────────────────────────────────────────────────────────
  bot.onText(/\/termux/, (msg) => {
    bot!.sendMessage(msg.chat.id, getTermuxGuide(token), { parse_mode: "HTML" });
  });

  // ── /script ───────────────────────────────────────────────────────────────
  bot.onText(/\/script/, async (msg) => {
    const chatId = msg.chat.id;
    const appUrl = process.env.REPLIT_DEV_DOMAIN
      ? `https://${process.env.REPLIT_DEV_DOMAIN}`
      : "https://your-app.replit.app";

    await bot!.sendMessage(chatId,
      `📄 <b>Termux Auto-Fetch Script</b>\nCopy the script below into <code>~/wingo_auto.sh</code>\nSet your <b>CHAT_ID</b> before running.\n\nSend /chatid to get your Chat ID instantly.`,
      { parse_mode: "HTML" }
    );

    const parts = getScript(token, appUrl);
    for (const part of parts) {
      // Send as plain pre block — no extra parse_mode needed, wrap in HTML pre
      await bot!.sendMessage(chatId, `<pre>${he(part.replace(/^```bash\n?/, "").replace(/\n?```$/, ""))}</pre>`, { parse_mode: "HTML" });
    }

    await bot!.sendMessage(chatId,
      [
        `✅ <b>Script ready!</b> Now run:`,
        `<pre>chmod +x ~/wingo_auto.sh`,
        `bash ~/wingo_auto.sh</pre>`,
        `<i>Or run in background:</i>`,
        `<pre>nohup bash ~/wingo_auto.sh &gt; ~/wingo.log 2&gt;&amp;1 &amp;`,
        `tail -f ~/wingo.log</pre>`,
      ].join("\n"),
      { parse_mode: "HTML" }
    );
  });

  // ── Polling error ─────────────────────────────────────────────────────────
  bot.on("polling_error", (err) => {
    logger.error({ err: err.message }, "Telegram polling error");
  });

  // ── Auto-predict scheduler ────────────────────────────────────────────────
  setInterval(() => {
    if (!state.isRunning) return;
    const secsLeft = getSecondsUntilNext();
    // Send at ~27-28s (2-3s after new period starts)
    if (secsLeft >= 27 && secsLeft <= 28) {
      generateAndBroadcastPrediction();
    }
  }, 500);

  logger.info("Telegram bot scheduler started");
}
