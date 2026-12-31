import React, { useState, useEffect } from "react";
import { View, Text } from "react-native";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSelector } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { RootState } from "@/src/store";
import {
  useScanIdMutation,
  useFaceVerifyMutation,
  useGetKycDocumentsQuery,
  useGetKycStatusQuery,
} from "@/src/store/api/kycApi";
import { useGetMyProfileQuery } from "@/src/store/api/userApi";
import { useImageUpload } from "@/src/hooks/useImageUpload";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import {
  getTier1Status,
  idDocStatus,
  faceDocStatus,
  idRejectionText,
  faceRejectionText,
} from "@/src/features/kyc/utils/kycState";

import {
  Step2ScanId,
  Step3ScanSuccessful,
  ScannedData,
  Step4FaceIntro,
  Step5FaceLive,
  Step6FaceCompleted,
  Step7Congratulation,
} from "@/src/features/kyc/components/level2";

export default function KYCLevel1Screen() {
  const router = useRouter();
  const user = useSelector((state: RootState) => state.auth.user);

  const { data: userProfileResponse } = useGetMyProfileQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: kycDocsResponse } = useGetKycDocumentsQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: kycStatusResponse } = useGetKycStatusQuery(undefined, { refetchOnMountOrArgChange: true });
  const [scanId, { isLoading: isScanningId, error: scanIdError }] = useScanIdMutation();
  const [faceVerify, { isLoading: isVerifyingFace, error: faceVerifyError }] = useFaceVerifyMutation();
  const { uploadImage, isLoading: isUploadingImage } = useImageUpload();

  // Steps: 1 = Scan ID, 2 = Confirm ID, 3 = Face Intro, 4 = Live Face, 5 = Confirm Face, 6 = Done
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [capturedSelfie, setCapturedSelfie] = useState<string | undefined>(undefined);
  const [capturedSelfieBase64, setCapturedSelfieBase64] = useState<string | undefined>(undefined);
  const [capturedIdPhoto, setCapturedIdPhoto] = useState<string | undefined>(undefined);
  const [localError, setLocalError] = useState<string | null>(null);

  const kycPayload: any = kycDocsResponse?.data;
  const kycData = kycPayload?.data || kycPayload;
  const kycStatusData = kycStatusResponse?.data;

  const isIdRejected = idDocStatus(kycData) === "REJECTED";
  const isFaceRejected = faceDocStatus(kycData) === "REJECTED";
  const isTier1Rejected = getTier1Status(kycStatusData, kycData, user) === "REJECTED";

  const idReason = isIdRejected ? idRejectionText(kycData) : null;
  const faceReason = isFaceRejected ? faceRejectionText(kycData) : null;
  const specificRejectionReason =
    isIdRejected && isFaceRejected && idReason && faceReason && idReason !== faceReason
      ? `ID: ${idReason} | Face: ${faceReason}`
      : idReason ||
        faceReason ||
        kycData?.kycRejectionReason ||
        kycData?.rejectionReason ||
        kycStatusData?.kycRejectionReason ||
        user?.kycRejectionReason;

  const [scannedData, setScannedData] = useState<ScannedData>({
    firstName: `${user?.firstName || ""} ${user?.lastName || ""}`.trim(),
    dateOfBirth: "",
    idType: "",
    idNumber: "",
    expires: "",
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
      setScannedData((prev) => ({
        ...prev,
        firstName: `${profileUser?.firstName || user?.firstName || ""} ${profileUser?.lastName || user?.lastName || ""}`.trim() || prev.firstName,
        dateOfBirth: kycData?.dateOfBirth ? formatFromISO(kycData.dateOfBirth) : prev.dateOfBirth,
        idType: kycData?.idType || prev.idType || "",
        idNumber: kycData?.idNumber || prev.idNumber || "",
      }));
      if (kycData?.idImageUrl) {
        setCapturedIdPhoto((prev) => prev || kycData.idImageUrl);
      }
      if (kycData?.faceImageUrl) {
        setCapturedSelfie((prev) => prev || kycData.faceImageUrl);
      }
    }
  }, [user, userProfileResponse, kycDocsResponse]);

  const handleBack = () => {
    if (step > 1) {
      setStep((prev) => (prev - 1) as any);
    } else {
      router.back();
    }
  };

  // Step 2: Confirm Government ID -> POST /v1/kyc/level-1/scan-id
  const handleConfirmId = async (data: ScannedData) => {
    setLocalError(null);
    try {
      if (!capturedIdPhoto) {
        throw new Error("Please scan or take a photo of your ID before confirming.");
      }

      const imageUrl = await uploadImage(capturedIdPhoto, {
        name: "id_card.jpg",
        allowFallback: false,
      });

      if (!imageUrl || typeof imageUrl !== "string" || !imageUrl.startsWith("https://")) {
        throw new Error("Could not obtain a secure uploaded URL for your ID image. Please try again.");
      }

      await scanId({
        idType: data.idType,
        idNumber: data.idNumber,
        idImageUrl: imageUrl,
      }).unwrap();

      setScannedData(data);
      setStep(3);
    } catch (err: any) {
      setLocalError(err?.data?.message || err?.message || "Failed to upload ID image. Please try again.");
    }
  };

  // Step 4: Live Selfie captured
  const handleFaceScanComplete = (photoUri: string, base64: string) => {
    setCapturedSelfie(photoUri);
    setCapturedSelfieBase64(base64);
    setStep(5);
  };

  // Step 5: Submit Live Selfie -> POST /v1/kyc/level-1/face-verify
  const handleSubmitSelfie = async () => {
    setLocalError(null);
    try {
      let uploadedSelfieUrl: string | undefined;
      if (capturedSelfie) {
        try {
          let selfieUriToUpload = capturedSelfie;
          try {
            const optimizedSelfie = await manipulateAsync(
              capturedSelfie,
              [{ resize: { width: 480 } }],
              { compress: 0.4, format: SaveFormat.JPEG }
            );
            if (optimizedSelfie?.uri) {
              selfieUriToUpload = optimizedSelfie.uri;
            }
          } catch {
            // optimization fallback
          }

          uploadedSelfieUrl = await uploadImage(selfieUriToUpload, {
            name: "face_selfie.jpg",
            allowFallback: false,
          });
        } catch {
          console.warn("[KYC 1]: Cloud selfie upload warning (continuing with biometric verify)");
        }
      }

      let safeBase64 = capturedSelfieBase64 || "";
      if (safeBase64.includes(",")) {
        safeBase64 = safeBase64.split(",")[1];
      }

      if (capturedSelfie && (!safeBase64 || safeBase64.length > 60000)) {
        try {
          const recompressed = await manipulateAsync(
            capturedSelfie,
            [{ resize: { width: 280 } }],
            { compress: 0.2, format: SaveFormat.JPEG, base64: true }
          );
          if (recompressed?.base64) {
            safeBase64 = recompressed.base64;
          }
        } catch {
          // recompression fallback
        }
      }

      if (!capturedSelfie || !safeBase64 || safeBase64.trim().length === 0) {
        setLocalError("We couldn't capture your face. Please try again.");
        setStep(4);
        return;
      }

      const sessionId = `session_${Date.now()}`;
      await faceVerify({
        biometricSessionId: sessionId,
        imageBase64: safeBase64,
        ...(uploadedSelfieUrl ? { faceImageUrl: uploadedSelfieUrl, imageUrl: uploadedSelfieUrl } : {}),
      }).unwrap();

      setStep(6);
    } catch (err: any) {
      const errMessage =
        err?.data?.message ||
        err?.message ||
        (err?.status === 413
          ? "Photo file was too large. Please retake photo."
          : "Face verification failed. Please try again.");
      setLocalError(errMessage);
    }
  };

  const formatErrorMessage = (errorObj: any): string | undefined => {
    if (!errorObj) return undefined;
    if (typeof errorObj.data?.message === "string") return errorObj.data.message;
    if (typeof errorObj.message === "string") return errorObj.message;
    if (typeof errorObj.error === "string") return errorObj.error;
    return "An error occurred during verification. Please try again.";
  };

  const isDarkStep = step === 4 || step === 5;

  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: isDarkStep ? "#0F172A" : "white",
      }}
      edges={isDarkStep ? [] : ["top", "bottom"]}
    >
      <StatusBar style={isDarkStep ? "light" : "dark"} translucent={true} />

      {isTier1Rejected && specificRejectionReason && step !== 4 && (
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
              {specificRejectionReason}
            </Text>
          </View>
        </View>
      )}

      {step === 1 && (
        <Step2ScanId
          onStartScanning={(photoUri) => {
            if (photoUri) setCapturedIdPhoto(photoUri);
            setStep(2);
          }}
          onBack={handleBack}
        />
      )}

      {step === 2 && (
        <Step3ScanSuccessful
          initialData={scannedData}
          photoUri={capturedIdPhoto}
          onConfirm={handleConfirmId}
          onBack={handleBack}
          isLoading={isScanningId || isUploadingImage}
          error={
            localError ||
            formatErrorMessage(scanIdError) ||
            (isIdRejected && idReason ? `ID Issue: ${idReason}` : undefined)
          }
        />
      )}

      {step === 3 && (
        <Step4FaceIntro
          onStartScanning={() => setStep(4)}
          onBack={handleBack}
        />
      )}

      {step === 4 && (
        <Step5FaceLive
          onScanComplete={handleFaceScanComplete}
          onBack={handleBack}
        />
      )}

      {step === 5 && (
        <Step6FaceCompleted
          photoUri={capturedSelfie}
          onContinue={handleSubmitSelfie}
          onRetake={() => {
            setLocalError(null);
            setStep(4);
          }}
          isLoading={isVerifyingFace || isUploadingImage}
          error={
            localError ||
            formatErrorMessage(faceVerifyError) ||
            (isFaceRejected && faceReason ? `Face Issue: ${faceReason}` : undefined)
          }
        />
      )}

      {step === 6 && (
        <Step7Congratulation
          title="Deposits Unlocked!"
          subtitle="Your ID and selfie have been submitted for review. You can now deposit funds immediately while we verify your details."
          onFinish={() => router.replace("/wallet/deposit")}
        />
      )}
    </SafeAreaView>
  );
}
