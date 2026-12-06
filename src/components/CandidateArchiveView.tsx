import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Columns2,
  ExternalLink,
  FileCheck2,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  CandidatePosition,
  CandidateProfile,
  PhilippineRegion,
  VerificationSubmission,
  VerifiedSourceRecord,
} from '../types/civic';

interface CandidateArchiveViewProps {
  candidates: CandidateProfile[];
  sources: VerifiedSourceRecord[];
  submissions: VerificationSubmission[];
  onOpenForumsForCandidate: (candidateId: string) => void;
  onOpenSourcesForSubmission: (candidateId: string) => void;
}

const POSITIONS: Array<'All' | CandidatePosition> = [
  'All',
  'Senate',
  'House of Representatives',
  'Provincial / Local',
];

const REGIONS: Array<'National Average' | PhilippineRegion> = [
  'National Average',
  'NCR (Metro Manila)',
  'Northern & Central Luzon',
  'Southern Luzon & Bicol',
  'Visayas',
  'Mindanao & BARMM',
];

function PortraitFrame({
  candidate,
  className = '',
}: {
  candidate: CandidateProfile;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!candidate.portraitPath || imgFailed) {
    return (
      <div
        className={`bg-[#0B1F3A] text-white flex flex-col items-center justify-center p-6 select-none ${className}`}
      >
        <div className="w-20 h-20 border border-white/30 flex items-center justify-center font-serif text-3xl font-semibold tracking-wider">
          {candidate.monogram}
        </div>
        <span className="mt-4 text-xs tracking-widest uppercase text-slate-300 text-center">
          {candidate.party}
        </span>
      </div>
    );
  }

  return (
    <img
      src={candidate.portraitPath}
      alt={`Official editorial portrait of ${candidate.fullName}`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`object-cover object-top ${className}`}
    />
  );
}

function getCandidateFavorability(
  candidate: CandidateProfile,
  region: 'National Average' | PhilippineRegion
): { supportPct: number; sampleSize: number; label: string } {
  if (region === 'National Average') {
    const count = candidate.regionalStats.length || 1;
    const avg = Math.round(
      candidate.regionalStats.reduce((sum, r) => sum + r.supportPct, 0) / count
    );
    const totalN = candidate.regionalStats.reduce((sum, r) => sum + r.sampleSize, 0);
    return { supportPct: avg, sampleSize: totalN, label: 'National Mean' };
  }
  const match = candidate.regionalStats.find((r) => r.region === region);
  return match
    ? { supportPct: match.supportPct, sampleSize: match.sampleSize, label: region }
    : { supportPct: 0, sampleSize: 0, label: region };
}

