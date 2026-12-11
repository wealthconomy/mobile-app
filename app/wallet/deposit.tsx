import Header from "@/src/components/common/Header";
import { ThemedButton } from "@/src/components/ThemedButton";
import { RootState } from "@/src/store";
import {
  useChargeMandateMutation,
  useCreateVirtualAccountMutation,
  useCreateWalletTopupIntentMutation,
  useLazyVerifyPaymentQuery,
  useListMyMandatesQuery,
} from "@/src/store/api/paymentApi";
import { useGetPortfolioConfigQuery } from "@/src/store/api/portfolioApi";
import { useGetPublicConfigQuery } from "@/src/store/api/configApi";
import { useGetWalletSummaryQuery, walletApi } from "@/src/store/api/walletApi";
import { useGetKycStatusQuery, useGetKycDocumentsQuery } from "@/src/store/api/kycApi";
import { updateKycLevel } from "@/src/store/slices/authSlice";
import { isLevel2Verified } from "@/src/features/kyc/utils/kycState";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { PAYMENT_RETURN_URL, PAYMENT_RETURN_SCHEME_URL } from "@/src/constants/payment";
import { suspendAppLock } from "@/src/store/slices/appStatusSlice";
import { KeyboardAwareScreen } from "@/src/components/common/KeyboardAwareScreen";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useDispatch, useSelector } from "react-redux";

type Step = "select-method" | "use-card" | "preview";

