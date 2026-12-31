/**
 * PortfolioPreferenceMenu
 * Reusable ⋮ ellipsis menu on portfolio overview screens.
 *
 * Strictly enforces the backend's wealthPreference rules:
 * - WealthFlex: switching calls PATCH /v1/portfolios/:id/wealth-preference
 *   and is only allowed after 90 days from wealthPreferenceChangedAt (or createdAt).
 * - All other portfolios (Goal, Fix, Fam, Flow, Group): wealth type is READ-ONLY
 *   in this menu because it can only be chosen when creating a new plan or at maturity.
 */
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/src/store";
import {
  PortfolioType,
  WealthPreference,
  setPortfolioPreference,
} from "@/src/store/slices/portfolioPreferenceSlice";
import { useUpdatePortfolioWealthPreferenceMutation } from "@/src/store/api/portfolioApi";
import {
  getWealthFlexSwitchStatus,
  normalizeWealthPreference,
} from "@/src/utils/wealthPreference";
import { PortfolioType as ApiPortfolioType } from "@/src/types/portfolio";

interface PortfolioPreferenceMenuProps {
  portfolioType: PortfolioType;
  iconColor?: string;
  portfolio?: {
    id: string;
    wealthPreference?: string | null;
    wealthPreferenceChangedAt?: string | null;
    createdAt?: string | null;
  } | null;
}

const OPTIONS: WealthPreference[] = ["Interest Based", "Impact Wealth"];

