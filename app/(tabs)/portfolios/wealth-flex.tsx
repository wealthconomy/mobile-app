import { AppRefreshIndicator } from "@/src/components/common/AppRefreshIndicator";
import { BalanceText } from "@/src/components/common/BalanceText";
import Header from "@/src/components/common/Header";
import { PortfolioPreferenceMenu } from "@/src/components/common/PortfolioPreferenceMenu";
import { RootState } from "@/src/store";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowUp, Eye, EyeOff } from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  Dimensions,
  Image,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";
import { useSelector } from "react-redux";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// Custom SVGs from user specs
const CardDepositIcon = () => (
  <Svg width="20" height="20" viewBox="0 0 20 20" fill="none">
    <Path
      d="M1.25 14.6875C1.25 15.2677 1.48047 15.8241 1.8907 16.2343C2.30094 16.6445 2.85734 16.875 3.4375 16.875H16.5625C17.1427 16.875 17.6991 16.6445 18.1093 16.2343C18.5195 15.8241 18.75 15.2677 18.75 14.6875V8.67188H1.25V14.6875ZM3.82812 11.7188C3.82812 11.4079 3.95159 11.1099 4.17136 10.8901C4.39113 10.6703 4.6892 10.5469 5 10.5469H6.875C7.1858 10.5469 7.48387 10.6703 7.70364 10.8901C7.92341 11.1099 8.04688 11.4079 8.04688 11.7188V12.5C8.04688 12.8108 7.92341 13.1089 7.70364 13.3286C7.48387 13.5484 7.1858 10.6703 6.875 13.6719H5C4.6892 13.6719 4.39113 13.5484 4.17136 13.3286C3.95159 13.1089 3.82812 12.8108 3.82812 12.5V11.7188ZM16.5625 3.125H3.4375C2.85734 3.125 2.30094 3.35547 1.8907 3.7657C1.48047 4.17594 1.25 4.73234 1.25 5.3125V6.32812H18.75V5.3125C18.75 4.73234 18.5195 4.17594 18.1093 3.7657C17.6991 3.35547 17.1427 3.125 16.5625 3.125Z"
      fill="#F44336"
    />
  </Svg>
);

