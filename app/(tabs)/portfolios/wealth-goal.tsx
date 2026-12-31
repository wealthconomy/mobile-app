import { BalanceText } from "@/src/components/common/BalanceText";
import Header from "@/src/components/common/Header";
import { PortfolioPreferenceMenu } from "@/src/components/common/PortfolioPreferenceMenu";
import { isImpactPortfolio, shouldShowCategoryInterest } from "@/src/utils/wealthPreference";
import { AppRefreshIndicator } from "@/src/components/common/AppRefreshIndicator";
import { PortfolioDetailSkeleton } from "@/src/features/home/components/DashboardSkeletons";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowUp, Eye, EyeOff } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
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

const CATEGORIES = [
  { id: "1", title: "Emergency", subtitle: "Save for life's rainy days" },
  { id: "2", title: "Business", subtitle: "Fund your business dreams" },
  { id: "3", title: "School Fees", subtitle: "Fund your education dreams" },
  { id: "4", title: "Vacation", subtitle: "Save for your dream trip" },
];

export default function WealthGoalScreen() {
  const [showBalance, setShowBalance] = useState(true);
  const [showTips, setShowTips] = useState(true);
  const [activeTab, setActiveTab] = useState("tracking"); // 'tracking' or 'completed'
  const [refreshing, setRefreshing] = useState(false);

  const user = useSelector((state: RootState) => state.auth.user);

  const dispatch = useDispatch();
  const completedMap = useSelector(
    (state: RootState) => state.completedPortfolio.completedMap
  );

  const { data, isLoading: loading, refetch: refetchGoals } = useGetPortfoliosQuery({ type: "wealthgoal" });
  const { data: configData } = useGetPortfolioConfigQuery();
  const { data: systemConfigData } = useGetSystemConfigsQuery();
  const rates = configData?.rates || (configData as any)?.data?.rates;

  const goalConfig = rates?.wealthgoal || (rates as any)?.goal;
  const minGoalKobo = goalConfig?.minTargetAmount ?? goalConfig?.minimumAmount ?? 50000;
  const minGoalDuration = goalConfig?.minDurationDays ?? goalConfig?.minimumTenureDays ?? 30;
  const maxGoalDuration = goalConfig?.maxDurationDays ?? goalConfig?.maximumTenureDays ?? 365;
  const goalPenaltyRate = goalConfig?.earlyLiquidationPenaltyRate ?? goalConfig?.earlyWithdrawalPenaltyPercentage ?? 2;
  const minGoalNairaFormatted = (minGoalKobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const handleBack = () => {
    router.replace("/(tabs)/portfolios" as any);
  };

  const allGoals = data?.items || [];

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refetchGoals();
    } finally {
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      refetchGoals();
      (dispatch as any)(hydrateCompletedPortfolios());
    }, [refetchGoals, dispatch])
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
            completed.map((p) => ({ ...p, type: p.type || "wealthgoal" }))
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

  const activeGoals = allGoals.filter((g) => !isPortfolioCompleted(g));
  const completedGoals = useMemo(() => {
    const fromApi = allGoals.filter(isPortfolioCompleted);
    const fromCache = Object.values(completedMap)
      .filter(isPortfolioCompleted)
      .filter((g) => {
        const normType = (g.type || "").toLowerCase().replace(/[-_]/g, "");
        if (normType === "wealthgoal" || normType === "goal") return true;
        if (
          g.metadata?.category &&
          ["Rent", "Business", "School Fees", "Vacation", "Goal"].includes(g.metadata.category)
        ) {
          return true;
        }
        if (
          !normType &&
          !g.metadata?.familyMemberName &&
          !g.metadata?.autoSaveFrequency &&
          !g.metadata?.lockType
        ) {
          return true;
        }
        return false;
      });
    const combined = new Map<string, Portfolio>();
    fromCache.forEach((item) => combined.set(item.id, item));
    fromApi.forEach((item) =>
      combined.set(item.id, {
        ...item,
        type: item.type || "wealthgoal",
      })
    );
    return Array.from(combined.values());
  }, [allGoals, completedMap]);

  const formatAmount = (val?: string) => {
    if (!val) return "0.00";
    const amountNum = parseFloat(val) / 100;
    return amountNum.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");
  };

  const activeInterestGoals = activeGoals.filter((g) => !isImpactPortfolio(g, user?.wealthPreference));
  const showInterest = shouldShowCategoryInterest(activeGoals, user?.wealthPreference);
  const totalBalance = allGoals.reduce((sum, g) => sum + parseFloat(g.balance || "0"), 0);
  const tiers = (configData?.tiers || (configData as any)?.data?.tiers) as any;
  const activeGoalRate = getGroupedSubscribedRate(activeInterestGoals, tiers);
  const goalRateLabel = showInterest && activeGoalRate != null ? `${activeGoalRate}% P.A.` : undefined;
  const dailyGrowthFormatted = (
    activeInterestGoals.reduce((sum, g) => sum + (parseFloat(g.dailyGrowth?.toString() || "0") || 0), 0) / 100
  ).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1 }} className="bg-white" edges={["top"]}>
        <StatusBar style="dark" />
        <Header title="WealthGoal" onBack={handleBack} />
        <PortfolioDetailSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }} className="bg-white" edges={["top"]}>
      <StatusBar style="dark" />
      <Header
        title="WealthGoal"
        onBack={handleBack}
        rightElement={
          <PortfolioPreferenceMenu
            portfolioType="goal"
            portfolio={{
              id: "goal-overview",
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
            colors={["#F3007A"]}
            progressBackgroundColor="#FFFFFF"
          />
        }
      >
        <View className="px-5 py-2">
          {/* Main Card */}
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
              backgroundColor: "#F8E5EE",
              shadowColor: "#323232",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.12,
              shadowRadius: 13,
              elevation: 10,
              alignSelf: "center",
            }}
          >
            {/* Decorative Background Graphic */}
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                width: 250,
                height: 250,
                right: -30,
                top: 25,
                transform: [{ rotate: "140deg" }],
                opacity: 0.3,
                zIndex: 1,
              }}
            >
              <Image
                source={require("../../../assets/images/arrow.png")}
                style={{ width: "100%", height: "100%" }}
                resizeMode="contain"
              />
            </View>

            <View
              style={{
                position: "absolute",
                top: 22,
                left: 20,
                right: 20,
                zIndex: 10,
              }}
            >
              <View className="flex-row items-center justify-between mb-1">
                <View className="flex-row items-center gap-2">
                  <Text
                    maxFontSizeMultiplier={1.35}
                    className="text-[#1A1A1A] text-[13px] font-kumbh-semibold"
                  >
                    Total Savings
                  </Text>
                  {showInterest && goalRateLabel ? (
                    <View className="bg-[#FCE4EC] px-2 py-0.5 rounded-full">
                      <Text className="text-[#F3007A] text-[10px] font-kumbh-bold">
                        {goalRateLabel}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <TouchableOpacity
                  onPress={() => setShowBalance(!showBalance)}
                  className="p-1"
                  activeOpacity={0.7}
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
                    Your wealth grew by ₦{dailyGrowthFormatted} today
                  </Text>
                  <ArrowUp size={14} color="#4CAF50" style={{ marginLeft: 4 }} />
                </View>
              )}
            </View>

            <TouchableOpacity
              className="absolute bg-white items-center justify-center"
              style={{
                width: 200,
                height: 40,
                borderRadius: 18,
                bottom: 16,
                right: 20,
                elevation: 3,
                zIndex: 20,
              }}
              onPress={() => router.push("/portfolio/create/goal" as any)}
            >
              <Text className="text-[#F3007A] font-bold text-[14px]">
                Create a WealthGoal
              </Text>
            </TouchableOpacity>
          </View>

          {/* Tips Box */}
          {showTips && (
            <View
              className="rounded-[24px] p-6 mb-8"
              style={{ backgroundColor: "#FFE6F2B2" }}
            >
              <TouchableOpacity
                className="absolute right-4 top-4 z-10"
                onPress={() => setShowTips(false)}
              >
                <Ionicons name="close" size={20} color="#F3007A" />
              </TouchableOpacity>
              <Text
                className="font-extrabold text-[13px] mb-4"
                style={{ color: "#A20050" }}
              >
                What's on WealthGoal? 🎯✨
              </Text>
              <View>
                {(showInterest
                  ? [
                      "Stay committed through WealthGoal and block off temptation",
                      "Grow wealth with attractive returns up to 13% per annum.",
                      "Minimum WealthGoal duration of 90 days.",
                      "You can start a WealthGoal with as low as ₦1,000",
                      "Early liquidation attracts a penalty.",
                    ]
                  : [
                      "Stay committed through WealthGoal and block off temptation",
                      "Build wealth towards different goals and objectives",
                      "Minimum WealthGoal duration of 90 days.",
                      "You can start a WealthGoal with as low as ₦1,000",
                      "Early liquidation attracts a penalty.",
                    ]
                ).map((tip, i, arr) => (
                  <View
                    key={i}
                    className={`flex-row items-start ${i < arr.length - 1 ? "mb-3" : ""}`}
                  >
                    <Text className="mr-2 text-[12px]">✅</Text>
                    <Text
                      className="text-[12px] flex-1 leading-[17px] font-kumbh-semibold"
                      style={{ color: "#A20050" }}
                    >
                      {tip}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Category Selector */}
          <View className="mb-8">
            <Text className="text-[18px] font-bold text-[#323232] mb-4">
              Select a Category
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingRight: 20 }}
            >
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={{
                    width: 160,
                    height: 122,
                    backgroundColor: "#FFEEF7",
                    borderRadius: 15,
                    padding: 12,
                    marginRight: 15,
                    justifyContent: "center",
                  }}
                  onPress={() =>
                    router.push(`/portfolio/create/goal?category=${cat.title}`)
                  }
                >
                  <View className="mb-2">
                    {cat.title === "Rent" && (
                      <Text className="text-[24px]">🏠</Text>
                    )}
                    {cat.title === "Business" && (
                      <Text className="text-[24px]">💼</Text>
                    )}
                    {cat.title === "School Fees" && (
                      <Text className="text-[24px]">🎓</Text>
                    )}
                    {cat.title === "Vacation" && (
                      <Text className="text-[24px]">✈️</Text>
                    )}
                  </View>
                  <Text
                    maxFontSizeMultiplier={1.35}
                    className="font-bold text-[14px] mb-0.5"
                    style={{ color: "#F3007A" }}
                  >
                    {cat.title}
                  </Text>
                  <Text
                    className="text-[13px] leading-[18px] font-kumbh-semibold"
                    style={{ color: "#A20050" }}
                  >
                    {cat.subtitle}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* HR Line After Categories */}
          <View
            style={{
              height: 2,
              backgroundColor: "#EEEEEE",
              width: "100%",
              alignSelf: "center",
              marginBottom: 30,
            }}
          />

          {/* Goal Tabs */}
          <View
            style={{
              width: "100%",
              height: 40,
              alignSelf: "center",
              flexDirection: "row",
              justifyContent: "space-between",
            }}
            className="mb-8"
          >
            <TouchableOpacity
              onPress={() => setActiveTab("tracking")}
              activeOpacity={1}
              style={{
                width: "49%",
                height: 40,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor:
                  activeTab === "tracking" ? "#FFEEF7" : "transparent",
                borderBottomWidth: activeTab === "tracking" ? 2 : 0,
                borderBottomColor: "#F3007A",
                borderTopLeftRadius: 15,
                padding: 10,
              }}
            >
              <Text
                style={{
                  color: "#F3007A",
                  fontSize: 12,
                  fontWeight: activeTab === "tracking" ? "700" : "500",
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
                  activeTab === "completed" ? "#FFEEF7" : "transparent",
                borderBottomWidth: activeTab === "completed" ? 2 : 0,
                borderBottomColor: "#F3007A",
                borderTopLeftRadius: 15, // Mirror the design
                padding: 10,
              }}
            >
              <Text
                style={{
                  color: "#F3007A",
                  fontSize: 12,
                  fontWeight: activeTab === "completed" ? "700" : "500",
                }}
              >
                Completed Goals
              </Text>
            </TouchableOpacity>
          </View>

          {/* Goal List */}
          <View style={{ width: "100%" }}>
            {activeTab === "tracking" ? (
              activeGoals.length === 0 ? (
                <View className="items-center justify-center py-20 px-10">
                  <MaterialCommunityIcons
                    name="target"
                    size={32}
                    color="#F3007A"
                  />
                  <Text className="text-[#F3007A] font-bold text-[16px] mt-4 mb-2">
                    You haven't created a Wealth Goal yet!
                  </Text>
                  <Text className="text-[#A20050] text-[13px] leading-[18px] font-kumbh-semibold text-center">
                    Start creating goals to visual your journey toward your Win.
                  </Text>
                </View>
              ) : (
                activeGoals.map((goal) => (
                  <GoalListItem key={goal.id} goal={goal} tiers={tiers} />
                ))
              )
            ) : completedGoals.length === 0 ? (
              <View className="items-center justify-center py-20 px-10">
                <Text className="text-[#4B5563] text-[13px] leading-[18px] font-kumbh-semibold italic text-center">
                  No completed goals yet
                </Text>
              </View>
            ) : (
              completedGoals.map((goal) => (
                <GoalListItem key={goal.id} goal={goal} tiers={tiers} />
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function GoalListItem({ goal, tiers }: { goal: Portfolio, tiers?: any[] }) {
  const isCompleted = isPortfolioCompleted(goal);
  const itemRate = getSubscribedPortfolioRate(goal, tiers);

  const formatAmount = (val: string) => {
    if (!val) return "0.00";
    const amountNum = parseFloat(val) / 100; // kobo to naira
    return amountNum.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");
  };

  const progress = isCompleted
    ? 1
    : parseFloat(goal.targetAmount) > 0
    ? parseFloat(goal.balance) / parseFloat(goal.targetAmount)
    : 0;

  const growthVal =
    (goal as any).interestAccrued ??
    (goal as any).accruedInterest ??
    goal.dailyGrowth ??
    (goal as any).totalYieldEarned ??
    "0";
  
  const formattedDate = new Date(goal.maturityDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  const getDaysLeft = () => {
    const end = new Date(goal.maturityDate).getTime();
    const now = new Date().getTime();
    const diff = end - now;
    if (diff <= 0) return 0;
    return Math.ceil(diff / (1000 * 3600 * 24));
  };

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={() => router.push(`/portfolio/detail/goal/${goal.id}` as any)}
      style={{
        width: "100%",
        minHeight: 51,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "white",
        borderBottomWidth: 2,
        borderBottomColor: "#EEEEEE",
        marginBottom: 20,
        paddingBottom: 20,
      }}
    >
      {/* Goal Icon Circle */}
      <View
        style={{
          width: 51,
          height: 51,
          borderRadius: 200,
          backgroundColor: "#FFEEF7",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontSize: 20 }}>🎯</Text>
      </View>

      {/* Text Area */}
      <View style={{ flex: 1, marginLeft: 12, minHeight: 51, justifyContent: "space-between" }}>
        {/* Row 1: Title & Right Side (Arrow/Amount) */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
            <Text
              maxFontSizeMultiplier={1.35}
              style={{ fontSize: 13, fontWeight: "700", color: "#1A1A1A" }}
              numberOfLines={1}
            >
              {goal.name}
            </Text>
            {!isImpactPortfolio(goal) && itemRate != null ? (
              <View className="bg-[#FCE4EC] px-1.5 py-0.5 rounded-full ml-2">
                <Text style={{ color: "#F3007A", fontSize: 9, fontWeight: "700" }}>
                  {itemRate}% P.A.
                </Text>
              </View>
            ) : isImpactPortfolio(goal) ? (
              <View className="bg-[#E6F4F4] px-1.5 py-0.5 rounded-full ml-2">
                <Text style={{ color: "#155D5F", fontSize: 9, fontWeight: "700" }}>
                  Impact
                </Text>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ fontSize: 12, marginRight: 2 }}>
              {isCompleted ? "🏆" : "🎯"}
            </Text>
            <Text
              maxFontSizeMultiplier={1.35}
              style={{ fontSize: 12, fontWeight: "700", color: "#1A1A1A" }}
            >
              ₦{formatAmount(goal.targetAmount)}
            </Text>
          </View>
        </View>

        {/* Row 2: Subtitle/Amount Up & Progress Bar */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text
              maxFontSizeMultiplier={1.35}
              style={{ fontSize: 12, lineHeight: 16, color: "#4B5563", fontWeight: "600" }}
            >
              {goal.metadata?.category || "Goal"}
            </Text>
            {!isImpactPortfolio(goal) && (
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

          {/* Progress Bar */}
          <View
            style={{
              width: 80,
              height: 4,
              borderRadius: 20,
              backgroundColor: "#FFEEF7",
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${Math.min(progress * 100, 100)}%`,
                height: 4,
                backgroundColor: isCompleted ? "#4CAF50" : "#F3007A",
              }}
            />
          </View>
        </View>

        {/* Row 3: End Date & Percent/Days */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text
            maxFontSizeMultiplier={1.35}
            style={{ fontSize: 12, lineHeight: 16, color: "#4B5563", fontWeight: "600" }}
          >
            End Date: {formattedDate}
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              width: 95,
              justifyContent: "space-between",
            }}
          >
            <Text
              maxFontSizeMultiplier={1.35}
              style={{ fontSize: 12, color: "#4B5563", fontWeight: "600" }}
            >
              {Math.round(Math.min(progress * 100, 100))}%
            </Text>
            <Text
              maxFontSizeMultiplier={1.35}
              style={{
                fontSize: 12,
                color: isCompleted ? "#166534" : "#4B5563",
                fontWeight: isCompleted ? "700" : "600",
              }}
            >
              {isCompleted ? "Goal Achieved" : `${getDaysLeft()} days Left`}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}
