import { AppRefreshIndicator } from "@/src/components/common/AppRefreshIndicator";
import { BalanceText } from "@/src/components/common/BalanceText";
import Header from "@/src/components/common/Header";
import { PortfolioPreferenceMenu } from "@/src/components/common/PortfolioPreferenceMenu";
import { PortfolioDetailSkeleton } from "@/src/features/home/components/DashboardSkeletons";
import { RootState } from "@/src/store";
import { useGetSystemConfigsQuery } from "@/src/store/api/groupApi";
import {
  useGetPortfolioConfigQuery,
  useGetPortfoliosQuery,
} from "@/src/store/api/portfolioApi";
import {
  hydrateCompletedPortfolios,
  removeCompletedPortfolio,
  saveCompletedPortfolios,
} from "@/src/store/slices/completedPortfolioSlice";
import { Portfolio } from "@/src/types/portfolio";
import { isPortfolioCompleted } from "@/src/utils/formatters";
import {
  getGroupedSubscribedRate,
  getSubscribedPortfolioRate,
} from "@/src/utils/interestTiers";
import { isImpactPortfolio, shouldShowCategoryInterest } from "@/src/utils/wealthPreference";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowUp, Eye, EyeOff } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useDispatch, useSelector } from "react-redux";

const UnlockedPadlock = () => (
  <Svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <Path
      d="M11.75 1C10.9544 1 10.1913 1.31607 9.62868 1.87868C9.06607 2.44129 8.75 3.20435 8.75 4V5.5C8.74984 6.07455 8.91468 6.63706 9.2249 7.12066C9.53513 7.60426 9.9777 7.9886 10.5 8.228V6.725C10.1794 6.39783 9.99993 5.95803 10 5.5V4C10 3.53587 10.1844 3.09075 10.5126 2.76256C10.8408 2.43437 11.2859 2.25 11.75 2.25C12.2141 2.25 12.6592 2.43437 12.9874 2.76256C13.3156 3.09075 13.5 3.53587 13.5 4V4.875C13.5 5.04076 13.5658 5.19973 13.6831 5.31694C13.8003 5.33415 13.9592 5.5 14.125 5.5C14.2908 5.5 14.4497 5.43415 14.5669 5.31694C14.6842 5.19973 14.75 5.04076 14.75 4.875V4C14.75 3.20435 14.4339 2.44129 13.8713 1.87868C13.3087 1.31607 12.5456 1 11.75 1Z"
      fill="#B1B1B1"
    />
    <Path
      d="M1.5 7C1.5 6.60218 1.65804 6.22064 1.93934 5.93934C2.22064 5.65804 2.60218 5.5 3 5.5H11C11.3978 5.5 11.7794 5.65804 12.0607 5.93934C12.342 6.22064 12.5 6.60218 12.5 7V13.5C12.5 13.8978 12.342 14.2794 12.0607 14.5607C11.7794 14.842 11.3978 15 11 15H3C2.60218 15 2.22064 14.842 1.93934 14.5607C1.65804 14.2794 1.5 13.8978 1.5 13.5V7Z"
      fill="#F9C23C"
    />
    <Path
      d="M7.75 10.25C7.95988 10.0926 8.11492 9.87313 8.19314 9.62271C8.27137 9.37229 8.26882 9.10361 8.18585 8.85472C8.10289 8.60583 7.94372 8.38935 7.73089 8.23595C7.51806 8.08255 7.26235 8 7 8C6.73765 8 6.48194 8.08255 6.26911 8.23595C6.05628 8.38935 5.89711 8.60583 5.81415 8.85472C5.73118 9.10361 5.72863 9.37229 5.80686 9.62271C5.88508 9.87313 6.04012 10.0926 6.25 10.25V12C6.25 12.1989 6.32902 12.3897 6.46967 12.5303C6.61032 12.671 6.80109 12.75 7 12.75C7.19891 12.75 7.38968 12.671 7.53033 12.5303C7.67098 12.3897 7.75 12.1989 7.75 12V10.25Z"
      fill="#433B6B"
    />
  </Svg>
);

const RECOMMENDATIONS = [
  {
    id: "1",
    title: "Starter Lock",
    subtitle: "Lock ₦15,000 for 6 months",
    earn: "₦750",
    amount: "15000",
    duration: "180",
  },
  {
    id: "2",
    title: "Mid-Term Growth",
    subtitle: "Lock ₦50,000 for 1 year",
    earn: "₦6,000",
    amount: "50000",
    duration: "365",
  },
  {
    id: "3",
    title: "Long-Term Fix",
    subtitle: "Lock ₦100,000 for 2 years",
    earn: "₦25,000",
    amount: "100000",
    duration: "730",
  },
];