export const PortfolioPreferenceMenu = ({
  portfolioType,
  iconColor = "#323232",
  portfolio,
}: PortfolioPreferenceMenuProps) => {
  const dispatch = useDispatch();
  const user = useSelector((state: RootState) => state.auth.user);
  const reduxCurrent = useSelector(
    (state: RootState) => state.portfolioPreference[portfolioType]
  );
  const [updateWealthPreference, { isLoading: isUpdating }] =
    useUpdatePortfolioWealthPreferenceMutation();

  const resolvedBackendPref =
    portfolio?.wealthPreference || user?.wealthPreference || null;

  const current: WealthPreference = resolvedBackendPref
    ? normalizeWealthPreference(resolvedBackendPref) === "IMPACT_WEALTH"
      ? "Impact Wealth"
      : "Interest Based"
    : reduxCurrent;

  const isFlex = portfolioType === "flex";
  const flexSwitchStatus =
    isFlex && portfolio ? getWealthFlexSwitchStatus(portfolio) : null;
  const isFlexLocked = Boolean(flexSwitchStatus && !flexSwitchStatus.canSwitch);
  const isLocked = !isFlex || !portfolio?.id || isFlexLocked;

  const [visible, setVisible] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const buttonRef = useRef<View>(null);
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  const openMenu = () => {
    buttonRef.current?.measureInWindow((x, y, width, height) => {
      setMenuPos({ top: y + height + 4, right: 12 });
      setVisible(true);
    });
  };

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          speed: 20,
          bounciness: 4,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0.85);
      opacityAnim.setValue(0);
    }
  }, [visible]);

  const handleSelect = async (value: WealthPreference) => {
    if (value === current) {
      setVisible(false);
      return;
    }

    // Non-WealthFlex portfolios: strictly locked (choose at plan creation or maturity)
    if (!isFlex) {
      setVisible(false);
      Alert.alert(
        "Wealth Type Locked",
        "Wealth type for this portfolio can only be selected when creating a new plan or changed at maturity."
      );
      return;
    }

    // WealthFlex requires a live WEALTH_FLEX portfolio record from the backend
    if (!portfolio?.id) {
      setVisible(false);
      Alert.alert(
        "WealthFlex Switch Unavailable",
        "Your backend did not return a WealthFlex portfolio record yet. Please ask the backend team to enable WealthFlex portfolio lookup for switching."
      );
      return;
    }

    // WealthFlex 90-day cooldown rule
    if (isFlexLocked && flexSwitchStatus) {
      setVisible(false);
      Alert.alert(
        "Switch Locked (90-Day Rule)",
        `WealthFlex wealth type can only be changed after 90 days. Please try again in ${flexSwitchStatus.daysRemaining} day(s).`
      );
      return;
    }

    const backendPref =
      value === "Impact Wealth" ? "IMPACT_WEALTH" : "INTEREST_WEALTH";
    try {
      await updateWealthPreference({
        id: portfolio.id,
        type: "wealthflex" as ApiPortfolioType,
        body: { wealthPreference: backendPref },
      }).unwrap();
      dispatch(setPortfolioPreference({ type: portfolioType, value }));
      setVisible(false);
      Alert.alert(
        "Wealth Type Updated",
        `Your WealthFlex plan is now set to ${value}. You can change it again after 90 days.`
      );
    } catch (err: any) {
      setVisible(false);
      Alert.alert(
        "Unable to Change Wealth Type",
        err?.data?.message ||
          err?.message ||
          "Could not update your wealth type right now. Please try again."
      );
    }
  };

  return (
    <>
      <TouchableOpacity
        ref={buttonRef as any}
        onPress={openMenu}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={{
          width: 36,
          height: 36,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name="ellipsis-vertical" size={20} color={iconColor} />
      </TouchableOpacity>

      <Modal
        transparent
        visible={visible}
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => setVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setVisible(false)}>
          <View style={{ flex: 1 }} />
        </TouchableWithoutFeedback>

        <Animated.View
          style={{
            position: "absolute",
            top: menuPos.top,
            right: menuPos.right,
            backgroundColor: "white",
            borderRadius: 14,
            paddingVertical: 6,
            width: 235,
            maxWidth: 235,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.15,
            shadowRadius: 12,
            elevation: 12,
            transform: [{ scale: scaleAnim }],
            opacity: opacityAnim,
            transformOrigin: "top right",
          }}
        >
          <Text
            maxFontSizeMultiplier={1.35}
            style={{
              fontSize: 12,
              fontWeight: "600",
              fontFamily: "KumbhSans_600SemiBold",
              color: "#4B5563",
              paddingHorizontal: 16,
              paddingTop: 8,
              paddingBottom: 4,
              textTransform: "uppercase",
              letterSpacing: 0.5,
            }}
          >
            Wealth Preference
          </Text>

          {OPTIONS.map((option, i) => {
            const isActive = current === option;
            return (
              <TouchableOpacity
                key={option}
                disabled={isUpdating}
                onPress={() => handleSelect(option)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 16,
                  paddingVertical: 13,
                  borderTopWidth: i === 0 ? 0.5 : 0,
                  borderTopColor: "#F3F4F6",
                  backgroundColor: isActive ? "#F0FFF4" : "transparent",
                  opacity: isLocked && !isActive ? 0.5 : 1,
                }}
                activeOpacity={0.7}
              >
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text style={{ fontSize: 16, marginRight: 10 }}>
                    {option === "Interest Based" ? "📈" : "🌱"}
                  </Text>
                  <Text
                    maxFontSizeMultiplier={1.35}
                    style={{
                      fontSize: 14,
                      fontWeight: isActive ? "700" : "500",
                      color: isActive ? "#155D5F" : "#1A1A1A",
                    }}
                  >
                    {option}
                  </Text>
                </View>
                {isUpdating && !isActive ? (
                  <ActivityIndicator size="small" color="#155D5F" />
                ) : isActive ? (
                  <Ionicons name="checkmark-circle" size={18} color="#155D5F" />
                ) : isLocked ? (
                  <Ionicons name="lock-closed" size={15} color="#9CA3AF" />
                ) : null}
              </TouchableOpacity>
            );
          })}

          <View
            style={{
              marginHorizontal: 14,
              marginTop: 6,
              marginBottom: 10,
              backgroundColor: isLocked ? "#FEF3C7" : "#F3F4F6",
              borderRadius: 8,
              padding: 8,
            }}
          >
            <Text
              maxFontSizeMultiplier={1.35}
              style={{
                fontSize: 11,
                color: isLocked ? "#92400E" : "#4B5563",
                fontFamily: "KumbhSans_600SemiBold",
                fontWeight: "600",
                textAlign: "center",
                lineHeight: 15,
              }}
            >
              {!isFlex
                ? "Locked until maturity. Choose wealth type when creating a new plan."
                : isFlexLocked && flexSwitchStatus
                  ? `Locked for ${flexSwitchStatus.daysRemaining} more day(s) (90-day rule)`
                  : `Currently: ${current}`}
            </Text>
          </View>
        </Animated.View>
      </Modal>
    </>
  );
};
