import { AccountHeader } from "@/src/features/account/components/AccountHeader";
import { AccountMenuSections } from "@/src/features/account/components/AccountMenuItems";
import { LogoutModal } from "@/src/features/account/components/LogoutModal";
import { SavingsSummary } from "@/src/features/account/components/SavingsSummary";
import { RootState } from "@/src/store";
import { useLogoutSessionMutation } from "@/src/store/api/authApi";
import { useIsAuthenticated } from "@/src/hooks/useIsAuthenticated";
import { useGetKycStatusQuery } from "@/src/store/api/kycApi";
import { useListNotificationsQuery } from "@/src/store/api/notificationApi";
import {
  useGetDashboardSummaryQuery,
  useGetMyProfileQuery,
} from "@/src/store/api/userApi";
import { useGetWalletSummaryQuery } from "@/src/store/api/walletApi";
import { logout } from "@/src/store/slices/authSlice";
import { deregisterPushTokenFromBackend } from "@/src/services/pushNotificationService";
import { useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { Alert, RefreshControl, ScrollView, StatusBar } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";

export default function MyAccountScreen() {
  const router = useRouter();
  const dispatch = useDispatch();
  const isAuth = useIsAuthenticated();

  // Local state
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Auth Redux state for instant cached rendering
  const authUser = useSelector((state: RootState) => state.auth.user);
  const refreshToken = useSelector(
    (state: RootState) => state.auth.refreshToken
  );

  // RTK Query API Integrations
  const {
    data: profileData,
    isLoading: profileLoading,
    refetch: refetchProfile,
  } = useGetMyProfileQuery(undefined, { skip: !isAuth });

  const {
    data: summaryData,
    isLoading: summaryLoading,
    refetch: refetchSummary,
  } = useGetDashboardSummaryQuery(undefined, { skip: !isAuth });

  const {
    data: walletData,
    isLoading: walletLoading,
    refetch: refetchWallet,
  } = useGetWalletSummaryQuery(undefined, { skip: !isAuth });

  const {
    data: kycData,
    isLoading: kycLoading,
    refetch: refetchKyc,
  } = useGetKycStatusQuery(undefined, { skip: !isAuth });

  const { data: notificationsData, refetch: refetchNotifications } =
    useListNotificationsQuery(
      { limit: 50 },
      {
        pollingInterval: isAuth ? 10000 : 0,
        refetchOnFocus: true,
        refetchOnMountOrArgChange: true,
        skip: !isAuth,
      }
    );

  const [logoutSession] = useLogoutSessionMutation();

  // Combine store user with live query user
  const activeUser = profileData?.data || authUser;
  const isLoading = profileLoading && !activeUser;

  // Memoized unread notification count
  const unreadCount = useMemo(() => {
    const items =
      notificationsData?.data?.items ||
      (notificationsData as any)?.items ||
      [];
    return items.filter((item: any) => {
      if (item.isRead === true || item.read === true) return false;
      if (item.readAt) return false;
      if (item.status && item.status.toUpperCase() === "READ") return false;
      return true;
    }).length;
  }, [notificationsData]);

  // Unified pull-to-refresh
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refetchProfile(),
        refetchSummary(),
        refetchWallet(),
        refetchKyc(),
        refetchNotifications(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [refetchProfile, refetchSummary, refetchWallet, refetchKyc, refetchNotifications]);

  // Stable callbacks for child components to prevent unnecessary re-renders
  const handleToggleBalance = useCallback(() => {
    setBalanceVisible((prev) => !prev);
  }, []);

  const handleNavigate = useCallback(
    (route: string) => {
      router.push(route as any);
    },
    [router]
  );

  const kycStatusData = kycData?.data;
  const effectiveKycLevel = kycStatusData?.currentLevel ?? activeUser?.kycLevel ?? 1;

  const handleKycPress = useCallback(() => {
    const t1 = String(kycStatusData?.tier1Status || "").toUpperCase();
    const t2 = String(kycStatusData?.tier2Status || "").toUpperCase();
    const t3 = String(kycStatusData?.tier3Status || "").toUpperCase();

    if (t1 === "NOT_STARTED" || t1 === "REJECTED" || (!kycStatusData?.tier1Status && effectiveKycLevel < 1)) {
      router.push("/kyc/level1-intro");
    } else if (t2 !== "VERIFIED" && t2 !== "APPROVED" && !kycStatusData?.canWithdraw) {
      router.push("/kyc/level2-intro");
    } else if (t3 !== "VERIFIED" && t3 !== "APPROVED" && !kycStatusData?.canInvest) {
      router.push("/kyc/level3-intro");
    } else {
      Alert.alert(
        "KYC Fully Verified ✅",
        "Your account is verified across all 3 KYC levels. You have full access to deposits, withdrawals, and WealthVest investments."
      );
    }
  }, [router, effectiveKycLevel, kycStatusData]);

  const handleOpenLogoutModal = useCallback(() => {
    setShowLogoutModal(true);
  }, []);

  const handleCloseLogoutModal = useCallback(() => {
    setShowLogoutModal(false);
  }, []);

  const handleConfirmLogout = useCallback(async () => {
    setShowLogoutModal(false);
    try {
      if (refreshToken) {
        await logoutSession({ refreshToken }).unwrap();
      }
      await deregisterPushTokenFromBackend(dispatch);
    } catch {
      // Ignore network errors during logout
    } finally {
      dispatch(logout());
      router.replace("/(auth)/login" as any);
    }
  }, [refreshToken, logoutSession, dispatch, router]);

  // Check if wealth preference hides interest
  const showGrowth = useMemo(() => {
    return !activeUser?.wealthPreference?.toLowerCase().includes("impact");
  }, [activeUser]);

  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1 }}
      className="flex-1 bg-white"
    >
      <StatusBar barStyle="dark-content" />
      <ScrollView
        className="flex-1 px-5"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 20, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#155D5F"
          />
        }
      >
        {/* Profile Header Card */}
        <AccountHeader
          user={activeUser}
          kycLevel={effectiveKycLevel}
          kycStatus={kycData?.data?.status}
          loading={isLoading}
          onPressKyc={handleKycPress}
        />

        {/* Total Savings & Daily Growth Summary */}
        <SavingsSummary
          balanceVisible={balanceVisible}
          onToggleBalance={handleToggleBalance}
          totalSavings={
            walletData?.currentBalance ??
            (summaryData as any)?.data?.totalSavings ??
            activeUser?.totalSavings
          }
          dailyGrowth={
            walletData?.dailyGrowth ??
            (summaryData as any)?.data?.dailyGrowth ??
            (summaryData as any)?.data?.totalInterest ??
            activeUser?.totalInterest
          }
          showGrowth={showGrowth}
          loading={(summaryLoading || walletLoading) && !walletData && !(summaryData as any)?.data}
        />

        {/* Menu Navigation Sections */}
        <AccountMenuSections
          unreadNotificationsCount={unreadCount}
          onNavigate={handleNavigate}
          onLogoutPress={handleOpenLogoutModal}
        />
      </ScrollView>

      {/* Logout Modal */}
      <LogoutModal
        visible={showLogoutModal}
        onClose={handleCloseLogoutModal}
        onConfirm={handleConfirmLogout}
      />
    </SafeAreaView>
  );
}
