import { WealthPreference } from "@/src/utils/wealthPreference";

export type { WealthPreference };

export type PortfolioType =
  | "wealthgoal"
  | "wealthfix"
  | "wealthflex"
  | "wealthfam"
  | "wealthflow";

export interface Portfolio {
  id: string;
  userId: string;
  name: string;
  balance: string; // in kobo
  interestRate?: number; // omitted by backend for IMPACT_WEALTH
  targetAmount: string; // in kobo
  maturityDate: string; // ISODate
  type: string;
  createdAt: string; // ISODate
  status: string;
  wealthPreference?: WealthPreference;
  wealthPreferenceChangedAt?: string | null;
  // Calculated fields from backend (omitted for IMPACT_WEALTH)
  dailyGrowth?: string | number;
  accruedInterest?: string | number;
  interestAccrued?: string | number;
  projectedInterest?: string | number;
  progressPercentage?: number;
  daysRemaining?: number;
  nextDebitDate?: string;
  // AutoSave fields
  autoSaveEnabled?: boolean;
  autoSaveAmount?: string | number;
  autoSaveFrequency?: string;
  autoSaveSource?: string;
  nextAutoSaveDate?: string;
  // Legacy
  totalYieldEarned?: string | number;
  metadata?: any;
}

export interface CreatePortfolioRequest {
  name: string;
  amount: number; // initial amount
  targetAmount?: number;
  maturityDate?: string;
  wealthPreference?: WealthPreference;
  autoSaveEnabled?: boolean;
  autoSaveFrequency?: "DAILY" | "WEEKLY" | "MONTHLY";
  autoSaveAmount?: number;
  autoSaveSource?: "WALLET" | "CARD";
  nextAutoSaveDate?: string;
  metadata?: any;
}

export interface UpdatePortfolioWealthPreferenceRequest {
  wealthPreference: WealthPreference;
}

export interface TopUpRequest {
  amount: number;
  source: "WALLET" | "CARD";
  paymentMethodId?: string;
  redirectUrl?: string;
}

export interface WithdrawToWalletRequest {
  amount: number;
  pin: string;
}

export interface TerminateRequest {
  pin: string;
}

export interface PortfolioTransaction {
  id: string;
  portfolioId: string;
  type: string;
  amount: string;
  description: string;
  reference: string;
  createdAt: string;
}

export interface TransferPortfolioFundsRequest {
  amount: number;
  destinationType: "WALLET" | "PORTFOLIO" | "BANK";
  destinationId?: string;
  bankDetails?: {
    accountNumber: string;
    bankCode: string;
  };
  pin: string;
}

export interface UpdateAutoSaveRequest {
  autoSaveEnabled?: boolean;
  autoSaveAmount?: number;
  autoSaveFrequency?: "DAILY" | "WEEKLY" | "MONTHLY";
  autoSaveSource?: "WALLET" | "CARD";
}

export interface PortfolioSummaryItem {
  portfolioType: string;
  totalBalance: string;
  dailyGrowth: string;
  annualPercentageYield: number;
  growthTrend: "UP" | "DOWN" | string;
}

export interface PortfolioRateConfig {
  annualInterestRate: number;
  label: string;
  minimumAmount?: number;
  maximumAmount?: number;
  minimumTenureDays?: number;
  maximumTenureDays?: number;
  earlyWithdrawalPenaltyPercentage?: number;
  [key: string]: any;
}

export interface InterestTier {
  id: string;
  name: string;
  portfolioType: BackendPortfolioProductType | null;
  minAmountKobo: string | number;
  minAmountNaira?: number;
  maxAmountKobo: string | number | null;
  maxAmountNaira?: number | null;
  minDurationDays: number | null;
  maxDurationDays: number | null;
  annualRatePct: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PortfolioConfigData {
  rates?: Record<string, PortfolioRateConfig>;
  tiers?: InterestTier[];
  [key: string]: any;
}

export type BackendPortfolioProductType =
  | "WEALTH_FIX"
  | "WEALTH_FLEX"
  | "WEALTH_GOAL"
  | "WEALTH_FAM"
  | "WEALTH_FLOW"
  | "WEALTH_GROUP";

export interface CalculateInterestRequest {
  portfolioType: BackendPortfolioProductType;
  amountKobo: number;
  durationDays?: number;
}

export interface CalculateInterestResponse {
  portfolioType: BackendPortfolioProductType;
  amountKobo: number;
  amountNaira: number;
  durationDays?: number;
  annualRatePct: number;
  tierId?: string;
  tierName?: string;
  projectedInterestKobo: number;
  projectedInterestNaira: number;
  estimatedPayoutKobo: number;
  estimatedPayoutNaira: number;
}
