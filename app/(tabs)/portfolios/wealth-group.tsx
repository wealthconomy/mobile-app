import { AppRefreshIndicator } from "@/src/components/common/AppRefreshIndicator";
import { BalanceText } from "@/src/components/common/BalanceText";
import Header from "@/src/components/common/Header";
import { PortfolioPreferenceMenu } from "@/src/components/common/PortfolioPreferenceMenu";
import { PortfolioDetailSkeleton } from "@/src/features/home/components/DashboardSkeletons";
import { RootState } from "@/src/store";
import {
  useGetGroupMembersQuery,
  useGetSystemConfigsQuery,
  useListGroupsQuery,
} from "@/src/store/api/groupApi";
import { useGetPortfolioConfigQuery } from "@/src/store/api/portfolioApi";
import { WealthGroupModel } from "@/src/types/group";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowUp, Eye, EyeOff, Search, Users } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  Image,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSelector } from "react-redux";

const THEME = "#155D5F"; // Deep teal
const THEME_BG = "#F2FFFF"; // Request color for info cards
const CREATE_CARD_BG = "#D2FEFF4D";
const BORDER_COLOR = "#D9D9D9";
const DISCOVERY_BORDER = "#E8E8E8";

const sanitizeImageUrl = (url?: string | null) => {
  if (!url) return undefined;
  if (url.startsWith("http://")) return url.replace("http://", "https://");
  return url;
};

export function GroupCoverImage({
  uri,
  name,
  size = 58,
}: {
  uri?: string | null;
  name?: string;
  size?: number;
}) {
  const [hasError, setHasError] = useState(false);
  const sanitized = sanitizeImageUrl(uri);

  if (!sanitized || hasError) {
    return (
      <View className="w-full h-full bg-[#F2FFFF] items-center justify-center">
        <Users size={size * 0.45} color={THEME} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: sanitized }}
      onError={() => {
        setHasError(true);
      }}
      style={{ width: "100%", height: "100%" }}
      resizeMode="cover"
    />
  );
}

interface DiscoveryGroup {
  id: string;
  title: string;
  members: number;
  groupTypeLabel: string;
  targetAmountText: string;
  contributionText: string;
  endDate: string;
  growth: string;
  image: any;
  category: string;
}

const CREATE_CATEGORIES = [
  {
    id: "fixed",
    title: "Fixed\nContribution\nGroups",
    icon: "people-outline",
    groupType: "FIXED",
  },
  {
    id: "flex",
    title: "Flex\nContribution\nGroups",
    icon: "cash-outline",
    groupType: "FLEX",
  },
  {
    id: "rotational",
    title: "Rotational\nSavings (Ajo/\nEsusu model)",
    icon: "people-circle-outline",
    groupType: "ROTATIONAL",
  },
];

export const isGroupTerminated = (g: WealthGroupModel) => {
  const s = (g.status || (g as any).state || "")
    .toString()
    .trim()
    .toUpperCase();
  return (
    s === "TERMINATED" ||
    s === "DISSOLVED" ||
    s === "CANCELLED" ||
    s === "CLOSED" ||
    s === "INACTIVE" ||
    s === "ENDED" ||
    s === "DISBANDED" ||
    Boolean((g as any).isTerminated) ||
    Boolean((g as any).is_terminated)
  );
};

// A group is "completed" when:
//  1. The backend explicitly says COMPLETED AND the end date has passed, OR
//  2. The end date has passed (regardless of backend status).
// Reaching the target amount alone does NOT complete a group — it runs until end date.
export const isGroupCompleted = (g: WealthGroupModel) => {
  const s = (g.status || (g as any).state || "")
    .toString()
    .trim()
    .toUpperCase();
  const dateEnded = isGroupDateEnded(g);
  // Only trust the COMPLETED backend status if the date has also elapsed.
  // This prevents a group that hit its target early from being wrongly flagged.
  return (s === "COMPLETED" && dateEnded) || isGroupTerminated(g);
};

// Client-side date check: true when the group's endDate has passed,
// treating endDate as inclusive of the whole end day (ends at 23:59:59 UTC).
export const isGroupDateEnded = (g: WealthGroupModel) => {
  if (!g.endDate) return false;
  const trimmed = g.endDate.toString().trim();
  // Handle DD/MM/YYYY format
  if (trimmed.includes("/") && !trimmed.includes("T")) {
    const parts = trimmed.split("/").map((p) => parseInt(p.trim(), 10));
    if (parts.length === 3) {
      const [day, month, year] = parts;
      if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
        // End of that day in UTC
        return (
          new Date(Date.UTC(year, month - 1, day, 23, 59, 59)).getTime() <
          Date.now()
        );
      }
    }
  }
  const d = new Date(trimmed);
  if (isNaN(d.getTime())) return false;
  // If the stored date is already end-of-day (23:59:59) use as-is.
  // If it's midnight (00:00:00) treat the whole day as still active.
  const isStartOfDay =
    d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0;
  if (isStartOfDay) {
    // The group is active through the end of that UTC day
    return (
      new Date(
        Date.UTC(
          d.getUTCFullYear(),
          d.getUTCMonth(),
          d.getUTCDate(),
          23,
          59,
          59,
        ),
      ).getTime() < Date.now()
    );
  }
  return d.getTime() < Date.now();
};

