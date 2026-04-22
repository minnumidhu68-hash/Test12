
import { Router, type IRouter } from "express";
import { state } from "../lib/state";
import { registerResult, generateAndBroadcastPrediction, getCurrentPeriod, getSecondsUntilNext } from "../lib/telegram";
import { runEnsemble } from "../lib/algorithms";

const router: IRouter = Router();

// GET /api/wingo/state — full state for frontend
router.get("/wingo/state", (_req, res) => {
  const settled = state.predictions.filter(p => p.outcome);
  const wins = settled.filter(p => p.outcome === "win").length;
  const totalPL = settled.reduce((a, b) => a + b.profitLoss, 0);

  res.json({
    isRunning: state.isRunning,
    balance: state.balance,
    betAmount: state.betAmount,
    history: state.history.slice(-50),
    predictions: state.predictions.slice(-50),
    wins,
    losses: settled.length - wins,
    winRate: settled.length > 0 ? wins / settled.length : 0,
    totalPL,
    currentPeriod: getCurrentPeriod(),
    secondsLeft: getSecondsUntilNext(),
    subscribedChats: state.subscribedChats.size,
  });
});

// POST /api/wingo/result — submit a result number
router.post("/wingo/result", (req, res) => {
  const { number } = req.body;
  const num = parseInt(number);
  if (isNaN(num) || num < 0 || num > 9) {
    res.status(400).json({ error: "number must be 0-9" });
    return;
  }
  registerResult(num);
  res.json({ ok: true, registered: num });
});

// POST /api/wingo/predict — force new prediction
router.post("/wingo/predict", (_req, res) => {
  const period = getCurrentPeriod();
  const pred = runEnsemble(state.history, period + 1);
  state.lastPredictionPeriod = period;
  state.predictions.push({ prediction: pred, betAmount: state.betAmount, profitLoss: 0, notifiedAt: Date.now() });
  res.json(pred);
});

// POST /api/wingo/bet — update bet amount
router.post("/wingo/bet", (req, res) => {
  const { amount } = req.body;
  const amt = parseFloat(amount);
  if (isNaN(amt) || amt <= 0) {
    res.status(400).json({ error: "amount must be > 0" });
    return;
  }
  state.betAmount = amt;
  res.json({ ok: true, betAmount: state.betAmount });
});

// POST /api/wingo/toggle — start/stop bot
router.post("/wingo/toggle", (_req, res) => {
  state.isRunning = !state.isRunning;
  res.json({ isRunning: state.isRunning });
});

// POST /api/wingo/reset — reset stats
router.post("/wingo/reset", (_req, res) => {
  state.history = [];
  state.predictions = [];
  state.balance = 1000;
  res.json({ ok: true });
});

export default router;
