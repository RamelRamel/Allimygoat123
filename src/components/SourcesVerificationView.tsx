import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FilePlus2,
  Search,
  ShieldAlert,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  CandidateProfile,
  PhilippineRegion,
  VerificationSubmission,
  VerifiedSourceRecord,
} from '../types/civic';

interface SourcesVerificationViewProps {
  candidates: CandidateProfile[];
  sources: VerifiedSourceRecord[];
  submissions: VerificationSubmission[];
  reviewerClaimed: boolean;
  preselectedCandidateId?: string | null;
  defaultOpenSubmitForm?: boolean;
  onDataUpdated: (patch: {
    submissions?: VerificationSubmission[];
    sources?: VerifiedSourceRecord[];
    candidates?: CandidateProfile[];
    reviewerClaimed?: boolean;
  }) => void;
}

const REGIONS: PhilippineRegion[] = [
  'NCR (Metro Manila)',
  'Northern & Central Luzon',
  'Southern Luzon & Bicol',
  'Visayas',
  'Mindanao & BARMM',
];

const DOC_TYPES: VerifiedSourceRecord['documentType'][] = [
  'COMELEC Filing',
  'Senate Journal',
  'House Record',
  'COA Audit Report',
  'Official Gazette',
  'DBM Disclosure',
  'Field Survey',
];

function formatVerificationRemaining(endsAtIso: string): string {
  const diffMs = new Date(endsAtIso).getTime() - Date.now();
  if (diffMs <= 0) return 'Verification window elapsed';
  const hours = Math.floor(diffMs / 3600_000);
  const mins = Math.floor((diffMs % 3600_000) / 60_000);
  return `${hours}h ${mins}m remaining in audit window`;
}

