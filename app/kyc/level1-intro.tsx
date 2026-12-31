import Header from "@/src/components/common/Header";
import { ThemedButton } from "@/src/components/ThemedButton";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { CheckCircle2, ShieldCheck, Wallet, Zap } from "lucide-react-native";
import { ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSelector } from "react-redux";
import { RootState } from "@/src/store";
import { useGetKycDocumentsQuery, useGetKycStatusQuery } from "@/src/store/api/kycApi";
import {
  getTier1Status,
  idDocStatus,
  faceDocStatus,
  idRejectionText,
  faceRejectionText,
} from "@/src/features/kyc/utils/kycState";

const THEME_TEAL = "#155D5F";

export default function KYCLevel1Intro() {
  const router = useRouter();
  const user = useSelector((state: RootState) => state.auth.user);
  const { data: kycDocsResponse } = useGetKycDocumentsQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: kycStatusResponse } = useGetKycStatusQuery(undefined, { refetchOnMountOrArgChange: true });

  const kycDocsPayload: any = kycDocsResponse?.data;
  const kycDocs: any = kycDocsPayload?.data || kycDocsPayload;
  const kycStatusData = kycStatusResponse?.data;

  const tier1Status = getTier1Status(kycStatusData, kycDocs, user);
  const isVerified = tier1Status === "VERIFIED";
  const isPending = tier1Status === "PENDING";
  const isRejected = tier1Status === "REJECTED";

  const isIdRejected = idDocStatus(kycDocs) === "REJECTED";
  const isFaceRejected = faceDocStatus(kycDocs) === "REJECTED";
  const idReason = isIdRejected ? idRejectionText(kycDocs) : null;
  const faceReason = isFaceRejected ? faceRejectionText(kycDocs) : null;
  const specificRejectionReason =
    isIdRejected && isFaceRejected && idReason && faceReason && idReason !== faceReason
      ? `ID: ${idReason} | Face: ${faceReason}`
      : idReason ||
        faceReason ||
        kycStatusData?.kycRejectionReason ||
        kycDocs?.kycRejectionReason ||
        kycDocs?.rejectionReason ||
        user?.kycRejectionReason;

  const benefits = [
    {
      title: "Unlock Deposits Immediately",
      description: "Fund your wallet as soon as you submit your ID and selfie.",
      icon: <Wallet size={20} color={THEME_TEAL} />,
    },
    {
      title: "Get Your Virtual Account",
      description: "Receive your dedicated bank account number automatically.",
      icon: <Zap size={20} color={THEME_TEAL} />,
    },
    {
      title: "No BVN Needed Yet",
      description: "Only a government ID and quick live selfie to get started.",
      icon: <ShieldCheck size={20} color={THEME_TEAL} />,
    },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "white" }} edges={["top"]}>
      <StatusBar style="dark" />
      <Header title="KYC Level 1" onBack={() => router.back()} />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        <View className="px-6 py-8">
          <Animated.View
            entering={FadeInUp.duration(600).delay(100)}
            className="items-center mb-10"
          >
            <View className="w-24 h-24 bg-[#F2FFFF] rounded-full items-center justify-center mb-6">
              <Ionicons name="id-card" size={48} color={THEME_TEAL} />
            </View>
            <Text className="text-[28px] font-semibold text-[#1A1A1A] text-center mb-2">
              Verify to Deposit
            </Text>
            <Text className="text-[#64748B] text-center text-[15px] leading-[22px] px-4 font-medium">
              Complete Level 1 verification with a government ID and selfie to unlock wallet deposits right away.
            </Text>
          </Animated.View>

          <Animated.View
            entering={FadeInDown.duration(600).delay(300)}
            className="mb-10"
          >
            <Text className="text-[#1A1A1A] font-semibold text-[18px] mb-6">
              What you'll unlock
            </Text>
            {benefits.map((benefit, index) => (
              <View
                key={index}
                className="flex-row items-start mb-6 bg-gray-50 p-5 rounded-2xl border border-gray-100"
              >
                <View className="w-10 h-10 bg-white rounded-xl items-center justify-center mr-4 shadow-sm">
                  {benefit.icon}
                </View>
                <View className="flex-1">
                  <Text className="text-[#1A1A1A] font-medium text-[15px] mb-1">
                    {benefit.title}
                  </Text>
                  <Text className="text-[#64748B] text-[13px] leading-[18px]">
                    {benefit.description}
                  </Text>
                </View>
              </View>
            ))}
          </Animated.View>

          <Animated.View
            entering={FadeInDown.duration(600).delay(500)}
            className="bg-[#155D5F08] p-6 rounded-[24px] mb-10"
          >
            <Text className="text-[#155D5F] font-semibold text-[15px] mb-4">
              Requirements
            </Text>
            <View className="flex-row items-center mb-3">
              <CheckCircle2 size={18} color={THEME_TEAL} />
              <Text className="text-[#1A1A1A] ml-3 font-medium text-[14px] flex-1">
                Government ID (NIN, Driver's License, Voter's Card, or Passport)
              </Text>
            </View>
            <View className="flex-row items-center">
              <CheckCircle2 size={18} color={THEME_TEAL} />
              <Text className="text-[#1A1A1A] ml-3 font-medium text-[14px] flex-1">
                Live Face Capture (Selfie)
              </Text>
            </View>
          </Animated.View>

          <Animated.View
            entering={FadeInDown.duration(600).delay(700)}
            className="mb-8"
          >
            {isVerified ? (
              <View className="mb-4 bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex-row items-center">
                <Ionicons name="checkmark-circle" size={24} color="#15803D" />
                <View className="flex-1 ml-3">
                  <Text className="text-emerald-900 font-bold text-[14px]">
                    Level 1 Verified
                  </Text>
                  <Text className="text-emerald-800 text-[12px] mt-0.5 leading-[17px]">
                    Deposits are unlocked. Complete Level 2 (BVN & Next of Kin) to enable withdrawals.
                  </Text>
                </View>
              </View>
            ) : isPending ? (
              <View className="mb-4 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex-row items-center">
                <Ionicons name="time" size={24} color="#D97706" />
                <View className="flex-1 ml-3">
                  <Text className="text-amber-900 font-bold text-[14px]">
                    Level 1 In Review — Deposits Unlocked
                  </Text>
                  <Text className="text-amber-800 text-[12px] mt-0.5 leading-[17px]">
                    Your ID and selfie are being reviewed by compliance. You can already deposit and explore portfolios while we review.
                  </Text>
                </View>
              </View>
            ) : isRejected ? (
              <View className="mb-4 bg-red-50 border border-red-200 rounded-2xl p-4 flex-row items-start">
                <Ionicons name="alert-circle" size={24} color="#DC2626" style={{ marginTop: 2 }} />
                <View className="flex-1 ml-3">
                  <Text className="text-red-900 font-bold text-[14px]">
                    Action Required
                  </Text>
                  <Text className="text-red-800 text-[13px] mt-1 leading-[18px]">
                    {specificRejectionReason
                      ? `Reason: "${specificRejectionReason}". Please re-take with clearer framing and re-submit.`
                      : "Your ID or live selfie could not be approved. Please re-submit both."}
                  </Text>
                </View>
              </View>
            ) : null}

            <ThemedButton
              title={
                isVerified
                  ? "Proceed to Level 2 (Withdrawals)"
                  : isPending
                    ? "Proceed to Level 2 (Withdrawals)"
                    : isRejected
                      ? "Re-submit Level 1 Verification"
                      : "Start Level 1 Verification"
              }
              onPress={() => {
                if (isVerified || isPending) {
                  router.replace("/kyc/level2-intro");
                  return;
                }
                router.push("/kyc/level1");
              }}
              style={{
                backgroundColor: isRejected ? "#DC2626" : THEME_TEAL,
                height: 60,
                borderRadius: 20,
              }}
            />

            {isPending && (
              <ThemedButton
                title="Go to Deposit"
                onPress={() => router.replace("/wallet/deposit")}
                style={{
                  backgroundColor: "#EEF7F8",
                  height: 52,
                  borderRadius: 16,
                  marginTop: 12,
                }}
                textStyle={{ color: THEME_TEAL, fontWeight: "700" }}
              />
            )}

            <Text className="text-[#64748B] text-[12px] text-center mt-5 font-medium">
              Deposits unlock immediately upon completing your selfie.
            </Text>
          </Animated.View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