// Extract the display active savings in kobo for a group.
// For ROTATIONAL: active vault balance is ONLY currentCycleSavings during active cycles.
//   Once closed, completed, date-ended, or cycles finished, active balance is strictly 0
//   because payouts were already distributed to members. Never fall back to cumulative totalSavings.
// For FIXED/FLEX: use totalSavings.
export const getGroupTotalSavingsKobo = (g: WealthGroupModel): number => {
  const isRotational = (g.groupType ?? (g as any).type) === "ROTATIONAL";
  if (isRotational) {
    if (isGroupCompleted(g) || isGroupTerminated(g) || isGroupDateEnded(g)) {
      return 0;
    }
    const rawCycle = (g as any).currentCycleSavings;
    if (rawCycle !== undefined && rawCycle !== null) {
      const n =
        typeof rawCycle === "string" ? parseFloat(rawCycle) : Number(rawCycle);
      return isNaN(n) ? 0 : n;
    }
    if (g.currentCycle && g.totalCycles && g.currentCycle >= g.totalCycles) {
      return 0;
    }
    return 0;
  }
  const rawVal = g.totalSavings ?? g.currentBalance ?? 0;
  return typeof rawVal === "string" ? parseFloat(rawVal) : Number(rawVal);
};

// Check if a user has already fully withdrawn their funds from a completed group
export const isUserFullySettledInGroup = (
  g: WealthGroupModel,
  uid?: string,
): boolean => {
  if (!uid) return false;
  if (isGroupTerminated(g)) return true;
  if ((g.groupType ?? (g as any).type) === "ROTATIONAL") return true;

  const membersList =
    (g as any).members || (g as any).groupMembers || (g as any).membersList;
  if (Array.isArray(membersList) && membersList.length > 0) {
    const myMember = membersList.find((m: any) => {
      const mUid =
        m?.userId ||
        m?.id ||
        m?.user?.id ||
        (m as any)?.user?._id ||
        (typeof m?.userId === "object"
          ? m?.userId?.id || (m?.userId as any)?._id
          : null);
      return mUid === uid;
    });
    // If the member record exists and their totalContributed is 0 or less, they've withdrawn their money
    if (
      myMember &&
      parseFloat(myMember.totalContributed?.toString() || "0") <= 0
    ) {
      return true;
    }
  }
  return false;
};

// Background watcher component that checks member withdrawal status for completed groups
function CompletedGroupWatcher({
  groupId,
  currentUserId,
  onUpdate,
}: {
  groupId: string;
  currentUserId?: string;
  onUpdate: (
    groupId: string,
    data: {
      myContributedKobo: number;
      hasWithdrawn: boolean;
      groupTotalKobo: number;
    },
  ) => void;
}) {
  const { data: membersData } = useGetGroupMembersQuery(
    { id: groupId },
    { skip: !groupId },
  );

  useEffect(() => {
    if (!membersData?.items || !currentUserId) return;
    const myMember = membersData.items.find((m: any) => {
      const mUid =
        m?.userId ||
        m?.id ||
        m?.user?.id ||
        (m as any)?.user?._id ||
        (typeof m?.userId === "object"
          ? m?.userId?.id || (m?.userId as any)?._id
          : null);
      return mUid === currentUserId;
    });

    const contributedKobo =
      parseFloat(myMember?.totalContributed?.toString() || "0") || 0;
    const groupTotal = membersData.items.reduce(
      (sum: number, m: any) =>
        sum + (parseFloat(m.totalContributed?.toString() || "0") || 0),
      0,
    );
    // hasWithdrawn is true ONLY if member record exists and their contribution has been reduced to 0
    const hasWithdrawn =
      myMember !== null && myMember !== undefined && contributedKobo <= 0;

    onUpdate(groupId, {
      myContributedKobo: contributedKobo,
      hasWithdrawn,
      groupTotalKobo: groupTotal,
    });
  }, [membersData, currentUserId, groupId, onUpdate]);

  return null;
}