export default function DepositScreen() {
  const { plan } = useLocalSearchParams<{ plan: string }>();
  const [step, setStep] = useState<Step>("select-method");
  const [showSuccess, setShowSuccess] = useState(false);
  const [showBankModal, setShowBankModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState("");
  const [wealthPlan] = useState(plan || "WealthFlex");

  const [selectedMandateId, setSelectedMandateId] = useState<string | null>(
    null,
  );
  const [depositMethod, setDepositMethod] = useState<"card" | "bank_transfer">(
    "card",
  );
  const [vaLoading, setVaLoading] = useState(false);
  const [vaError, setVaError] = useState<string | null>(null);
  const timeoutRef = useRef<any>(null);
  const scrollRef = useRef<ScrollView>(null);

  const dispatch = useDispatch();
  const user = useSelector((state: RootState) => state.auth.user);
  const { data: kycData, isLoading: isLoadingKycStatus } = useGetKycStatusQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: kycDocsResponse, isLoading: isLoadingKycDocs } = useGetKycDocumentsQuery(undefined, { refetchOnMountOrArgChange: true });

  const kycDocsPayload: any = kycDocsResponse?.data;
  const kycDocs: any = kycDocsPayload?.data || kycDocsPayload;
  const currentKycLevel = kycData?.data?.currentLevel ?? user?.kycLevel ?? 1;
  const kycStatus = String(kycData?.data?.status || user?.kycStatus || "").toUpperCase();

  const isKycVerified =
    isLevel2Verified(kycDocs, user) ||
    (currentKycLevel >= 2 && (kycStatus === "VERIFIED" || kycStatus === "APPROVED"));

  useEffect(() => {
    if (isKycVerified && (user?.kycLevel || 1) < 2) {
      dispatch(updateKycLevel(2));
      AsyncStorage.setItem("@wealth_kyc_level_2_completed", "true").catch(() => {});
    }
  }, [isKycVerified, user?.kycLevel, dispatch]);

  const { data: wallet, refetch: refetchWallet } = useGetWalletSummaryQuery(
    undefined,
    {
      refetchOnMountOrArgChange: true,
    },
  );

  const { data: publicConfigRes, isLoading: isLoadingPublicConfig } =
    useGetPublicConfigQuery(undefined, {
      refetchOnMountOrArgChange: true,
    });
  const publicConfig = publicConfigRes?.data;
  const manualDepositAccount = publicConfig?.manualDepositAccount || null;
  const isManualPaymentMode =
    String(publicConfig?.activePaymentProvider || "").toUpperCase() === "MANUAL" &&
    Boolean(manualDepositAccount);

  // Queries & Mutations
  const { data: mandatesResponse, isLoading: loadingMandates } =
    useListMyMandatesQuery();
  const savedCards = mandatesResponse?.data?.items || [];

  const [createTopupIntent] = useCreateWalletTopupIntentMutation();
  const [chargeMandate] = useChargeMandateMutation();
  const [createVirtualAccount] = useCreateVirtualAccountMutation();
  const [verifyPayment] = useLazyVerifyPaymentQuery();
  const [verifying, setVerifying] = useState(false);

  // Auto-generate virtual account if modal is opened and accountNumber is missing
  const generateVirtualAccount = useCallback(async () => {
    if (!user || wallet?.accountNumber || !isKycVerified) return;

    setVaLoading(true);
    setVaError(null);

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // 15-second timeout
    timeoutRef.current = setTimeout(() => {
      if (!wallet?.accountNumber) {
        setVaLoading(false);
        setVaError("Unable to generate account details. Please try again.");
      }
    }, 15000);

    try {
      await createVirtualAccount({
        userId: user.id,
        email: user.email || "",
        name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || "User",
      }).unwrap();

      const updated = await refetchWallet();
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setVaLoading(false);

      if (!updated.data?.accountNumber && !wallet?.accountNumber) {
        setVaError("Unable to generate account details. Please try again.");
      } else {
        setVaError(null);
      }
    } catch (error: any) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setVaLoading(false);
      const errMsg =
        error?.data?.message ||
        error?.message ||
        "Unable to generate account details. Please try again.";
      setVaError(errMsg);
      console.error("Failed to generate virtual account");
      Alert.alert("Account Generation Failed", errMsg);
    }
  }, [user, wallet?.accountNumber, isKycVerified, createVirtualAccount, refetchWallet]);

  useEffect(() => {
    if (showBankModal && !wallet?.accountNumber && !vaError && !vaLoading) {
      generateVirtualAccount();
    }
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [
    showBankModal,
    wallet?.accountNumber,
    vaError,
    vaLoading,
    generateVirtualAccount,
  ]);

  const formatAmount = (val: string) => {
    if (!val) return "0.00";
    const cleaned = val.replace(/[^\d.]/g, "");
    const amountNum = parseFloat(cleaned) || 0;
    return amountNum.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");
  };

  const getTitle = () => {
    if (isManualPaymentMode) return "Manual Bank Deposit";
    if (step === "select-method") return "Wealth Deposit";
    if (step === "use-card") return "Use Card";
    if (step === "preview") return `${wealthPlan} Preview`;
    return "";
  };

  const handleBack = () => {
    if (isManualPaymentMode) {
      router.back();
      return;
    }
    if (step === "preview") setStep("use-card");
    else if (step === "use-card") setStep("select-method");
    else router.back();
  };

  const handleCardSelect = (card: any) => {
    setDepositMethod("card");
    setSelectedMandateId(card.id);
    setStep("use-card");
  };

  const handleConfirmDeposit = async () => {
    const numAmount = parseFloat(amount.replace(/,/g, "")) || 0;
    if (!numAmount || numAmount <= 0) {
      Alert.alert("Error", "Please enter a valid amount.");
      return;
    }

    setLoading(true);
    const amountKobo = String(Math.round(numAmount * 100));
    const idempotencyKey = `dep_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;

    try {
      if (selectedMandateId) {
        // Direct charge using saved mandate token
        await chargeMandate({
          userId: user?.id || "",
          paymentMethodId: selectedMandateId,
          amountKobo,
          channel: "WEB",
          walletId: wallet?.id,
          idempotencyKey,
        }).unwrap();

        dispatch(walletApi.util.invalidateTags(["Wallet"]));
        await refetchWallet();
        setShowSuccess(true);
      } else {
        // Create dynamic web top-up checkout
        const response = await createTopupIntent({
          userId: user?.id || "",
          amountKobo,
          provider: "PAYSTACK",
          channel: "WEB",
          redirectUrl: PAYMENT_RETURN_URL,
          email: user?.email || "",
          idempotencyKey,
        }).unwrap();

        const checkoutUrl = response?.data?.checkoutUrl;
        const paymentRef = response?.data?.providerRef || response?.data?.id;
        if (checkoutUrl) {
          suspendAppLock(true);
          try {
            await WebBrowser.openAuthSessionAsync(
              checkoutUrl,
              PAYMENT_RETURN_SCHEME_URL,
              { preferEphemeralSession: true },
            );
          } finally {
            suspendAppLock(false);
          }

          // Verify payment status after returning from browser
          if (paymentRef) {
            setVerifying(true);
            let verified = false;
            for (let i = 0; i < 5; i++) {
              try {
                const verifyRes = await verifyPayment(paymentRef).unwrap();
                const status = verifyRes?.data?.status;
                if (status === "SUCCESSFUL" || status === "SUCCEEDED") {
                  verified = true;
                  break;
                }
                if (i >= 1 && status === "FAILED") {
                  break;
                }
              } catch {
                console.warn(`Verify attempt ${i + 1} failed`);
              }
              // Wait 3 seconds before retrying
              await new Promise((resolve) => setTimeout(resolve, 3000));
            }
            setVerifying(false);

            const safeRefetch = () => {
              try {
                dispatch(walletApi.util.invalidateTags(["Wallet"]));
                refetchWallet();
              } catch {
                console.warn("Refetch wallet query ignored");
              }
            };

            if (verified) {
              dispatch(walletApi.util.invalidateTags(["Wallet"]));
              safeRefetch();
              setShowSuccess(true);
            } else {
              dispatch(walletApi.util.invalidateTags(["Wallet"]));
              safeRefetch();
              Alert.alert(
                "Payment Processing",
                "We haven't received your payment yet. If you were charged, your balance will update shortly.",
              );
            }
          } else {
            // Fallback if no paymentRef returned
            dispatch(walletApi.util.invalidateTags(["Wallet"]));
            try {
              refetchWallet();
            } catch {}
            setShowSuccess(true);
          }
        } else {
          throw new Error("Checkout URL not found in API response.");
        }
      }
    } catch (err: any) {
      console.error("Deposit error");
      Alert.alert(
        "Error",
        err?.data?.message || err?.message || "Deposit transaction failed.",
      );
    } finally {
      setLoading(false);
    }
  };

  const InfoRow = ({
    label,
    value,
    icon,
    showCopy,
  }: {
    label: string;
    value: string;
    icon: React.ReactNode;
    showCopy?: boolean;
  }) => (
    <View className="flex-row justify-between items-center py-4 border-b border-gray-100">
      <View className="flex-row items-center flex-1">
        <View className="mr-3">{icon}</View>
        <View className="flex-1">
          <Text className="text-[#9CA3AF] text-[12px] font-semibold mb-1">
            {label}
          </Text>
          <Text className="text-[#1A1A1A] text-[14px] font-bold">{value}</Text>
        </View>
      </View>
      {showCopy && (
        <TouchableOpacity
          onPress={async () => {
            await Clipboard.setStringAsync(value);
            Alert.alert("Copied", `${value} copied to clipboard!`);
          }}
          className="bg-[#EFF7F8] px-3 py-1.5 rounded-lg"
        >
          <Text className="text-[#155D5F] text-[11px] font-bold">Copy</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const renderSelectMethod = () => (
    <View className="px-5">
      <Text className="text-[#4B5563] text-[14px] font-extrabold mb-1 mt-4">
        Select your digital payment method
      </Text>

      <View className="mt-8 border-t border-b border-gray-100">
        <TouchableOpacity
          onPress={() => {
            setDepositMethod("card");
            setSelectedMandateId(null);
            setStep("use-card");
          }}
          className="flex-row items-center py-6 px-1 border-b border-gray-50"
          activeOpacity={0.7}
        >
          <View className="w-12 h-12 bg-[#E6F4F4] rounded-full items-center justify-center mr-4">
            <Ionicons name="card-outline" size={24} color="#155D5F" />
          </View>
          <View className="flex-1">
            <Text className="text-[#1A1A1A] font-bold text-[15px]">
              Top-up with Card
            </Text>
            <Text className="text-[#4B5563] text-[13px] font-bold mt-1">
              Add funds directly from your ATM card
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#6B7280" />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            setDepositMethod("bank_transfer");
            setVaError(null);
            setShowBankModal(true);
          }}
          className="flex-row items-center py-6 px-1"
          activeOpacity={0.7}
        >
          <View className="w-12 h-12 bg-[#E6F4F4] rounded-full items-center justify-center mr-4">
            <MaterialCommunityIcons
              name="bank-outline"
              size={24}
              color="#155D5F"
            />
          </View>
          <View className="flex-1">
            <Text className="text-[#1A1A1A] font-bold text-[15px]">
              Add via bank transfer
            </Text>
            <Text className="text-[#4B5563] text-[13px] font-bold mt-1">
              Fund your wallet by sending money from your NG bank account
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#6B7280" />
        </TouchableOpacity>
      </View>

      {loadingMandates ? (
        <ActivityIndicator size="small" color="#155D5F" className="mt-8" />
      ) : savedCards.length > 0 ? (
        <View className="px-1 mt-8">
          <Text className="text-[#374151] text-[15px] font-extrabold mb-6">
            Saved cards / Linked banks
          </Text>

          {savedCards.map((card: any) => (
            <TouchableOpacity
              key={card.id}
              onPress={() => handleCardSelect(card)}
              className="flex-row items-center mb-6"
            >
              {card.brand?.toLowerCase() === "mastercard" ? (
                <Image
                  source={{
                    uri: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Mastercard-logo.svg/1280px-Mastercard-logo.svg.png",
                  }}
                  style={{ width: 32, height: 20, resizeMode: "contain" }}
                  className="mr-4"
                />
              ) : (
                <Svg
                  width={32}
                  height={20}
                  viewBox="0 0 20 16"
                  fill="none"
                  className="mr-4"
                >
                  <Path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M0 2C0 0.9 0.9 0 2 0H18C18.5304 0 19.0391 0.210714 19.4142 0.585786C19.7893 0.960859 20 1.46957 20 2V14C20 14.5304 19.7893 15.0391 19.4142 15.4142C19.0391 15.7893 18.5304 16 18 16H2C1.46957 16 0.960859 15.7893 0.585786 15.4142C0.210714 15.0391 0 14.5304 0 14V2ZM12.5 5.2C12.9 5.2 13.3 5.2 13.6 5.4L13.5 6.4H13.4C13.0991 6.21323 12.754 6.1097 12.4 6.1C11.9 6.1 11.7 6.4 11.7 6.6C11.7 6.8 11.9 6.9 12.4 7.1C13.1 7.5 13.4 7.9 13.4 8.4C13.4 9.4 12.6 10.1 11.2 10.1C10.6 10.1 10.1 9.9 9.8 9.8L10 8.8H10.1C10.5 9 10.8 9.1 11.3 9.1C11.7 9.1 12.1 8.9 12.1 8.6C12.1 8.4 11.9 8.3 11.4 8C10.9 7.8 10.3 7.4 10.3 6.7C10.3 5.8 11.3 5.2 12.5 5.2ZM16 5.2H17L18 10H16.8L16.6 9.3H15L14.7 10H13.4L15.3 5.6C15.4 5.3 15.6 5.3 16 5.3V5.2ZM9.8 5.2H8.5L7.7 10H9L9.8 5.2ZM5.3 8.5L5.2 7.8L4.7 5.6C4.7 5.3 4.4 5.3 4.1 5.2H2.1V5.3L3.3 5.8L3.4 6L4.5 10H6L8 5.3H6.7L5.4 8.5H5.3Z"
                    fill="#1A1A1A"
                  />
                </Svg>
              )}
              <View>
                <Text className="text-[#1A1A1A] font-bold text-sm">
                  **** {card.lastFour || "xxxx"}
                </Text>
                <Text className="text-[#4B5563] text-[13px] font-bold">
                  {card.isDefault ? "Default mandate" : "Saved mandate"}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <TouchableOpacity
        onPress={() => {
          setDepositMethod("card");
          setSelectedMandateId(null);
          setStep("use-card");
        }}
        className="bg-[#155D5F] rounded-2xl p-4 flex-row items-center justify-center mt-10"
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={20} color="white" className="mr-2" />
        <Text className="text-white font-bold ml-2">Add card / Link bank</Text>
      </TouchableOpacity>

      <Modal
        visible={showBankModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowBankModal(false)}
      >
        <View className="flex-1 justify-end">
          <BlurView
            experimentalBlurMethod="dimezisBlurView"
            intensity={40}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowBankModal(false)}
          />
          <View className="bg-white rounded-t-[40px] px-8 py-10 pb-12 w-full">
            <View className="w-12 h-1.5 bg-[#E5E7EB] rounded-full self-center mb-8" />
            <Text className="text-[#1A1A1A] font-extrabold text-[24px] mb-2 leading-tight">
              Bank Transfer
            </Text>
            <Text className="text-[#4B5563] text-[14px] font-bold mb-8">
              Here is the bank details for the transfer
            </Text>

            <View className="h-[1px] bg-gray-100 mb-8" />

            {vaError ? (
              <View className="py-6 px-4 bg-red-50 rounded-2xl border border-red-200 items-center mb-6">
                <Ionicons name="alert-circle" size={36} color="#DC2626" />
                <Text className="text-[#1A1A1A] font-bold text-[15px] mt-2 text-center">
                  Unable to Generate Account
                </Text>
                <Text className="text-[#6B7280] text-[12px] text-center mt-1 leading-5">
                  {vaError}
                </Text>
                <TouchableOpacity
                  onPress={generateVirtualAccount}
                  className="mt-4 bg-[#155D5F] px-6 py-2.5 rounded-xl flex-row items-center"
                  activeOpacity={0.8}
                >
                  <Ionicons name="refresh" size={16} color="white" />
                  <Text className="text-white font-bold text-xs ml-1.5">
                    Retry
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <InfoRow
                  label="Bank Acct Number"
                  value={
                    wallet?.accountNumber ||
                    (vaLoading ? "Generating..." : "Not Available")
                  }
                  icon={
                    <MaterialCommunityIcons
                      name="pound"
                      size={20}
                      color="#155D5F"
                    />
                  }
                  showCopy={!!wallet?.accountNumber}
                />
                <InfoRow
                  label="Bank"
                  value={
                    wallet?.bankName ||
                    (vaLoading ? "Generating..." : "Not Available")
                  }
                  icon={
                    <MaterialCommunityIcons
                      name="bank"
                      size={20}
                      color="#155D5F"
                    />
                  }
                />
                <InfoRow
                  label="Account Name"
                  value={
                    wallet?.accountName ||
                    (vaLoading ? "Generating..." : "Not Available")
                  }
                  icon={<Ionicons name="person" size={20} color="#155D5F" />}
                  showCopy={!!wallet?.accountName}
                />
              </>
            )}

            <ThemedButton
              title="Confirm"
              onPress={() => setShowBankModal(false)}
              className="mt-6"
            />
          </View>
        </View>
      </Modal>
    </View>
  );

  const { data: configData } = useGetPortfolioConfigQuery();
  const rates = configData?.rates || (configData as any)?.data?.rates;
  const flexConfig = rates?.wealthflex || rates?.flex;
  const minDepositKobo = flexConfig?.minDeposit ?? flexConfig?.minimumAmount ?? 10000;
  const minDepositNaira = minDepositKobo / 100;
  const minDepositNairaFormatted = minDepositNaira.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const numAmount = parseFloat(amount.replace(/,/g, "")) || 0;
  const isBelowMinDeposit = numAmount > 0 && numAmount < minDepositNaira;
  const isDepositValid = numAmount >= minDepositNaira;

  const renderUseCard = () => (
    <View className="px-5">
      <Text className="text-[#6B7280] text-[13px] mb-8 mt-4">
        {selectedMandateId
          ? "Confirm deposit amount from your saved card"
          : "Input the amount you wish to deposit"}
      </Text>

      <View className="space-y-6 gap-5">
        <View>
          <Text className="text-[#1A1A1A] font-bold text-xs mb-2">
            Amount(₦)
          </Text>
          <View style={{ position: "relative", justifyContent: "center" }}>
            <TextInput
              placeholder="₦0.00"
              placeholderTextColor="#9CA3AF"
              className="bg-[#F8F8F8] p-4 rounded-xl text-[#1A1A1A] text-xl font-bold pr-12"
              keyboardType="numeric"
              value={amount ? `₦${amount}` : ""}
              onChangeText={(text) => {
                const cleaned = text.replace(/\D/g, "");
                if (!cleaned) {
                  setAmount("");
                  return;
                }
                setAmount(cleaned.replace(/\B(?=(\d{3})+(?!\d))/g, ","));
              }}
              style={{
                borderWidth: isBelowMinDeposit ? 1 : 0,
                borderColor: isBelowMinDeposit ? "#EF4444" : "transparent",
              }}
            />
            {amount ? (
              <TouchableOpacity
                onPress={() => setAmount("")}
                style={{ position: "absolute", right: 14, padding: 4 }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close-circle" size={20} color="#9CA3AF" />
              </TouchableOpacity>
            ) : null}
          </View>
          {isBelowMinDeposit && (
            <Text style={{ color: "#EF4444", fontSize: 11, marginTop: 4, fontWeight: "500" }}>
              Minimum deposit amount is ₦{minDepositNairaFormatted}
            </Text>
          )}
        </View>
      </View>

      <ThemedButton
        title="Continue"
        onPress={() => {
          if (!isDepositValid) return;
          setStep("preview");
        }}
        disabled={!isDepositValid}
        style={{ opacity: !isDepositValid ? 0.5 : 1 }}
        className="mt-10"
      />
    </View>
  );

  const renderPreview = () => {
    const isCardFlow = depositMethod === "card" || !!selectedMandateId;
    const selectedCard = savedCards.find(
      (c: any) => c.id === selectedMandateId,
    );

    return (
      <View className="px-5">
        <Text className="text-[#374151] text-[14px] font-extrabold mb-8 mt-4">
          Please, recheck and confirm before making the transaction.
        </Text>

        <View
          className="bg-[#F6F6F6] p-6 rounded-t-[24px] relative self-center"
          style={{
            width: 365,
            minHeight: isCardFlow
              ? selectedMandateId && selectedCard
                ? 180
                : 150
              : 250,
            borderWidth: 0.8,
            borderColor: "#00000040",
            borderBottomWidth: 0,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.05,
            shadowRadius: 10,
            elevation: 2,
          }}
        >
          <View className="flex-row justify-between mb-8 mt-2 items-start">
            <View>
              <Text className="text-[#4B5563] text-[13px] mb-1.5 font-extrabold">
                Amount To Deposit
              </Text>
              <Text className="text-[#1A1A1A] font-bold text-[16px]">
                ₦{formatAmount(amount)}
              </Text>
            </View>
            <View className="items-end">
              <Text className="text-[#4B5563] text-[13px] mb-1.5 font-extrabold">
                Transfer Method
              </Text>
              <Text className="text-[#1A1A1A] font-bold text-[16px]">
                {selectedMandateId
                  ? "Saved Card"
                  : isCardFlow
                    ? "Card Checkout"
                    : "Bank Transfer"}
              </Text>
            </View>
          </View>

          {selectedMandateId && selectedCard && (
            <View className="flex-row justify-between items-center mb-6">
              <View>
                <Text className="text-[#4B5563] text-[12px] font-semibold">
                  Card Details
                </Text>
                <Text className="text-[#1A1A1A] font-bold text-[14px]">
                  {selectedCard.brand ? `${selectedCard.brand} ` : ""}••••{" "}
                  {selectedCard.lastFour || "xxxx"}
                </Text>
              </View>
            </View>
          )}

          {!isCardFlow && (
            <>
              <View className="flex-row justify-between mb-8">
                <View>
                  <Text className="text-[#4B5563] text-[13px] mb-1.5 font-extrabold">
                    Account Name
                  </Text>
                  <Text className="text-[#1A1A1A] font-bold text-[16px]">
                    {wallet?.accountName || "N/A"}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="text-[#4B5563] text-[13px] mb-1.5 font-extrabold">
                    Bank Name
                  </Text>
                  <Text className="text-[#1A1A1A] font-bold text-[16px]">
                    {wallet?.bankName || "N/A"}
                  </Text>
                </View>
              </View>

              <View className="flex-row justify-between mb-6">
                <View>
                  <Text className="text-[#4B5563] text-[13px] mb-1.5 font-extrabold">
                    Account No.
                  </Text>
                  <Text className="text-[#1A1A1A] font-bold text-[16px]">
                    {wallet?.accountNumber || "N/A"}
                  </Text>
                </View>
              </View>
            </>
          )}

          {/* Jagged Edge Components */}
          <View
            className="flex-row absolute -bottom-[10px] left-0 right-0 overflow-hidden"
            style={{ width: 365.1 }}
          >
            {Array.from({ length: 40 }).map((_, i) => (
              <View
                key={i}
                style={{
                  width: 14,
                  height: 14,
                  backgroundColor: "white",
                  transform: [{ rotate: "45deg" }],
                  marginTop: 4,
                }}
              />
            ))}
          </View>
        </View>

        <ThemedButton
          title={verifying ? "Verifying payment..." : "Confirm"}
          onPress={handleConfirmDeposit}
          loading={loading || verifying}
          disabled={loading || verifying}
          className="mt-14"
        />
      </View>
    );
  };

  const renderManualDeposit = () => {
    if (!manualDepositAccount) return null;

    return (
      <View className="px-5 pt-4">
        <View className="bg-[#EEF7F8] border border-[#CDE6E7] rounded-2xl p-4 mb-6 flex-row items-start">
          <View className="w-9 h-9 rounded-full bg-[#155D5F]/15 items-center justify-center mr-3 mt-0.5">
            <MaterialCommunityIcons name="bank-transfer" size={20} color="#155D5F" />
          </View>
          <View className="flex-1">
            <Text className="text-[#155D5F] font-extrabold text-[14px] mb-1">
              Bank Transfer Deposit
            </Text>
            <Text className="text-[#374151] text-[12.5px] leading-[18px]">
              Transfer your deposit to the official Wealthconomy account below, then share your payment receipt in Support Chat so our team can verify and credit your wallet.
            </Text>
          </View>
        </View>

        <View className="bg-white rounded-2xl border border-gray-100 px-4 py-1 shadow-sm mb-6">
          <InfoRow
            label="Bank Name"
            value={manualDepositAccount.bankName}
            icon={
              <MaterialCommunityIcons
                name="bank"
                size={20}
                color="#155D5F"
              />
            }
          />
          <InfoRow
            label="Account Number"
            value={manualDepositAccount.accountNumber}
            icon={
              <MaterialCommunityIcons
                name="pound"
                size={20}
                color="#155D5F"
              />
            }
            showCopy={true}
          />
          <InfoRow
            label="Account Name"
            value={manualDepositAccount.accountName}
            icon={<Ionicons name="person" size={20} color="#155D5F" />}
            showCopy={true}
          />
        </View>

        <View className="bg-[#F9FAFB] rounded-2xl border border-gray-100 p-4 mb-7">
          <Text className="text-[#1A1A1A] font-extrabold text-[13.5px] mb-3">
            How to complete your deposit
          </Text>
          <View className="gap-y-2.5">
            <View className="flex-row items-start">
              <View className="w-5 h-5 rounded-full bg-[#155D5F] items-center justify-center mr-2.5 mt-0.5">
                <Text className="text-white text-[11px] font-bold">1</Text>
              </View>
              <Text className="text-[#4B5563] text-[12.5px] leading-[18px] flex-1">
                Copy the account number above and transfer your desired amount from your bank app.
              </Text>
            </View>
            <View className="flex-row items-start">
              <View className="w-5 h-5 rounded-full bg-[#155D5F] items-center justify-center mr-2.5 mt-0.5">
                <Text className="text-white text-[11px] font-bold">2</Text>
              </View>
              <Text className="text-[#4B5563] text-[12.5px] leading-[18px] flex-1">
                Save or screenshot your bank transfer receipt.
              </Text>
            </View>
            <View className="flex-row items-start">
              <View className="w-5 h-5 rounded-full bg-[#155D5F] items-center justify-center mr-2.5 mt-0.5">
                <Text className="text-white text-[11px] font-bold">3</Text>
              </View>
              <Text className="text-[#4B5563] text-[12.5px] leading-[18px] flex-1">
                Tap the button below to send your receipt via Support Chat. An admin will verify and credit your wallet promptly.
              </Text>
            </View>
          </View>
        </View>

        <ThemedButton
          title="Send Receipt via Support Chat"
          onPress={() => router.push("/support/chat" as any)}
          className="mb-3"
        />

        <TouchableOpacity
          onPress={async () => {
            await Clipboard.setStringAsync(manualDepositAccount.accountNumber);
            Alert.alert(
              "Account Number Copied",
              `${manualDepositAccount.accountNumber} (${manualDepositAccount.bankName}) copied to clipboard.`,
            );
          }}
          activeOpacity={0.8}
          className="bg-[#EEF7F8] rounded-2xl py-4 flex-row items-center justify-center"
        >
          <Ionicons name="copy-outline" size={18} color="#155D5F" />
          <Text className="text-[#155D5F] font-bold text-[14px] ml-2">
            Copy Account Number
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-white">
      <StatusBar style="dark" />
      <Header title={getTitle()} onBack={handleBack} />

      <KeyboardAwareScreen style={{ flex: 1 }} scrollRef={scrollRef}>
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {isLoadingPublicConfig && !publicConfig ? (
            <View className="py-20 items-center justify-center">
              <ActivityIndicator size="large" color="#155D5F" />
            </View>
          ) : isManualPaymentMode ? (
            renderManualDeposit()
          ) : (
            <>
              {step === "select-method" && renderSelectMethod()}
              {step === "use-card" && renderUseCard()}
              {step === "preview" && renderPreview()}
            </>
          )}
        </ScrollView>
      </KeyboardAwareScreen>

      {/* KYC Level 2 Verification Gate Modal */}
      <Modal visible={!isKycVerified && !isLoadingKycStatus && !isLoadingKycDocs} transparent animationType="fade">
        <View className="flex-1 bg-black/60 justify-center items-center px-6">
          <View className="bg-white rounded-[28px] p-7 items-center w-full max-w-[340px]">
            <View className="w-16 h-16 rounded-full bg-[#155D5F]/10 items-center justify-center mb-4">
              <Ionicons name="shield-outline" size={34} color="#155D5F" />
            </View>
            <Text className="text-[#1A1A1A] font-extrabold text-[20px] text-center mb-2">
              Identity Verification Required
            </Text>
            <Text className="text-[#64748B] text-[13.5px] text-center mb-6 leading-[20px]">
              To make deposits and prevent unauthorized financial transactions, Central Bank & Anti-Money Laundering (AML) regulations require you to complete KYC Level 2 identity verification.
            </Text>
            <ThemedButton
              title="Verify Identity Now"
              onPress={() => {
                router.replace("/kyc/level2-intro");
              }}
              style={{ width: "100%", backgroundColor: "#155D5F", height: 50, borderRadius: 14 }}
            />
            <TouchableOpacity
              onPress={() => router.back()}
              className="mt-3.5 py-2"
            >
              <Text className="text-[#64748B] font-semibold text-[14px]">
                Go Back
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showSuccess} transparent animationType="fade">
        <View className="flex-1 justify-center items-center px-10">
          <BlurView
            experimentalBlurMethod="dimezisBlurView"
            intensity={40}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
          <View className="bg-white rounded-[32px] p-8 items-center w-full">
            <Image
              source={require("@/assets/images/funds.png")}
              style={{ width: 120, height: 120, marginBottom: 20 }}
              resizeMode="contain"
            />
            <Text className="text-[#1A1A1A] font-bold text-[20px] text-center mb-2">
              Wealth Deposited Successfully ✅
            </Text>
            <Text className="text-[#4B5563] text-[14px] font-semibold text-center mb-8 px-4 leading-[20px]">
              Congratulations, WealthBuilder! You have successfully deposited ₦
              {formatAmount(amount)} into your WinUp account.
            </Text>
            <ThemedButton
              title="Done"
              onPress={() => {
                dispatch(walletApi.util.invalidateTags(["Wallet"]));
                setShowSuccess(false);
                router.replace("/education/win-up");
              }}
              className="w-full"
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