export function SourcesVerificationView({
  candidates,
  sources,
  submissions,
  reviewerClaimed,
  preselectedCandidateId,
  defaultOpenSubmitForm = false,
  onDataUpdated,
}: SourcesVerificationViewProps) {
  const { isAuthenticated, user, openAuthModal, apiFetch, setUserProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'queue' | 'archive'>(
    defaultOpenSubmitForm ? 'queue' : 'queue'
  );
  const [showSubmitForm, setShowSubmitForm] = useState(defaultOpenSubmitForm);
  const [sourceSearch, setSourceSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Submission form state
  const [candidateId, setCandidateId] = useState(
    preselectedCandidateId || candidates[0]?.id || ''
  );
  const [submissionType, setSubmissionType] = useState<
    'Primary Source Citation' | 'Dossier Amendment' | 'Regional Polling Dataset'
  >('Primary Source Citation');
  const [title, setTitle] = useState('');
  const [documentType, setDocumentType] =
    useState<VerifiedSourceRecord['documentType']>('Official Gazette');
  const [publisher, setPublisher] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [proposedRegion, setProposedRegion] = useState<PhilippineRegion>('NCR (Metro Manila)');
  const [proposedSupportPct, setProposedSupportPct] = useState('55');
  const [proposedUndecidedPct, setProposedUndecidedPct] = useState('25');
  const [proposedOpposedPct, setProposedOpposedPct] = useState('20');
  const [proposedSampleSize, setProposedSampleSize] = useState('800');
  const [submitting, setSubmitting] = useState(false);

  // Reviewer claim state
  const [showReviewerModal, setShowReviewerModal] = useState(false);
  const [reviewerPasscode, setReviewerPasscode] = useState('');
  const [claimingReviewer, setClaimingReviewer] = useState(false);

  const pendingSubmissions = useMemo(
    () => submissions.filter((s) => s.status === 'pending_verification'),
    [submissions]
  );

  const completedSubmissions = useMemo(
    () => submissions.filter((s) => s.status !== 'pending_verification'),
    [submissions]
  );

  const filteredSources = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.accessionNumber.toLowerCase().includes(q) ||
        s.publisher.toLowerCase().includes(q) ||
        s.gathererName.toLowerCase().includes(q) ||
        s.documentType.toLowerCase().includes(q)
    );
  }, [sources, sourceSearch]);

  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        candidateId,
        submissionType,
        title,
        documentType,
        publisher,
        sourceUrl,
        evidenceSummary,
      };
      if (submissionType === 'Regional Polling Dataset') {
        payload.proposedRegion = proposedRegion;
        payload.proposedSupportPct = Number(proposedSupportPct);
        payload.proposedUndecidedPct = Number(proposedUndecidedPct);
        payload.proposedOpposedPct = Number(proposedOpposedPct);
        payload.proposedSampleSize = Number(proposedSampleSize);
      }
      const res = await apiFetch<{ submissions: VerificationSubmission[] }>('/api/submissions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onDataUpdated({ submissions: res.submissions });
      setTitle('');
      setPublisher('');
      setSourceUrl('');
      setEvidenceSummary('');
      setShowSubmitForm(false);
      setSuccessMsg(
        'Submission logged. It has entered the 48-hour Verification Period for peer and reviewer audit.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit record.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAttestOrFlag = async (id: string, action: 'attest' | 'flag') => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    setErrorMsg(null);
    setBusyId(id);
    try {
      const res = await apiFetch<{ submissions: VerificationSubmission[] }>(
        `/api/submissions/${id}/attest`,
        {
          method: 'POST',
          body: JSON.stringify({ action }),
        }
      );
      onDataUpdated({ submissions: res.submissions });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewerDecision = async (id: string, decision: 'approve' | 'dispute') => {
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyId(id);
    try {
      const res = await apiFetch<{
        submissions: VerificationSubmission[];
        sources: VerifiedSourceRecord[];
        candidates: CandidateProfile[];
      }>(`/api/submissions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          note:
            decision === 'approve'
              ? 'Primary source URL and methodology verified against official registry.'
              : 'Returned for stronger primary documentation.',
        }),
      });
      onDataUpdated({
        submissions: res.submissions,
        sources: res.sources,
        candidates: res.candidates,
      });
      setSuccessMsg(
        decision === 'approve'
          ? 'Submission approved and released into the Verified Sources archive.'
          : 'Submission marked as disputed and withheld from public archive.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Review decision failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimReviewer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    setErrorMsg(null);
    setClaimingReviewer(true);
    try {
      const res = await apiFetch<{ user: NonNullable<typeof user>; reviewerClaimed: boolean }>(
        '/api/auth/claim-reviewer',
        {
          method: 'POST',
          body: JSON.stringify({ passcode: reviewerPasscode }),
        }
      );
      setUserProfile(res.user);
      onDataUpdated({ reviewerClaimed: res.reviewerClaimed });
      setShowReviewerModal(false);
      setReviewerPasscode('');
      setSuccessMsg('Verification Reviewer credentials activated for your account.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify reviewer passcode.');
    } finally {
      setClaimingReviewer(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-slate-200">
        <div>
          <p className="text-xs tracking-widest uppercase text-slate-500 font-medium">
            Verified Sources & Pre-Release Audit Pipeline
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A] text-balance">
            Verification Period & Primary Source Registry
          </h1>
          <p className="mt-3 text-base text-slate-600 max-w-2xl leading-relaxed">
            Every dossier update or polling dataset submitted by a Verified Data Gatherer enters a 48-hour verification window for peer corroboration and editorial review before release.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {user?.role !== 'reviewer' && (
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  openAuthModal('signin');
                  return;
                }
                setShowReviewerModal((v) => !v);
              }}
              className="px-4 py-2.5 text-xs font-medium text-[#0B1F3A] border border-slate-300 hover:border-[#0B1F3A] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {reviewerClaimed ? 'Reviewer Sign-In' : 'Claim Reviewer Seat'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) {
                openAuthModal('signin');
                return;
              }
              setShowSubmitForm((v) => !v);
              setActiveTab('queue');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            Submit Verified Material
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 border border-rose-300 bg-rose-50 text-rose-900 text-sm flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-4 border border-emerald-300 bg-emerald-50 text-emerald-900 text-sm flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Reviewer Passcode Bootstrap / Elevation Panel */}
      {showReviewerModal && (
        <form
          onSubmit={handleClaimReviewer}
          className="border border-slate-300 bg-slate-50 p-6 space-y-4 max-w-xl"
        >
          <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">
            {reviewerClaimed
              ? 'Verify Editorial Reviewer Passcode'
              : 'Claim Initial Verification Reviewer Seat'}
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            {reviewerClaimed
              ? 'Enter the configured reviewer passcode to approve or dispute pending data submissions.'
              : 'No verification reviewer has claimed editorial authority yet. Set an 8+ character reviewer passcode to activate final release controls.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="password"
              required
              minLength={8}
              value={reviewerPasscode}
              onChange={(e) => setReviewerPasscode(e.target.value)}
              placeholder="Enter reviewer passcode (min. 8 chars)"
              className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A]"
            />
            <button
              type="submit"
              disabled={claimingReviewer}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {claimingReviewer ? 'Verifying...' : 'Activate Reviewer'}
            </button>
          </div>
        </form>
      )}

      {/* Submit Evidence Form */}
      {showSubmitForm && (
        <form
          onSubmit={handleSubmitEvidence}
          className="border border-slate-300 bg-slate-50 p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
                Submit Material for Verification
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Submitted entries enter a 48-hour verification window before publication to candidate dossiers or statistics.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSubmitForm(false)}
              className="text-xs text-slate-600 hover:text-[#0B1F3A]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Candidate
              </label>
              <select
                value={candidateId}
                onChange={(e) => setCandidateId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-[#0B1F3A]"
              >
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Submission Type
              </label>
              <select
                value={submissionType}
                onChange={(e) =>
                  setSubmissionType(
                    e.target.value as
                      | 'Primary Source Citation'
                      | 'Dossier Amendment'
                      | 'Regional Polling Dataset'
                  )
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-[#0B1F3A]"
              >
                <option value="Primary Source Citation">Primary Source Citation</option>
                <option value="Dossier Amendment">Dossier Amendment</option>
                <option value="Regional Polling Dataset">Regional Polling Dataset</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Document Classification
              </label>
              <select
                value={documentType}
                onChange={(e) =>
                  setDocumentType(e.target.value as VerifiedSourceRecord['documentType'])
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-[#0B1F3A]"
              >
                {DOC_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Record Title
              </label>
              <input
                type="text"
                required
                minLength={8}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Senate Journal Roll Call on Barangay Health Stipends"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Official Publisher / Institution
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="e.g., Commission on Audit / Senate Legislative Bureau"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Primary Source URL (HTTPS)
            </label>
            <input
              type="url"
              required
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://www.officialgazette.gov.ph/..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono"
            />
          </div>

          {submissionType === 'Regional Polling Dataset' && (
            <div className="p-4 bg-white border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Philippine Region
                </label>
                <select
                  value={proposedRegion}
                  onChange={(e) => setProposedRegion(e.target.value as PhilippineRegion)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {REGIONS.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Support (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={proposedSupportPct}
                  onChange={(e) => setProposedSupportPct(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Undecided (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={proposedUndecidedPct}
                  onChange={(e) => setProposedUndecidedPct(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Opposed (%) / n
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={proposedOpposedPct}
                    onChange={(e) => setProposedOpposedPct(e.target.value)}
                    aria-label="Opposed percentage"
                    className="w-1/2 px-2 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                  <input
                    type="number"
                    min={50}
                    max={100000}
                    value={proposedSampleSize}
                    onChange={(e) => setProposedSampleSize(e.target.value)}
                    aria-label="Sample size"
                    className="w-1/2 px-2 py-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Factual Summary & Verification Notes
            </label>
            <textarea
              required
              minLength={20}
              rows={3}
              value={evidenceSummary}
              onChange={(e) => setEvidenceSummary(e.target.value)}
              placeholder="Summarize what the primary document establishes and cite page or section references..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit into 48-Hour Verification'}
            </button>
          </div>
        </form>
      )}

      {/* Segmented Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-md w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className={`px-3.5 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'queue' ? 'bg-[#0B1F3A] text-white' : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            Verification Period Queue ({pendingSubmissions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={`px-3.5 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'archive' ? 'bg-[#0B1F3A] text-white' : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            Published Verified Sources ({sources.length})
          </button>
        </div>

        {activeTab === 'archive' && (
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={sourceSearch}
              onChange={(e) => setSourceSearch(e.target.value)}
              placeholder="Filter accession #, publisher, or title..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            />
          </div>
        )}
      </div>

      {/* Verification Queue Tab */}
      {activeTab === 'queue' && (
        <div className="space-y-8">
          {pendingSubmissions.length === 0 ? (
            <div className="p-10 text-center border border-slate-200">
              <p className="font-serif text-xl text-[#0B1F3A]">
                All submitted records have completed verification.
              </p>
              <p className="text-sm text-slate-500 mt-1">
                Submit new primary documentation or regional polling datasets to initiate a fresh 48-hour audit window.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 bg-white">
              {pendingSubmissions.map((sub) => (
                <article key={sub.id} className="p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                        <Clock className="w-3.5 h-3.5" />
                        Pending Verification
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{sub.submissionType}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sub.candidateName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatVerificationRemaining(sub.verificationEndsAt)}
                      </span>
                    </div>

                    <a
                      href={sub.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0B1F3A] hover:underline"
                    >
                      Inspect Primary Source
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <div>
                    <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">{sub.title}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {sub.documentType} · Published by {sub.publisher} · Submitted by{' '}
                      {sub.submittedByName}
                    </p>
                    <p className="mt-3 text-sm text-slate-700 leading-relaxed max-w-3xl">
                      {sub.evidenceSummary}
                    </p>
                  </div>

                  {sub.submissionType === 'Regional Polling Dataset' && sub.proposedRegion && (
                    <div className="p-3 bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums text-[#0B1F3A] flex flex-wrap gap-5">
                      <span>Region: {sub.proposedRegion}</span>
                      <span>Support: {sub.proposedSupportPct}%</span>
                      <span>Undecided: {sub.proposedUndecidedPct}%</span>
                      <span>Opposed: {sub.proposedOpposedPct}%</span>
                      <span>Sample: n={sub.proposedSampleSize?.toLocaleString()}</span>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={busyId === sub.id}
                        onClick={() => handleAttestOrFlag(sub.id, 'attest')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 hover:border-[#0B1F3A] text-[#0B1F3A] rounded transition-colors"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        Corroborate ({sub.peerAttestations})
                      </button>
                      <button
                        type="button"
                        disabled={busyId === sub.id}
                        onClick={() => handleAttestOrFlag(sub.id, 'flag')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 hover:border-rose-700 text-slate-700 hover:text-rose-800 rounded transition-colors"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Flag Discrepancy ({sub.peerFlags})
                      </button>
                    </div>

                    {user?.role === 'reviewer' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === sub.id}
                          onClick={() => handleReviewerDecision(sub.id, 'dispute')}
                          className="px-3 py-1.5 text-xs font-medium border border-rose-300 text-rose-800 hover:bg-rose-50 rounded"
                        >
                          Dispute & Withhold
                        </button>
                        <button
                          type="button"
                          disabled={busyId === sub.id}
                          onClick={() => handleReviewerDecision(sub.id, 'approve')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0B1F3A] text-white hover:bg-[#14335D] rounded"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Approve & Release
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {completedSubmissions.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-600">
                Recently Completed Audits
              </h3>
              <div className="border border-slate-200 divide-y divide-slate-200 bg-slate-50">
                {completedSubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span
                        className={`font-semibold ${
                          sub.status === 'verified' ? 'text-emerald-800' : 'text-rose-800'
                        }`}
                      >
                        {sub.status === 'verified' ? 'Verified & Released' : 'Disputed'}
                      </span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="font-medium text-[#0B1F3A]">{sub.title}</span>
                    </div>
                    <span className="text-slate-500 font-mono">
                      Audited by {sub.reviewedBy || 'Editorial Desk'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Published Verified Sources Tab */}
      {activeTab === 'archive' && (
        <div className="border border-slate-200 divide-y divide-slate-200 bg-white">
          {filteredSources.map((src) => (
            <div key={src.id} className="p-6 flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    {src.accessionNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-800 font-semibold">Verified</span>
                  <span aria-hidden="true">·</span>
                  <span>{src.documentType}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Verified {src.verifiedDate}</span>
                </div>

                <h2 className="font-serif text-lg font-semibold text-[#0B1F3A]">{src.title}</h2>
                <p className="text-sm text-slate-700 leading-relaxed">{src.summary}</p>
                <p className="text-xs text-slate-500">
                  Publisher: {src.publisher} · Gatherer: {src.gathererName}
                </p>
              </div>

              <a
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0B1F3A] border border-slate-300 hover:border-[#0B1F3A] rounded-md whitespace-nowrap shrink-0 self-start"
              >
                Open Document
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
