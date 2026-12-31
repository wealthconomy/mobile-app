import React, { useState, useEffect } from "react";
import { View, Text } from "react-native";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSelector } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { RootState } from "@/src/store";
import {
  useSubmitLevel2InfoMutation,
  useGetKycDocumentsQuery,
  useGetKycStatusQuery,
} from "@/src/store/api/kycApi";
import { useGetMyProfileQuery } from "@/src/store/api/userApi";
import { getTier2Status, canUserWithdraw } from "@/src/features/kyc/utils/kycState";

import {
  Step1PersonalData,
  FormData,
  Step7Congratulation,
} from "@/src/features/kyc/components/level2";

export default function KYCLevel2Screen() {
  const router = useRouter();
  const user = useSelector((state: RootState) => state.auth.user);

  const { data: userProfileResponse } = useGetMyProfileQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: kycDocsResponse } = useGetKycDocumentsQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: kycStatusResponse } = useGetKycStatusQuery(undefined, { refetchOnMountOrArgChange: true });
  const [submitLevel2Info, { isLoading: isSubmittingInfo, error: submitInfoError }] =
    useSubmitLevel2InfoMutation();

  // Steps: 1 = BVN + DOB + Next of Kin form, 2 = Submitted Confirmation
  const [step, setStep] = useState<1 | 2>(1);
  const [localError, setLocalError] = useState<string | null>(null);

  const kycPayload: any = kycDocsResponse?.data;
  const kycData = kycPayload?.data || kycPayload;
  const kycStatusData = kycStatusResponse?.data;

  const isTier2Rejected = getTier2Status(kycStatusData, kycData, user) === "REJECTED";
  const rejectionReason =
    kycStatusData?.kycRejectionReason ||
    kycData?.kycRejectionReason ||
    kycData?.rejectionReason ||
    user?.kycRejectionReason;

  const [formData, setFormData] = useState<FormData>({
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
    dateOfBirth: "",
    bvn: "",
    nextOfKinName: user?.nextOfKinName || "",
    nextOfKinRelationship: user?.nextOfKinRelationship || "",
    nextOfKinPhone: user?.nextOfKinPhone || "",
  });

  const formatFromISO = (dateStr?: string): string => {
    if (!dateStr) return "";
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return dateStr;
      const day = String(date.getDate()).padStart(2, "0");
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const year = date.getFullYear();
      return `${day} / ${month} / ${year}`;
    } catch {
      return dateStr;
    }
  };

  useEffect(() => {
    const profilePayload: any = userProfileResponse?.data;
    const profileUser = profilePayload?.data || profilePayload || user;

    if (user || kycData || profileUser) {
      setFormData((prev) => ({
        ...prev,
        firstName: profileUser?.firstName || user?.firstName || prev.firstName || "",
        lastName: profileUser?.lastName || user?.lastName || prev.lastName || "",
        bvn: kycData?.bvn ? String(kycData.bvn) : prev.bvn || "",
        dateOfBirth: kycData?.dateOfBirth
          ? formatFromISO(kycData.dateOfBirth)
          : profileUser?.dob
            ? formatFromISO(profileUser.dob)
            : prev.dateOfBirth || "",
        nextOfKinName:
          kycData?.nextOfKinName || profileUser?.nextOfKinName || user?.nextOfKinName || prev.nextOfKinName || "",
        nextOfKinRelationship:
          kycData?.nextOfKinRelationship ||
          profileUser?.nextOfKinRelationship ||
          user?.nextOfKinRelationship ||
          prev.nextOfKinRelationship ||
          "",
        nextOfKinPhone:
          kycData?.nextOfKinPhone || profileUser?.nextOfKinPhone || user?.nextOfKinPhone || prev.nextOfKinPhone || "",
      }));
    }
  }, [user, userProfileResponse, kycDocsResponse]);

  const handleFormChange = (key: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const formatToYYYYMMDD = (dateStr: string): string => {
    if (!dateStr) return "";
    const parts = dateStr.split("/").map((part) => part.trim());
    if (parts.length === 3) {
      let day = parseInt(parts[0], 10);
      let month = parseInt(parts[1], 10);
      let year = parseInt(parts[2], 10);
      if (year < 100 && parts[0].length === 4) {
        year = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10);
        day = parseInt(parts[2], 10);
      }
      if (
        !isNaN(day) &&
        !isNaN(month) &&
        !isNaN(year) &&
        year > 1900 &&
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= 31
      ) {
        return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
    }
    const fallback = new Date(dateStr);
    if (!isNaN(fallback.getTime())) {
      const y = fallback.getFullYear();
      const m = String(fallback.getMonth() + 1).padStart(2, "0");
      const d = String(fallback.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    return "";
  };

  const formatPhoneToE164 = (phoneInput?: string): string => {
    const cleaned = (phoneInput || "").trim().replace(/[^\d+]/g, "");
    if (!cleaned) return "";
    if (cleaned.startsWith("+")) return cleaned;
    if (cleaned.startsWith("234")) return `+${cleaned}`;
    if (cleaned.startsWith("0")) return `+234${cleaned.slice(1)}`;
    if (cleaned.length === 10) return `+234${cleaned}`;
    return `+${cleaned}`;
  };

  // Submit BVN + DOB + Next of Kin directly to POST /v1/kyc/level-2/submit-info
  const handleStep1Continue = async () => {
    setLocalError(null);
    const formattedDob = formatToYYYYMMDD(formData.dateOfBirth);
    if (!formattedDob) {
      setLocalError("Please select a valid date of birth.");
      return;
    }

    try {
      await submitLevel2Info({
        bvn: formData.bvn.trim(),
        dateOfBirth: formattedDob,
        nextOfKinName: (formData.nextOfKinName || "").trim(),
        nextOfKinRelationship: (formData.nextOfKinRelationship || "").trim(),
        nextOfKinPhone: formatPhoneToE164(formData.nextOfKinPhone),
      }).unwrap();

      setStep(2);
    } catch (err: any) {
      setLocalError(
        err?.data?.message ||
          err?.message ||
          "Failed to submit Level 2 details. Please check your information and try again."
      );
    }
  };

  const formatErrorMessage = (errorObj: any): string | undefined => {
    if (!errorObj) return undefined;
    if (typeof errorObj.data?.message === "string") return errorObj.data.message;
    if (typeof errorObj.message === "string") return errorObj.message;
    if (typeof errorObj.error === "string") return errorObj.error;
    return undefined;
  };

  const isWithdrawReady = canUserWithdraw(kycStatusData, kycData, user);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "white" }} edges={["top", "bottom"]}>
      <StatusBar style="dark" translucent={true} />

      {isTier2Rejected && rejectionReason && step === 1 && (
        <View
          style={{
            marginHorizontal: 20,
            marginTop: 8,
            marginBottom: 4,
            padding: 12,
            backgroundColor: "#FEF2F2",
            borderColor: "#FECACA",
            borderWidth: 1,
            borderRadius: 16,
            flexDirection: "row",
            alignItems: "flex-start",
          }}
        >
          <Ionicons name="alert-circle" size={20} color="#DC2626" style={{ marginTop: 1 }} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: "#991B1B" }}>
              Re-submission Notice
            </Text>
            <Text style={{ fontSize: 12, color: "#B91C1C", marginTop: 2, lineHeight: 16 }}>
              {rejectionReason}
            </Text>
          </View>
        </View>
      )}

      {step === 1 && (
        <Step1PersonalData
          formData={formData}
          onChange={handleFormChange}
          onContinue={handleStep1Continue}
          onBack={() => router.back()}
          isLoading={isSubmittingInfo}
          error={localError || formatErrorMessage(submitInfoError)}
        />
      )}

      {step === 2 && (
        <Step7Congratulation
          title={isWithdrawReady ? "Withdrawals Unlocked!" : "Level 2 Submitted"}
          subtitle={
            isWithdrawReady
              ? "Your BVN and Next of Kin details are verified. You can now withdraw funds to your bank account."
              : "Your BVN and Next of Kin details have been saved and submitted. You will be notified once withdrawals are enabled."
          }
          onFinish={() => router.replace("/(tabs)")}
        />
      )}
    </SafeAreaView>
  );
}
