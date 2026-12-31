import Header from "@/src/components/common/Header";
import { ThemedButton } from "@/src/components/ThemedButton";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { CheckCircle2, ShieldCheck, Users, Zap } from "lucide-react-native";
import { ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSelector } from "react-redux";
import { RootState } from "@/src/store";
import { useGetKycDocumentsQuery, useGetKycStatusQuery } from "@/src/store/api/kycApi";
import { getTier2Status, canUserWithdraw } from "@/src/features/kyc/utils/kycState";

const THEME_TEAL = "#155D5F";

export default function KYCLevel2Intro() {
  const router = useRouter();
  const user = useSelector((state: RootState) => state.auth.user);
  const { data: kycDocsResponse } = useGetKycDocumentsQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: kycStatusResponse } = useGetKycStatusQuery(undefined, { refetchOnMountOrArgChange: true });

  const kycDocsPayload: any = kycDocsResponse?.data;
  const kycDocs: any = kycDocsPayload?.data || kycDocsPayload;
  const kycStatusData = kycStatusResponse?.data;

  const tier2Status = getTier2Status(kycStatusData, kycDocs, user);
  const withdrawAllowed = canUserWithdraw(kycStatusData, kycDocs, user);
  const isLevel2Complete = tier2Status === "VERIFIED" || withdrawAllowed;
  const isLevel2Pending = !isLevel2Complete && tier2Status === "PENDING";
  const isLevel2Rejected = !isLevel2Complete && tier2Status === "REJECTED";

  const rejectionReason =
    kycStatusData?.kycRejectionReason ||
    kycDocs?.kycRejectionReason ||
    kycDocs?.rejectionReason ||
    user?.kycRejectionReason;

  const benefits = [
    {
      title: "Unlock Withdrawals",
      description: "Withdraw funds directly to your verified bank account.",
      icon: <Zap size={20} color={THEME_TEAL} />,
    },
    {
      title: "Account Recovery & Next of Kin",
      description: "Safeguard your wealth with verified beneficiary details.",
      icon: <Users size={20} color={THEME_TEAL} />,
    },
    {
      title: "Regulatory Protection",
      description: "Satisfies CBN Bank Verification Number requirements.",
      icon: <ShieldCheck size={20} color={THEME_TEAL} />,
    },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "white" }} edges={["top"]}>
      <StatusBar style="dark" />
      <Header title="KYC Level 2" onBack={() => router.back()} />

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        <View className="px-6 py-8">
          <Animated.View
            entering={FadeInUp.duration(600).delay(100)}
            className="items-center mb-10"
          >
            <View className="w-24 h-24 bg-[#F2FFFF] rounded-full items-center justify-center mb-6">
              <Ionicons name="shield-checkmark" size={48} color={THEME_TEAL} />
            </View>
            <Text className="text-[28px] font-semibold text-[#1A1A1A] text-center mb-2">
              Enable Withdrawals
            </Text>
            <Text className="text-[#64748B] text-center text-[15px] leading-[22px] px-4 font-medium">
              Complete Level 2 verification with your BVN, date of birth, and Next of Kin details to withdraw funds.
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
              <Text className="text-[#1A1A1A] ml-3 font-medium text-[14px]">
                11-digit Bank Verification Number (BVN)
              </Text>
            </View>
            <View className="flex-row items-center mb-3">
              <CheckCircle2 size={18} color={THEME_TEAL} />
              <Text className="text-[#1A1A1A] ml-3 font-medium text-[14px]">
                Date of Birth
              </Text>
            </View>
            <View className="flex-row items-center">
              <CheckCircle2 size={18} color={THEME_TEAL} />
              <Text className="text-[#1A1A1A] ml-3 font-medium text-[14px]">
                Next of Kin (Full Name, Relationship, Phone)
              </Text>
            </View>
          </Animated.View>

          <Animated.View
            entering={FadeInDown.duration(600).delay(700)}
            className="mb-8"
          >
            {isLevel2Complete ? (
              <View className="mb-4 bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex-row items-center">
                <Ionicons name="checkmark-circle" size={24} color="#15803D" />
                <View className="flex-1 ml-3">
                  <Text className="text-emerald-900 font-bold text-[14px]">
                    Level 2 Verified
                  </Text>
                  <Text className="text-emerald-800 text-[12px] mt-0.5 leading-[17px]">
                    Withdrawals are enabled. Proceed to Level 3 (Proof of Address) to unlock WealthVest investments.
                  </Text>
                </View>
              </View>
            ) : isLevel2Pending ? (
              <View className="mb-4 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex-row items-center">
                <Ionicons name="time" size={24} color="#D97706" />
                <View className="flex-1 ml-3">
                  <Text className="text-amber-900 font-bold text-[14px]">
                    Level 2 In Review
                  </Text>
                  <Text className="text-amber-800 text-[12px] mt-0.5 leading-[17px]">
                    Your BVN and Next of Kin details are currently being verified. You will be notified once withdrawals are unlocked.
                  </Text>
                </View>
              </View>
            ) : isLevel2Rejected ? (
              <View className="mb-4 bg-red-50 border border-red-200 rounded-2xl p-4 flex-row items-start">
                <Ionicons name="alert-circle" size={24} color="#DC2626" style={{ marginTop: 2 }} />
                <View className="flex-1 ml-3">
                  <Text className="text-red-900 font-bold text-[14px]">
                    Action Required
                  </Text>
                  <Text className="text-red-800 text-[13px] mt-1 leading-[18px]">
                    {rejectionReason
                      ? `Reason: "${rejectionReason}". Please update and re-submit your details.`
                      : "Your Level 2 details could not be verified. Please review and re-submit."}
                  </Text>
                </View>
              </View>
            ) : null}

            <ThemedButton
              title={
                isLevel2Complete
                  ? "Proceed to Level 3 (WealthVest)"
                  : isLevel2Rejected
                    ? "Re-submit BVN & Next of Kin"
                    : isLevel2Pending
                      ? "Update BVN & Next of Kin"
                      : "Enter BVN & Next of Kin"
              }
              onPress={() => {
                if (isLevel2Complete) {
                  router.replace("/kyc/level3-intro");
                  return;
                }
                router.push("/kyc/level2");
              }}
              style={{
                backgroundColor: isLevel2Rejected ? "#DC2626" : THEME_TEAL,
                height: 60,
                borderRadius: 20,
              }}
            />
            <Text className="text-[#64748B] text-[12px] text-center mt-5 font-medium">
              Required before withdrawing funds from your wallet.
            </Text>
          </Animated.View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
