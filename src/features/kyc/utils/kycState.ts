/**
 * Pure KYC status helper functions
 *
 * Supports the new 3-Tier KYC Flow from GET /v1/kyc/status:
 * - Level 1 (Deposits): Government ID + Selfie (tier1Status, canDeposit)
 * - Level 2 (Withdrawals): BVN + DOB + Next of Kin (tier2Status, canWithdraw)
 * - Level 3 (Investments / WealthVest): Proof of Address (tier3Status, canInvest)
 *
 * Also keeps legacy document-level helpers for backward compatibility.
 */

export type DocStatus = "APPROVED" | "REJECTED" | "PENDING";
export type TierStatus = "NOT_STARTED" | "PENDING" | "VERIFIED" | "REJECTED";

export interface KycStatusLike {
  currentLevel?: number;
  status?: string;
  tier1Status?: string;
  tier2Status?: string;
  tier3Status?: string;
  canDeposit?: boolean;
  canWithdraw?: boolean;
  canInvest?: boolean;
  nextRequirements?: string[];
  kycRejectionReason?: string | null;
  [key: string]: any;
}

export interface KycDocsLike {
  idStatus?: string;
  ninStatus?: string;
  faceStatus?: string;
  utilityStatus?: string;
  bvn?: string | number;
  kycStatus?: string;
  status?: string;
  kycLevel?: number;
  currentLevel?: number;
  idImageUrl?: string;
  faceImageUrl?: string;
  selfieUrl?: string;
  faceVerified?: boolean;
  addressDocUrl?: string;
  proofOfAddressUrl?: string;
  utilityBillUrl?: string;
  nextOfKinName?: string;
  nextOfKinPhone?: string;
  idRejectionReason?: string;
  ninRejectionReason?: string;
  faceRejectionReason?: string;
  utilityRejectionReason?: string;
  passportRejectionReason?: string;
  rejectionReason?: string;
  kycRejectionReason?: string;
  [key: string]: any;
}

export interface AuthUserLike {
  kycLevel?: number;
  kycStatus?: string;
  kycVerified?: boolean;
  isVerified?: boolean;
  idImageUrl?: string;
  faceImageUrl?: string;
  imageUrl?: string;
  bvn?: string | number;
  nextOfKinName?: string;
  nextOfKinPhone?: string;
  kycRejectionReason?: string;
  rejectionReason?: string;
  [key: string]: any;
}

export function normalizeTierStatus(raw?: string | null): TierStatus {
  const val = String(raw || "").trim().toUpperCase();
  if (val === "VERIFIED" || val === "APPROVED" || val === "COMPLETED") {
    return "VERIFIED";
  }
  if (val === "REJECTED" || val === "FAILED" || val === "DECLINED") {
    return "REJECTED";
  }
  if (val === "PENDING" || val === "IN_REVIEW" || val === "SUBMITTED") {
    return "PENDING";
  }
  return "NOT_STARTED";
}

/**
 * Returns Tier 1 status (Government ID + Selfie — unlocks deposits).
 */
export function getTier1Status(
  status?: KycStatusLike | null,
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): TierStatus {
  if (status?.tier1Status) {
    return normalizeTierStatus(status.tier1Status);
  }
  if (idDocStatus(docs) === "REJECTED" || faceDocStatus(docs) === "REJECTED") {
    return "REJECTED";
  }
  if (idDocStatus(docs) === "APPROVED" && faceDocStatus(docs) === "APPROVED") {
    return "VERIFIED";
  }
  if (hasLevel2Uploads(docs, user)) {
    return "PENDING";
  }
  return "NOT_STARTED";
}

/**
 * Returns Tier 2 status (BVN + DOB + Next of Kin — unlocks withdrawals).
 */
export function getTier2Status(
  status?: KycStatusLike | null,
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): TierStatus {
  if (status?.tier2Status) {
    return normalizeTierStatus(status.tier2Status);
  }
  const hasBvn = Boolean(docs?.bvn || user?.bvn);
  const hasNok = Boolean(
    (docs?.nextOfKinName || user?.nextOfKinName) &&
    (docs?.nextOfKinPhone || user?.nextOfKinPhone)
  );
  if (hasBvn && hasNok) {
    const level = status?.currentLevel ?? docs?.kycLevel ?? user?.kycLevel ?? 0;
    const st = String(status?.status || docs?.kycStatus || user?.kycStatus || "").toUpperCase();
    if (level >= 2 && (st === "VERIFIED" || st === "APPROVED")) return "VERIFIED";
    return "PENDING";
  }
  return "NOT_STARTED";
}

/**
 * Returns Tier 3 status (Proof of Address — unlocks WealthVest investments).
 */
