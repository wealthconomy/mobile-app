import { RootState } from "@/src/store";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useSelector } from "react-redux";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as LocalAuthentication from "expo-local-authentication";
import { useKycAutoRefresh } from "@/src/hooks/useKycAutoRefresh";
import { useIsAuthenticated } from "@/src/hooks/useIsAuthenticated";
import { useGetWalletTransactionsQuery } from "@/src/store/api/walletApi";
import {
  useGetPortfoliosQuery,
  useGetPortfolioSummaryQuery,
} from "@/src/store/api/portfolioApi";
import { useListGroupsQuery } from "@/src/store/api/groupApi";
import {
  getTier1Status,
  getTier2Status,
  getTier3Status,
  canSubmitLevel3,
  idDocStatus,
  faceDocStatus,
  idRejectionText,
  faceRejectionText,
} from "@/src/features/kyc/utils/kycState";

interface TodoCardProps {
  title: string;
  description: string;
  isComplete?: boolean;
  onPress: () => void;
  icon: React.ReactNode;
}

const TodoCard = ({
  title,
  description,
  isComplete,
  onPress,
  icon,
}: TodoCardProps) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.85}
    className="rounded-[15px] p-4 mr-4 relative"
    style={{
      width: 218,
      height: 104,
      backgroundColor: "#FFCF6533",
    }}
  >
    <View className="flex-row justify-between items-start mb-1">
      <Text
        className="text-[#1A1A1A] font-kumbh-bold font-bold text-[14px] leading-tight flex-1 mr-2"
        numberOfLines={1}
        maxFontSizeMultiplier={1.35}
      >
        {title}
      </Text>
      <View className="mt-[-2px]">{icon}</View>
    </View>
    <Text
      className="text-[#4B5563] text-[13px] leading-[18px] font-kumbh-semibold pr-2"
      numberOfLines={2}
      maxFontSizeMultiplier={1.35}
    >
      {description}
    </Text>

    {/* Red dot status indicator at the tip of the card */}
    {!isComplete && (
      <View
        className="absolute w-3.5 h-3.5 rounded-full bg-[#FF4B4B] border-2 border-white shadow-sm"
        style={{ top: 0, right: -5, zIndex: 10 }}
      />
    )}
  </TouchableOpacity>
);

