import { useMemo, useState } from 'react';
import { BarChart3, Plus } from 'lucide-react';
import type { CandidateProfile, PhilippineRegion } from '../types/civic';

interface StatisticsViewProps {
  candidates: CandidateProfile[];
  onSubmitPollingData: () => void;
}

const REGIONS: PhilippineRegion[] = [
  'NCR (Metro Manila)',
  'Northern & Central Luzon',
  'Southern Luzon & Bicol',
  'Visayas',
  'Mindanao & BARMM',
];

export function StatisticsView({ candidates, onSubmitPollingData }: StatisticsViewProps) {
  const [activeRegion, setActiveRegion] = useState<PhilippineRegion>('NCR (Metro Manila)');
  const [sortBy, setSortBy] = useState<'support' | 'name'>('support');

  const regionalLeaderboard = useMemo(() => {
    const rows = candidates.map((cand) => {
      const stat = cand.regionalStats.find((r) => r.region === activeRegion) ?? {
        region: activeRegion,
        supportPct: 0,
        undecidedPct: 0,
        opposedPct: 0,
        sampleSize: 0,
        marginOfError: '—',
        periodLabel: '—',
        sourceAccession: '—',
      };
      return { candidate: cand, stat };
    });

    if (sortBy === 'support') {
      rows.sort((a, b) => b.stat.supportPct - a.stat.supportPct);
    } else {
      rows.sort((a, b) => a.candidate.fullName.localeCompare(b.candidate.fullName));
    }
    return rows;
  }, [candidates, activeRegion, sortBy]);

  const regionSampleTotal = useMemo(() => {
    const first = regionalLeaderboard[0];
    return first ? first.stat.sampleSize : 0;
  }, [regionalLeaderboard]);

  const nationalAverages = useMemo(() => {
    return candidates
      .map((cand) => {
        const count = cand.regionalStats.length || 1;
        const avgSupport = Math.round(
          cand.regionalStats.reduce((sum, s) => sum + s.supportPct, 0) / count
        );
        const avgUndecided = Math.round(
          cand.regionalStats.reduce((sum, s) => sum + s.undecidedPct, 0) / count
        );
        const avgOpposed = Math.max(0, 100 - avgSupport - avgUndecided);
        const strongest = [...cand.regionalStats].sort((a, b) => b.supportPct - a.supportPct)[0];
        return {
          candidate: cand,
          avgSupport,
          avgUndecided,
          avgOpposed,
          strongestRegion: strongest?.region ?? '—',
          strongestPct: strongest?.supportPct ?? 0,
        };
      })
      .sort((a, b) => b.avgSupport - a.avgSupport);
  }, [candidates]);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-slate-200">
        <div>
          <p className="text-xs tracking-widest uppercase text-slate-500 font-medium">
            Philippine Regional Favorability Analytics
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A] text-balance">
            Regional Support & Electoral Sentiment Index
          </h1>
          <p className="mt-3 text-base text-slate-600 max-w-2xl leading-relaxed">
            Aggregated favorability distributions across five Philippine macro-regions. All datasets undergo a mandatory verification period and primary-source audit before updating public figures.
          </p>
        </div>

        <button
          type="button"
          onClick={onSubmitPollingData}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <Plus className="w-4 h-4" />
          Submit Regional Survey Data
        </button>
      </div>

      {/* Interactive Region Explorer */}
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-md">
            {REGIONS.map((region) => (
              <button
                key={region}
                type="button"
                onClick={() => setActiveRegion(region)}
                className={`px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  activeRegion === region
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                {region}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Region Sample: n={regionSampleTotal.toLocaleString()}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setSortBy((prev) => (prev === 'support' ? 'name' : 'support'))}
              className="font-medium text-[#0B1F3A] hover:underline whitespace-nowrap shrink-0"
            >
              Sort: {sortBy === 'support' ? 'Highest Support' : 'Alphabetical'}
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-[#0B1F3A] inline-block" />
            <span>Favorable / Support (%)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-slate-300 inline-block" />
            <span>Undecided (%)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-rose-800 inline-block" />
            <span>Opposed (%)</span>
          </div>
        </div>

        {/* Stacked Horizontal Bars */}
        <div className="border border-slate-200 divide-y divide-slate-200 bg-white">
          {regionalLeaderboard.map(({ candidate, stat }) => (
            <div key={candidate.id} className="p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-[#0B1F3A]">
                    {candidate.fullName}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {candidate.position} · {candidate.party} · {stat.periodLabel} · Ref{' '}
                    <span className="font-mono">{stat.sourceAccession}</span>
                  </p>
                </div>

                <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
                  <span className="font-semibold text-[#0B1F3A]">
                    Support {stat.supportPct}%
                  </span>
                  <span className="text-slate-500">Undecided {stat.undecidedPct}%</span>
                  <span className="text-rose-800">Opposed {stat.opposedPct}%</span>
                </div>
              </div>

              <div
                className="mt-3 h-5 w-full bg-slate-100 flex overflow-hidden"
                role="img"
                aria-label={`${candidate.fullName} in ${activeRegion}: ${stat.supportPct}% support, ${stat.undecidedPct}% undecided, ${stat.opposedPct}% opposed`}
              >
                <div
                  style={{ width: `${stat.supportPct}%` }}
                  className="bg-[#0B1F3A] h-full transition-all duration-300"
                />
                <div
                  style={{ width: `${stat.undecidedPct}%` }}
                  className="bg-slate-300 h-full transition-all duration-300"
                />
                <div
                  style={{ width: `${stat.opposedPct}%` }}
                  className="bg-rose-800 h-full transition-all duration-300"
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                <span>Sample Size: n={stat.sampleSize.toLocaleString()}</span>
                <span>Margin of Error: {stat.marginOfError}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Cross-Regional Matrix */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#0B1F3A]" />
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Cross-Regional Favorability Matrix (% Support)
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-mono">Q4 2026 Verified</span>
        </div>

        <div className="overflow-x-auto border border-slate-200 bg-white">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
                <th className="py-3.5 px-4 font-semibold">Candidate</th>
                <th className="py-3.5 px-3 font-semibold text-right">NCR</th>
                <th className="py-3.5 px-3 font-semibold text-right">N/C Luzon</th>
                <th className="py-3.5 px-3 font-semibold text-right">S. Luzon & Bicol</th>
                <th className="py-3.5 px-3 font-semibold text-right">Visayas</th>
                <th className="py-3.5 px-3 font-semibold text-right">Mindanao</th>
                <th className="py-3.5 px-4 font-semibold text-right">National Mean</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {nationalAverages.map(({ candidate, avgSupport }) => {
                const byRegion = (reg: PhilippineRegion) =>
                  candidate.regionalStats.find((s) => s.region === reg)?.supportPct ?? 0;
                return (
                  <tr key={candidate.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0B1F3A]">{candidate.fullName}</div>
                      <div className="text-xs text-slate-500">{candidate.position}</div>
                    </td>
                    {REGIONS.map((reg) => {
                      const val = byRegion(reg);
                      return (
                        <td
                          key={reg}
                          className={`py-3.5 px-3 text-right font-mono tabular-nums ${
                            val >= 65
                              ? 'font-bold text-[#0B1F3A] bg-slate-100/70'
                              : 'text-slate-700'
                          }`}
                        >
                          {val}%
                        </td>
                      );
                    })}
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-[#0B1F3A]">
                      {avgSupport}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
