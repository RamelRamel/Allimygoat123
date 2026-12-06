import { useCallback, useEffect, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CandidateArchiveView } from './components/CandidateArchiveView';
import { type AppSection, Navbar } from './components/Navbar';
import { PublicForumsView } from './components/PublicForumsView';
import { SecurityCenterView } from './components/SecurityCenterView';
import { SourcesVerificationView } from './components/SourcesVerificationView';
import { StatisticsView } from './components/StatisticsView';
import { AuthProvider } from './context/AuthContext';
import type { CivicOverviewPayload } from './types/civic';

function KnowYourRepShell() {
  const [section, setSection] = useState<AppSection>('archive');
  const [overview, setOverview] = useState<CivicOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [forumCandidateFilter, setForumCandidateFilter] = useState<string | null>(null);
  const [sourceSubmitCandidateId, setSourceSubmitCandidateId] = useState<string | null>(null);
  const [openSourceFormOnLoad, setOpenSourceFormOnLoad] = useState(false);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/civic/overview');
      if (!res.ok) throw new Error(`Failed to load civic data (${res.status})`);
      const data = (await res.json()) as CivicOverviewPayload;
      setOverview(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load KnowYourRep registry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const handleNavigate = (next: AppSection) => {
    if (next !== 'forums') setForumCandidateFilter(null);
    if (next !== 'sources') {
      setOpenSourceFormOnLoad(false);
      setSourceSubmitCandidateId(null);
    }
    setSection(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1F3A]">
      <Navbar activeSection={section} onNavigate={handleNavigate} />

      <main className="flex-1">
        {loading && !overview ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
            <div className="h-8 w-72 bg-slate-100 animate-pulse" />
            <div className="h-56 w-full bg-slate-100 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="h-64 bg-slate-100 animate-pulse" />
              <div className="h-64 bg-slate-100 animate-pulse" />
              <div className="h-64 bg-slate-100 animate-pulse" />
            </div>
          </div>
        ) : loadError && !overview ? (
          <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
            <h1 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Unable to reach Civic Registry
            </h1>
            <p className="text-sm text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={fetchOverview}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] rounded-md"
            >
              Retry Connection
            </button>
          </div>
        ) : overview ? (
          <>
            {section === 'archive' && (
              <CandidateArchiveView
                candidates={overview.candidates}
                sources={overview.sources}
                submissions={overview.submissions}
                onOpenForumsForCandidate={(candidateId) => {
                  setForumCandidateFilter(candidateId);
                  setSection('forums');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenSourcesForSubmission={(candidateId) => {
                  setSourceSubmitCandidateId(candidateId);
                  setOpenSourceFormOnLoad(true);
                  setSection('sources');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {section === 'statistics' && (
              <StatisticsView
                candidates={overview.candidates}
                onSubmitPollingData={() => {
                  setOpenSourceFormOnLoad(true);
                  setSection('sources');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {section === 'sources' && (
              <SourcesVerificationView
                candidates={overview.candidates}
                sources={overview.sources}
                submissions={overview.submissions}
                reviewerClaimed={overview.reviewerClaimed}
                preselectedCandidateId={sourceSubmitCandidateId}
                defaultOpenSubmitForm={openSourceFormOnLoad}
                onDataUpdated={(patch) => {
                  setOverview((prev) => (prev ? { ...prev, ...patch } : prev));
                }}
              />
            )}

            {section === 'forums' && (
              <PublicForumsView
                forums={overview.forums}
                candidates={overview.candidates}
                preselectedCandidateId={forumCandidateFilter}
                onClearCandidateFilter={() => setForumCandidateFilter(null)}
                onForumsUpdated={(forums) => {
                  setOverview((prev) => (prev ? { ...prev, forums } : prev));
                }}
              />
            )}

            {section === 'security' && <SecurityCenterView />}
          </>
        ) : null}
      </main>

      <footer className="bg-[#0B1F3A] text-slate-300 border-t border-[#16345C] mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div className="font-serif text-lg font-semibold text-white">KnowYourRep</div>
            <p className="text-xs text-slate-300 mt-1 max-w-md">
              Philippine Electoral Candidate Wiki · Non-partisan public archive of verified legislative records, regional favorability data, and civic discussion.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs">
            <button
              type="button"
              onClick={() => handleNavigate('archive')}
              className="hover:text-white transition-colors"
            >
              Candidate Archive
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('statistics')}
              className="hover:text-white transition-colors"
            >
              Regional Statistics
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('sources')}
              className="hover:text-white transition-colors"
            >
              Verified Sources
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('forums')}
              className="hover:text-white transition-colors"
            >
              Public Forums
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('security')}
              className="hover:text-white transition-colors"
            >
              Account Security
            </button>
          </div>
        </div>
      </footer>

      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <KnowYourRepShell />
    </AuthProvider>
  );
}
