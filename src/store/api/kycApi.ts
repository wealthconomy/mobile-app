import { updateKycInfo } from "../slices/authSlice";
import { baseApi, ApiResponse } from "./baseApi";
import {
  idDocStatus,
  faceDocStatus,
  idRejectionText,
  faceRejectionText,
} from "../../features/kyc/utils/kycState";

export type KycTierStatus =
  | "NOT_STARTED"
  | "PENDING"
  | "VERIFIED"
  | "APPROVED"
  | "REJECTED"
  | string;

export interface KycStatusResponse {
  currentLevel: number;
  status: "VERIFIED" | "PENDING" | "UNVERIFIED" | "REJECTED" | string;
  isEmailVerified?: boolean;
  isPhoneVerified?: boolean;
  tier1Status?: KycTierStatus;
  tier2Status?: KycTierStatus;
  tier3Status?: KycTierStatus;
  canDeposit?: boolean;
  canWithdraw?: boolean;
  canInvest?: boolean;
  nextRequirements?: string[];
  kycRejectionReason?: string | null;
}

export interface SubmitLevel2InfoRequest {
  bvn: string;
  dateOfBirth: string;
  nextOfKinName: string;
  nextOfKinRelationship: string;
  nextOfKinPhone: string;
}

export interface ScanIdRequest {
  idType: "NIN" | "DRIVERS_LICENSE" | "VOTERS_CARD" | "PASSPORT" | string;
  idNumber: string;
  idImageUrl: string;
}

export interface FaceVerifyRequest {
  biometricSessionId: string;
  imageBase64: string;
  faceImageUrl?: string;
  imageUrl?: string;
}

export interface UploadLevel3DocsRequest {
  addressDocUrl: string;
  proofOfAddressUrl?: string;
  utilityBillUrl?: string;
  passportUrl?: string;
}

