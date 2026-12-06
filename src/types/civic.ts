export type CandidatePosition = 'Senate' | 'House of Representatives' | 'Provincial / Local';

export type PhilippineRegion =
  | 'NCR (Metro Manila)'
  | 'Northern & Central Luzon'
  | 'Southern Luzon & Bicol'
  | 'Visayas'
  | 'Mindanao & BARMM';

export type VerificationStatus = 'verified' | 'pending_verification' | 'disputed';

export type UserRole = 'citizen' | 'gatherer' | 'reviewer';

export interface VerifiedSourceRecord {
  id: string;
  accessionNumber: string;
  candidateId: string;
  title: string;
  documentType:
    | 'COMELEC Filing'
    | 'Senate Journal'
    | 'House Record'
    | 'COA Audit Report'
    | 'Official Gazette'
    | 'DBM Disclosure'
    | 'Field Survey';
  publisher: string;
  url: string;
  publishedDate: string;
  verifiedDate: string;
  gathererName: string;
  summary: string;
}

export interface RegionalStat {
  region: PhilippineRegion;
  supportPct: number;
  undecidedPct: number;
  opposedPct: number;
  sampleSize: number;
  marginOfError: string;
  periodLabel: string;
  sourceAccession: string;
}

export interface LegislativeRecord {
  billNumber: string;
  title: string;
  year: string;
  status: 'Enacted' | 'Pending in Committee' | 'Approved on 3rd Reading' | 'Implemented';
  summary: string;
}

export interface CandidateProfile {
  id: string;
  fullName: string;
  ballotName: string;
  position: CandidatePosition;
  constituency: string;
  party: string;
  portraitPath: string | null;
  monogram: string;
  incumbentRole: string;
  yearsInPublicService: number;
  termLabel: string;
  education: string;
  electionResultLabel: string;
  electionMetricShort: string;
  wikipediaUrl: string;
  summary: string;
  biography: string;
  platformPillars: string[];
  accountabilityNotes: string[];
  legislativeRecords: LegislativeRecord[];
  regionalStats: RegionalStat[];
  lastVerifiedAt: string;
  verificationCount: number;
}

export interface VerificationSubmission {
  id: string;
  candidateId: string;
  candidateName: string;
  submissionType: 'Dossier Amendment' | 'Primary Source Citation' | 'Regional Polling Dataset';
  title: string;
  documentType: VerifiedSourceRecord['documentType'];
  publisher: string;
  sourceUrl: string;
  evidenceSummary: string;
  proposedRegion?: PhilippineRegion;
  proposedSupportPct?: number;
  proposedUndecidedPct?: number;
  proposedOpposedPct?: number;
  proposedSampleSize?: number;
  submittedByUserId: string;
  submittedByName: string;
  submittedAt: string;
  verificationEndsAt: string;
  status: VerificationStatus;
  peerAttestations: number;
  peerFlags: number;
  attestedByUserIds: string[];
  flaggedByUserIds: string[];
  reviewerNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ForumPost {
  id: string;
  authorId: string;
  authorDisplay: string;
  authorRole: UserRole;
  isPseudonymous: boolean;
  body: string;
  createdAt: string;
  upvotes: number;
  upvotedByUserIds: string[];
  reportCount: number;
  reportedByUserIds: string[];
}

export interface ForumTopic {
  id: string;
  title: string;
  category:
    | 'Governance & Accountability'
    | 'Agriculture & Food Security'
    | 'Healthcare & Social Services'
    | 'Infrastructure & Climate'
    | 'Education & Labor';
  candidateId?: string;
  candidateName?: string;
  summary: string;
  authorId: string;
  authorDisplay: string;
  authorRole: UserRole;
  createdAt: string;
  upvotes: number;
  upvotedByUserIds: string[];
  posts: ForumPost[];
}

export interface PasskeySummary {
  id: string;
  label: string;
  deviceType: string;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

export interface SecurityEventSummary {
  id: string;
  eventType: string;
  detail: string;
  method: string;
  createdAt: string;
}

export interface SessionSummary {
  id: string;
  authMethod: string;
  mfaVerified: boolean;
  createdAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface UserProfileView {
  id: string;
  email: string;
  displayName: string;
  civicHandle: string;
  role: UserRole;
  totpEnabled: boolean;
  passkeys: PasskeySummary[];
  privacy: {
    usePseudonymousHandleInForums: boolean;
    hideEmailFromDirectory: boolean;
    showGathererCredential: boolean;
  };
  activeSessions: SessionSummary[];
  securityEvents: SecurityEventSummary[];
  createdAt: string;
}

export interface CivicOverviewPayload {
  candidates: CandidateProfile[];
  sources: VerifiedSourceRecord[];
  submissions: VerificationSubmission[];
  forums: ForumTopic[];
  reviewerClaimed: boolean;
}