export const TodoSection = () => {
  const isAuth = useIsAuthenticated();
  const user = useSelector((state: RootState) => state.auth.user);
  const { kycDocs, kycStatusData } = useKycAutoRefresh();

  const [persistedDone, setPersistedDone] = useState<{
    biometrics: boolean;
    deposit: boolean;
    portfolio: boolean;
    group: boolean;
  }>({
    biometrics: false,
    deposit: false,
    portfolio: false,
    group: false,
  });
  const [isStorageLoaded, setIsStorageLoaded] = useState(false);
  const [hasBiometricHardware, setHasBiometricHardware] = useState<boolean | null>(null);

  const markTaskDone = (taskKey: "biometrics" | "deposit" | "portfolio" | "group") => {
    if (!user?.id) return;
    setPersistedDone((prev) => {
      if (prev[taskKey]) return prev;
      return { ...prev, [taskKey]: true };
    });
    AsyncStorage.setItem(`@wealth_todo_done_${user.id}_${taskKey}`, "true").catch(() => {});
  };

  useEffect(() => {
    if (!user?.id) {
      setIsStorageLoaded(false);
      return;
    }

    let isMounted = true;
    setIsStorageLoaded(false);

    const keys = [
      `@wealth_todo_done_${user.id}_biometrics`,
      `@wealth_todo_done_${user.id}_deposit`,
      `@wealth_todo_done_${user.id}_portfolio`,
      `@wealth_todo_done_${user.id}_group`,
      "@wealth_biometrics_enabled",
    ];

    Promise.all([
      AsyncStorage.multiGet(keys),
      LocalAuthentication.hasHardwareAsync()
        .then(async (hasHw) => {
          if (!hasHw) return false;
          return await LocalAuthentication.isEnrolledAsync();
        })
        .catch(() => false),
    ]).then(([stores, bioSupported]) => {
      if (!isMounted) return;
      const storeMap = Object.fromEntries(stores);
      const isBioStored =
        storeMap[keys[0]] === "true" ||
        storeMap[keys[4]] === "true" ||
        Boolean(user?.biometricsEnabled);

      setPersistedDone({
        biometrics: isBioStored,
        deposit: storeMap[keys[1]] === "true",
        portfolio: storeMap[keys[2]] === "true",
        group: storeMap[keys[3]] === "true",
      });
      setHasBiometricHardware(bioSupported);
      setIsStorageLoaded(true);

      if (isBioStored && storeMap[keys[0]] !== "true") {
        AsyncStorage.setItem(`@wealth_todo_done_${user.id}_biometrics`, "true").catch(() => {});
      }
    });

    return () => {
      isMounted = false;
    };
  }, [user?.id, user?.biometricsEnabled]);

  const isAuthAndLoaded = Boolean(isAuth && user?.id && isStorageLoaded);

  // 1. First deposit query
  const {
    data: depositTxns,
    isLoading: isDepositLoading,
    isError: isDepositError,
  } = useGetWalletTransactionsQuery(
    { limit: 1, type: "CREDIT", reason: "WALLET_TOPUP" },
    { skip: !isAuthAndLoaded || persistedDone.deposit }
  );

  // 2. Goal / Portfolio queries
  const {
    data: goalPortfolios,
    isLoading: isGoalLoading,
    isError: isGoalError,
  } = useGetPortfoliosQuery(
    { type: "wealthgoal", limit: 1 },
    { skip: !isAuthAndLoaded || persistedDone.portfolio }
  );

  const {
    data: portfolioSummary,
    isLoading: isSummaryLoading,
    isError: isSummaryError,
  } = useGetPortfolioSummaryQuery(
    undefined,
    { skip: !isAuthAndLoaded || persistedDone.portfolio }
  );

  // 3. Group query
  const {
    data: myGroups,
    isLoading: isGroupLoading,
    isError: isGroupError,
  } = useListGroupsQuery(
    { myGroupsOnly: true, limit: 1 },
    { skip: !isAuthAndLoaded || persistedDone.group }
  );

  // Sync discovered completions
  useEffect(() => {
    if (user?.id && user?.biometricsEnabled && !persistedDone.biometrics) {
      markTaskDone("biometrics");
    }
  }, [user?.id, user?.biometricsEnabled, persistedDone.biometrics]);

  useEffect(() => {
    if (persistedDone.deposit) return;
    if (depositTxns?.items && depositTxns.items.length > 0) {
      markTaskDone("deposit");
    }
  }, [depositTxns, persistedDone.deposit]);

  useEffect(() => {
    if (persistedDone.portfolio) return;
    const hasGoal = Boolean(goalPortfolios?.items && goalPortfolios.items.length > 0);
    const hasSummaryBalance = Boolean(
      portfolioSummary?.some((item) => {
        const bal = Number(item.totalBalance || 0);
        return !isNaN(bal) && bal > 0;
      })
    );
    if (hasGoal || hasSummaryBalance) {
      markTaskDone("portfolio");
    }
  }, [goalPortfolios, portfolioSummary, persistedDone.portfolio]);

  useEffect(() => {
    if (persistedDone.group) return;
    if (myGroups?.items && myGroups.items.length > 0) {
      markTaskDone("group");
    }
  }, [myGroups, persistedDone.group]);

  if (!isAuth) return null;

  const t1Status = getTier1Status(kycStatusData, kycDocs, user);
  const t2Status = getTier2Status(kycStatusData, kycDocs, user);
  const t3Status = getTier3Status(kycStatusData, kycDocs, user);
  const allowLevel3 = canSubmitLevel3(kycStatusData, kycDocs, user);

  const onboardingTasks = [];

  // 1. 3-Tier KYC Logic: Level 1 (Deposits) -> Level 2 (Withdrawals) -> Level 3 (WealthVest)
  if (t1Status === "REJECTED") {
    const isIdRejected = idDocStatus(kycDocs) === "REJECTED";
    const isFaceRejected = faceDocStatus(kycDocs) === "REJECTED";
    const idReason = isIdRejected ? idRejectionText(kycDocs) : null;
    const faceReason = isFaceRejected ? faceRejectionText(kycDocs) : null;
    const specificReason =
      isIdRejected && isFaceRejected && idReason && faceReason && idReason !== faceReason
        ? `ID: ${idReason} | Face: ${faceReason}`
        : idReason ||
          faceReason ||
          kycStatusData?.kycRejectionReason ||
          kycDocs?.kycRejectionReason ||
          user?.kycRejectionReason ||
          "Please review and resubmit your ID & selfie";

    onboardingTasks.push({
      id: "kyc1-rejected",
      title: "KYC Level 1 Needs Attention",
      description: specificReason,
      icon: <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />,
      onPress: () => router.push("/kyc/level1-intro"),
      isComplete: false,
    });
  } else if (t1Status === "NOT_STARTED") {
    onboardingTasks.push({
      id: "kyc1",
      title: "Complete KYC Level 1",
      description: "Scan your Government ID & selfie to unlock deposits",
      icon: <Ionicons name="id-card-outline" size={18} color="#1A1A1A" />,
      onPress: () => router.push("/kyc/level1-intro"),
      isComplete: false,
    });
  } else if (t1Status === "PENDING") {
    onboardingTasks.push({
      id: "kyc1-pending",
      title: "KYC Level 1 In Review",
      description: "Deposits are unlocked while we verify your ID & selfie",
      icon: <Ionicons name="time-outline" size={18} color="#D97706" />,
      onPress: () => router.push("/kyc/level1-intro"),
      isComplete: false,
    });
  }

  if (t2Status === "REJECTED") {
    onboardingTasks.push({
      id: "kyc2-rejected",
      title: "KYC Level 2 Needs Attention",
      description: kycStatusData?.kycRejectionReason || "Please review and resubmit your BVN & Next of Kin",
      icon: <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />,
      onPress: () => router.push("/kyc/level2-intro"),
      isComplete: false,
    });
  } else if (t2Status === "PENDING") {
    onboardingTasks.push({
      id: "kyc2-pending",
      title: "KYC Level 2 Under Review",
      description: "Your BVN & Next of Kin are being verified",
      icon: <Ionicons name="time-outline" size={18} color="#D97706" />,
      onPress: () => router.push("/kyc/level2-intro"),
      isComplete: false,
    });
  } else if (t2Status === "NOT_STARTED" && t1Status !== "NOT_STARTED") {
    onboardingTasks.push({
      id: "kyc2",
      title: "Complete KYC Level 2",
      description: "Add BVN & Next of Kin to enable withdrawals",
      icon: <Ionicons name="shield-outline" size={18} color="#1A1A1A" />,
      onPress: () => router.push("/kyc/level2-intro"),
      isComplete: false,
    });
  }

  if (allowLevel3 && t3Status !== "VERIFIED") {
    if (t3Status === "REJECTED") {
      onboardingTasks.push({
        id: "kyc3-rejected",
        title: "Address Needs Attention",
        description:
          kycDocs?.utilityRejectionReason ||
          user?.kycRejectionReason ||
          "Please review and resubmit your proof of address",
        icon: <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />,
        onPress: () => router.push("/kyc/level3-intro"),
        isComplete: false,
      });
    } else if (t3Status === "PENDING") {
      onboardingTasks.push({
        id: "kyc3-pending",
        title: "Address Under Review",
        description: "Your Level 3 proof of address is being verified",
        icon: <Ionicons name="time-outline" size={18} color="#D97706" />,
        onPress: () => router.push("/kyc/level3-intro"),
        isComplete: false,
      });
    } else {
      onboardingTasks.push({
        id: "kyc3",
        title: "Proceed to Level 3",
        description: "Verify your address to unlock WealthVest investing",
        icon: (
          <Ionicons name="shield-checkmark-outline" size={18} color="#1A1A1A" />
        ),
        onPress: () => router.push("/kyc/level3-intro"),
        isComplete: false,
      });
    }
  }

  // 2. Security
  const isBiometricsDone = Boolean(persistedDone.biometrics || user?.biometricsEnabled);
  const showSecurityCard =
    isStorageLoaded &&
    hasBiometricHardware === true &&
    !isBiometricsDone;

  if (showSecurityCard) {
    onboardingTasks.push({
      id: "security",
      title: "Secure Your Account",
      description: "Enable biometrics or 2FA for extra safety",
      icon: <Ionicons name="finger-print-outline" size={18} color="#1A1A1A" />,
      onPress: () => router.push("/profile/security" as any),
      isComplete: false,
    });
  }

  // 4. Wallet Funding
  const showDepositCard =
    isStorageLoaded &&
    !persistedDone.deposit &&
    !isDepositLoading &&
    !isDepositError &&
    Boolean(depositTxns) &&
    (!depositTxns?.items || depositTxns.items.length === 0);

  if (showDepositCard) {
    onboardingTasks.push({
      id: "fund",
      title: "Fund Your Wallet",
      description: "Make your first deposit to start building wealth",
      icon: <Ionicons name="wallet-outline" size={18} color="#1A1A1A" />,
      onPress: () => router.push("/wallet/deposit" as any),
      isComplete: false,
    });
  }

  // 5. First Goal
  const hasFundedGoalOrPortfolio =
    Boolean(goalPortfolios?.items && goalPortfolios.items.length > 0) ||
    Boolean(
      portfolioSummary?.some((item) => {
        const bal = Number(item.totalBalance || 0);
        return !isNaN(bal) && bal > 0;
      })
    );

  const showGoalCard =
    isStorageLoaded &&
    !persistedDone.portfolio &&
    !isGoalLoading &&
    !isGoalError &&
    !isSummaryLoading &&
    !isSummaryError &&
    Boolean(goalPortfolios) &&
    Boolean(portfolioSummary) &&
    !hasFundedGoalOrPortfolio;

  if (showGoalCard) {
    onboardingTasks.push({
      id: "first-goal",
      title: "Set your first Goal",
      description: "Build the discipline to reach your financial goals",
      icon: <Ionicons name="flag-outline" size={18} color="#1A1A1A" />,
      onPress: () => router.push("/(tabs)/portfolios/wealth-goal" as any),
      isComplete: false,
    });
  }

  // 6. Join a Tribe
  const showGroupCard =
    isStorageLoaded &&
    !persistedDone.group &&
    !isGroupLoading &&
    !isGroupError &&
    Boolean(myGroups) &&
    (!myGroups?.items || myGroups.items.length === 0);

  if (showGroupCard) {
    onboardingTasks.push({
      id: "join-tribe",
      title: "Join a Tribe",
      description: "Save and grow wealth with others in a community",
      icon: <Ionicons name="people-outline" size={18} color="#1A1A1A" />,
      onPress: () => router.push("/(tabs)/portfolios/wealth-group" as any),
      isComplete: false,
    });
  }

  if (onboardingTasks.length === 0) return null;

  return (
    <View>
      <View className="flex-row justify-between items-center mb-4">
        <Text className="text-[#1A1A1A] font-bold text-lg" maxFontSizeMultiplier={1.35}>
          Todo
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-5"
        contentContainerStyle={{ paddingHorizontal: 20 }}
      >
        {onboardingTasks.map((task) => (
          <TodoCard
            key={task.id}
            title={task.title}
            description={task.description}
            onPress={task.onPress}
            isComplete={task.isComplete}
            icon={task.icon}
          />
        ))}
      </ScrollView>
    </View>
  );
};
