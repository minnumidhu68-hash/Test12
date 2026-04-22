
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

function formatPredictionMsg(period: number, color: string, size: string, confidence: number): string {
  return [
    `━━━━━━━━━━━━━━━━━━━━`,
    `🎯 *WINGO PREDICTION*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📌 Period: \`${period}\``,
    `🎨 Color: *${color}* ${colorEmoji(color)}`,
    `📏 Size: *${sizeEmoji(size)}*`,
    `📊 Confidence: *${(confidence * 100).toFixed(1)}%*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `💡 _27-Algorithm Ensemble Engine_`,
  ].join("\n");
}

function formatResultMsg(period: number, number: number, color: string, size: string, outcome: string, profitLoss: number): string {
  const pl = profitLoss >= 0 ? `+₹${profitLoss.toFixed(2)}` : `-₹${Math.abs(profitLoss).toFixed(2)}`;
  return [
    `━━━━━━━━━━━━━━━━━━━━`,
    `📢 *RESULT DETECTED*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📌 Period: \`${period}\``,
    `🔢 Number: *${number}*`,
    `🎨 Color: *${color}* ${colorEmoji(color)}`,
    `📏 Size: *${sizeEmoji(size)}*`,
    `${outcomeEmoji(outcome)}`,
    `💰 P&L: *${pl}*`,
    `💼 Balance: *₹${state.balance.toFixed(2)}*`,
    `━━━━━━━━━━━━━━━━━━━━`,
  ].join("\n");
}

function formatStatsMsg(): string {
  const settled = state.predictions.filter(p => p.outcome);
  const wins = settled.filter(p => p.outcome === "win").length;
  const losses = settled.length - wins;
  const winRate = settled.length > 0 ? (wins / settled.length * 100).toFixed(1) : "0.0";
  const totalPL = settled.reduce((a, b) => a + b.profitLoss, 0);
  const streak = getStreak();
  return [
    `━━━━━━━━━━━━━━━━━━━━`,
    `📊 *BOT STATISTICS*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `✅ Wins: *${wins}*`,
    `❌ Losses: *${losses}*`,
    `📈 Win Rate: *${winRate}%*`,
    `💰 Total P&L: *${totalPL >= 0 ? "+" : ""}₹${totalPL.toFixed(2)}*`,
    `💼 Balance: *₹${state.balance.toFixed(2)}*`,
    `🔥 Current Streak: *${streak}*`,
    `🎲 Bet Amount: *₹${state.betAmount}*`,
    `━━━━━━━━━━━━━━━━━━━━`,
  ].join("\n");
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
  return `${count}${last === "win" ? "W 🔥" : "L 💀"}`;
}

async function broadcastToAll(text: string): Promise<void> {
  if (!bot) return;
  for (const chatId of state.subscribedChats) {
    try {
      await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
    } catch (err: any) {
      logger.warn({ chatId, err: err.message }, "Failed to send to chat");
      if (err.message?.includes("blocked") || err.message?.includes("not found")) {
        state.subscribedChats.delete(chatId);
      }
    }
  }
}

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

export function startBot(): void {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    logger.warn("TELEGRAM_BOT_TOKEN not set — Telegram bot disabled");
    return;
  }

  bot = new TelegramBot(token, { polling: true });
  logger.info("Telegram bot started with polling");

  bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    state.subscribedChats.add(chatId);
    const welcome = [
      `🤖 *WINGO PREDICTION BOT*`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `Welcome! You are now subscribed to live predictions.`,
      ``,
      `*Commands:*`,
      `/predict — Get current prediction`,
      `/result <number> — Submit result (0-9)`,
      `/stats — View your stats & balance`,
      `/setbet <amount> — Set bet amount`,
      `/stop — Stop receiving predictions`,
      `/start — Subscribe to predictions`,
      ``,
      `_27-Algorithm Ensemble Engine running 24/7_ 💡`,
    ].join("\n");
    bot!.sendMessage(chatId, welcome, { parse_mode: "Markdown" });
  });

  bot.onText(/\/stop/, (msg) => {
    state.subscribedChats.delete(msg.chat.id);
    bot!.sendMessage(msg.chat.id, "⏹️ Unsubscribed. Send /start to re-subscribe.", { parse_mode: "Markdown" });
  });

  bot.onText(/\/predict/, (msg) => {
    const chatId = msg.chat.id;
    state.subscribedChats.add(chatId);
    const period = getCurrentPeriod();
    const pred = runEnsemble(state.history, period + 1);
    state.lastPredictionPeriod = period;
    state.predictions.push({ prediction: pred, betAmount: state.betAmount, profitLoss: 0, notifiedAt: Date.now() });
    bot!.sendMessage(chatId, formatPredictionMsg(pred.period, pred.color, pred.size, pred.confidence), { parse_mode: "Markdown" });
  });

  bot.onText(/\/result(?:\s+(\d))?/, (msg, match) => {
    const chatId = msg.chat.id;
    const numStr = match?.[1];
    if (!numStr || isNaN(parseInt(numStr))) {
      bot!.sendMessage(chatId, "❌ Usage: `/result 5` (enter number 0-9)", { parse_mode: "Markdown" });
      return;
    }
    const num = parseInt(numStr);
    if (num < 0 || num > 9) {
      bot!.sendMessage(chatId, "❌ Number must be between 0-9", { parse_mode: "Markdown" });
      return;
    }
    registerResult(num);
    bot!.sendMessage(chatId, `✅ Result *${num}* registered. Processing...`, { parse_mode: "Markdown" });
  });

  bot.onText(/\/stats/, (msg) => {
    bot!.sendMessage(msg.chat.id, formatStatsMsg(), { parse_mode: "Markdown" });
  });

  bot.onText(/\/setbet(?:\s+(\d+(?:\.\d+)?))?/, (msg, match) => {
    const chatId = msg.chat.id;
    const amtStr = match?.[1];
    if (!amtStr || isNaN(parseFloat(amtStr))) {
      bot!.sendMessage(chatId, "❌ Usage: `/setbet 50`", { parse_mode: "Markdown" });
      return;
    }
    const amt = parseFloat(amtStr);
    if (amt <= 0) {
      bot!.sendMessage(chatId, "❌ Bet amount must be > 0", { parse_mode: "Markdown" });
      return;
    }
    state.betAmount = amt;
    bot!.sendMessage(chatId, `✅ Bet amount set to *₹${amt}*`, { parse_mode: "Markdown" });
  });

  bot.on("polling_error", (err) => {
    logger.error({ err: err.message }, "Telegram polling error");
  });

  // Auto-predict every period
  setInterval(() => {
    if (!state.isRunning) return;
    const secsLeft = getSecondsUntilNext();
    // Send prediction at ~28s mark (2s after new period starts)
    if (secsLeft >= 27 && secsLeft <= 28) {
      generateAndBroadcastPrediction();
    }
  }, 500);

  logger.info("Telegram bot scheduler started");
}
