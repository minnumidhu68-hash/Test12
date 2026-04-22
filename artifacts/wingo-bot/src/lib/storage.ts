
import type { PeriodResult, Prediction } from "./algorithms";

const HISTORY_KEY = "wingo_history";
const PREDICTIONS_KEY = "wingo_predictions";
const BET_KEY = "wingo_bet_amount";
const BALANCE_KEY = "wingo_balance";

export function loadHistory(): PeriodResult[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveHistory(history: PeriodResult[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-200)));
  } catch {}
}

export interface PredictionRecord {
  prediction: Prediction;
  actual?: PeriodResult;
  outcome?: "win" | "loss" | "pending";
  betAmount: number;
  profitLoss: number;
}

export function loadPredictions(): PredictionRecord[] {
  try {
    const raw = localStorage.getItem(PREDICTIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function savePredictions(predictions: PredictionRecord[]): void {
  try {
    localStorage.setItem(PREDICTIONS_KEY, JSON.stringify(predictions.slice(-500)));
  } catch {}
}

export function loadBetAmount(): number {
  try {
    return parseFloat(localStorage.getItem(BET_KEY) ?? "10") || 10;
  } catch {
    return 10;
  }
}

export function saveBetAmount(amount: number): void {
  localStorage.setItem(BET_KEY, amount.toString());
}

export function loadBalance(): number {
  try {
    return parseFloat(localStorage.getItem(BALANCE_KEY) ?? "1000") || 1000;
  } catch {
    return 1000;
  }
}

export function saveBalance(amount: number): void {
  localStorage.setItem(BALANCE_KEY, amount.toString());
}

export function clearAll(): void {
  localStorage.removeItem(HISTORY_KEY);
  localStorage.removeItem(PREDICTIONS_KEY);
  localStorage.removeItem(BALANCE_KEY);
}
