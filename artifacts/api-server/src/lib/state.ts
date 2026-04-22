
import type { PeriodResult, Prediction } from "./algorithms";

export interface PredictionRecord {
  prediction: Prediction;
  actual?: PeriodResult;
  outcome?: "win" | "loss";
  betAmount: number;
  profitLoss: number;
  notifiedAt?: number;
}

export interface BotState {
  history: PeriodResult[];
  predictions: PredictionRecord[];
  balance: number;
  betAmount: number;
  isRunning: boolean;
  subscribedChats: Set<number>;
  lastPredictionPeriod: number;
}

export const state: BotState = {
  history: [],
  predictions: [],
  balance: 1000,
  betAmount: 10,
  isRunning: true,
  subscribedChats: new Set(),
  lastPredictionPeriod: 0,
};
