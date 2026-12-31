import Header from "@/src/components/common/Header";
import {
  canSubmitLevel3 as checkCanSubmitLevel3,
  getTier1Status,
  getTier2Status,
  getTier3Status,
  idDocStatus,
  faceDocStatus,
  idRejectionText,
  faceRejectionText,
} from "@/src/features/kyc/utils/kycState";
import { RootState } from "@/src/store";
import {
  useGetKycDocumentsQuery,
  useGetKycStatusQuery,
} from "@/src/store/api/kycApi";
import { useGetPortfolioSummaryQuery } from "@/src/store/api/portfolioApi";
import { useDeleteAccountMutation } from "@/src/store/api/userApi";
import { useGetWalletSummaryQuery } from "@/src/store/api/walletApi";
import { logout } from "@/src/store/slices/authSlice";
import { formatKoboAmount } from "@/src/utils/formatters";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";

export default function SecurityScreen() {
  const router = useRouter();
  const dispatch = useDispatch();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showBalanceBlockedModal, setShowBalanceBlockedModal] = useState(false);
  const [deleteAccount, { isLoading: isDeleting }] = useDeleteAccountMutation();
  const [showLockedModal, setShowLockedModal] = useState(false);
  const [kycModalInfo, setKycModalInfo] = useState<{
    visible: boolean;
    type: "verified" | "pending";
    tier: "Level 1" | "Level 2" | "Level 3";
    title: string;
    badgeText: string;
    badgeBg: string;
    badgeColor: string;
    description: string;
    primaryButtonText?: string;
    onPrimaryPress?: () => void;
  }>({
    visible: false,
    type: "verified",
    tier: "Level 2",
    title: "",
    badgeText: "",
    badgeBg: "",
    badgeColor: "",
    description: "",
  });
  const user = useSelector((state: RootState) => state.auth.user);
  const { data: kycData } = useGetKycStatusQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const { data: kycDocsResponse } = useGetKycDocumentsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const { data: wallet } = useGetWalletSummaryQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const { data: portfolioSummary } = useGetPortfolioSummaryQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  const kycDocsPayload: any = kycDocsResponse?.data;
  const kycDocs: any = kycDocsPayload?.data || kycDocsPayload;

  const currentLevel = kycData?.data?.currentLevel ?? user?.kycLevel ?? 1;
  const kycStatus = kycData?.data?.status ?? user?.kycStatus;

  // Calculate active wallet and portfolio balance to prevent accidental loss
  const walletBalanceKobo = Number(wallet?.currentBalance || 0);
  const portfolioBalanceKobo = (portfolioSummary || []).reduce(
    (sum, item) => sum + Number(item.totalBalance || 0),
    0,
  );
  const totalBalanceKobo = walletBalanceKobo + portfolioBalanceKobo;
  const hasFundsRemaining = totalBalanceKobo > 0;

  const handleOpenDeleteModal = () => {
    if (hasFundsRemaining) {
      setShowBalanceBlockedModal(true);
      return;
    }
    setShowDeleteModal(true);
  };

  const kycStatusData = kycData?.data;
  const tier1Status = getTier1Status(kycStatusData, kycDocs, user);
  const tier2Status = getTier2Status(kycStatusData, kycDocs, user);
  const tier3Status = getTier3Status(kycStatusData, kycDocs, user);

  const isLevel1Verified = tier1Status === "VERIFIED";
  const isLevel1Pending = tier1Status === "PENDING";
  const isLevel1Rejected = tier1Status === "REJECTED";

  const isLevel2Verified = tier2Status === "VERIFIED";
  const isLevel2Pending = tier2Status === "PENDING";
  const isLevel2Rejected = tier2Status === "REJECTED";

  const canSubmitLevel3 = checkCanSubmitLevel3(kycStatusData, kycDocs, user);
  const isLevel3Verified = tier3Status === "VERIFIED";
  const isLevel3Pending = tier3Status === "PENDING";
  const isLevel3Rejected = tier3Status === "REJECTED";

  const isIdRejected = idDocStatus(kycDocs) === "REJECTED";
  const isFaceRejected = faceDocStatus(kycDocs) === "REJECTED";
  const idReason = isIdRejected ? idRejectionText(kycDocs) : null;
  const faceReason = isFaceRejected ? faceRejectionText(kycDocs) : null;
  const generalReason =
    idReason ||
    faceReason ||
    kycStatusData?.kycRejectionReason ||
    kycDocs?.kycRejectionReason ||
    kycDocs?.rejectionReason ||
    user?.kycRejectionReason;

  const specificRejectionReason =
    isIdRejected &&
    isFaceRejected &&
    idReason &&
    faceReason &&
    idReason !== faceReason
      ? `ID: ${idReason} | Face: ${faceReason}`
      : idReason || faceReason || generalReason;

  const handleDeleteAccount = async () => {
    if (hasFundsRemaining) {
      setShowDeleteModal(false);
      setShowBalanceBlockedModal(true);
      return;
    }
    try {
      await deleteAccount().unwrap();
      setShowDeleteModal(false);
      dispatch(logout());
      Alert.alert(
        "Account Deleted",
        "Your account has been permanently deleted.",
      );
      router.replace("/(auth)/login");
    } catch (err: any) {
      console.error("Failed to delete account", JSON.stringify(err));
      const errCode = err?.data?.errorCode;
      const status = err?.status;
      const msg =
        err?.data?.message ||
        err?.message ||
        "Failed to delete account. Please try again.";

      // If the backend already deleted the account (e.g. 403 / 401 / ACCOUNT_DELETED / USER_NOT_FOUND)
      if (
        status === 403 ||
        status === 401 ||
        errCode === "ACCOUNT_DELETED" ||
        msg.toLowerCase().includes("deleted") ||
        msg.toLowerCase().includes("not found")
      ) {
        setShowDeleteModal(false);
        dispatch(logout());
        Alert.alert(
          "Account Deleted",
          "Your account has been permanently deleted.",
        );
        router.replace("/(auth)/login");
        return;
      }

      // If backend rejected because user still has active funds/investments
      if (
        msg.toLowerCase().includes("fund") ||
        msg.toLowerCase().includes("balance") ||
        msg.toLowerCase().includes("investment")
      ) {
        setShowDeleteModal(false);
        setShowBalanceBlockedModal(true);
        return;
      }

      Alert.alert("Error", msg);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }} className="bg-white">
      <StatusBar barStyle="dark-content" />
      <Header title="Security Settings" />

      <ScrollView
        className="flex-1 px-5 pt-8"
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View
          className="bg-white rounded-[20px] justify-center"
          style={{ width: "100%", alignSelf: "center" }}
        >
          <View className="gap-y-[12px]">
            <MenuItem
              title="Identity Verification (Level 1)"
              subtitle={
                isLevel1Verified
                  ? "Government ID & selfie verified — deposits enabled"
                  : isLevel1Rejected
                    ? specificRejectionReason
                      ? `Rejected: ${specificRejectionReason}`
                      : "ID or selfie rejected — tap to re-upload"
                    : isLevel1Pending
                      ? "In review — deposits are already unlocked"
                      : "Government ID & live selfie to enable deposits"
              }
              badge={
                isLevel1Verified
                  ? { text: "Verified", bg: "#DCFCE7", color: "#166534" }
                  : isLevel1Rejected
                    ? { text: "Action Required", bg: "#FEF2F2", color: "#DC2626" }
                    : isLevel1Pending
                      ? { text: "In Review", bg: "#FEF9C3", color: "#854D0E" }
                      : { text: "Required", bg: "#E0F2FE", color: "#0369A1" }
              }
              icon={
                <MaterialCommunityIcons
                  name="card-account-details-outline"
                  size={24}
                  color="#155D5F"
                />
              }
              onPress={() => {
                if (isLevel1Verified) {
                  setKycModalInfo({
                    visible: true,
                    type: "verified",
                    tier: "Level 1",
                    title: "Level 1 Verified",
                    badgeText: "Level 1 Verified",
                    badgeBg: "#DCFCE7",
                    badgeColor: "#166534",
                    description:
                      "Your Government ID and selfie are verified. Deposits are enabled. Complete Level 2 (BVN & Next of Kin) to unlock withdrawals.",
                    primaryButtonText: isLevel2Verified
                      ? undefined
                      : "Proceed to Level 2",
                    onPrimaryPress: () => {
                      setKycModalInfo((prev) => ({ ...prev, visible: false }));
                      router.push("/kyc/level2-intro");
                    },
                  });
                  return;
                }
                router.push("/kyc/level1-intro");
              }}
            />
            <MenuItem
              title="BVN & Next of Kin (Level 2)"
              subtitle={
                isLevel2Verified
                  ? "BVN & Next of Kin verified — withdrawals enabled"
                  : isLevel2Rejected
                    ? "Details rejected — tap to review & re-submit"
                    : isLevel2Pending
                      ? "BVN & Next of Kin submitted — under review"
                      : "Add BVN, DOB & Next of Kin to enable withdrawals"
              }
              badge={
                isLevel2Verified
                  ? { text: "Verified", bg: "#DCFCE7", color: "#166534" }
                  : isLevel2Rejected
                    ? {
                        text: "Action Required",
                        bg: "#FEF2F2",
                        color: "#DC2626",
                      }
                    : isLevel2Pending
                      ? { text: "In Review", bg: "#FEF9C3", color: "#854D0E" }
                      : { text: "Withdrawals", bg: "#E0F2FE", color: "#0369A1" }
              }
              icon={
                <MaterialCommunityIcons
                  name="shield-check-outline"
                  size={24}
                  color="#155D5F"
                />
              }
              onPress={() => {
                if (isLevel2Verified) {
                  setKycModalInfo({
                    visible: true,
                    type: "verified",
                    tier: "Level 2",
                    title: "Level 2 Verified",
                    badgeText: "Level 2 Verified",
                    badgeBg: "#DCFCE7",
                    badgeColor: "#166534",
                    description:
                      "Your BVN and Next of Kin details are verified. Withdrawals are now enabled.",
                    primaryButtonText: isLevel3Verified
                      ? undefined
                      : "Proceed to Level 3",
                    onPrimaryPress: () => {
                      setKycModalInfo((prev) => ({ ...prev, visible: false }));
                      router.push("/kyc/level3-intro");
                    },
                  });
                  return;
                }
                if (isLevel2Pending) {
                  setKycModalInfo({
                    visible: true,
                    type: "pending",
                    tier: "Level 2",
                    title: "Level 2 In Review",
                    badgeText: "In Review",
                    badgeBg: "#FEF9C3",
                    badgeColor: "#854D0E",
                    description:
                      "Your BVN and Next of Kin details have been submitted and are currently under review.",
                  });
                  return;
                }
                router.push("/kyc/level2-intro");
              }}
            />
            <MenuItem
              title="Address Verification (Level 3)"
              subtitle={
                isLevel3Rejected
                  ? "Document rejected — tap to review & re-upload"
                  : isLevel3Verified
                    ? "Proof of address verified — WealthVest unlocked"
                    : isLevel3Pending
                      ? "Documents submitted and currently under review"
                      : "Proof of address to unlock WealthVest investing"
              }
              badge={
                isLevel3Verified
                  ? { text: "Verified", bg: "#DCFCE7", color: "#166534" }
                  : isLevel3Rejected
                    ? {
                        text: "Action Required",
                        bg: "#FEF2F2",
                        color: "#DC2626",
                      }
                    : isLevel3Pending
                      ? { text: "In Review", bg: "#FEF9C3", color: "#854D0E" }
                      : canSubmitLevel3
                        ? { text: "WealthVest", bg: "#E0F2FE", color: "#0369A1" }
                        : { text: "Locked", bg: "#F1F5F9", color: "#64748B" }
              }
              icon={
                <Ionicons
                  name={
                    isLevel3Verified || canSubmitLevel3
                      ? "location-outline"
                      : "lock-closed-outline"
                  }
                  size={24}
                  color={
                    isLevel3Rejected
                      ? "#DC2626"
                      : isLevel3Verified || canSubmitLevel3
                        ? "#155D5F"
                        : "#94A3B8"
                  }
                />
              }
              isLocked={!canSubmitLevel3}
              onPress={() => {
                if (!canSubmitLevel3) {
                  setShowLockedModal(true);
                  return;
                }
                if (isLevel3Verified) {
                  setKycModalInfo({
                    visible: true,
                    type: "verified",
                    tier: "Level 3",
                    title: "Address Verified",
                    badgeText: "Level 3 Verified",
                    badgeBg: "#DCFCE7",
                    badgeColor: "#166534",
                    description:
                      "Your Proof of Address is verified. WealthVest investing is now unlocked.",
                  });
                  return;
                }
                if (isLevel3Pending) {
                  setKycModalInfo({
                    visible: true,
                    type: "pending",
                    tier: "Level 3",
                    title: "Address In Review",
                    badgeText: "In Review",
                    badgeBg: "#FEF9C3",
                    badgeColor: "#854D0E",
                    description:
                      "Your Level 3 address documents have been submitted and are currently being reviewed by compliance.",
                  });
                  return;
                }
                router.push("/kyc/level3-intro");
              }}
            />
            <MenuItem
              title="Change Password"
              icon={
                <Ionicons
                  name="lock-closed-outline"
                  size={24}
                  color="#155D5F"
                />
              }
              onPress={() => router.push("/profile/security/change-password")}
            />
            <MenuItem
              title="Transaction PIN"
              subtitle="4-digit PIN for withdrawals and transactions"
              icon={
                <Ionicons name="keypad-outline" size={24} color="#155D5F" />
              }
              onPress={() => router.push("/profile/security/change-pin")}
            />
            <MenuItem
              title="App Lock Passcode"
              subtitle="6-digit passcode for inactivity lock"
              icon={
                <MaterialCommunityIcons
                  name="shield-key-outline"
                  size={24}
                  color="#155D5F"
                />
              }
              onPress={() =>
                router.push("/profile/security/change-passcode" as any)
              }
            />
            <MenuItem
              title="Face ID & Biometrics"
              subtitle="Fast unlock with fingerprint or Face ID"
              icon={
                <MaterialCommunityIcons
                  name="face-recognition"
                  size={24}
                  color="#155D5F"
                />
              }
              onPress={() => router.push("/profile/security/enable-face-id")}
            />
            <MenuItem
              title="Delete your Account"
              titleColor="#CA1212"
              icon={
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={24}
                  color="#CA1212"
                />
              }
              onPress={handleOpenDeleteModal}
            />
          </View>
        </View>
      </ScrollView>

      {/* Custom KYC Status Feedback Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={kycModalInfo.visible}
        onRequestClose={() =>
          setKycModalInfo((prev) => ({ ...prev, visible: false }))
        }
      >
        <View className="flex-1 justify-center items-center bg-black/50 px-5">
          <View className="bg-white rounded-[28px] p-6 w-full max-w-[340px] items-center">
            {/* Top Icon Badge */}
            <View
              className="w-16 h-16 rounded-full justify-center items-center mb-3"
              style={{
                backgroundColor:
                  kycModalInfo.type === "verified" ? "#DCFCE7" : "#FEF9C3",
              }}
            >
              <MaterialCommunityIcons
                name={
                  kycModalInfo.type === "verified"
                    ? "shield-check"
                    : "clock-outline"
                }
                size={34}
                color={kycModalInfo.type === "verified" ? "#166534" : "#854D0E"}
              />
            </View>

            {/* Badge */}
            {kycModalInfo.badgeText ? (
              <View
                className="mb-2 px-3 py-1 rounded-full"
                style={{ backgroundColor: kycModalInfo.badgeBg }}
              >
                <Text
                  className="text-[12px] font-bold"
                  style={{ color: kycModalInfo.badgeColor }}
                >
                  {kycModalInfo.badgeText}
                </Text>
              </View>
            ) : null}

            {/* Title */}
            <Text className="text-[20px] font-extrabold text-[#1E293B] text-center mb-2">
              {kycModalInfo.title}
            </Text>

            {/* Description */}
            <Text className="text-[14px] text-[#64748B] text-center mb-6 leading-5">
              {kycModalInfo.description}
            </Text>

            {/* Action Buttons */}
            <View className="w-full gap-y-3">
              {kycModalInfo.primaryButtonText &&
                kycModalInfo.onPrimaryPress && (
                  <TouchableOpacity
                    onPress={kycModalInfo.onPrimaryPress}
                    activeOpacity={0.8}
                    className="bg-[#155D5F] py-4 rounded-xl items-center w-full"
                  >
                    <Text className="text-white font-bold text-[16px]">
                      {kycModalInfo.primaryButtonText}
                    </Text>
                  </TouchableOpacity>
                )}

              <TouchableOpacity
                onPress={() =>
                  setKycModalInfo((prev) => ({ ...prev, visible: false }))
                }
                activeOpacity={0.7}
                className="bg-[#F1F5F9] py-4 rounded-xl items-center w-full"
              >
                <Text className="text-[#475569] font-semibold text-[16px]">
                  {kycModalInfo.primaryButtonText ? "Close" : "Got It"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Level 3 Locked Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showLockedModal}
        onRequestClose={() => setShowLockedModal(false)}
      >
        <View className="flex-1 justify-center items-center bg-black/50 px-5">
          <View className="bg-white rounded-[24px] p-6 w-full max-w-[340px] items-center">
            <View className="w-16 h-16 bg-[#F2FFFF] rounded-full justify-center items-center mb-4 border border-[#CCFBF1]">
              <MaterialCommunityIcons
                name="shield-lock-outline"
                size={34}
                color="#155D5F"
              />
            </View>
            <Text className="text-[20px] font-bold text-[#1E293B] text-center mb-2">
              Level 1 or Level 2 Required
            </Text>
            <Text className="text-[14px] text-[#64748B] text-center mb-6 leading-5">
              Please submit KYC Level 1 (Government ID & Selfie) or Level 2 (BVN & Next of Kin) before submitting your Proof of Address for Level 3.
            </Text>

            <View className="w-full gap-y-3">
              <TouchableOpacity
                onPress={() => {
                  setShowLockedModal(false);
                  router.push("/kyc/level1-intro");
                }}
                activeOpacity={0.8}
                className="bg-[#155D5F] py-4 rounded-xl items-center w-full"
              >
                <Text className="text-white font-bold text-[16px]">
                  Go to Level 1 Verification
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowLockedModal(false)}
                activeOpacity={0.7}
                className="bg-[#F1F5F9] py-4 rounded-xl items-center w-full"
              >
                <Text className="text-[#475569] font-semibold text-[16px]">
                  Dismiss
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        transparent={true}
        visible={showDeleteModal}
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 20,
          }}
        >
          <BlurView
            experimentalBlurMethod="dimezisBlurView"
            intensity={40}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowDeleteModal(false)}
          />
          <View className="bg-white rounded-[24px] p-6 w-full max-w-[340px] items-center">
            <View className="w-16 h-16 bg-red-50 rounded-full justify-center items-center mb-4">
              <MaterialCommunityIcons
                name="alert-outline"
                size={32}
                color="#CA1212"
              />
            </View>
            <Text className="text-[20px] font-bold text-[#323232] text-center mb-2">
              Delete Account
            </Text>
            <Text className="text-[15px] text-[#666] text-center mb-8 leading-5">
              Are you sure you want to delete your account? This action is
              irreversible: your account access and personal profile will be
              permanently deactivated, and only financial or KYC records
              required by law will be retained.
            </Text>

            <View className="w-full gap-y-3">
              <TouchableOpacity
                onPress={handleDeleteAccount}
                disabled={isDeleting}
                activeOpacity={0.8}
                className={`py-4 rounded-xl items-center w-full ${isDeleting ? "bg-[#CA1212]/60" : "bg-[#CA1212]"}`}
              >
                {isDeleting ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text className="text-white font-bold text-[16px]">
                    Yes, Delete Account
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowDeleteModal(false)}
                activeOpacity={0.7}
                className="bg-[#F3F4F6] py-4 rounded-xl items-center w-full"
              >
                <Text className="text-[#323232] font-semibold text-[16px]">
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Custom Cannot Delete Due to Funds Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showBalanceBlockedModal}
        onRequestClose={() => setShowBalanceBlockedModal(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 20,
          }}
        >
          <BlurView
            experimentalBlurMethod="dimezisBlurView"
            intensity={40}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowBalanceBlockedModal(false)}
          />
          <View className="bg-white rounded-[28px] p-6 w-full max-w-[340px] items-center">
            <View className="w-16 h-16 bg-[#FFF7ED] rounded-full justify-center items-center mb-4 border border-[#FFEDD5]">
              <MaterialCommunityIcons
                name="wallet-outline"
                size={34}
                color="#EA580C"
              />
            </View>
            <Text className="text-[20px] font-extrabold text-[#1E293B] text-center mb-2">
              Cannot Delete Account
            </Text>
            <Text className="text-[14px] text-[#64748B] text-center mb-6 leading-5">
              {totalBalanceKobo > 0
                ? `You currently have ${formatKoboAmount(
                    totalBalanceKobo,
                  )} across your wallet and portfolios.\n\nPlease withdraw all funds and liquidate active investments before deleting your account to avoid loss of funds.`
                : "Please withdraw all funds and liquidate active investments before deleting your account to avoid permanent loss of funds."}
            </Text>

            <View className="w-full gap-y-3">
              <TouchableOpacity
                onPress={() => {
                  setShowBalanceBlockedModal(false);
                  router.push("/wallet/withdraw" as any);
                }}
                activeOpacity={0.8}
                className="bg-[#155D5F] py-4 rounded-xl items-center w-full"
              >
                <Text className="text-white font-bold text-[16px]">
                  Go to Withdraw Funds
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setShowBalanceBlockedModal(false);
                  router.push("/(tabs)/portfolios" as any);
                }}
                activeOpacity={0.7}
                className="bg-[#F1F5F9] py-4 rounded-xl items-center w-full"
              >
                <Text className="text-[#334155] font-semibold text-[16px]">
                  View Portfolios
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowBalanceBlockedModal(false)}
                activeOpacity={0.7}
                className="py-2 items-center w-full"
              >
                <Text className="text-[#94A3B8] font-semibold text-[15px]">
                  Dismiss
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const MenuItem = ({
  title,
  subtitle,
  icon,
  onPress,
  titleColor,
  badge,
  isLocked,
}: any) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.7}
    className="flex-row items-center justify-between bg-[#F8F8F8] px-4 rounded-[14px]"
    style={{ minHeight: 60, paddingVertical: 12, opacity: isLocked ? 0.85 : 1 }}
  >
    <View className="flex-row items-center flex-1 mr-2">
      <View className="mr-3">{icon}</View>
      <View className="flex-1">
        <View className="flex-row items-center gap-2 flex-wrap">
          <Text
            className="text-[15px] font-bold"
            style={{ color: titleColor || (isLocked ? "#475569" : "#323232") }}
          >
            {title}
          </Text>
          {badge && (
            <View
              style={{
                backgroundColor: badge.bg,
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 8,
              }}
            >
              <Text
                style={{
                  color: badge.color,
                  fontSize: 10,
                  fontWeight: "700",
                }}
              >
                {badge.text}
              </Text>
            </View>
          )}
        </View>
        {subtitle && (
          <Text
            className="text-[12px] text-[#6B7280] font-medium mt-0.5"
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        )}
      </View>
    </View>
    <Ionicons
      name={isLocked ? "lock-closed" : "chevron-forward"}
      size={18}
      color={isLocked ? "#94A3B8" : "#9CA3AF"}
    />
  </TouchableOpacity>
);