export function CandidateArchiveView({
  candidates,
  sources,
  submissions,
  onOpenForumsForCandidate,
  onOpenSourcesForSubmission,
}: CandidateArchiveViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPosition, setSelectedPosition] = useState<'All' | CandidatePosition>('All');
  const [selectedRegion, setSelectedRegion] = useState<'National Average' | PhilippineRegion>(
    'National Average'
  );
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareDrawer, setShowCompareDrawer] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (selectedPosition !== 'All' && c.position !== selectedPosition) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.party.toLowerCase().includes(q) ||
        c.constituency.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.legislativeRecords.some((l) => l.title.toLowerCase().includes(q))
      );
    });
  }, [candidates, searchQuery, selectedPosition]);

  const activeCandidate = useMemo(
    () => candidates.find((c) => c.id === activeCandidateId) ?? null,
    [candidates, activeCandidateId]
  );

  const activeCandidateSources = useMemo(
    () => (activeCandidate ? sources.filter((s) => s.candidateId === activeCandidate.id) : []),
    [activeCandidate, sources]
  );

  const comparedCandidates = useMemo(
    () => candidates.filter((c) => compareIds.includes(c.id)),
    [candidates, compareIds]
  );

  const pendingVerificationCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending_verification').length,
    [submissions]
  );

  const totalRespondents = useMemo(() => {
    const first = candidates[0];
    if (!first) return 0;
    return first.regionalStats.reduce((sum, r) => sum + r.sampleSize, 0);
  }, [candidates]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  if (activeCandidate) {
    const nationalSummary = getCandidateFavorability(activeCandidate, 'National Average');
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveCandidateId(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#0B1F3A] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] rounded"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Candidate Archive
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenSourcesForSubmission(activeCandidate.id)}
              className="px-4 py-2 text-xs font-medium text-[#0B1F3A] border border-slate-300 hover:border-[#0B1F3A] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Submit Verified Record
            </button>
            <button
              type="button"
              onClick={() => onOpenForumsForCandidate(activeCandidate.id)}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Discuss in Public Forum
            </button>
          </div>
        </div>

        {/* Dossier Header */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 py-10 border-b border-slate-200 items-start">
          <div className="lg:col-span-4">
            <div className="aspect-[3/4] w-full overflow-hidden border border-slate-200 bg-slate-50">
              <PortraitFrame candidate={activeCandidate} className="w-full h-full" />
            </div>
            <p className="mt-2.5 text-xs text-slate-500 font-serif italic">
              Fig. 1 — Verified Electoral Registry Portrait · Ballot Listing: {activeCandidate.ballotName}
            </p>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-medium">
                <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Wikipedia & COMELEC Verified
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeCandidate.position}</span>
                <span aria-hidden="true">·</span>
                <span>{activeCandidate.constituency}</span>
                <span aria-hidden="true">·</span>
                <a
                  href={activeCandidate.wikipediaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#0B1F3A] hover:underline font-semibold"
                >
                  Wikipedia Article
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <h1 className="mt-3 font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold text-[#0B1F3A] text-balance leading-tight">
                {activeCandidate.fullName}
              </h1>
              <p className="mt-2 text-base text-slate-600 font-medium">
                {activeCandidate.incumbentRole}
              </p>
            </div>

            <p className="text-base sm:text-lg leading-relaxed text-slate-800 max-w-prose">
              {activeCandidate.biography}
            </p>

            {/* Accession Metadata Grid */}
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5 pt-6 border-t border-slate-200 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Political Party / Coalition</dt>
                <dd className="mt-1 font-medium text-[#0B1F3A]">{activeCandidate.party}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Public Office Tenure</dt>
                <dd className="mt-1 font-mono tabular-nums font-medium text-[#0B1F3A]">
                  {activeCandidate.termLabel}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">2025 Election Result (Wikipedia / COMELEC)</dt>
                <dd className="mt-1 font-mono tabular-nums font-medium text-[#0B1F3A]">
                  {activeCandidate.electionResultLabel}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Regional Poll / Cycle Support</dt>
                <dd className="mt-1 font-mono tabular-nums font-medium text-[#0B1F3A]">
                  {nationalSummary.supportPct}% Mean (n={nationalSummary.sampleSize.toLocaleString()})
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Academic Background</dt>
                <dd className="mt-1 font-medium text-[#0B1F3A]">{activeCandidate.education}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Asymmetric Reading Grid: Platform & Legislation + Accountability & Sources */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 py-10">
          <div className="lg:col-span-7 space-y-10">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A] pb-3 border-b border-slate-200">
                01. Core Legislative & Governance Platform
              </h2>
              <ul className="mt-5 space-y-3.5 text-slate-800 leading-relaxed">
                {activeCandidate.platformPillars.map((pillar, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="font-mono text-xs text-slate-500 pt-1 tabular-nums">
                      0{i + 1}.
                    </span>
                    <span>{pillar}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A] pb-3 border-b border-slate-200">
                02. Authored Laws, Bills & Local Ordinances
              </h2>
              <div className="mt-5 divide-y divide-slate-200 border-b border-slate-200">
                {activeCandidate.legislativeRecords.map((rec) => (
                  <div key={rec.billNumber} className="py-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#0B1F3A]">
                        {rec.billNumber}
                      </span>
                      <span className="font-mono tabular-nums">
                        {rec.year} · {rec.status}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-semibold text-[#0B1F3A]">{rec.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">{rec.summary}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A] pb-3 border-b border-slate-200">
                03. Regional Favorability Standing
              </h2>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-left text-xs text-slate-500">
                      <th className="py-2.5 pr-4 font-medium">Philippine Region</th>
                      <th className="py-2.5 px-3 font-medium text-right">Support</th>
                      <th className="py-2.5 px-3 font-medium text-right">Undecided</th>
                      <th className="py-2.5 px-3 font-medium text-right">Opposed</th>
                      <th className="py-2.5 pl-3 font-medium text-right">Sample</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {activeCandidate.regionalStats.map((stat) => (
                      <tr key={stat.region}>
                        <td className="py-3 pr-4 font-medium text-[#0B1F3A]">{stat.region}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0B1F3A]">
                          {stat.supportPct}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                          {stat.undecidedPct}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-800">
                          {stat.opposedPct}%
                        </td>
                        <td className="py-3 pl-3 text-right font-mono tabular-nums text-xs text-slate-500">
                          n={stat.sampleSize.toLocaleString()} ({stat.marginOfError})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <aside className="lg:col-span-5 space-y-8">
            <div className="bg-slate-50 border border-slate-200 p-6">
              <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">
                Integrity & Accountability Record
              </h2>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
                {activeCandidate.accountabilityNotes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#0B1F3A] shrink-0 mt-0.5" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border border-slate-200 p-6">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">
                  Verified Primary Sources
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {activeCandidateSources.length} Records
                </span>
              </div>

              <div className="mt-4 divide-y divide-slate-200">
                {activeCandidateSources.length === 0 ? (
                  <p className="text-sm text-slate-500 py-3">
                    Additional source citations are currently in the verification queue.
                  </p>
                ) : (
                  activeCandidateSources.map((src) => (
                    <div key={src.id} className="py-4 first:pt-1 last:pb-1">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono">{src.accessionNumber}</span>
                        <span>{src.documentType}</span>
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-[#0B1F3A]">{src.title}</h3>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">{src.summary}</p>
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>Verified by {src.gathererName}</span>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#0B1F3A] hover:underline"
                        >
                          Source
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        </div>
      </section>
    );
  }

  return (
    <section>
      {/* Institutional Hero Split */}
      <div className="bg-[#0B1F3A] text-white border-b border-[#16345C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
              <div>
                <p className="text-xs tracking-widest uppercase text-slate-300 font-medium">
                  Philippine Electoral Candidate Wiki · Civic Accountability Archive
                </p>
                <h1 className="mt-4 font-serif text-4xl sm:text-5xl font-semibold tracking-tight text-white text-balance leading-[1.12]">
                  Verified candidate records for informed Philippine voters.
                </h1>
                <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
                  Explore Wikipedia-sourced legislative histories, 2025 COMELEC election tallies, and regional favorability statistics submitted by verified data gatherers and held through a mandatory verification period before publication.
                </p>
              </div>

              <div className="pt-2">
                <label htmlFor="candidate-hero-search" className="sr-only">
                  Search Philippine candidates, bills, or constituencies
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="candidate-hero-search"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search candidate, constituency, party, or bill..."
                      className="w-full pl-10 pr-4 py-3 bg-white text-[#0B1F3A] placeholder:text-slate-400 text-sm rounded-md border border-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('candidate-directory-grid');
                      el?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="px-5 py-3 bg-white text-[#0B1F3A] hover:bg-slate-100 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    Browse Archive
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-64 sm:h-80 lg:h-full min-h-[280px] overflow-hidden border border-white/15 bg-[#102A4C]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_civic_hall_1796530957133.jpg"
                    alt="Philippine civic legislative building facade"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-8 text-center">
                    <span className="font-serif text-2xl text-white/90">
                      Republic of the Philippines · Public Electoral Registry
                    </span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/85 via-[#0B1F3A]/20 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
                  <span>Public Legislative & Electoral Transparency Index</span>
                  <span className="font-mono tabular-nums">Cycle 2026–2028</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column Civic Registry Metrics Strip */}
      <div className="bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="py-5 pr-4">
            <div className="text-xs text-slate-500">Verified Candidate Dossiers</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#0B1F3A]">
              {candidates.length}
            </div>
          </div>
          <div className="py-5 px-0 lg:px-6">
            <div className="text-xs text-slate-500">Audited Primary Sources</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#0B1F3A]">
              {sources.length}
            </div>
          </div>
          <div className="py-5 px-0 lg:px-6">
            <div className="text-xs text-slate-500">In Verification Period</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#0B1F3A]">
              {pendingVerificationCount}
            </div>
          </div>
          <div className="py-5 pl-0 lg:pl-6">
            <div className="text-xs text-slate-500">Regional Survey Respondents</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#0B1F3A]">
              {totalRespondents.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Comparison Controls */}
      <div id="candidate-directory-grid" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-md w-fit">
            {POSITIONS.map((pos) => {
              const count =
                pos === 'All'
                  ? candidates.length
                  : candidates.filter((c) => c.position === pos).length;
              return (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setSelectedPosition(pos)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    selectedPosition === pos
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  {pos} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="region-preview-select" className="text-xs text-slate-600 whitespace-nowrap">
                Favorability View:
              </label>
              <select
                id="region-preview-select"
                value={selectedRegion}
                onChange={(e) =>
                  setSelectedRegion(e.target.value as 'National Average' | PhilippineRegion)
                }
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md text-[#0B1F3A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A]"
              >
                {REGIONS.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            </div>

            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCompareDrawer(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#0B1F3A] text-white rounded-md hover:bg-[#14335D] transition-colors whitespace-nowrap shrink-0"
              >
                <Columns2 className="w-3.5 h-3.5" />
                Compare ({compareIds.length}/2)
              </button>
            )}
          </div>
        </div>

        {/* Comparison Panel */}
        {showCompareDrawer && comparedCandidates.length > 0 && (
          <div className="mt-8 bg-slate-50 border border-slate-300 p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">
                  Side-by-Side Candidate Comparison
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Comparing verified public disclosures and {selectedRegion.toLowerCase()} favorability.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCompareDrawer(false)}
                className="p-1.5 text-slate-500 hover:text-[#0B1F3A] rounded"
                aria-label="Close comparison panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
              {comparedCandidates.map((cand) => {
                const fav = getCandidateFavorability(cand, selectedRegion);
                return (
                  <div key={cand.id} className="bg-white border border-slate-200 p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500">
                          {cand.position} · {cand.party}
                        </div>
                        <h3 className="font-serif text-xl font-semibold text-[#0B1F3A] mt-0.5">
                          {cand.fullName}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCompare(cand.id)}
                        className="text-xs text-slate-500 hover:text-[#0B1F3A]"
                      >
                        Remove
                      </button>
                    </div>

                    <dl className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-slate-100">
                      <div>
                        <dt className="text-slate-500">2025 Election</dt>
                        <dd className="font-mono tabular-nums font-semibold text-[#0B1F3A] mt-0.5">
                          {cand.electionMetricShort}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Tenure</dt>
                        <dd className="font-mono tabular-nums font-semibold text-[#0B1F3A] mt-0.5 truncate">
                          {cand.termLabel}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Public Service</dt>
                        <dd className="font-mono tabular-nums font-semibold text-[#0B1F3A] mt-0.5">
                          {cand.yearsInPublicService} Years
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">{fav.label} Support</dt>
                        <dd className="font-mono tabular-nums font-semibold text-[#0B1F3A] mt-0.5">
                          {fav.supportPct}%
                        </dd>
                      </div>
                    </dl>

                    <div className="pt-3 border-t border-slate-100">
                      <div className="text-xs font-medium text-slate-500 mb-1.5">Primary Platform Focus</div>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {cand.platformPillars[0]}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Candidate Directory Grid */}
        {filteredCandidates.length === 0 ? (
          <div className="py-16 text-center border border-slate-200 mt-8">
            <p className="font-serif text-xl text-[#0B1F3A]">No candidates matched your search.</p>
            <p className="text-sm text-slate-500 mt-2">
              Try clearing your search query or switching the position filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedPosition('All');
              }}
              className="mt-4 px-4 py-2 text-xs font-medium bg-[#0B1F3A] text-white rounded-md"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredCandidates.map((candidate) => {
              const fav = getCandidateFavorability(candidate, selectedRegion);
              const isSelectedForCompare = compareIds.includes(candidate.id);
              return (
                <article
                  key={candidate.id}
                  className="bg-white border border-slate-200 flex flex-col justify-between transition-colors duration-150 hover:border-[#0B1F3A]"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => setActiveCandidateId(candidate.id)}
                      className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A]"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 border-b border-slate-200">
                        <PortraitFrame candidate={candidate} className="w-full h-full" />
                      </div>
                    </button>

                    <div className="p-6">
                      {/* Zero-pill unboxed metadata line */}
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="text-emerald-800 font-semibold">Verified</span>
                        <span aria-hidden="true">·</span>
                        <span>{candidate.position}</span>
                        <span aria-hidden="true">·</span>
                        <span>{candidate.party}</span>
                      </div>

                      <h2 className="mt-2 font-serif text-2xl font-semibold text-[#0B1F3A] leading-snug">
                        <button
                          type="button"
                          onClick={() => setActiveCandidateId(candidate.id)}
                          className="text-left hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] rounded"
                        >
                          {candidate.fullName}
                        </button>
                      </h2>

                      <p className="mt-1 text-xs font-medium text-slate-600">
                        {candidate.constituency}
                      </p>

                      <p className="mt-3 text-sm text-slate-700 leading-relaxed line-clamp-3">
                        {candidate.summary}
                      </p>
                    </div>
                  </div>

                  <div className="px-6 pb-6 pt-4 border-t border-slate-100 space-y-4">
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <div className="text-slate-500">2025 Tally</div>
                        <div className="font-mono tabular-nums font-semibold text-[#0B1F3A] mt-0.5 truncate">
                          {candidate.electionMetricShort}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Service</div>
                        <div className="font-mono tabular-nums font-semibold text-[#0B1F3A] mt-0.5">
                          {candidate.yearsInPublicService} Yrs
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500 truncate">{fav.label}</div>
                        <div className="font-mono tabular-nums font-semibold text-[#0B1F3A] mt-0.5">
                          {fav.supportPct}%
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveCandidateId(candidate.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] hover:underline whitespace-nowrap shrink-0"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        Read Dossier
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleCompare(candidate.id)}
                        className={`px-2.5 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 ${
                          isSelectedForCompare
                            ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                            : 'bg-white text-slate-600 border-slate-300 hover:border-[#0B1F3A] hover:text-[#0B1F3A]'
                        }`}
                      >
                        {isSelectedForCompare ? 'Selected' : 'Compare'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
