import { BalanceText } from "@/src/components/common/BalanceText";
import Header from "@/src/components/common/Header";
import { PortfolioPreferenceMenu } from "@/src/components/common/PortfolioPreferenceMenu";
import { isImpactPortfolio, shouldShowCategoryInterest } from "@/src/utils/wealthPreference";
import { AppRefreshIndicator } from "@/src/components/common/AppRefreshIndicator";
import { PortfolioDetailSkeleton } from "@/src/features/home/components/DashboardSkeletons";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowUp, Eye, EyeOff } from "lucide-react-native";
import { useState, useEffect, useMemo, useCallback } from "react";
import { Image, RefreshControl, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/src/store";
import {
  useGetPortfoliosQuery,
  useGetPortfolioConfigQuery,
} from "@/src/store/api/portfolioApi";
import { useGetSystemConfigsQuery } from "@/src/store/api/groupApi";
import { Portfolio } from "@/src/types/portfolio";
import {
  saveCompletedPortfolios,
  hydrateCompletedPortfolios,
  removeCompletedPortfolio,
} from "@/src/store/slices/completedPortfolioSlice";
import { isPortfolioCompleted } from "@/src/utils/formatters";
import { getGroupedSubscribedRate, getSubscribedPortfolioRate } from "@/src/utils/interestTiers";

const THEME = "#005F61"; // Dark teal for text/buttons
const THEME_BG = "#D5EDFF"; // Theme light blue

interface Category {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  iconBg: string;
  iconColor: string;
  category: string;
  amount: string;
}

const CATEGORIES: Category[] = [
  {
    id: "daily",
    title: "Daily Wins",
    subtitle:
      "Perfect for small, consistent contributions that build up quickly.",
    icon: "sunny-outline",
    iconBg: "white",
    iconColor: "#0EA5E9",
    category: "Daily",
    amount: "5,000",
  },
  {
    id: "weekly",
    title: "Weekly Milestones",
    subtitle:
      "Ideal for those who receive weekly payments or want to track progress.",
    icon: "calendar-clear-outline",
    iconBg: "white",
    iconColor: "#EF4444",
    category: "Weekly",
    amount: "25,000",
  },
  {
    id: "monthly",
    title: "Monthly Momentum",
    subtitle:
      "Best for salary earners to automate their 'Wealth First' decision.",
    icon: "trending-up-outline",
    iconBg: "white",
    iconColor: "#10B981",
    category: "Monthly",
    amount: "100,000",
  },
  {
    id: "custom",
    title: "Add & Customize",
    subtitle: "Choose and setup your own Wealth Auto.",
    icon: "add-outline",
    iconBg: "white",
    iconColor: "#155D5F",
    category: "Custom",
    amount: "",
  },
];

export default function WealthFlowScreen() {
  const [showBalance, setShowBalance] = useState(true);
  const [showTips, setShowTips] = useState(true);
  const [activeTab, setActiveTab] = useState<"ongoing" | "completed">(
    "ongoing",
  );
  const [refreshing, setRefreshing] = useState(false);

  const user = useSelector((state: RootState) => state.auth.user);

  const dispatch = useDispatch();
  const completedMap = useSelector(
    (state: RootState) => state.completedPortfolio.completedMap
  );

  const { data, isLoading: loading, refetch: refetchFlow } = useGetPortfoliosQuery({ type: "wealthflow" });
  const { data: configData } = useGetPortfolioConfigQuery();
  const { data: systemConfigData } = useGetSystemConfigsQuery();
  const rates = configData?.rates || (configData as any)?.data?.rates;

  const flowConfig = rates?.wealthflow || (rates as any)?.flow;
  const minFlowKobo = flowConfig?.minTargetAmount ?? flowConfig?.minimumAmount ?? 50000;
  const minFlowDuration = flowConfig?.minDurationDays ?? flowConfig?.minimumTenureDays ?? 30;
  const maxFlowDuration = flowConfig?.maxDurationDays ?? flowConfig?.maximumTenureDays ?? 365;
  const flowPenaltyRate = flowConfig?.earlyLiquidationPenaltyRate ?? flowConfig?.earlyWithdrawalPenaltyPercentage ?? 2;
  const minFlowNairaFormatted = (minFlowKobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const handleBack = () => {
    router.replace("/(tabs)/portfolios" as any);
  };

  const allGoals = data?.items || [];

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refetchFlow();
    } finally {
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      refetchFlow();
      (dispatch as any)(hydrateCompletedPortfolios());
    }, [refetchFlow, dispatch])
  );

  useEffect(() => {
    (dispatch as any)(hydrateCompletedPortfolios());
  }, [dispatch]);

  useEffect(() => {
    if (allGoals.length > 0) {
      const completed = allGoals.filter(isPortfolioCompleted);
      if (completed.length > 0) {
        dispatch(
          saveCompletedPortfolios(
            completed.map((p) => ({ ...p, type: p.type || "wealthflow" }))
          )
        );
      }
      // Evict any active plan that was mistakenly stored in completedMap
      allGoals.forEach((p) => {
        if (!isPortfolioCompleted(p) && completedMap[p.id]) {
          dispatch(removeCompletedPortfolio(p.id));
        }
      });
    }
  }, [allGoals, completedMap, dispatch]);

  const ongoingPlans = allGoals.filter((g) => !isPortfolioCompleted(g));
  const completedPlans = useMemo(() => {
    const fromApi = allGoals.filter(isPortfolioCompleted);
    const fromCache = Object.values(completedMap)
      .filter(isPortfolioCompleted)
      .filter((g) => {
        const normType = (g.type || "").toLowerCase().replace(/[-_]/g, "");
        if (normType === "wealthflow" || normType === "flow") return true;
        if (g.metadata?.autoSaveFrequency || g.metadata?.category?.includes("Flow") || g.metadata?.category?.includes("Auto")) return true;
        return false;
      });
    const combined = new Map<string, Portfolio>();
    fromCache.forEach((item) => combined.set(item.id, item));
    fromApi.forEach((item) =>
      combined.set(item.id, {
        ...item,
        type: item.type || "wealthflow",
      })
    );
    return Array.from(combined.values());
  }, [allGoals, completedMap]);

  const formatAmount = (val?: string) => {
    if (!val) return "0.00";
    const amountNum = parseFloat(val) / 100;
    return amountNum.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");
  };

  const ongoingInterestPlans = ongoingPlans.filter((p) => !isImpactPortfolio(p, user?.wealthPreference));
  const showInterest = shouldShowCategoryInterest(ongoingPlans, user?.wealthPreference);
  const totalBalance = allGoals.reduce((sum, g) => sum + parseFloat(g.balance || "0"), 0);
  const tiers = (configData?.tiers || (configData as any)?.data?.tiers) as any;
  const activeFlowRate = getGroupedSubscribedRate(ongoingInterestPlans, tiers);
  const flowRateLabel = showInterest && activeFlowRate != null ? `${activeFlowRate}% P.A.` : undefined;

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1 }} className="bg-white" edges={["top"]}>
        <StatusBar style="dark" />
        <Header
          title="WealthFlow"
          onBack={handleBack}
          rightElement={
          <PortfolioPreferenceMenu
            portfolioType="flow"
            portfolio={{
              id: "flow-overview",
              wealthPreference: showInterest ? "INTEREST_WEALTH" : "IMPACT_WEALTH",
            }}
          />
        }
        />
        <PortfolioDetailSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }} className="bg-white" edges={["top"]}>
      <StatusBar style="dark" />
      <Header
        title="WealthFlow"
        onBack={handleBack}
        rightElement={
          <PortfolioPreferenceMenu
            portfolioType="flow"
            portfolio={{
              id: "flow-overview",
              wealthPreference: showInterest ? "INTEREST_WEALTH" : "IMPACT_WEALTH",
            }}
          />
        }
      />

      <AppRefreshIndicator refreshing={refreshing} topOffset={65} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="transparent"
            colors={["#005F61"]}
            progressBackgroundColor="#FFFFFF"
          />
        }
      >
        <View className="px-5 py-2">
          {/* ── Hero Card ────────────────────────────────────────── */}
          <View
            className="relative overflow-hidden mb-8"
            style={{
              width: "100%",
              maxWidth: 365,
              height: 190,
              borderTopLeftRadius: 50,
              borderTopRightRadius: 20,
              borderBottomRightRadius: 50,
              borderBottomLeftRadius: 20,
              backgroundColor: THEME_BG,
              shadowColor: "#323232",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.12,
              shadowRadius: 13,
              elevation: 5,
              alignSelf: "center",
            }}
          >
            {/* Decorative Background Graphic */}
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                width: 180,
                height: 180,
                right: -40,
                top: -10,
                opacity: 0.3,
                zIndex: 1,
              }}
            >
              <Image
                source={require("../../../assets/images/auto.png.png")}
                style={{ width: "100%", height: "100%" }}
                resizeMode="contain"
              />
            </View>

            <View
              style={{ position: "absolute", top: 22, left: 20, right: 20, zIndex: 10 }}
            >
              <View
                className="flex-row items-center justify-between mb-1"
                style={{ width: 280 }}
              >
                <View className="flex-row items-center gap-2">
                  <Text
                    maxFontSizeMultiplier={1.35}
                    className="text-[#1A1A1A] text-[13px] font-kumbh-semibold"
                  >
                    Total Savings
                  </Text>
                  {showInterest && flowRateLabel ? (
                    <View className="bg-[#E0F2F1] px-2 py-0.5 rounded-full">
                      <Text className="text-[#005F61] text-[10px] font-kumbh-bold">
                        {flowRateLabel}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <TouchableOpacity
                  onPress={() => setShowBalance(!showBalance)}
                  className="p-1"
                >
                  {showBalance ? (
                    <Eye size={18} color="#1A1A1A" />
                  ) : (
                    <EyeOff size={18} color="#1A1A1A" />
                  )}
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => router.push("/education/win-up" as any)}
                activeOpacity={0.8}
                className="flex-row items-baseline mb-1"
              >
                {showBalance ? (
                  <BalanceText
                    amount={`₦${formatAmount(totalBalance.toString())}`}
                    fontSize={31}
                    color="#1A1A1A"
                  />
                ) : (
                  <Text className="text-[#1A1A1A] text-[31px] font-extrabold tracking-tight">
                    ***
                  </Text>
                )}
                <Text className="text-[#1A1A1A] text-[34px] font-light ml-4 mb-1">
                  ›
                </Text>
              </TouchableOpacity>

              {showInterest && (
                <View className="flex-row items-center space-x-1">
                  <Text
                    maxFontSizeMultiplier={1.35}
                    className="text-[#1A1A1A] text-[12px] font-kumbh-semibold"
                  >
                    Your wealth grew to ₦0.00 today
                  </Text>
                  <ArrowUp size={14} color="#4CAF50" style={{ marginLeft: 4 }} />
                </View>
              )}
            </View>

            <TouchableOpacity
              className="absolute bg-white items-center justify-center"
              style={{
                width: 160,
                height: 40,
                borderRadius: 18,
                bottom: 16,
                right: 20,
                elevation: 3,
                zIndex: 20,
              }}
              onPress={() => router.push("/portfolio/create/flow")}
            >
              <Text style={{ color: THEME }} className="font-bold text-[14px]">
                Create a WealthFlow
              </Text>
            </TouchableOpacity>
          </View>

          {/* ── Tips Box ─────────────────────────────────────────── */}
          {showTips && (
            <View
              className="relative rounded-[24px] p-6 mb-8"
              style={{ backgroundColor: THEME_BG }}
            >
              <TouchableOpacity
                className="absolute right-4 top-4 z-10"
                onPress={() => setShowTips(false)}
              >
                <Ionicons name="close" size={20} color={THEME} />
              </TouchableOpacity>
              <Text
                className="font-extrabold text-[12px] mb-4"
                style={{ color: THEME }}
              >
                What's on WealthFlow? 🚀
              </Text>
              <View>
                {(showInterest
                  ? [
                      "Savings should not be a struggle; set it and watch it grow",
                      "Grow wealth with attractive returns up to 13% per annum.",
                      "Minimum WealthFlow duration of 90 days.",
                      "You can start a WealthFlow with as low as ₦1,000",
                      "Early liquidation attracts a penalty.",
                    ]
                  : [
                      "Savings should not be a struggle; set it and watch it grow",
                      "Minimum WealthFlow duration of 90 days.",
                      "You can start a WealthFlow with as low as ₦1,000",
                      "Early liquidation attracts a penalty.",
                    ]
                ).map((tip, i, arr) => (
                  <View
                    key={i}
                    className={`flex-row items-start ${i < arr.length - 1 ? "mb-3" : ""}`}
                  >
                    <Text className="mr-2 text-[12px]">🚀</Text>
                    <Text
                      className="text-[12px] flex-1 leading-[17px] font-kumbh-semibold"
                      style={{ color: THEME }}
                    >
                      {tip}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* ── Category Grid (2x2) ───────────────────────────────── */}
          <View className="mb-8">
            <Text className="text-[18px] font-bold text-[#323232] mb-4">
              Categories of Wealth Flow
            </Text>
            <View
              className="flex-row flex-wrap justify-between"
              style={{ gap: 12 }}
            >
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={{
                    width: "48%",
                    height: 124,
                    backgroundColor: THEME_BG,
                    borderRadius: 15,
                    padding: 12,
                    justifyContent: "center",
                  }}
                  onPress={() =>
                    router.push({
                      pathname: "/portfolio/create/flow",
                      params: {
                        category: cat.title,
                        amount: cat.amount,
                        frequency: cat.category,
                        title: cat.id === "custom" ? "" : cat.title,
                      },
                    })
                  }
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      backgroundColor: cat.iconBg,
                      borderRadius: 8,
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: 8,
                    }}
                  >
                    <Ionicons
                      name={cat.icon as any}
                      size={20}
                      color={cat.iconColor}
                    />
                  </View>
                  <Text
                    maxFontSizeMultiplier={1.35}
                    className="font-bold text-[14px] mb-0.5"
                    style={{ color: THEME }}
                  >
                    {cat.title}
                  </Text>
                  <Text
                    className="text-[13px] leading-[18px] font-kumbh-semibold"
                    style={{ color: THEME }}
                    numberOfLines={2}
                  >
                    {cat.subtitle}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── Tabs ─────────────────────────────────────────────── */}
          <View
            style={{
              width: "100%",
              height: 40,
              flexDirection: "row",
              justifyContent: "space-between",
              marginBottom: 30,
            }}
          >
            <TouchableOpacity
              onPress={() => setActiveTab("ongoing")}
              activeOpacity={1}
              style={{
                width: "49%",
                height: 40,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor:
                  activeTab === "ongoing" ? THEME_BG : "transparent",
                borderBottomWidth: activeTab === "ongoing" ? 2 : 0,
                borderBottomColor: THEME,
                borderRadius: 4,
              }}
            >
              <Text
                style={{
                  color: THEME,
                  fontSize: 13,
                  fontWeight: activeTab === "ongoing" ? "700" : "500",
                }}
              >
                Progress Tracking
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setActiveTab("completed")}
              activeOpacity={1}
              style={{
                width: "49%",
                height: 40,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor:
                  activeTab === "completed" ? THEME_BG : "transparent",
                borderBottomWidth: activeTab === "completed" ? 2 : 0,
                borderBottomColor: THEME,
                borderRadius: 4,
              }}
            >
              <Text
                style={{
                  color: THEME,
                  fontSize: 13,
                  fontWeight: activeTab === "completed" ? "700" : "500",
                }}
              >
                Completed Wealth
              </Text>
            </TouchableOpacity>
          </View>

          {/* ── Plan List ────────────────────────────────────────── */}
          <View style={{ width: "100%" }}>
            {activeTab === "ongoing" ? (
              ongoingPlans.length === 0 ? (
                <EmptyState
                  icon="🏎️"
                  text="You haven't created a Wealth Flow yet!"
                  subtext="Start creating goals, your funds are locked until your defined target date is reached, preventing impulsive spending."
                />
              ) : (
                ongoingPlans.map((plan) => (
                  <AutoListItem key={plan.id} plan={plan} tiers={tiers} />
                ))
              )
            ) : completedPlans.length === 0 ? (
              <EmptyState
                icon="🏆"
                text="No completed plans yet"
                subtext="Your completed plans will appear here."
              />
            ) : (
              completedPlans.map((plan) => (
                <AutoListItem key={plan.id} plan={plan} isCompleted tiers={tiers} />
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function EmptyState({
  icon,
  text,
  subtext,
}: {
  icon: string;
  text: string;
  subtext: string;
}) {
  const THEME_BG = "#D5EDFF";
  return (
    <View className="items-center justify-center py-20 px-10">
      <View
        style={{
          width: 60,
          height: 60,
          borderRadius: 30,
          backgroundColor: THEME_BG,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 16,
        }}
      >
        <Text style={{ fontSize: 32 }}>{icon}</Text>
      </View>
      <Text
        maxFontSizeMultiplier={1.35}
        className="font-bold text-[16px] text-center mb-2"
        style={{ color: "#323232" }}
      >
        {text}
      </Text>
      <Text
        maxFontSizeMultiplier={1.35}
        className="text-[13px] leading-[18px] font-kumbh-semibold text-center text-[#4B5563]"
      >
        {subtext}
      </Text>
    </View>
  );
}

function AutoListItem({
  plan,
  isCompleted,
  tiers,
}: {
  plan: Portfolio;
  isCompleted?: boolean;
  tiers?: any[];
}) {
  const THEME_BG = "#D5EDFF";
  const completed = Boolean(isCompleted || isPortfolioCompleted(plan));
  const itemRate = getSubscribedPortfolioRate(plan, tiers);
  
  const formatAmount = (val: string) => {
    if (!val) return "0.00";
    const amountNum = parseFloat(val) / 100;
    return amountNum.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");
  };

  const progress = completed
    ? 1
    : parseFloat(plan.targetAmount) > 0
    ? parseFloat(plan.balance) / parseFloat(plan.targetAmount)
    : 0;

  const growthVal =
    (plan as any).interestAccrued ??
    (plan as any).accruedInterest ??
    plan.dailyGrowth ??
    (plan as any).totalYieldEarned ??
    "0";
  
  const formattedDate = new Date(plan.maturityDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  const getDaysLeft = () => {
    const end = new Date(plan.maturityDate).getTime();
    const now = new Date().getTime();
    const diff = end - now;
    if (diff <= 0) return 0;
    return Math.ceil(diff / (1000 * 3600 * 24));
  };

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={() =>
        router.push({
          pathname: "/portfolio/detail/flow/[id]",
          params: { id: plan.id },
        })
      }
      className="mb-6 flex-row items-center border-b border-[#F3F4F6] pb-4"
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: THEME_BG,
          alignItems: "center",
          justifyContent: "center",
          marginRight: 12,
        }}
      >
        <Text style={{ fontSize: 20 }}>
          {plan.metadata?.autoSaveFrequency === "DAILY" ? "⏰" : "📅"}
        </Text>
      </View>

      <View className="flex-1">
        <View className="flex-row justify-between items-center mb-1">
          <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
            <Text className="text-[14px] font-bold text-[#1A1A1A]" numberOfLines={1}>
              {plan.name}
            </Text>
            {!isImpactPortfolio(plan) && itemRate != null ? (
              <View className="bg-[#E0F2F1] px-1.5 py-0.5 rounded-full ml-2">
                <Text style={{ color: "#005F61", fontSize: 9, fontWeight: "700" }}>
                  {itemRate}% P.A.
                </Text>
              </View>
            ) : isImpactPortfolio(plan) ? (
              <View className="bg-[#E6F4F4] px-1.5 py-0.5 rounded-full ml-2">
                <Text style={{ color: "#155D5F", fontSize: 9, fontWeight: "700" }}>
                  Impact
                </Text>
              </View>
            ) : null}
          </View>
          <Text className="text-[14px] font-bold text-[#1A1A1A]">
            ₦{formatAmount(plan.targetAmount)}
          </Text>
        </View>

        <View className="flex-row justify-between items-center mb-2">
          <View>
            <Text
              maxFontSizeMultiplier={1.35}
              className="text-[12px] leading-[16px] text-[#4B5563] font-kumbh-semibold"
            >
              {plan.metadata?.category || "Flow"}
            </Text>
            {!isImpactPortfolio(plan) && (
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={{ fontSize: 12, color: "#166534", fontWeight: "700" }}
                >
                  Wealth growth ₦{formatAmount(growthVal.toString())}{" "}
                </Text>
                <ArrowUp size={12} color="#4CAF50" />
              </View>
            )}
          </View>
          <View className="flex-1 max-w-[120px] ml-4">
            <View
              style={{
                height: 4,
                backgroundColor: THEME_BG,
                borderRadius: 2,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${Math.min(progress * 100, 100)}%`,
                  height: 4,
                  backgroundColor: isCompleted ? "#4CAF50" : "#0EA5E9",
                }}
              />
            </View>
          </View>
        </View>

        <View className="flex-row justify-between items-center">
          <Text
            maxFontSizeMultiplier={1.35}
            className="text-[12px] text-[#4B5563] font-kumbh-semibold"
          >
            {Math.round(Math.min(progress * 100, 100))}%
          </Text>
          <Text
            maxFontSizeMultiplier={1.35}
            className="text-[12px] font-kumbh-semibold"
            style={{
              color: isCompleted ? "#166534" : "#4B5563",
              fontWeight: isCompleted ? "700" : "600",
            }}
          >
            {isCompleted ? "Saving Completed" : `${getDaysLeft()} Days Left`}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}