export function getTier3Status(
  status?: KycStatusLike | null,
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): TierStatus {
  if (status?.tier3Status) {
    return normalizeTierStatus(status.tier3Status);
  }
  const utility = utilityDocStatus(docs);
  if (utility === "REJECTED") return "REJECTED";
  if (utility === "APPROVED") return "VERIFIED";
  const level = status?.currentLevel ?? docs?.kycLevel ?? user?.kycLevel ?? 0;
  if (level >= 3) return "VERIFIED";
  if (hasLevel3AddressDoc(docs)) return "PENDING";
  return "NOT_STARTED";
}

/**
 * Whether user can deposit (unlocked immediately once KYC Level 1 is submitted).
 */
export function canUserDeposit(
  status?: KycStatusLike | null,
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  if (typeof status?.canDeposit === "boolean") {
    return status.canDeposit;
  }
  const t1 = getTier1Status(status, docs, user);
  return t1 === "PENDING" || t1 === "VERIFIED";
}

/**
 * Whether user can withdraw (requires KYC Level 2 — BVN + Next of Kin).
 */
export function canUserWithdraw(
  status?: KycStatusLike | null,
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  if (typeof status?.canWithdraw === "boolean") {
    return status.canWithdraw;
  }
  const t2 = getTier2Status(status, docs, user);
  return t2 === "VERIFIED";
}

/**
 * Whether user can invest in WealthVest (requires KYC Level 3 Proof of Address VERIFIED).
 */
export function canUserInvest(
  status?: KycStatusLike | null,
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  if (typeof status?.canInvest === "boolean") {
    return status.canInvest;
  }
  return getTier3Status(status, docs, user) === "VERIFIED";
}

/**
 * Level 3 (Proof of Address) can be submitted once KYC 1 or KYC 2 is submitted.
 */
export function canSubmitLevel3(
  status?: KycStatusLike | null,
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  const t1 = getTier1Status(status, docs, user);
  const t2 = getTier2Status(status, docs, user);
  return (
    t1 === "PENDING" ||
    t1 === "VERIFIED" ||
    t2 === "PENDING" ||
    t2 === "VERIFIED"
  );
}

/**
 * Returns "APPROVED" if idStatus OR ninStatus is Approved.
 * Returns "REJECTED" if either is Rejected.
 * Otherwise returns "PENDING".
 */
export function idDocStatus(docs?: KycDocsLike | null): DocStatus {
  if (!docs) return "PENDING";
  const id = (docs.idStatus || "").trim().toUpperCase();
  const nin = (docs.ninStatus || "").trim().toUpperCase();

  if (id === "REJECTED" || nin === "REJECTED") return "REJECTED";
  if (id === "APPROVED" || nin === "APPROVED") return "APPROVED";
  return "PENDING";
}

/**
 * Returns face status normalized to "APPROVED" | "REJECTED" | "PENDING".
 */
export function faceDocStatus(docs?: KycDocsLike | null): DocStatus {
  if (!docs) return "PENDING";
  const face = (docs.faceStatus || "").trim().toUpperCase();

  if (face === "REJECTED") return "REJECTED";
  if (face === "APPROVED") return "APPROVED";
  return "PENDING";
}

/**
 * Returns utility/address status normalized to "APPROVED" | "REJECTED" | "PENDING" | "IN_REVIEW".
 */
export function utilityDocStatus(docs?: KycDocsLike | null): string {
  if (!docs) return "PENDING";
  const utility = (docs.utilityStatus || "").trim().toUpperCase();
  if (utility === "REJECTED") return "REJECTED";
  if (utility === "APPROVED") return "APPROVED";
  if (utility === "IN_REVIEW") return "IN_REVIEW";
  return "PENDING";
}

/**
 * Checks whether both ID image and live face image/selfie have been uploaded.
 */
export function hasLevel2Uploads(
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  const hasIdUpload = Boolean(docs?.idImageUrl || user?.idImageUrl);
  const hasFaceUpload = Boolean(
    docs?.faceImageUrl ||
    docs?.selfieUrl ||
    user?.faceImageUrl ||
    user?.imageUrl ||
    docs?.faceVerified
  );
  return hasIdUpload && hasFaceUpload;
}

/**
 * Evaluates whether Level 2 is rejected.
 */
export function isLevel2Rejected(
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  const idStatus = idDocStatus(docs);
  const faceStatus = faceDocStatus(docs);
  const docsKycStatus = (docs?.kycStatus || docs?.status || "").toUpperCase();
  const userKycStatus = (user?.kycStatus || "").toUpperCase();

  return (
    idStatus === "REJECTED" ||
    faceStatus === "REJECTED" ||
    docsKycStatus === "REJECTED" ||
    userKycStatus === "REJECTED"
  );
}

/**
 * Evaluates whether Level 2 is fully verified.
 */