export default function WealthFixScreen() {
  const [showBalance, setShowBalance] = useState(true);
  const [showTips, setShowTips] = useState(true);
  const [activeTab, setActiveTab] = useState("locked"); // 'locked' or 'unlocked'
  const [refreshing, setRefreshing] = useState(false);

  const user = useSelector((state: RootState) => state.auth.user);

  const dispatch = useDispatch();
  const completedMap = useSelector(
    (state: RootState) => state.completedPortfolio.completedMap,
  );

  const {
    data,
    isLoading: loading,
    refetch: refetchFix,
  } = useGetPortfoliosQuery({ type: "wealthfix" });
  const { data: configData } = useGetPortfolioConfigQuery();
  const { data: systemConfigData } = useGetSystemConfigsQuery();
  const rates = configData?.rates || (configData as any)?.data?.rates;

  const fixConfig = rates?.wealthfix || (rates as any)?.fix;
  const minTargetKobo =
    fixConfig?.minTargetAmount ?? fixConfig?.minimumAmount ?? 100000;
  const minDuration =
    fixConfig?.minDurationDays ?? fixConfig?.minimumTenureDays ?? 30;
  const maxDuration =
    fixConfig?.maxDurationDays ?? fixConfig?.maximumTenureDays ?? 730;
  const penaltyRate =
    fixConfig?.earlyLiquidationPenaltyRate ??
    fixConfig?.earlyWithdrawalPenaltyPercentage ??
    2;
  const annualRatePct = fixConfig?.annualInterestRate ?? 2;

  const minTargetNaira = minTargetKobo / 100;
  const minTargetNairaFormatted = minTargetNaira.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const dynamicRecommendations = useMemo(() => {
    // Approach B: Multiples of minTargetAmount (1x, 5x, 10x)
    const rec1Amount = minTargetNaira;
    const rec1Duration = minDuration;
    const rec1Earn = Math.round(
      rec1Amount * (annualRatePct / 100) * (rec1Duration / 365),
    );

    const rec2Amount = minTargetNaira * 5;
    const rec2Duration = Math.min(365, maxDuration);
    const rec2Earn = Math.round(
      rec2Amount * (annualRatePct / 100) * (rec2Duration / 365),
    );

    const rec3Amount = minTargetNaira * 10;
    const rec3Duration = maxDuration;
    const rec3Earn = Math.round(
      rec3Amount * (annualRatePct / 100) * (rec3Duration / 365),
    );

    return [
      {
        id: "1",
        title: "Starter Lock",
        subtitle: `Lock ₦${rec1Amount.toLocaleString("en-US")} for ${rec1Duration} days`,
        earn: `₦${rec1Earn.toLocaleString("en-US")}`,
        amount: String(rec1Amount),
        duration: String(rec1Duration),
      },
      {
        id: "2",
        title: "Mid-Term Growth",
        subtitle: `Lock ₦${rec2Amount.toLocaleString("en-US")} for ${rec2Duration} days`,
        earn: `₦${rec2Earn.toLocaleString("en-US")}`,
        amount: String(rec2Amount),
        duration: String(rec2Duration),
      },
      {
        id: "3",
        title: "Long-Term Fix",
        subtitle: `Lock ₦${rec3Amount.toLocaleString("en-US")} for ${rec3Duration} days`,
        earn: `₦${rec3Earn.toLocaleString("en-US")}`,
        amount: String(rec3Amount),
        duration: String(rec3Duration),
      },
    ];
  }, [minTargetNaira, minDuration, maxDuration, annualRatePct]);

  const handleBack = () => {
    router.replace("/(tabs)/portfolios" as any);
  };

  const allGoals = data?.items || [];

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refetchFix();
    } finally {
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      refetchFix();
      (dispatch as any)(hydrateCompletedPortfolios());
    }, [refetchFix, dispatch]),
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
            completed.map((p) => ({ ...p, type: p.type || "wealthfix" })),
          ),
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

  const lockedGoals = allGoals.filter((g) => !isPortfolioCompleted(g));

  const unlockedGoals = useMemo(() => {
    const fromApi = allGoals.filter(isPortfolioCompleted);
    const fromCache = Object.values(completedMap)
      .filter(isPortfolioCompleted)
      .filter((g) => {
        const normType = (g.type || "").toLowerCase().replace(/[-_]/g, "");
        if (normType === "wealthfix" || normType === "fix") return true;
        if (
          g.metadata?.lockType ||
          g.metadata?.category?.includes("Lock") ||
          g.metadata?.category?.includes("Fix")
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
        type: item.type || "wealthfix",
      }),
    );
    return Array.from(combined.values());
  }, [allGoals, completedMap]);

  const THEME_COLOR = "#D48E00"; // Primary Gold
  const THEME_BG = "#FFF7E1"; // Light pastel gold background

  const formatAmount = (val?: string) => {
    if (!val) return "0.00";
    const amountNum = parseFloat(val) / 100;
    return amountNum.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");
  };

  const lockedInterestGoals = lockedGoals.filter((g) => !isImpactPortfolio(g, user?.wealthPreference));
  const showInterest = shouldShowCategoryInterest(lockedGoals, user?.wealthPreference);
  const totalBalance = allGoals.reduce(
    (sum, g) => sum + parseFloat(g.balance || "0"),
    0,
  );
  const tiers = (configData?.tiers || (configData as any)?.data?.tiers) as any;
  const activeFixRate = getGroupedSubscribedRate(lockedInterestGoals, tiers);
  const fixRateLabel =
    showInterest && activeFixRate != null ? `${activeFixRate}% P.A.` : undefined;
  const dailyGrowthFormatted = (
    lockedInterestGoals.reduce(
      (sum, g) => sum + (parseFloat(g.dailyGrowth?.toString() || "0") || 0),
      0,
    ) / 100
  ).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1 }} className="bg-white" edges={["top"]}>
        <StatusBar style="dark" />
        <Header
          title="WealthFix"
          onBack={handleBack}
          rightElement={
          <PortfolioPreferenceMenu
            portfolioType="fix"
            portfolio={{
              id: "fix-overview",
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
        title="WealthFix"
        onBack={handleBack}
        rightElement={
          <PortfolioPreferenceMenu
            portfolioType="fix"
            portfolio={{
              id: "fix-overview",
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
            colors={["#D48E00"]}
            progressBackgroundColor="#FFFFFF"
          />
        }
      >
        <View className="px-5 py-2">
          {/* Main Card (GOLD) */}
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
              elevation: 10,
              alignSelf: "center",
            }}
          >
            {/* Decorative Background Graphic */}
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                width: 200,
                height: 200,
                top: -17,
                left: 215,
                transform: [{ rotate: "368.33deg" }],
                opacity: 0.3,
                zIndex: 1,
              }}
            >
              <Image
                source={require("../../../assets/images/fix.png")}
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
                  {showInterest && fixRateLabel ? (
                    <View className="bg-[#FFF4E5] px-2 py-0.5 rounded-full">
                      <Text className="text-[#D48E00] text-[10px] font-kumbh-bold">
                        {fixRateLabel}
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
                    Your wealth grew by ₦{dailyGrowthFormatted} today
                  </Text>
                  <ArrowUp
                    size={14}
                    color="#4CAF50"
                    style={{ marginLeft: 4 }}
                  />
                </View>
              )}
            </View>

            <TouchableOpacity
              className="absolute bg-white items-center justify-center"
              style={{
                width: 190,
                height: 40,
                borderRadius: 18,
                bottom: 16,
                right: 20,
                elevation: 3,
                zIndex: 20,
              }}
              onPress={() => router.push("/portfolio/create/fix" as any)}
            >
              <Text
                style={{ color: THEME_COLOR }}
                className="font-bold text-[14px]"
              >
                Create a WealthFix
              </Text>
            </TouchableOpacity>
          </View>

          {/* Tips Box */}
          {showTips && (
            <View
              className="rounded-[24px] p-6 mb-8"
              style={{ backgroundColor: "#FFF7E1" }}
            >
              <TouchableOpacity
                className="absolute right-4 top-4 z-10"
                onPress={() => setShowTips(false)}
              >
                <Ionicons name="close" size={20} color={THEME_COLOR} />
              </TouchableOpacity>
              <View className="flex-row items-center mb-4">
                <Text
                  className="font-extrabold text-[13px] mr-1"
                  style={{ color: "#92400E" }}
                >
                  What's on WealthFix? 🔓
                </Text>
              </View>
              <View>
                {(showInterest
                  ? [
                      "Make your money work hard and grow into wealth",
                      "Grow wealth with attractive returns up to 15% per annum.",
                      "Minimum WealthFix duration of 90 days.",
                      "You can start a WealthFix with as low as ₦10,000",
                      "Early liquidation attracts a penalty.",
                    ]
                  : [
                      "Make your money work hard and grow into wealth",
                      "Minimum WealthFix duration of 90 days.",
                      "You can start a WealthFix with as low as ₦10,000",
                      "Early liquidation attracts a penalty.",
                    ]
                ).map((tip, i, arr) => (
                  <View
                    key={i}
                    className={`flex-row items-start ${i < arr.length - 1 ? "mb-3" : ""}`}
                  >
                    <Text className="mr-2 text-[12px] opacity-90">⭐</Text>
                    <Text
                      className="text-[12px] flex-1 leading-[17px] font-kumbh-semibold"
                      style={{ color: "#92400E" }}
                    >
                      {tip}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* WealthBuilder Recommendations */}
          <View className="mb-8">
            <Text className="text-[18px] font-bold text-[#323232] mb-4">
              WealthBuilder Recommendations
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingRight: 20 }}
            >
              {dynamicRecommendations.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() =>
                    router.push({
                      pathname: "/portfolio/create/fix",
                      params: {
                        lockType: cat.title,
                        amount: cat.amount,
                        duration: cat.duration,
                      },
                    })
                  }
                  style={{
                    width: 170,
                    height: 104,
                    backgroundColor: "#FFF7E1",
                    borderRadius: 15,
                    padding: 12,
                    marginRight: 15,
                    justifyContent: "space-between",
                  }}
                >
                  <View>
                    <Text
                      maxFontSizeMultiplier={1.35}
                      className="font-bold text-[14px] mb-0.5"
                      style={{ color: "#92400E" }}
                    >
                      {cat.title}
                    </Text>
                    <Text
                      className="text-[13px] leading-[18px] font-kumbh-semibold"
                      style={{ color: "#92400E" }}
                    >
                      {cat.subtitle}
                    </Text>
                  </View>
                  <View
                    className="bg-white rounded-full items-center justify-center self-end"
                    style={{ paddingHorizontal: 12, paddingVertical: 4 }}
                  >
                    <Text
                      className="text-[12px] font-bold"
                      style={{ color: "#92400E" }}
                    >
                      Earn {cat.earn}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* HR Line */}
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
              onPress={() => setActiveTab("locked")}
              activeOpacity={1}
              style={{
                width: "49%",
                height: 40,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor:
                  activeTab === "locked" ? "#FFF7E1" : "transparent",
                borderBottomWidth: activeTab === "locked" ? 2 : 0,
                borderBottomColor: THEME_COLOR,
                borderTopLeftRadius: 15,
                padding: 10,
              }}
            >
              <Text
                style={{
                  color: THEME_COLOR,
                  fontSize: 12,
                  fontWeight: activeTab === "locked" ? "700" : "500",
                }}
              >
                Locked funds
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setActiveTab("unlocked")}
              activeOpacity={1}
              style={{
                width: "49%",
                height: 40,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor:
                  activeTab === "unlocked" ? "#FFF7E1" : "transparent",
                borderBottomWidth: activeTab === "unlocked" ? 2 : 0,
                borderBottomColor: THEME_COLOR,
                borderTopLeftRadius: 15,
                padding: 10,
              }}
            >
              <Text
                style={{
                  color: THEME_COLOR,
                  fontSize: 12,
                  fontWeight: activeTab === "unlocked" ? "700" : "500",
                }}
              >
                Unlocked funds
              </Text>
            </TouchableOpacity>
          </View>

          {/* Fix List View */}
          <View style={{ width: "100%" }}>
            {activeTab === "locked" ? (
              lockedGoals.length === 0 ? (
                <View className="items-center justify-center py-20 px-10">
                  <Text className="text-[#D48E00] font-bold text-[16px] mb-2">
                    No locked funds
                  </Text>
                </View>
              ) : (
                lockedGoals.map((goal, index) => (
                  <View key={goal.id}>
                    <FixListItem
                      goal={goal}
                      themeColor={THEME_COLOR}
                      tiers={tiers}
                    />
                    {index < lockedGoals.length - 1 && (
                      <View
                        style={{
                          height: 1,
                          backgroundColor: "#EEEEEE",
                          marginBottom: 24,
                        }}
                      />
                    )}
                  </View>
                ))
              )
            ) : unlockedGoals.length === 0 ? (
              <View className="items-center justify-center py-20 px-10">
                <Text className="text-[#D48E00] font-bold text-[16px] mb-2">
                  No unlocked funds
                </Text>
              </View>
            ) : (
              unlockedGoals.map((goal, index) => (
                <View key={goal.id}>
                  <FixListItem
                    goal={goal}
                    themeColor={THEME_COLOR}
                    isUnlocked
                    tiers={tiers}
                  />
                  {index < unlockedGoals.length - 1 && (
                    <View
                      style={{
                        height: 1,
                        backgroundColor: "#EEEEEE",
                        marginBottom: 24,
                      }}
                    />
                  )}
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FixListItem({
  goal,
  themeColor,
  isUnlocked,
  tiers,
}: {
  goal: Portfolio;
  themeColor: string;
  isUnlocked?: boolean;
  tiers?: any[];
}) {
  const initial = (goal.name || "W")[0].toUpperCase();
  const unlocked = Boolean(isUnlocked || isPortfolioCompleted(goal));
  const itemRate = getSubscribedPortfolioRate(goal, tiers);

  const formatAmount = (val: string) => {
    if (!val) return "0.00";
    const amountNum = parseFloat(val) / 100;
    return amountNum.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");
  };

  const progress = unlocked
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

  const formattedDate = new Date(goal.maturityDate).toLocaleDateString(
    "en-US",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    },
  );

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
      onPress={() =>
        router.push({
          pathname: "/portfolio/detail/fix/[id]",
          params: { id: goal.id },
        })
      }
      style={{
        width: "100%",
        minHeight: 60,
        backgroundColor: "white",
        marginBottom: 20,
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      {/* Initial Icon Circle */}
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: "#FFF8E1",
          alignItems: "center",
          justifyContent: "center",
          marginRight: 12,
        }}
      >
        <Text style={{ color: themeColor, fontSize: 16, fontWeight: "bold" }}>
          {initial}
        </Text>
      </View>

      <View style={{ flex: 1, height: 60, justifyContent: "space-between" }}>
        {/* Row 1: Title & Amount */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              flex: 1,
              marginRight: 8,
            }}
          >
            <Text
              maxFontSizeMultiplier={1.35}
              style={{ fontSize: 13, fontWeight: "700", color: "#1A1A1A" }}
              numberOfLines={1}
            >
              {goal.name}
            </Text>
            {!isImpactPortfolio(goal) && itemRate != null ? (
              <View className="bg-[#FFF4E5] px-1.5 py-0.5 rounded-full ml-2">
                <Text
                  style={{ color: "#D48E00", fontSize: 9, fontWeight: "700" }}
                >
                  {itemRate}% P.A.
                </Text>
              </View>
            ) : isImpactPortfolio(goal) ? (
              <View className="bg-[#E6F4F4] px-1.5 py-0.5 rounded-full ml-2">
                <Text
                  style={{ color: "#155D5F", fontSize: 9, fontWeight: "700" }}
                >
                  Impact
                </Text>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            {isUnlocked && (
              <View style={{ marginRight: 4 }}>
                <UnlockedPadlock />
              </View>
            )}
            <Text
              maxFontSizeMultiplier={1.35}
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: isUnlocked ? "#166534" : "#1A1A1A",
              }}
            >
              {!isUnlocked && "🔒 "}₦{formatAmount(goal.balance)}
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
              style={{
                fontSize: 12,
                lineHeight: 16,
                color: "#4B5563",
                fontWeight: "600",
              }}
            >
              {goal.metadata?.category || "Fix"}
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
              backgroundColor: "#FFF7E1",
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${Math.min(progress * 100, 100)}%`,
                height: 4,
                backgroundColor: isUnlocked ? "#4CAF50" : themeColor,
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
            style={{
              fontSize: 12,
              lineHeight: 16,
              color: "#4B5563",
              fontWeight: "600",
            }}
          >
            End Date: {formattedDate}
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              width: 105,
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
                color: isUnlocked ? "#166534" : "#4B5563",
                fontWeight: isUnlocked ? "700" : "600",
              }}
            >
              {isUnlocked ? "Wealth Retrieved" : `${getDaysLeft()} days Left`}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}