export default function WealthGroupScreen() {
  const {
    data: groupsData,
    isLoading: loading,
    refetch,
  } = useListGroupsQuery(
    { populate: ["members", "creator"] },
    {
      pollingInterval: 10000,
      refetchOnFocus: true,
      refetchOnMountOrArgChange: 30,
    },
  );
  const portfolioPreference = useSelector(
    (state: RootState) => state.portfolioPreference.group,
  );
  const showInterest = portfolioPreference !== "Impact Wealth";
  const { data: configData } = useGetPortfolioConfigQuery();
  const { data: systemConfigData } = useGetSystemConfigsQuery();
  const rates = configData?.rates || (configData as any)?.data?.rates;

  const groupConfig = rates?.wealthgroup || (rates as any)?.group;
  const groupMinMembers = groupConfig?.membersLimitRange?.[0] ?? 2;
  const groupMaxMembers = groupConfig?.membersLimitRange?.[1] ?? 50;

  const handleBack = () => {
    router.replace("/(tabs)/portfolios" as any);
  };

  const [refreshing, setRefreshing] = useState(false);
  const [showBalance, setShowBalance] = useState(true);
  const [showTips, setShowTips] = useState(true);
  const [activeTab, setActiveTab] = useState<"ongoing" | "completed">(
    "ongoing",
  );
  const [searchQuery, setSearchQuery] = useState("");

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const currentUser = useSelector((state: RootState) => state.auth.user);

  const isUserMemberOfGroup = (g: WealthGroupModel) => {
    if (!currentUser?.id) return false;
    const uid = currentUser.id;

    // 1. Creator checks
    if (g.creatorId === uid || (g as any).creator?.id === uid) return true;

    // 2. Status checks on group user membership
    const userStatus = (
      (g as any).userStatus ||
      (g as any).membershipStatus ||
      (g as any).memberStatus ||
      ""
    )
      .toString()
      .toUpperCase();

    if (
      userStatus === "REMOVED" ||
      userStatus === "EXITED" ||
      userStatus === "PAST" ||
      userStatus === "PAST MEMBER" ||
      userStatus === "BANNED" ||
      userStatus === "BLACKLISTED"
    ) {
      return false;
    }

    // 3. Explicit admin flag
    if (g.isAdmin) return true;

    if (
      userStatus === "ACTIVE" ||
      userStatus === "PAID" ||
      userStatus === "UNPAID" ||
      userStatus === "APPROVED"
    ) {
      return true;
    }

    // 4. Check populated members array
    const membersList =
      (g as any).members || (g as any).groupMembers || (g as any).membersList;
    if (Array.isArray(membersList) && membersList.length > 0) {
      const found = membersList.some((m: any) => {
        if (!m) return false;
        if (typeof m === "string") return m === uid;
        const memberUid =
          m.userId ||
          m.id ||
          m.user?.id ||
          (typeof m.userId === "object" ? m.userId?.id : null);
        const memberStatus = m.status;
        const memberRole = m.role;
        return (
          memberUid === uid &&
          (memberRole === "OWNER" ||
            memberRole === "ADMIN" ||
            memberStatus === "ACTIVE" ||
            memberStatus === "PAID" ||
            memberStatus === "UNPAID" ||
            memberStatus === "APPROVED")
        );
      });
      if (found) return true;
    }

    // 5. Check if user is in userMembership object with ACTIVE status
    if (
      (g as any).userMembership &&
      ((g as any).userMembership.status === "ACTIVE" ||
        (g as any).userMembership.status === "APPROVED")
    ) {
      return true;
    }

    // 6. Explicit boolean only if not pending
    if (g.isMember && userStatus !== "PENDING") return true;

    return false;
  };

  const rawGroups: WealthGroupModel[] = Array.isArray(groupsData?.items)
    ? groupsData.items
    : Array.isArray((groupsData as any)?.data?.items)
      ? (groupsData as any).data.items
      : Array.isArray((groupsData as any)?.data)
        ? (groupsData as any).data
        : Array.isArray(groupsData)
          ? (groupsData as any)
          : [];

  // Deduplicate groups by unique ID (id or _id) to strictly prevent duplicate entries
  const uniqueGroupsMap = new Map<string, WealthGroupModel>();
  rawGroups.forEach((g: any) => {
    if (!g) return;
    const id = String(
      g.id ||
        g._id ||
        g.groupId ||
        g.group_id ||
        (g.name ? `${g.name}_${g.createdAt || ""}` : ""),
    ).trim();
    if (id) {
      uniqueGroupsMap.set(id, { ...g, id: String(g.id || g._id || id) });
    }
  });
  const allGroups = Array.from(uniqueGroupsMap.values());

  // Filter out completed, terminated, AND date-ended groups from discovery (trending/recommended)
  const activeDiscoveryGroups = allGroups.filter(
    (g) =>
      !isGroupCompleted(g) && !isGroupTerminated(g) && !isGroupDateEnded(g),
  );

  // Map API groups to DiscoveryGroup interface
  const mappedGroups: DiscoveryGroup[] = activeDiscoveryGroups.map((g) => {
    const memberCount =
      (g as any).membersCount ??
      (g as any).memberCount ??
      (g as any)._count?.members ??
      (g as any).members?.length ??
      1;

    const rawFreq = (g.frequency || "MONTHLY").toString().toUpperCase();
    const freqSuffix = rawFreq.includes("DAILY")
      ? "Daily"
      : rawFreq.includes("WEEKLY")
        ? "Weekly"
        : "Monthly";
    const frequencyLabel = rawFreq.charAt(0) + rawFreq.slice(1).toLowerCase();

    const rawType = (g.groupType || (g as any).type || "FIXED")
      .toString()
      .toUpperCase();
    let groupTypeLabel = "Fixed Group";
    if (rawType.includes("FLEX")) {
      groupTypeLabel = "Flex Group";
    } else if (rawType.includes("ROTATIONAL")) {
      groupTypeLabel = "Rotational";
    }

    const rawTarget = parseFloat(g.targetAmount?.toString() || "0");
    const targetNaira =
      rawTarget > 0 ? (rawTarget / 100).toLocaleString() : "0";

    const rawContrib = parseFloat(g.contributionAmount?.toString() || "0");
    const contribNaira =
      rawContrib > 0 ? (rawContrib / 100).toLocaleString() : null;

    const formattedEnd = g.endDate
      ? (() => {
          const d = new Date(g.endDate);
          if (isNaN(d.getTime())) return "Flexible";
          return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${String(d.getUTCFullYear()).slice(-2)}`;
        })()
      : "Flexible";

    return {
      id: String(g.id),
      title: g.name,
      category: g.category || "General",
      groupTypeLabel,
      targetAmountText: `Target: ₦${targetNaira}`,
      contributionText: contribNaira
        ? `₦${contribNaira} / ${freqSuffix}`
        : `${freqSuffix} contribution`,
      dailyAmount: `Target: ₦${targetNaira}`,
      endDate: formattedEnd,
      growth: "₦0/day",
      members: memberCount,
      image: g.coverImage
        ? { uri: sanitizeImageUrl(g.coverImage) }
        : require("../../../assets/images/group1.png"),
    };
  });

  const filteredGroups = mappedGroups.filter(
    (g) =>
      g.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      g.category.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // Sort discovery groups by member count for Trending
  const sortedDiscoveryGroups = [...filteredGroups].sort(
    (a, b) => b.members - a.members,
  );

  const trendingGroups = sortedDiscoveryGroups.slice(0, 5);
  const recommendedGroups = [...filteredGroups].slice(0, 5);

  const ongoingGroups = allGroups.filter(
    (g) =>
      isUserMemberOfGroup(g) &&
      !isGroupCompleted(g) &&
      !isGroupTerminated(g) &&
      !isGroupDateEnded(g),
  );
  // A group enters "completed" only once its end date has elapsed (date is the source of truth).
  const completedGroups = allGroups.filter(
    (g) =>
      isUserMemberOfGroup(g) && !isGroupTerminated(g) && isGroupDateEnded(g),
  );

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const currentUserId = currentUser?.id || (currentUser as any)?._id;

  // Clear completed status cache whenever the logged-in user changes
  useEffect(() => {
    setCompletedStatusMap({});
  }, [currentUserId]);

  const [completedStatusMap, setCompletedStatusMap] = useState<
    Record<
      string,
      {
        myContributedKobo: number;
        hasWithdrawn: boolean;
        groupTotalKobo: number;
      }
    >
  >({});

  const handleWatcherUpdate = useCallback(
    (
      groupId: string,
      data: {
        myContributedKobo: number;
        hasWithdrawn: boolean;
        groupTotalKobo: number;
      },
    ) => {
      setCompletedStatusMap((prev) => {
        const existing = prev[groupId];
        if (
          existing &&
          existing.hasWithdrawn === data.hasWithdrawn &&
          existing.myContributedKobo === data.myContributedKobo &&
          existing.groupTotalKobo === data.groupTotalKobo
        ) {
          return prev;
        }
        return { ...prev, [groupId]: data };
      });
    },
    [],
  );

  // 1. Ongoing active groups savings
  const ongoingSavingsKobo = ongoingGroups.reduce((acc, g) => {
    return acc + getGroupTotalSavingsKobo(g);
  }, 0);

  // 2. Completed groups savings: include ONLY if NOT terminated and current user has NOT withdrawn
  const unwithdrawnCompletedSavingsKobo = completedGroups.reduce((acc, g) => {
    if (isGroupTerminated(g)) return acc;
    if ((g.groupType ?? (g as any).type) === "ROTATIONAL") return acc;

    const status = completedStatusMap[g.id];
    if (status) {
      if (status.hasWithdrawn) {
        return acc; // Current user fully withdrew their contribution, strictly exclude from subwealthcard!
      }
      const amountKobo =
        status.groupTotalKobo > 0
          ? status.groupTotalKobo
          : status.myContributedKobo;
      return acc + (amountKobo > 0 ? amountKobo : getGroupTotalSavingsKobo(g));
    }

    // Fallback while watcher is loading
    if (isUserFullySettledInGroup(g, currentUserId)) {
      return acc;
    }

    return acc + getGroupTotalSavingsKobo(g);
  }, 0);

  const totalSavingsKobo = ongoingSavingsKobo + unwithdrawnCompletedSavingsKobo;

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1 }} className="bg-white" edges={["top"]}>
        <StatusBar style="dark" />
        <Header
          title="WealthGroup"
          onBack={handleBack}
          rightElement={<PortfolioPreferenceMenu portfolioType="group" />}
        />
        <PortfolioDetailSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }} className="bg-white" edges={["top"]}>
      <StatusBar style="dark" />
      <Header
        title="WealthGroup"
        onBack={handleBack}
        rightElement={<PortfolioPreferenceMenu portfolioType="group" />}
      />

      {/* Headless background watchers to check completed groups' member withdrawal status */}
      {completedGroups.map((g) => (
        <CompletedGroupWatcher
          key={g.id}
          groupId={g.id}
          currentUserId={currentUser?.id}
          onUpdate={handleWatcherUpdate}
        />
      ))}

      <AppRefreshIndicator refreshing={refreshing} topOffset={65} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="transparent"
            colors={["transparent"]}
          />
        }
      >
        <View className="px-5 py-2">
          {/* ── Hero Card ────────────────────────────────────────── */}
          <View
            className="relative overflow-hidden mb-8 self-center"
            style={{
              width: "100%",
              maxWidth: 365,
              height: 160,
              borderTopLeftRadius: 50,
              borderTopRightRadius: 20,
              borderBottomRightRadius: 50,
              borderBottomLeftRadius: 20,
              backgroundColor: "white",
              shadowColor: "#323232",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.12,
              shadowRadius: 9.3,
              elevation: 4,
              borderWidth: 0.7,
              borderColor: "#D9D9D9",
            }}
          >
            {/* Decorative Background Graphic */}
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                width: 240,
                height: 240,
                right: -60,
                top: 50,
                opacity: 0.3,
                transform: [{ rotate: "-378.33deg" }],
                zIndex: 1,
              }}
            >
              <Image
                source={require("../../../assets/images/group.png")}
                style={{ width: "100%", height: "100%" }}
                resizeMode="contain"
              />
            </View>

            <View style={{ padding: 24, zIndex: 10 }}>
              <View className="flex-row items-center justify-between mb-1">
                <View className="flex-row items-center gap-2">
                  <Text className="text-[#4B5563] text-[14px] font-extrabold">
                    Total Savings
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowBalance(!showBalance)}
                  className="p-1"
                >
                  {showBalance ? (
                    <EyeOff size={20} color="#1A1A1A" />
                  ) : (
                    <Eye size={20} color="#1A1A1A" />
                  )}
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => router.push("/education/win-up" as any)}
                activeOpacity={0.8}
                className="flex-row items-baseline mb-2"
              >
                {showBalance ? (
                  <BalanceText
                    amount={`₦${(totalSavingsKobo / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    fontSize={31}
                    color="#1A1A1A"
                  />
                ) : (
                  <Text className="text-[#1A1A1A] text-[31px] font-black tracking-tight">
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
                    Your wealth grew by ₦
                    {(
                      ongoingGroups.reduce(
                        (acc, g) =>
                          acc +
                          parseFloat(g.dailyWealthGrowth?.toString() || "0"),
                        0,
                      ) / 100
                    ).toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    today
                  </Text>
                  <ArrowUp size={14} color="#4CAF50" />
                </View>
              )}
            </View>
          </View>

          {/* ── Create a Group Section ────────────────────────────── */}
          <View className="mb-10">
            <Text
              className="text-[18px] font-bold text-[#1A1A1A] mb-4 tracking-tighter"
              style={{
                textShadowColor: "rgba(26, 26, 26, 0.2)",
                textShadowOffset: { width: 0.1, height: 0.1 },
                textShadowRadius: 0.3,
              }}
            >
              Create a group
            </Text>
            <View className="flex-row justify-between">
              {CREATE_CATEGORIES.map((cat, index) => (
                <TouchableOpacity
                  key={cat.id}
                  activeOpacity={0.8}
                  style={{
                    flex: 1,
                    marginRight: index < CREATE_CATEGORIES.length - 1 ? 8 : 0,
                    height: 89,
                    borderRadius: 13,
                    borderWidth: 1,
                    borderColor: BORDER_COLOR,
                    backgroundColor: CREATE_CARD_BG,
                    alignItems: "center",
                    justifyContent: "center",
                    paddingHorizontal: 6,
                  }}
                  onPress={() =>
                    router.push({
                      pathname: "/portfolio/create/group",
                      params: { groupType: cat.groupType },
                    })
                  }
                >
                  <View className="mb-2">
                    <Ionicons name={cat.icon as any} size={24} color={THEME} />
                  </View>
                  <Text
                    maxFontSizeMultiplier={1.35}
                    className="text-[12px] font-kumbh-semibold text-[#1A1A1A] text-center leading-[15px]"
                  >
                    {cat.title}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── Tips Card ─────────────────────────────────────────── */}
          {showTips && (
            <View
              className="relative p-5 mb-8"
              style={{
                width: "100%",
                backgroundColor: THEME_BG,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: BORDER_COLOR,
              }}
            >
              <TouchableOpacity
                className="absolute right-3 top-3 z-10 p-1"
                onPress={() => setShowTips(false)}
              >
                <Ionicons name="close" size={20} color={THEME} />
              </TouchableOpacity>
              <Text
                className="font-extrabold text-[14px] mb-3 pr-8"
                style={{ color: "#155D5F" }}
              >
                What's on WealthGroup?
              </Text>
              <View className="mb-4" style={{ gap: 6 }}>
                {(showInterest
                  ? [
                      "Don't struggle alone; create or join a WealthGroup and stay motivated and accountable",
                      "Grow wealth with attractive returns up to 14% per annum.",
                      "Minimum WealthGroup duration of 90 days.",
                      "You can start a WealthGroup with as low as ₦10,000",
                      "Early liquidation attracts a penalty.",
                    ]
                  : [
                      "Don't struggle alone; create or join a WealthGroup and stay motivated and accountable",
                      "Minimum WealthGroup duration of 90 days.",
                      "You can start a WealthGroup with as low as ₦10,000",
                      "Early liquidation attracts a penalty.",
                    ]
                ).map((tip, i) => (
                  <View key={i} className="flex-row items-start">
                    <Text className="mr-2 text-[12px]">✅</Text>
                    <Text
                      maxFontSizeMultiplier={1.35}
                      className="text-[12.5px] flex-1 leading-[17px] font-kumbh-semibold"
                      style={{ color: "#155D5F" }}
                    >
                      {tip}
                    </Text>
                  </View>
                ))}
              </View>
              <View style={{ gap: 10 }}>
                <TipRow
                  label="Fixed Contribution Groups"
                  text="All members save the same amount at the same frequency (e.g., ₦20,000 monthly for 12 months)."
                />
                <TipRow
                  label="Flex Contribution Groups"
                  text="Members save at their own pace towards a shared, defined goal."
                />
                <TipRow
                  label="Rotational Savings (Ajo/Esusu Model)"
                  text="Members contribute regularly, and payouts rotate per an agreed schedule. (Note: This group is strictly monitored by admin and can only be created with vetted, established processes.)"
                />
              </View>
            </View>
          )}

          {/* ── Search Bar ────────────────────────────────────────── */}
          <View
            className="flex-row items-center mb-10"
            style={{
              width: "100%",
              height: 49,
              backgroundColor: THEME_BG,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: BORDER_COLOR,
              paddingLeft: 12,
              paddingRight: 96,
            }}
          >
            <Search size={18} color="#6B7280" />
            <TextInput
              placeholder="Search"
              placeholderTextColor="#6B7280"
              className="flex-1 ml-3 text-[14px] font-kumbh-semibold text-[#1A1A1A]"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          {/* ── Trending Groups ───────────────────────────────────── */}
          <DiscoverySection
            title="Trending Groups"
            data={trendingGroups}
            onViewAll={() =>
              router.push({
                pathname: "/portfolio/group/discovery",
                params: { type: "trending" },
              })
            }
          />

          {/* ── Recommended Groups ────────────────────────────────── */}
          <DiscoverySection
            title="Recommended Groups"
            data={recommendedGroups}
            onViewAll={() =>
              router.push({
                pathname: "/portfolio/group/discovery",
                params: { type: "recommended" },
              })
            }
          />

          {/* ── Tabs ─────────────────────────────────────────────── */}
          <View
            style={{
              width: "100%",
              height: 44,
              flexDirection: "row",
              justifyContent: "space-between",
              marginBottom: 30,
              paddingHorizontal: 0,
            }}
          >
            <TouchableOpacity
              onPress={() => setActiveTab("ongoing")}
              activeOpacity={1}
              style={{
                width: "48%",
                height: 40,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor:
                  activeTab === "ongoing" ? "#F2FFFF" : "transparent",
                borderBottomWidth: activeTab === "ongoing" ? 2 : 0,
                borderBottomColor: THEME,
                borderRadius: 4,
              }}
            >
              <Text
                maxFontSizeMultiplier={1.35}
                style={{
                  color: activeTab === "ongoing" ? THEME : "#4B5563",
                  fontSize: 14,
                  fontFamily: "KumbhSans_600SemiBold",
                  fontWeight: activeTab === "ongoing" ? "700" : "600",
                }}
              >
                Progress Tracking
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setActiveTab("completed")}
              activeOpacity={1}
              style={{
                width: "48%",
                height: 40,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor:
                  activeTab === "completed" ? "#F2FFFF" : "transparent",
                borderBottomWidth: activeTab === "completed" ? 2 : 0,
                borderBottomColor: THEME,
                borderRadius: 4,
              }}
            >
              <Text
                maxFontSizeMultiplier={1.35}
                style={{
                  color: activeTab === "completed" ? THEME : "#4B5563",
                  fontSize: 14,
                  fontFamily: "KumbhSans_600SemiBold",
                  fontWeight: activeTab === "completed" ? "700" : "600",
                }}
              >
                Completed Goals
              </Text>
            </TouchableOpacity>
          </View>

          {/* ── Group List ────────────────────────────────────────── */}
          {activeTab === "ongoing" ? (
            ongoingGroups.length > 0 ? (
              <View className="space-y-6 mb-10">
                {ongoingGroups.map((g: WealthGroupModel) => {
                  const targetNum =
                    parseFloat(g.targetAmount?.toString() || "10000000") / 100;

                  // For ROTATIONAL: show active cycle savings via getGroupTotalSavingsKobo(g).
                  // For FIXED/FLEX: show totalSavings.
                  const displayKobo = getGroupTotalSavingsKobo(g);

                  const currentNum = displayKobo / 100;

                  // Progress bar: always against targetAmount (lifetime for all types)
                  const progressRatio =
                    targetNum > 0 ? (currentNum / targetNum) * 100 : 0;
                  const formattedPct =
                    progressRatio >= 100
                      ? "100%"
                      : `${progressRatio.toFixed(1)}%`;
                  const barWidth = Math.min(Math.max(progressRatio, 2), 100);

                  const memberCount =
                    (g as any).membersCount ??
                    (g as any).memberCount ??
                    (g as any)._count?.members ??
                    (g as any).members?.length ??
                    1;

                  return (
                    <TouchableOpacity
                      key={g.id}
                      onPress={() =>
                        router.push({
                          pathname: "/portfolio/detail/group/[id]",
                          params: { id: g.id },
                        })
                      }
                      className="flex-row items-center p-4 bg-white rounded-2xl mb-4"
                      style={{
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.03,
                        shadowRadius: 5,
                        elevation: 1,
                        borderWidth: 1,
                        borderColor: "#F1F5F9",
                      }}
                    >
                      <View className="w-16 h-16 rounded-xl overflow-hidden mr-4">
                        <GroupCoverImage
                          uri={g.coverImage}
                          name={g.name}
                          size={64}
                        />
                      </View>
                      <View className="flex-1">
                        <Text className="text-[16px] font-bold text-[#1A1A1A] mb-1">
                          {g.name}
                        </Text>
                        <View className="flex-row items-center justify-between mb-1.5">
                          <Text className="text-[13px] font-bold text-[#4B5563]">
                            Progress:{" "}
                            <Text className="text-[#155D5F] font-black">
                              ₦
                              {currentNum.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </Text>
                            <Text
                              maxFontSizeMultiplier={1.35}
                              className="text-[12px] leading-[16px] text-[#4B5563] font-kumbh-semibold"
                            >
                              {" "}
                              ({formattedPct})
                            </Text>
                          </Text>
                          <Text className="text-[12px] font-bold text-[#4B5563]">
                            {memberCount}{" "}
                            {memberCount === 1 ? "member" : "members"}
                          </Text>
                        </View>
                        {/* Progress Bar */}
                        <View className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                          <View
                            className="h-full bg-[#155D5F] rounded-full"
                            style={{ width: `${barWidth}%` }}
                          />
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <View className="items-center justify-center py-10 mb-10">
                <View
                  style={{
                    width: 60,
                    height: 60,
                    borderRadius: 30,
                    backgroundColor: "#F2FFFF",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 20,
                  }}
                >
                  <Ionicons name="person-add-outline" size={30} color={THEME} />
                </View>
                <Text className="text-[18px] font-black text-[#155D5F] mb-4">
                  Create or Join a group
                </Text>
                <Text
                  maxFontSizeMultiplier={1.35}
                  className="text-[13px] text-center text-[#155D5F] px-10 leading-[18px] font-kumbh-semibold"
                >
                  For users who want to start a new savings circle (leads to
                  choosing Fixed, Flex, or Rotational). {"\n"}
                  For users with an invite code or those looking for "Open"
                  groups.
                </Text>
              </View>
            )
          ) : completedGroups.length > 0 ? (
            <View className="space-y-6 mb-10">
              {completedGroups.map((g: WealthGroupModel) => (
                <CompletedGroupCard
                  key={g.id}
                  group={g}
                  currentUser={currentUser}
                />
              ))}
            </View>
          ) : (
            <View className="items-center justify-center py-10 mb-10">
              <Text
                maxFontSizeMultiplier={1.35}
                className="text-[#4B5563] text-[13px] leading-[18px] font-kumbh-semibold"
              >
                No completed groups yet
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function TipRow({ label, text }: { label: string; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
      <Text
        style={{
          color: "#155D5F",
          marginRight: 6,
          fontSize: 12,
          fontWeight: "900",
          lineHeight: 17,
        }}
      >
        •
      </Text>
      <Text
        maxFontSizeMultiplier={1.35}
        style={{
          color: "#155D5F",
          flex: 1,
          flexShrink: 1,
          fontSize: 13,
          lineHeight: 18,
          fontFamily: "KumbhSans_600SemiBold",
          fontWeight: "600",
        }}
      >
        <Text style={{ fontWeight: "800" }}>{label}:</Text> {text}
      </Text>
    </View>
  );
}

function DiscoverySection({
  title,
  data,
  onViewAll,
}: {
  title: string;
  data: DiscoveryGroup[];
  onViewAll: () => void;
}) {
  return (
    <View className="mb-10">
      <View className="flex-row justify-between items-center mb-6">
        <Text
          className="text-[18px] font-bold text-[#1A1A1A] tracking-tighter"
          style={{
            textShadowColor: "rgba(26, 26, 26, 0.2)",
            textShadowOffset: { width: 0.1, height: 0.1 },
            textShadowRadius: 0.3,
          }}
        >
          {title}
        </Text>
        <TouchableOpacity onPress={onViewAll}>
          <Text className="text-[14px] font-extrabold text-[#374151]">
            View all
          </Text>
        </TouchableOpacity>
      </View>
      {data.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="space-x-4"
          contentContainerStyle={{ paddingRight: 20 }}
        >
          {data.map((item) => (
            <DiscoveryCard key={item.id} item={item} />
          ))}
        </ScrollView>
      ) : (
        <View className="w-full h-32 items-center justify-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
          <Ionicons name="people-outline" size={32} color="#94A3B8" />
          <Text className="text-[#374151] text-[13px] font-bold mt-2 text-center px-4">
            No groups found yet. Create a tribe or search by name.
          </Text>
        </View>
      )}
    </View>
  );
}

function DiscoveryCard({ item }: { item: DiscoveryGroup }) {
  const [imgError, setImgError] = useState(false);
  const fallbackImg = require("../../../assets/images/group1.png");

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={() =>
        router.push({
          pathname: "/portfolio/detail/group/[id]",
          params: { id: item.id },
        })
      }
      className="bg-white rounded-[12px] border border-[#E8E8E8] overflow-hidden"
      style={{
        width: 170,
        height: 228,
        marginRight: 10,
        padding: 8,
        paddingBottom: 8,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        borderColor: "#dbdcdcff",
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
        justifyContent: "space-between",
      }}
    >
      <View>
        <View style={{ position: "relative" }}>
          <Image
            source={imgError ? fallbackImg : item.image}
            onError={() => {
              console.warn(`[DiscoveryCard Image Error] [${item.title}]`);
              setImgError(true);
            }}
            style={{ width: 154, height: 60, borderRadius: 6 }}
            resizeMode="cover"
          />
          {/* Group Type Pill Badge on Top Left of Image */}
          <View
            style={{
              position: "absolute",
              top: 4,
              left: 4,
              backgroundColor: "rgba(21, 93, 95, 0.9)",
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 4,
            }}
          >
            <Text
              maxFontSizeMultiplier={1.35}
              style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}
            >
              {item.groupTypeLabel}
            </Text>
          </View>
        </View>

        <View className="mt-1.5">
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.35}
            className="text-[14px] leading-[18px] font-bold text-[#1A1A1A] mb-0.5 font-kumbh-bold"
          >
            {item.title}
          </Text>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.35}
            className="text-[12px] leading-[16px] text-[#4B5563] font-kumbh-semibold mb-0.5"
          >
            {item.category}
          </Text>

          {/* Explicit Target Amount */}
          <View className="mb-0.5">
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.35}
              className="text-[13px] leading-[18px] text-[#155D5F] font-bold font-kumbh-bold"
            >
              {item.targetAmountText}
            </Text>
          </View>

          {/* Frequency & Contribution */}
          <View className="flex-row justify-between items-center mb-0.5">
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.35}
              className="text-[12px] leading-[16px] text-[#4B5563] font-kumbh-semibold flex-1 mr-1"
            >
              {item.contributionText}
            </Text>
            <Text
              maxFontSizeMultiplier={1.35}
              className="text-[12px] leading-[16px] text-[#4B5563] font-kumbh-semibold"
            >
              Ends: {item.endDate}
            </Text>
          </View>

          <View className="flex-row justify-between items-center">
            <View className="flex-row items-baseline space-x-0.5">
              <Text
                maxFontSizeMultiplier={1.35}
                className="text-[12px] leading-[16px] text-[#166534] font-kumbh-semibold"
              >
                Wealth Growth
              </Text>
              <Text
                maxFontSizeMultiplier={1.35}
                className="text-[12px] leading-[16px] text-[#166534] font-bold font-kumbh-bold ml-1"
              >
                {item.growth}
              </Text>
            </View>
            <Text
              maxFontSizeMultiplier={1.35}
              className="text-[12px] leading-[16px] text-[#4B5563] font-kumbh-semibold"
            >
              {item.members} {item.members === 1 ? "Member" : "Members"}
            </Text>
          </View>
        </View>
      </View>

      <TouchableOpacity
        className="w-full h-[32px] rounded-[7px] items-center justify-center p-1 mt-1.5"
        style={{ backgroundColor: THEME }}
        onPress={() =>
          router.push({
            pathname: "/portfolio/detail/group/[id]",
            params: { id: item.id },
          })
        }
      >
        <Text
          maxFontSizeMultiplier={1.35}
          className="text-white text-[12px] font-bold font-kumbh-bold"
        >
          View Group
        </Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

function CompletedGroupCard({
  group,
  currentUser,
}: {
  group: WealthGroupModel;
  currentUser: any;
}) {
  const isTerm = isGroupTerminated(group);
  const { data: membersData } = useGetGroupMembersQuery(
    { id: group.id },
    { skip: !group.id },
  );

  const membersList =
    membersData?.items ||
    (group as any).members ||
    (group as any).groupMembers ||
    (group as any).membersList ||
    [];

  const myMember = Array.isArray(membersList)
    ? membersList.find((m: any) => {
        const uid = currentUser?.id || (currentUser as any)?._id;
        if (!uid) return false;
        const memberUid =
          m?.userId ||
          m?.id ||
          m?.user?.id ||
          (m as any)?.user?._id ||
          (typeof m?.userId === "object"
            ? m?.userId?.id || (m?.userId as any)?._id
            : null);
        return memberUid === uid;
      })
    : null;

  const myContributedKobo = parseFloat(
    myMember?.totalContributed?.toString() || "0",
  );

  // For completed (non-terminated) groups: use the group's total savings for the display amount
  const rawSavings =
    parseFloat(
      (group.totalSavings ?? group.currentBalance ?? "0").toString(),
    ) || 0;
  const totalContributedKobo = Array.isArray(membersList)
    ? membersList.reduce(
        (sum: number, m: any) =>
          sum + (parseFloat(m?.totalContributed?.toString() || "0") || 0),
        0,
      )
    : 0;
  const groupTotalNaira =
    (totalContributedKobo > 0 ? totalContributedKobo : rawSavings) / 100;

  // User has fully settled when they are a member and their own contribution is 0 on a completed (non-terminated) group
  // (backend zeros out totalContributed after withdrawal)
  const hasFullySettled =
    !isTerm &&
    myMember !== null &&
    myMember !== undefined &&
    myContributedKobo <= 0;

  // Badge config
  const badgeColor = isTerm
    ? "#EF4444"
    : hasFullySettled
      ? "#16A34A"
      : "#10B981";
  const badgeBg = isTerm ? "#FEF2F2" : hasFullySettled ? "#F0FDF4" : "#ECFDF5";
  const badgeLabel = isTerm
    ? "Terminated"
    : hasFullySettled
      ? "Fully Settled"
      : "Completed";
  const badgeIcon: any = isTerm ? "close-circle" : "checkmark-circle";

  // Secondary info line
  const infoText = isTerm
    ? "All savings refunded to member wallets"
    : hasFullySettled
      ? "Your savings have been withdrawn to your wallet"
      : `Group total: ₦${groupTotalNaira.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const infoColor = isTerm
    ? "#B91C1C"
    : hasFullySettled
      ? "#166534"
      : "#4B5563";

  return (
    <TouchableOpacity
      key={group.id}
      onPress={() =>
        router.push({
          pathname: "/portfolio/detail/group/[id]",
          params: { id: group.id },
        })
      }
      style={{
        flexDirection: "row",
        alignItems: "center",
        padding: 14,
        backgroundColor: "white",
        borderRadius: 18,
        marginBottom: 12,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 1,
        borderWidth: 1,
        borderColor: isTerm
          ? "#FECACA"
          : hasFullySettled
            ? "#BBF7D0"
            : "#F1F5F9",
      }}
    >
      {/* Thumbnail */}
      <View
        style={{
          width: 58,
          height: 58,
          borderRadius: 14,
          overflow: "hidden",
          marginRight: 14,
          flexShrink: 0,
        }}
      >
        <GroupCoverImage uri={group.coverImage} name={group.name} size={58} />
      </View>

      {/* Content */}
      <View style={{ flex: 1 }}>
        {/* Group name */}
        <Text
          numberOfLines={1}
          style={{
            fontSize: 15,
            fontWeight: "800",
            color: "#1A1A1A",
            marginBottom: 6,
          }}
        >
          {group.name}
        </Text>

        {/* Status pill badge */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            alignSelf: "flex-start",
            backgroundColor: badgeBg,
            borderRadius: 20,
            paddingHorizontal: 8,
            paddingVertical: 3,
            marginBottom: 5,
          }}
        >
          <Ionicons
            name={badgeIcon}
            size={12}
            color={badgeColor}
            style={{ marginRight: 4 }}
          />
          <Text
            maxFontSizeMultiplier={1.35}
            style={{ fontSize: 12, fontWeight: "700", color: badgeColor }}
          >
            {badgeLabel}
          </Text>
        </View>

        {/* Secondary info line */}
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.35}
          style={{
            fontSize: 12,
            fontWeight: "600",
            color: infoColor,
            fontFamily: "KumbhSans_600SemiBold",
          }}
        >
          {infoText}
        </Text>
      </View>

      {/* Chevron */}
      <Ionicons
        name="chevron-forward"
        size={16}
        color="#CBD5E1"
        style={{ marginLeft: 8 }}
      />
    </TouchableOpacity>
  );
}