export interface KycDocumentsResponse {
  id?: string;
  userId?: string;
  bvn?: number | string;
  bvnProviderVerified?: boolean;
  bvnExtracted?: { firstName?: string; [key: string]: any };
  idType?: string;
  idNumber?: string;
  idImageUrl?: string;
  idStatus?: "Pending" | "Approved" | "Rejected" | string;
  idRejectionReason?: string;
  ninProviderVerified?: boolean;
  ninExtracted?: { extractedName?: string; [key: string]: any };
  faceVerified?: boolean;
  faceProviderVerified?: boolean;
  faceConfidenceScore?: number;
  faceStatus?: "Pending" | "Approved" | "Rejected" | string;
  faceRejectionReason?: string;
  faceImageUrl?: string;
  addressDocUrl?: string;
  utilityStatus?: "Pending" | "Approved" | "Rejected" | string;
  utilityRejectionReason?: string;
  passportUrl?: string;
  passportStatus?: "Pending" | "Approved" | "Rejected" | string;
  passportRejectionReason?: string;
  ninStatus?: "Pending" | "Approved" | "Rejected" | string;
  ninRejectionReason?: string;
  dateOfBirth?: string;
  nextOfKinName?: string;
  nextOfKinRelationship?: string;
  nextOfKinPhone?: string;
  kycStatus?: "PENDING" | "VERIFIED" | "REJECTED" | string;
  kycLevel?: number;
  kycRejectionReason?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const kycApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getKycStatus: builder.query<ApiResponse<KycStatusResponse>, void>({
      query: () => "/kyc/status",
      providesTags: ["Kyc"],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const kycData = (data as any)?.data || data;
          if (kycData) {
            dispatch(
              updateKycInfo({
                level:
                  kycData.currentLevel !== undefined
                    ? kycData.currentLevel
                    : kycData.kycLevel,
                status: kycData.status || kycData.kycStatus,
                rejectionReason:
                  kycData.kycRejectionReason || kycData.rejectionReason,
              })
            );
          }
        } catch {
          // Ignore AbortError and query cancellations
        }
      },
    }),

    // New KYC Level 1 — Step 1: Government ID
    scanId: builder.mutation<ApiResponse<KycStatusResponse>, ScanIdRequest>({
      query: (body) => ({
        url: "/kyc/level-1/scan-id",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Kyc"],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const kycData = (data as any)?.data || data;
          if (kycData) {
            dispatch(
              updateKycInfo({
                level:
                  kycData.currentLevel !== undefined
                    ? kycData.currentLevel
                    : kycData.kycLevel,
                status: kycData.status || kycData.kycStatus,
              })
            );
          }
        } catch {
          // Ignore AbortError and mutation cancellations
        }
      },
    }),

    // New KYC Level 1 — Step 2: Live Selfie (unlocks canDeposit & virtual account immediately)
    faceVerify: builder.mutation<
      ApiResponse<KycStatusResponse>,
      FaceVerifyRequest
    >({
      query: (body) => ({
        url: "/kyc/level-1/face-verify",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Kyc", "User", "Wallet"],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const kycData = (data as any)?.data || data;
          if (kycData) {
            dispatch(
              updateKycInfo({
                level:
                  kycData.currentLevel !== undefined
                    ? kycData.currentLevel
                    : kycData.kycLevel,
                status: kycData.status || kycData.kycStatus,
              })
            );
          }
        } catch {
          // Ignore AbortError and mutation cancellations
        }
      },
    }),

    // New KYC Level 2 — BVN + DOB + Next of Kin (required for withdrawals)
    submitLevel2Info: builder.mutation<
      ApiResponse<KycStatusResponse>,
      SubmitLevel2InfoRequest
    >({
      query: (body) => ({
        url: "/kyc/level-2/submit-info",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Kyc", "User"],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const kycData = (data as any)?.data || data;
          if (kycData) {
            dispatch(
              updateKycInfo({
                level:
                  kycData.currentLevel !== undefined
                    ? kycData.currentLevel
                    : kycData.kycLevel,
                status: kycData.status || kycData.kycStatus,
              })
            );
          }
        } catch {
          // Ignore AbortError and mutation cancellations
        }
      },
    }),

    // New KYC Level 3 — Proof of Address (mandatory for WealthVest investments)
    uploadLevel3Docs: builder.mutation<
      ApiResponse<KycStatusResponse>,
      UploadLevel3DocsRequest
    >({
      query: (body) => ({
        url: "/kyc/level-3/upload-docs",
        method: "POST",
        body: {
          ...body,
          proofOfAddressUrl: body.addressDocUrl,
          utilityBillUrl: body.addressDocUrl,
        },
      }),
      invalidatesTags: ["Kyc", "User"],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const kycData = (data as any)?.data || data;
          if (kycData) {
            dispatch(
              updateKycInfo({
                level:
                  kycData.currentLevel !== undefined
                    ? kycData.currentLevel
                    : kycData.kycLevel,
                status: kycData.status || kycData.kycStatus,
              })
            );
          }
        } catch {
          // Ignore AbortError and mutation cancellations
        }
      },
    }),

    getKycDocuments: builder.query<ApiResponse<KycDocumentsResponse>, void>({
      query: () => "/kyc/documents",
      providesTags: ["Kyc"],
      async onQueryStarted(_, { dispatch, getState, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const kycPayload: any = (data as any)?.data || data;
          if (kycPayload) {
            const state = getState() as any;
            const currentUser = state?.auth?.user;
            const prevLevel = currentUser?.kycLevel;
            const prevStatus = currentUser?.kycStatus;
            const prevReason =
              currentUser?.kycRejectionReason ??
              currentUser?.rejectionReason ??
              null;

            let newStatus = kycPayload.kycStatus || prevStatus;
            const newLevel =
              kycPayload.kycLevel !== undefined
                ? kycPayload.kycLevel
                : prevLevel;
            let newReason = kycPayload.kycRejectionReason ?? null;

            const idRejected = idDocStatus(kycPayload) === "REJECTED";
            const faceRejected = faceDocStatus(kycPayload) === "REJECTED";
            if (idRejected || faceRejected) {
              newStatus = "REJECTED";
              const idReason = idRejected ? idRejectionText(kycPayload) : null;
              const faceReason = faceRejected
                ? faceRejectionText(kycPayload)
                : null;
              newReason =
                idReason && faceReason && idReason !== faceReason
                  ? `ID: ${idReason} | Face: ${faceReason}`
                  : idReason ||
                    faceReason ||
                    kycPayload.kycRejectionReason ||
                    kycPayload.rejectionReason ||
                    prevReason;
            }

            const hasLevelChanged =
              newLevel !== undefined && newLevel !== prevLevel;
            const hasStatusChanged =
              newStatus !== undefined && newStatus !== prevStatus;
            const hasReasonChanged =
              (newReason || null) !== (prevReason || null);

            if (hasLevelChanged || hasStatusChanged || hasReasonChanged) {
              dispatch(
                updateKycInfo({
                  level: newLevel,
                  status: newStatus,
                  rejectionReason: newReason,
                })
              );

              if (
                hasStatusChanged &&
                (newStatus === "VERIFIED" || newStatus === "REJECTED")
              ) {
                dispatch(
                  baseApi.util.invalidateTags(["User", "Notification"])
                );
              }
            }
          }
        } catch {
          // Ignore AbortError and query cancellations
        }
      },
    }),
  }),
  overrideExisting: true,
});

export const {
  useGetKycStatusQuery,
  useSubmitLevel2InfoMutation,
  useScanIdMutation,
  useFaceVerifyMutation,
  useUploadLevel3DocsMutation,
  useGetKycDocumentsQuery,
} = kycApi;
