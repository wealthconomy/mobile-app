import { useCallback, useEffect } from "react";
import { AppState, AppStateStatus } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSelector } from "react-redux";
import { RootState } from "@/src/store";
import {
  useGetKycDocumentsQuery,
  useGetKycStatusQuery,
} from "@/src/store/api/kycApi";
import {
  getTier1Status,
  getTier2Status,
  getTier3Status,
} from "@/src/features/kyc/utils/kycState";
import { useIsAuthenticated } from "@/src/hooks/useIsAuthenticated";

/**
 * Hook to auto-refresh KYC documents and status queries.
 * Polls every 12 seconds only while any KYC tier (1, 2, or 3) is pending review.
 */
export function useKycAutoRefresh() {
  const user = useSelector((state: RootState) => state.auth.user);
  const isAuth = useIsAuthenticated();

  const queryResult = useGetKycDocumentsQuery(undefined, {
    refetchOnMountOrArgChange: true,
    skip: !isAuth,
  });

  const statusResult = useGetKycStatusQuery(undefined, {
    refetchOnMountOrArgChange: true,
    skip: !isAuth,
  });

  const { data: kycDocsResponse, refetch } = queryResult;
  const { data: kycStatusResponse, refetch: refetchStatus } = statusResult;
  const kycDocsPayload: any = kycDocsResponse?.data;
  const kycDocs: any = kycDocsPayload?.data || kycDocsPayload;
  const kycStatusData = kycStatusResponse?.data;

  const t1 = getTier1Status(kycStatusData, kycDocs, user);
  const t2 = getTier2Status(kycStatusData, kycDocs, user);
  const t3 = getTier3Status(kycStatusData, kycDocs, user);
  const shouldPoll =
    isAuth && (t1 === "PENDING" || t2 === "PENDING" || t3 === "PENDING");

  useEffect(() => {
    if (!shouldPoll) return;

    const interval = setInterval(() => {
      refetch();
      refetchStatus();
    }, 12000);

    return () => clearInterval(interval);
  }, [shouldPoll, refetch, refetchStatus]);

  useFocusEffect(
    useCallback(() => {
      if (isAuth) {
        refetch();
        refetchStatus();
      }
    }, [refetch, refetchStatus, isAuth])
  );

  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === "active" && isAuth) {
        refetch();
        refetchStatus();
      }
    };

    const sub = AppState.addEventListener("change", handleAppStateChange);
    return () => sub.remove();
  }, [refetch, refetchStatus, isAuth]);

  return {
    ...queryResult,
    kycDocs,
    kycStatusData,
    shouldPoll,
  };
}