export function isLevel2Verified(
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  if (isLevel2Rejected(docs, user)) return false;

  const idApproved = idDocStatus(docs) === "APPROVED";
  const faceApproved = faceDocStatus(docs) === "APPROVED";
  if (idApproved && faceApproved) return true;

  const docsKycStatus = (docs?.kycStatus || docs?.status || "").toUpperCase();
  const docsLevel = docs?.currentLevel ?? docs?.kycLevel ?? 1;
  if ((docsKycStatus === "VERIFIED" || docsKycStatus === "APPROVED") && docsLevel >= 2) {
    return true;
  }

  const userKycStatus = (user?.kycStatus || "").toUpperCase();
  const userLevel = user?.kycLevel ?? 1;
  if ((userKycStatus === "VERIFIED" || userKycStatus === "APPROVED" || user?.kycVerified || user?.isVerified) && userLevel >= 2) {
    return true;
  }

  return false;
}

/**
 * Evaluates whether Level 2 is submitted and currently under review.
 */
export function isLevel2Pending(
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  if (isLevel2Verified(docs, user)) return false;
  if (isLevel2Rejected(docs, user)) return false;
  if (!hasLevel2Uploads(docs, user)) return false;

  const docsKycStatus = (docs?.kycStatus || docs?.status || "").toUpperCase();
  const userKycStatus = (user?.kycStatus || "").toUpperCase();
  const idStatus = idDocStatus(docs);
  const faceStatus = faceDocStatus(docs);

  return (
    docsKycStatus === "PENDING" ||
    userKycStatus === "PENDING" ||
    idStatus === "PENDING" ||
    faceStatus === "PENDING"
  );
}

/**
 * Checks whether an address document has been uploaded for Level 3.
 */
export function hasLevel3AddressDoc(docs?: KycDocsLike | null): boolean {
  return Boolean(
    docs?.addressDocUrl ||
    docs?.proofOfAddressUrl ||
    docs?.utilityBillUrl
  );
}

/**
 * Evaluates whether Level 3 is fully verified.
 */
export function isLevel3Verified(
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  const utility = utilityDocStatus(docs);
  if (utility === "REJECTED") return false;

  const currentLevel = docs?.currentLevel ?? docs?.kycLevel ?? user?.kycLevel ?? 0;
  return currentLevel >= 3 || utility === "APPROVED";
}

/**
 * Evaluates whether Level 3 is rejected.
 */
export function isLevel3Rejected(
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  if (isLevel3Verified(docs, user)) return false;
  if (!hasLevel3AddressDoc(docs)) return false;

  return utilityDocStatus(docs) === "REJECTED";
}

/**
 * Evaluates whether Level 3 is submitted and currently under review.
 */
export function isLevel3Pending(
  docs?: KycDocsLike | null,
  user?: AuthUserLike | null
): boolean {
  if (isLevel3Verified(docs, user)) return false;
  if (isLevel3Rejected(docs, user)) return false;
  if (!hasLevel3AddressDoc(docs)) return false;

  const utility = utilityDocStatus(docs);
  return utility === "PENDING" || utility === "IN_REVIEW";
}

/**
 * Returns the rejection reason for ID document.
 */
export function idRejectionText(docs?: KycDocsLike | null): string | null {
  if (!docs) return null;

  const candidates = [
    docs.idRejectionReason,
    docs.ninRejectionReason,
    docs.rejectionReason,
  ];

  for (const reason of candidates) {
    if (typeof reason === "string" && reason.trim().length > 0) {
      return reason.trim();
    }
  }

  if (idDocStatus(docs) === "REJECTED") {
    if (typeof docs.kycRejectionReason === "string" && docs.kycRejectionReason.trim().length > 0) {
      return docs.kycRejectionReason.trim();
    }
  }

  return null;
}

/**
 * Returns the rejection reason for Face/Selfie document.
 */
export function faceRejectionText(docs?: KycDocsLike | null): string | null {
  if (!docs) return null;

  const candidates = [
    docs.faceRejectionReason,
    docs.rejectionReason,
  ];

  for (const reason of candidates) {
    if (typeof reason === "string" && reason.trim().length > 0) {
      return reason.trim();
    }
  }

  if (faceDocStatus(docs) === "REJECTED") {
    if (typeof docs.kycRejectionReason === "string" && docs.kycRejectionReason.trim().length > 0) {
      return docs.kycRejectionReason.trim();
    }
  }

  return null;
}

/**
 * Returns the rejection reason for Utility/Proof of Address document.
 */
export function utilityRejectionText(docs?: KycDocsLike | null): string | null {
  if (!docs) return null;

  const candidates = [
    docs.utilityRejectionReason,
    docs.rejectionReason,
  ];

  for (const reason of candidates) {
    if (typeof reason === "string" && reason.trim().length > 0) {
      return reason.trim();
    }
  }

  if (utilityDocStatus(docs) === "REJECTED") {
    if (typeof docs.kycRejectionReason === "string" && docs.kycRejectionReason.trim().length > 0) {
      return docs.kycRejectionReason.trim();
    }
  }

  return null;
}