const ReceivedMoneyIcon = () => (
  <Svg width="38" height="38" viewBox="0 0 38 38" fill="none">
    <Rect width="38" height="38" rx="19" fill="#F44336" />
    <Path
      d="M23.4193 14.5824L14.5805 23.4212M14.5805 23.4212L14.3595 16.5711M14.5805 23.4212L21.4306 23.6422"
      stroke="white"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const TransferMoneyIcon = () => (
  <Svg width="38" height="38" viewBox="0 0 38 38" fill="none">
    <Rect width="38" height="38" rx="19" fill="#F44336" />
    <Path
      d="M14.9823 23.7861L23.0171 14.2105M23.0171 14.2105L23.8343 21.0153M23.0171 14.2105L16.1738 14.5874"
      stroke="white"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

import { PortfolioDetailSkeleton } from "@/src/features/home/components/DashboardSkeletons";
import { useGetSystemConfigsQuery } from "@/src/store/api/groupApi";
import {
  useGetPortfolioConfigQuery,
  useGetPortfoliosQuery,
} from "@/src/store/api/portfolioApi";
import {
  useGetWalletSummaryQuery,
  useGetWalletTransactionsQuery,
} from "@/src/store/api/walletApi";
import { WalletTransaction } from "@/src/types/wallet";
import { useInterestQuote } from "@/src/hooks/useInterestQuote";
import { isImpactPortfolio } from "@/src/utils/wealthPreference";
import {
  getCleanTransactionTitle,
} from "@/src/utils/formatters";

export default function WealthFlexScreen() {
  const user = useSelector((state: RootState) => state.auth.user);
  const [showBalance, setShowBalance] = useState(true);
  const [showTips, setShowTips] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const { data: walletData, refetch: refetchWallet } =
    useGetWalletSummaryQuery();
  const {
    data,
    isLoading: loading,
    refetch: refetchFlex,
  } = useGetPortfoliosQuery({ type: "wealthflex", limit: 1 });
  const { data: configData } = useGetPortfolioConfigQuery();
  const { data: systemConfigData } = useGetSystemConfigsQuery();
  const rates = configData?.rates || (configData as any)?.data?.rates;
  const flexConfig = rates?.wealthflex || (rates as any)?.flex;
  const minDepositKobo =
    flexConfig?.minDeposit ?? flexConfig?.minimumAmount ?? 10000;
  const maxDepositKobo =
    flexConfig?.maxDeposit ?? flexConfig?.maximumAmount ?? 500000000;
  const minDepositNaira = (minDepositKobo / 100).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const maxDepositNaira = (maxDepositKobo / 100).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const flexPortfolio = data?.items?.[0];
  const flexPreferenceTarget =
    flexPortfolio ||
    (walletData?.id
      ? {
          id: walletData.id,
          wealthPreference:
            walletData.wealthPreference ?? user?.wealthPreference ?? undefined,
          wealthPreferenceChangedAt:
            walletData.wealthPreferenceChangedAt ?? null,
          createdAt: walletData.createdAt,
        }
      : null);

  const { data: txData, refetch: refetchTx } = useGetWalletTransactionsQuery({
    limit: 3,
  });
  const transactions = txData?.items || [];

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([refetchFlex(), refetchWallet(), refetchTx()]);
    } finally {
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      refetchFlex();
      refetchWallet();
      refetchTx();
    }, [refetchFlex, refetchWallet, refetchTx]),
  );

  const handleBack = () => {
    router.replace("/(tabs)/portfolios" as any);
  };

  const formatAmount = (val?: string) => {
    if (!val) return "0.00";
    const amountNum = parseFloat(val) / 100; // kobo to naira
    return amountNum.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");
  };

  const balanceValue = flexPortfolio?.balance ?? walletData?.currentBalance;
  const balanceNaira = parseFloat(balanceValue || "0") / 100;
  const amount = `₦${formatAmount(balanceValue)}`;

  const {
    rate: flexRate,
    tierName: flexTierName,
  } = useInterestQuote({
    type: "flex",
    amountNaira: balanceNaira,
    enabled: balanceNaira > 0,
  });
  const flexRateLabel = flexRate != null ? `${flexRate}% P.A.` : undefined;
  const dailyGrowthFormatted = (
    flexPortfolio?.dailyGrowth
      ? parseFloat(flexPortfolio.dailyGrowth.toString()) / 100
      : walletData?.dailyGrowth
        ? parseFloat(walletData.dailyGrowth.toString()) / 100
        : 0
  ).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const portfolioPreference = useSelector(
    (state: RootState) => state.portfolioPreference.flex,
  );
  const showInterest = flexPreferenceTarget
    ? !isImpactPortfolio(flexPreferenceTarget, user?.wealthPreference)
    : portfolioPreference !== "Impact Wealth";

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1 }} className="bg-white" edges={["top"]}>
        <StatusBar style="dark" />
        <Header
          title="WealthFlex"
          onBack={handleBack}
          rightElement={
            <PortfolioPreferenceMenu
              portfolioType="flex"
              portfolio={flexPreferenceTarget}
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
        title="WealthFlex"
        onBack={handleBack}
        rightElement={
          <PortfolioPreferenceMenu
            portfolioType="flex"
            portfolio={flexPreferenceTarget}
          />
        }
      />

      <AppRefreshIndicator refreshing={refreshing} topOffset={65} />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 10,
          paddingBottom: 100,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="transparent"
            colors={["#F44336"]}
            progressBackgroundColor="#FFFFFF"
          />
        }
      >
        {/* Total Savings Card */}
        <View
          className="relative overflow-hidden self-center mb-8"
          style={{
            width: "100%",
            maxWidth: 365,
            height: 190,
            borderTopLeftRadius: 50,
            borderTopRightRadius: 20,
            borderBottomRightRadius: 50,
            borderBottomLeftRadius: 20,
            backgroundColor: "#FFF0EF",
            shadowColor: "#323232",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.12,
            shadowRadius: 13,
            elevation: 4,
          }}
        >
          {/* Wallet Image - Decorative Background Graphic */}
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              width: 169.01,
              height: 169.01,
              top: -9,
              right: -20,
              transform: [{ rotate: "320.33deg" }],
              opacity: 0.3,
              zIndex: 1,
            }}
          >
            <Image
              source={require("../../../assets/images/wallet.png")}
              style={{ width: "100%", height: "100%" }}
              resizeMode="contain"
            />
          </View>

          {/* Text Container */}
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
                {showInterest && flexRateLabel ? (
                  <View className="bg-[#E8F5E9] px-2 py-0.5 rounded-full">
                    <Text className="text-[#2E7D32] text-[10px] font-kumbh-bold">
                      {flexRateLabel}
                    </Text>
                  </View>
                ) : !showInterest ? (
                  <View className="bg-[#E6F4F4] px-2 py-0.5 rounded-full">
                    <Text className="text-[#155D5F] text-[10px] font-kumbh-bold">
                      Impact Wealth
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

            {/* Amount Section with Chevron */}
            <TouchableOpacity
              onPress={() => router.push("/education/win-up" as any)}
              activeOpacity={0.8}
              className="flex-row items-baseline mb-1"
            >
              {showBalance ? (
                <BalanceText amount={amount} fontSize={31} color="#1A1A1A" />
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
                  className="text-[#4B5563] text-[13px] leading-[18px] font-kumbh-semibold"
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
              width: 170,
              height: 40,
              borderRadius: 18,
              bottom: 16,
              right: 20,
              elevation: 3,
              zIndex: 20,
            }}
            onPress={() =>
              router.push({
                pathname: "/wallet/deposit",
                params: { plan: "WealthFlex" },
              })
            }
          >
            <Text className="text-[#F44336] font-bold text-[14px]">
              Wealth Deposit
            </Text>
          </TouchableOpacity>
        </View>

        {/* Whats on wealthflex card (Tips Box) */}
        {showTips && (
          <View className="bg-[#FFF5F5] rounded-[24px] p-6 mb-8">
            <TouchableOpacity
              className="absolute right-4 top-4 z-10"
              onPress={() => setShowTips(false)}
            >
              <Ionicons
                name="close-circle"
                size={20}
                color="#F44336"
                style={{ opacity: 0.2 }}
              />
            </TouchableOpacity>

            <Text
              className="font-extrabold text-[13px] mb-4"
              style={{ lineHeight: 18, color: "#991B1B" }}
            >
              What's on WealthFlex?
            </Text>

            <View>
              {(showInterest
                ? [
                    "WealthFlex gives you the flexibility to build wealth and stay prepared for emergencies",
                    "Enjoy up to 5 withdrawals per month without any penalty",
                    "Grow your wealth at 10% per annum",
                    "You can start your wealth-building journey with as low as ₦1,000.",
                  ]
                : [
                    "WealthFlex gives you the flexibility to build wealth and stay prepared for emergencies",
                    "Enjoy up to 5 withdrawals per month without any penalty",
                    "Save consistently while making provisions for unexpected financial needs",
                  ]
              ).map((tip, i, arr) => (
                <View
                  key={i}
                  className={`flex-row items-start ${i < arr.length - 1 ? "mb-3" : ""}`}
                >
                  <Text className="mr-2 text-[13px]">👉</Text>
                  <Text
                    className="text-[13px] flex-1 leading-[18px] font-kumbh-semibold"
                    style={{ color: "#991B1B" }}
                  >
                    {tip}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Action Buttons */}
        <View className="flex-row mb-8" style={{ gap: 12 }}>
          <TouchableOpacity
            className="flex-row items-center flex-1"
            style={{
              minHeight: 78,
              borderRadius: 13,
              backgroundColor: "#F06358",
              paddingTop: 12,
              paddingRight: 16,
              paddingBottom: 12,
              paddingLeft: 11,
              gap: 10,
            }}
            activeOpacity={0.8}
            onPress={() =>
              router.push({
                pathname: "/wallet/deposit",
                params: { plan: "WealthFlex" },
              })
            }
          >
            <View className="items-center justify-center">
              <Ionicons name="add" size={20} color="white" />
            </View>
            <View className="flex-1">
              <Text className="text-white font-bold text-[14px]">
                Wealth Deposit
              </Text>
              <Text className="text-white opacity-95 mt-1 text-[12px] font-kumbh-semibold">
                {"Add to your WealthFlex"}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            className="flex-row items-center flex-1"
            style={{
              minHeight: 78,
              borderRadius: 13,
              backgroundColor: "#FFF2F1",
              borderWidth: 0.7,
              borderColor: "#F06358",
              paddingTop: 12,
              paddingRight: 16,
              paddingBottom: 12,
              paddingLeft: 11,
              gap: 10,
            }}
            activeOpacity={0.8}
            onPress={() =>
              router.push({
                pathname: "/wallet/withdraw",
                params: { plan: "WealthFlex" },
              })
            }
          >
            <View className="items-center justify-center">
              <MaterialCommunityIcons
                name="arrow-top-right"
                size={24}
                color="#F06358"
              />
            </View>
            <View className="flex-1">
              <Text
                className="font-bold text-[14px]"
                style={{ color: "#F06358" }}
              >
                Withdraw Funds
              </Text>
              <Text className="text-[12px] mt-1 font-kumbh-semibold" style={{ color: "#B91C1C" }}>
                {"Move or send to your\ntraditional bank"}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        <View className="h-[1px] bg-[#EEEEEE] mb-8" />

        {/* Flex Transactions Section */}
        <View>
          <View className="flex-row justify-between items-center mb-6 px-1">
            <Text className="text-2xl font-extrabold text-[#323232]">
              Flex Transactions
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/transactions/wealth-flex")}
            >
              <Text className="text-[#1A1A1A] text-[13px] font-bold">
                View all
              </Text>
            </TouchableOpacity>
          </View>

          {/* Transactions List Preview Wrapper */}
          <View
            style={{
              width: "100%",
              borderRadius: 20,
              padding: 10,
              backgroundColor: "#F6F6F6",
              gap: 10,
            }}
          >
            {transactions.length === 0 ? (
              <Text
                maxFontSizeMultiplier={1.35}
                className="text-center text-[#4B5563] text-[13px] leading-[18px] font-kumbh-semibold py-4"
              >
                No transactions found
              </Text>
            ) : (
              transactions.map((tx) => (
                <TransactionItem key={tx.id} item={tx} />
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function TransactionItem({ item }: { item: WalletTransaction }) {
  const isCredit = item.type === "CREDIT";

  const getIcon = () => {
    switch (item.reason) {
      case "WALLET_TOPUP":
        return <CardDepositIcon />;
      case "WITHDRAWAL":
        return <TransferMoneyIcon />;
      default:
        return isCredit ? <ReceivedMoneyIcon /> : <TransferMoneyIcon />;
    }
  };

  const getIconBg = () => {
    if (item.reason === "WALLET_TOPUP") return "bg-[#FFF5F5]";
    return "bg-transparent"; // Handled by SVG rect for others
  };

  const formatAmount = (val: string) => {
    if (!val) return "0.00";
    const cleaned = String(val).replace(/[^0-9.-]/g, "");
    const raw = parseFloat(cleaned);
    if (isNaN(raw)) return "0.00";
    const amountNum = Math.abs(raw) / 100;
    return amountNum.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");
  };

  const formattedDate = new Date(item.createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const getTitle = () => {
    return getCleanTransactionTitle(item);
  };

  return (
    <TouchableOpacity
      style={{
        alignSelf: "stretch",
        height: 66,
        backgroundColor: "#FFFFFF",
        borderRadius: 15,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
      }}
      activeOpacity={0.9}
      onPress={() =>
        router.push({
          pathname: "/transactions/detail",
          params: { id: item.id },
        } as any)
      }
    >
      <View
        className={`w-11 h-11 items-center justify-center mr-3 ${getIconBg()} rounded-full`}
      >
        {getIcon()}
      </View>
      <View className="flex-1">
        <Text
          maxFontSizeMultiplier={1.35}
          className="text-[#1A1A1A] font-bold text-[13px] mb-1"
          numberOfLines={1}
        >
          {getTitle()}
        </Text>
        <Text
          maxFontSizeMultiplier={1.35}
          className="text-[#4B5563] text-[12px] leading-[16px] font-kumbh-semibold"
        >
          {formattedDate}
        </Text>
      </View>
      <View className="items-end">
        <Text
          maxFontSizeMultiplier={1.35}
          className={`font-bold text-[13px] mb-1.5 ${isCredit ? "text-[#166534]" : "text-[#DC2626]"}`}
        >
          {isCredit ? "+" : "-"}₦{formatAmount(item.amount)}
        </Text>
        <View className="bg-[#E7F5F5] px-2 py-1 rounded-md">
          <Text
            maxFontSizeMultiplier={1.35}
            className="text-[#155D5F] text-[12px] font-bold"
          >
            Success
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}
