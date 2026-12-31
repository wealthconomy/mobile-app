export type WealthPreference = "IMPACT_WEALTH" | "INTEREST_WEALTH";

/**
 * Normalizes any UI label or legacy backend string to the strict 2-value backend enum.
 * Any MIXED_WEALTH value is mapped to IMPACT_WEALTH to match the DB migration.
 */
export function normalizeWealthPreference(
  raw?: string | null,
  fallback: WealthPreference = "INTEREST_WEALTH"
): WealthPreference {
  if (!raw) return fallback;
  const upper = String(raw).trim().toUpperCase();
  if (upper.includes("IMPACT") || upper.includes("MIXED")) {
    return "IMPACT_WEALTH";
  }
  if (upper.includes("INTEREST")) {
    return "INTEREST_WEALTH";
  }
  return fallback;
}

export function formatWealthPreferenceLabel(raw?: string | null): string {
  return normalizeWealthPreference(raw) === "IMPACT_WEALTH"
    ? "Impact Wealth"
    : "Interest-Based";
}

export function isImpactWealth(raw?: string | null): boolean {
  if (!raw) return false;
  return normalizeWealthPreference(raw) === "IMPACT_WEALTH";
}

/**
 * Determines whether a specific portfolio should be treated as IMPACT_WEALTH
 * (no interest rate, no daily growth, no interest accrued/projected UI).
 */
export function isImpactPortfolio(
  portfolio?: {
    wealthPreference?: string | null;
    interestRate?: number | string | null;
    metadata?: { wealthPreference?: string | null } | null;
  } | null,
  fallbackUserPreference?: string | null
): boolean {
  if (!portfolio) {
    return isImpactWealth(fallbackUserPreference);
  }
  if (portfolio.wealthPreference) {
    return normalizeWealthPreference(portfolio.wealthPreference) === "IMPACT_WEALTH";
  }
  if (portfolio.metadata?.wealthPreference) {
    return normalizeWealthPreference(portfolio.metadata.wealthPreference) === "IMPACT_WEALTH";
  }
  if (portfolio.interestRate === undefined || portfolio.interestRate === null) {
    return true;
  }
  return isImpactWealth(fallbackUserPreference);
}

/**
 * Determines whether a category overview screen (Goal, Fix, Fam, Flow)
 * should show interest badges, daily growth, and Interest tips copy.
 */
export function shouldShowCategoryInterest(
  activePlans: Array<{
    wealthPreference?: string | null;
    interestRate?: number | string | null;
    metadata?: { wealthPreference?: string | null } | null;
  }>,
  userWealthPreference?: string | null
): boolean {
  if (activePlans.length > 0) {
    return activePlans.some((p) => !isImpactPortfolio(p, userWealthPreference));
  }
  return !isImpactWealth(userWealthPreference);
}

export const WEALTH_FLEX_SWITCH_COOLDOWN_DAYS = 90;

export function getWealthFlexSwitchStatus(portfolio?: {
  wealthPreferenceChangedAt?: string | null;
  createdAt?: string | null;
} | null): { canSwitch: boolean; daysRemaining: number; nextEligibleDate: Date | null } {
  const baseDateStr = portfolio?.wealthPreferenceChangedAt || portfolio?.createdAt;
  if (!baseDateStr) {
    return { canSwitch: true, daysRemaining: 0, nextEligibleDate: null };
  }
  const baseDate = new Date(baseDateStr);
  if (isNaN(baseDate.getTime())) {
    return { canSwitch: true, daysRemaining: 0, nextEligibleDate: null };
  }
  const msPerDay = 1000 * 60 * 60 * 24;
  const elapsedMs = Date.now() - baseDate.getTime();
  const cooldownMs = WEALTH_FLEX_SWITCH_COOLDOWN_DAYS * msPerDay;
  if (elapsedMs >= cooldownMs) {
    return { canSwitch: true, daysRemaining: 0, nextEligibleDate: null };
  }
  const daysRemaining = Math.ceil((cooldownMs - elapsedMs) / msPerDay);
  const nextEligibleDate = new Date(baseDate.getTime() + cooldownMs);
  return { canSwitch: false, daysRemaining, nextEligibleDate };
}
