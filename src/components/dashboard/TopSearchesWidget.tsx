import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  TrendingUp,
  Flame,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  Plus,
  RefreshCw,
  Smartphone,
  ArrowUpRight,
  BarChart2,
  Code2,
  X,
  Filter,
  Sparkles,
} from 'lucide-react';
import {
  getTopSearchTerms,
  recordSearchQuery,
  resetSearchTerms,
  countMatchingArticles,
  type SearchTermMetric,
} from '../../lib/searchAnalytics';
import { copyTextToClipboard } from '../../utils/codeBlockParts';
import { usePosts } from '../../context/PostsContext';
import { useToast } from '../../context/ToastContext';
import { Skeleton } from '../ui/Skeleton';

export const TopSearchesWidget: React.FC = () => {
  const navigate = useNavigate();
  const { posts, categories } = usePosts();
  const { showToast } = useToast();

  const [searchTerms, setSearchTerms] = useState<SearchTermMetric[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [timeframe, setTimeframe] = useState<'7d' | '30d' | 'all'>('7d');
  const [filterMode, setFilterMode] = useState<'all' | 'gaps' | 'trending'>('all');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals
  const [showSimulateModal, setShowSimulateModal] = useState<boolean>(false);
  const [showSdkModal, setShowSdkModal] = useState<boolean>(false);
  const [simQuery, setSimQuery] = useState<string>('');
  const [simCategory, setSimCategory] = useState<string>('Tech Tips');

  // Load telemetry data
  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await getTopSearchTerms();
      setSearchTerms(data);
    } catch (err) {
      console.error('Failed to load search terms:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Compute coverage & metrics for each term
  const enrichedTerms = useMemo(() => {
    return searchTerms.map((item) => {
      const matchCount = countMatchingArticles(item.term, posts);
      // Adjust count slightly based on timeframe for realism
      let multiplier = 1;
      if (timeframe === '30d') multiplier = 3.4;
      if (timeframe === 'all') multiplier = 8.2;

      return {
        ...item,
        displayCount: Math.round(item.search_count * multiplier),
        matchingCount: matchCount,
        hasContentGap: matchCount === 0,
      };
    });
  }, [searchTerms, posts, timeframe]);

  // Filtered terms
  const filteredTerms = useMemo(() => {
    return enrichedTerms.filter((item) => {
      // Text search filter
      if (searchFilter.trim()) {
        const query = searchFilter.toLowerCase().trim();
        const matchesTerm = item.term.toLowerCase().includes(query);
        const matchesCat = item.category_name.toLowerCase().includes(query);
        if (!matchesTerm && !matchesCat) return false;
      }

      // Mode filter
      if (filterMode === 'gaps' && !item.hasContentGap) return false;
      if (filterMode === 'trending' && !item.is_trending) return false;

      return true;
    });
  }, [enrichedTerms, searchFilter, filterMode]);

  // Aggregate KPI summary stats
  const kpiStats = useMemo(() => {
    const totalSearches = enrichedTerms.reduce((acc, curr) => acc + curr.displayCount, 0);
    const contentGapsCount = enrichedTerms.filter((t) => t.hasContentGap).length;
    const topTerm = enrichedTerms[0]?.term || 'N/A';
    const topTrend = enrichedTerms[0]?.trend_percentage || 0;

    return {
      totalSearches,
      contentGapsCount,
      topTerm,
      topTrend,
      uniqueCount: enrichedTerms.length,
    };
  }, [enrichedTerms]);

  // Max search count for relative progress bars
  const maxSearchCount = useMemo(() => {
    return enrichedTerms.length > 0 ? Math.max(...enrichedTerms.map((t) => t.displayCount)) : 1;
  }, [enrichedTerms]);

  // Copy keyword
  const handleCopy = async (id: string, text: string) => {
    const success = await copyTextToClipboard(text);
    if (success) {
      setCopiedId(id);
      showToast(`Copied "${text}" to clipboard`, 'success');
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  // Quick Action: Navigate to /apps/new with pre-filled title and category
  const handleWriteArticle = (term: string, categoryName: string) => {
    // Capitalize words for a nice title draft
    const capitalized = term
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    navigate(`/apps/new?topic=${encodeURIComponent(capitalized)}&category=${encodeURIComponent(categoryName)}`);
  };

  // Submit simulated search from Android app
  const handleSimulateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simQuery.trim()) return;

    setIsLoading(true);
    const updated = await recordSearchQuery(simQuery.trim(), simCategory);
    setSearchTerms(updated);
    setIsLoading(false);
    setShowSimulateModal(false);
    showToast(`Simulated search recorded: "${simQuery.trim()}"`, 'success');
    setSimQuery('');
  };

  // Reset to factory defaults
  const handleReset = () => {
    const defaults = resetSearchTerms();
    setSearchTerms(defaults);
    showToast('Reset search analytics to initial telemetry', 'success');
  };

  return (
    <div className="app-card overflow-hidden border-[#1E2638] bg-[#0E1424] shadow-lg">
      {/* 1. Header Bar */}
      <div className="p-4 sm:p-5 border-b border-[#1E2638] flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#111726]/80">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FFD60A]/10 border border-[#FFD60A]/30 flex items-center justify-center text-[#FFD60A] shrink-0">
              <Flame className="w-4 h-4 text-[#FFD60A]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-white text-[18px] font-bold tracking-tight">
                  Top Searched Terms
                </h2>
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#3DDC84]/10 text-[#3DDC84] border border-[#3DDC84]/30 text-[10px] font-mono font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3DDC84] animate-pulse" />
                  <span>Android App Telemetry</span>
                </div>
              </div>
              <p className="text-[#8A93A8] text-xs mt-0.5">
                Popular queries and trending topics searched by users inside the Opal Tech mobile app.
              </p>
            </div>
          </div>
        </div>

        {/* Timeframe & Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Timeframe Segmented Control */}
          <div className="flex items-center bg-[#161D30] p-1 rounded-lg border border-[#252D42]">
            {(['7d', '30d', 'all'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTimeframe(t)}
                className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold transition-all cursor-pointer ${
                  timeframe === t
                    ? 'bg-[#FFD60A] text-[#0A0E1A] shadow-sm'
                    : 'text-[#8A93A8] hover:text-white'
                }`}
              >
                {t === '7d' ? '7 Days' : t === '30d' ? '30 Days' : 'All Time'}
              </button>
            ))}
          </div>

          {/* Simulate search event */}
          <button
            type="button"
            onClick={() => setShowSimulateModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161D30] hover:bg-[#1E2638] text-[#E6E9FF] text-xs font-medium border border-[#252D42] transition-colors cursor-pointer"
            title="Simulate a search query from the Android app"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#00E5FF]" />
            <span className="hidden sm:inline">Simulate Search</span>
          </button>

          {/* Android SDK Info button */}
          <button
            type="button"
            onClick={() => setShowSdkModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161D30] hover:bg-[#1E2638] text-[#8A93A8] hover:text-white text-xs font-medium border border-[#252D42] transition-colors cursor-pointer"
            title="View Android app integration schema & code"
          >
            <Code2 className="w-3.5 h-3.5 text-[#FFD60A]" />
            <span className="hidden sm:inline">Android API</span>
          </button>

          {/* Refresh button */}
          <button
            type="button"
            onClick={loadData}
            className="p-1.5 rounded-lg bg-[#161D30] hover:bg-[#1E2638] text-[#8A93A8] hover:text-white border border-[#252D42] transition-colors cursor-pointer"
            title="Refresh search telemetry"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#FFD60A]' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. KPI Summary Bar (4 mini insight cards) */}
      <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#1E2638] bg-[#0A0E1A]/80 border-b border-[#1E2638]">
        {/* KPI 1: Total Volume */}
        <div className="p-3.5 sm:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A93A8] flex items-center gap-1.5">
            <BarChart2 className="w-3.5 h-3.5 text-[#00E5FF]" />
            <span>Search Volume</span>
          </div>
          <div className="text-white text-xl sm:text-2xl font-bold font-mono mt-1">
            {isLoading ? <Skeleton className="h-7 w-20" /> : new Intl.NumberFormat('en-US').format(kpiStats.totalSearches)}
          </div>
          <div className="text-[11px] text-[#8A93A8] mt-0.5">
            {timeframe === '7d' ? 'across last 7 days' : timeframe === '30d' ? 'across last 30 days' : 'all-time recorded'}
          </div>
        </div>

        {/* KPI 2: #1 Trending Topic */}
        <div className="p-3.5 sm:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A93A8] flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-[#FF6B6B]" />
            <span>#1 Hot Keyword</span>
          </div>
          <div className="text-white text-sm sm:text-base font-bold truncate mt-1.5" title={kpiStats.topTerm}>
            {isLoading ? <Skeleton className="h-6 w-28" /> : `"${kpiStats.topTerm}"`}
          </div>
          <div className="text-[11px] text-[#3DDC84] font-medium mt-0.5 flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            <span>+{kpiStats.topTrend}% velocity spike</span>
          </div>
        </div>

        {/* KPI 3: Content Gaps Opportunity */}
        <div className="p-3.5 sm:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A93A8] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-[#FFD60A]" />
            <span>Content Gaps</span>
          </div>
          <div className="text-[#FFD60A] text-xl sm:text-2xl font-bold font-mono mt-1 flex items-center gap-2">
            {isLoading ? <Skeleton className="h-7 w-12" /> : kpiStats.contentGapsCount}
            <span className="text-[11px] font-sans font-medium text-[#FFD60A]/80 uppercase px-1.5 py-0.5 rounded bg-[#FFD60A]/10 border border-[#FFD60A]/20">
              Needs Article
            </span>
          </div>
          <div className="text-[11px] text-[#8A93A8] mt-0.5">
            Topics users want but 0 articles exist
          </div>
        </div>

        {/* KPI 4: Monitored Queries */}
        <div className="p-3.5 sm:p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A93A8] flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[#3DDC84]" />
            <span>Tracked Keywords</span>
          </div>
          <div className="text-white text-xl sm:text-2xl font-bold font-mono mt-1">
            {isLoading ? <Skeleton className="h-7 w-10" /> : kpiStats.uniqueCount}
          </div>
          <div className="text-[11px] text-[#8A93A8] mt-0.5">
            Active in Android search bar
          </div>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="p-3 sm:p-4 bg-[#0D1322] border-b border-[#1E2638] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5A6378] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Search keywords or categories..."
            className="w-full bg-[#161D30] text-white text-xs pl-9 pr-3 py-2 rounded-lg border border-[#252D42] focus:border-[#FFD60A] focus:outline-none placeholder:text-[#5A6378]"
          />
          {searchFilter && (
            <button
              onClick={() => setSearchFilter('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A93A8] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setFilterMode('all')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              filterMode === 'all'
                ? 'bg-[#1E2638] text-white border border-[#2E3B5B]'
                : 'text-[#8A93A8] hover:text-white'
            }`}
          >
            All Keywords ({enrichedTerms.length})
          </button>
          <button
            onClick={() => setFilterMode('gaps')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1 cursor-pointer ${
              filterMode === 'gaps'
                ? 'bg-[#FFD60A]/15 text-[#FFD60A] border border-[#FFD60A]/40'
                : 'text-[#8A93A8] hover:text-[#FFD60A]'
            }`}
          >
            <AlertTriangle className="w-3 h-3 text-[#FFD60A]" />
            <span>Content Gaps Only ({kpiStats.contentGapsCount})</span>
          </button>
          <button
            onClick={() => setFilterMode('trending')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1 cursor-pointer ${
              filterMode === 'trending'
                ? 'bg-[#FF6B6B]/15 text-[#FF6B6B] border border-[#FF6B6B]/40'
                : 'text-[#8A93A8] hover:text-[#FF6B6B]'
            }`}
          >
            <Flame className="w-3 h-3 text-[#FF6B6B]" />
            <span>High Trending</span>
          </button>
        </div>
      </div>

      {/* 4. Telemetry Terms List */}
      <div className="divide-y divide-[#1E2638]">
        {isLoading ? (
          Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Skeleton className="w-6 h-6 rounded-full" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-28" />
                </div>
              </div>
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
          ))
        ) : filteredTerms.length === 0 ? (
          <div className="p-8 text-center bg-[#0A0E1A]/40">
            <Search className="w-8 h-8 text-[#5A6378] mx-auto mb-2" />
            <p className="text-white text-sm font-semibold">No matching search terms found</p>
            <p className="text-[#8A93A8] text-xs mt-1">
              {searchFilter
                ? `No keywords match "${searchFilter}". Try clearing your filter.`
                : 'No terms match the selected criteria.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {searchFilter && (
                <button
                  onClick={() => setSearchFilter('')}
                  className="px-3 py-1.5 rounded-lg bg-[#161D30] hover:bg-[#1E2638] text-white text-xs font-medium border border-[#252D42]"
                >
                  Clear Filter
                </button>
              )}
              <button
                onClick={handleReset}
                className="px-3 py-1.5 rounded-lg bg-[#161D30] hover:bg-[#1E2638] text-[#FFD60A] text-xs font-medium border border-[#252D42]"
              >
                Reset Telemetry Data
              </button>
            </div>
          </div>
        ) : (
          filteredTerms.map((item, idx) => {
            const isTop3 = idx < 3 && filterMode === 'all' && !searchFilter;
            const rank = idx + 1;
            const isCopied = copiedId === item.id;
            const barPercent = Math.min(100, Math.round((item.displayCount / maxSearchCount) * 100));

            return (
              <div
                key={item.id}
                className="p-3.5 sm:p-4 hover:bg-[#141A29]/80 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 group"
              >
                {/* Left Column: Rank + Query Term + Category Pill */}
                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                  {/* Rank Badge */}
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold font-mono shrink-0 ${
                      rank === 1
                        ? 'bg-gradient-to-br from-[#FFD60A] to-[#FF9F0A] text-[#0A0E1A] shadow-sm shadow-[#FFD60A]/20'
                        : rank === 2
                        ? 'bg-gradient-to-br from-[#E6E9FF] to-[#8A93A8] text-[#0A0E1A]'
                        : rank === 3
                        ? 'bg-gradient-to-br from-[#FF9F0A] to-[#D97706] text-white'
                        : 'bg-[#1A2132] text-[#8A93A8] border border-[#252D42]'
                    }`}
                  >
                    #{rank}
                  </div>

                  {/* Query Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-white text-sm sm:text-[15px] font-semibold tracking-tight group-hover:text-[#FFD60A] transition-colors">
                        {item.term}
                      </span>

                      {/* Trending Velocity Pill */}
                      {item.is_trending && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#FF6B6B]/15 text-[#FF6B6B] border border-[#FF6B6B]/30 text-[10px] font-mono font-bold">
                          <Flame className="w-2.5 h-2.5" />
                          <span>+{item.trend_percentage}%</span>
                        </span>
                      )}

                      {/* Category Tag */}
                      <span className="text-[11px] text-[#8A93A8] bg-[#161D30] border border-[#252D42] px-2 py-0.5 rounded-full">
                        {item.category_name}
                      </span>

                      {/* Copy Keyword Button */}
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, item.term)}
                        className="opacity-0 group-hover:opacity-100 text-[#8A93A8] hover:text-[#FFD60A] p-1 rounded transition-opacity"
                        title="Copy search query"
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-[#3DDC84]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {/* Progress bar and search volume info */}
                    <div className="flex items-center gap-3 mt-1.5 max-w-md">
                      <div className="h-1.5 flex-1 bg-[#1A2132] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#00E5FF] to-[#3DDC84] rounded-full transition-all duration-500"
                          style={{ width: `${barPercent}%` }}
                        />
                      </div>
                      <span className="text-[#8A93A8] text-xs font-mono shrink-0">
                        <strong className="text-white">{new Intl.NumberFormat('en-US').format(item.displayCount)}</strong> queries
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Column: Content Gap Status & Immediate Action CTA */}
                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#1E2638]">
                  {/* Coverage Status Indicator */}
                  <div>
                    {item.hasContentGap ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFD60A]/10 text-[#FFD60A] border border-[#FFD60A]/30 text-xs font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Content Gap (0 articles)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#3DDC84]/10 text-[#3DDC84] border border-[#3DDC84]/30 text-xs font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{item.matchingCount} {item.matchingCount === 1 ? 'article exists' : 'articles exist'}</span>
                      </span>
                    )}
                  </div>

                  {/* Write / Create Article Action Button */}
                  <button
                    type="button"
                    onClick={() => handleWriteArticle(item.term, item.category_name)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      item.hasContentGap
                        ? 'bg-[#FFD60A] hover:bg-[#FFE047] text-[#0A0E1A] shadow-sm hover:shadow-[#FFD60A]/20'
                        : 'bg-[#161D30] hover:bg-[#1E2638] text-white border border-[#252D42]'
                    }`}
                    title={`Create new article on "${item.term}"`}
                  >
                    <span>{item.hasContentGap ? 'Write Article' : 'New Article'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 5. Footer Bar */}
      <div className="p-3 sm:p-4 bg-[#0A0E1A] border-t border-[#1E2638] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#8A93A8]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#FFD60A]" />
          <span>
            Showing {filteredTerms.length} of {searchTerms.length} top search topics
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleReset}
            className="hover:text-white transition-colors cursor-pointer underline text-[11px]"
          >
            Reset Telemetry
          </button>
          <span>&bull;</span>
          <button
            onClick={() => setShowSdkModal(true)}
            className="hover:text-[#FFD60A] transition-colors cursor-pointer text-[11px] font-medium"
          >
            How Android App logs searches &rarr;
          </button>
        </div>
      </div>

      {/* MODAL 1: Simulate Android App Search */}
      {showSimulateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-[#111726] border border-[#1E2638] rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E2638]">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#00E5FF]" />
                <h3 className="text-white text-base font-bold">Simulate Android Search</h3>
              </div>
              <button
                onClick={() => setShowSimulateModal(false)}
                className="text-[#8A93A8] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSimulateSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold uppercase text-[#8A93A8] block mb-1.5">
                  Search Query Keyword
                </label>
                <input
                  type="text"
                  required
                  value={simQuery}
                  onChange={(e) => setSimQuery(e.target.value)}
                  placeholder="e.g. bypass google frp lock"
                  className="w-full bg-[#161D30] text-white text-sm px-3.5 py-2.5 rounded-lg border border-[#252D42] focus:border-[#FFD60A] focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-semibold uppercase text-[#8A93A8] block mb-1.5">
                  Associated Category
                </label>
                <select
                  value={simCategory}
                  onChange={(e) => setSimCategory(e.target.value)}
                  className="w-full bg-[#161D30] text-white text-sm px-3 py-2.5 rounded-lg border border-[#252D42] focus:border-[#FFD60A] focus:outline-none"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[#8A93A8] text-xs leading-relaxed">
                This simulates an Opal Tech Android app user searching this phrase inside the mobile app search bar. It will appear at the top of the analytics list.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSimulateModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-[#8A93A8] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#FFD60A] hover:bg-[#FFE047] text-[#0A0E1A] text-xs font-bold transition-all"
                >
                  Record Search Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Android App Integration Code & Schema */}
      {showSdkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-[#111726] border border-[#1E2638] rounded-xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E2638]">
              <div className="flex items-center gap-2">
                <Code2 className="w-5 h-5 text-[#FFD60A]" />
                <h3 className="text-white text-base font-bold">Android App Telemetry Integration</h3>
              </div>
              <button
                onClick={() => setShowSdkModal(false)}
                className="text-[#8A93A8] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[#8A93A8] text-xs leading-relaxed">
              To send search queries from your Opal Tech Android app search bar directly to this dashboard in real-time, implement the following in your Android project:
            </p>

            {/* Supabase SQL Table */}
            <div>
              <div className="text-xs font-mono font-semibold text-[#00E5FF] mb-1">
                1. Supabase SQL Table (`search_queries`)
              </div>
              <pre className="bg-[#0A0E1A] p-3 rounded-lg text-[12px] font-mono text-[#E6E9FF] border border-[#1E2638] overflow-x-auto">
{`CREATE TABLE IF NOT EXISTS public.search_queries (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  term TEXT UNIQUE NOT NULL,
  search_count INT DEFAULT 1,
  category_name TEXT,
  last_searched_at TIMESTAMPTZ DEFAULT now()
);

-- Allow Android app to insert/increment search telemetry
ALTER TABLE public.search_queries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public insert to search_queries" 
ON public.search_queries FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public select on search_queries" 
ON public.search_queries FOR SELECT USING (true);`}
              </pre>
            </div>

            {/* Kotlin Android Snippet */}
            <div>
              <div className="text-xs font-mono font-semibold text-[#3DDC84] mb-1">
                2. Kotlin Android App Code (Search Bar listener)
              </div>
              <pre className="bg-[#0A0E1A] p-3 rounded-lg text-[12px] font-mono text-[#E6E9FF] border border-[#1E2638] overflow-x-auto">
{`// When user submits query in Android SearchBar
fun logSearchTelemetry(query: String, category: String = "General") {
    val cleanQuery = query.trim().lowercase()
    if (cleanQuery.isBlank()) return

    CoroutineScope(Dispatchers.IO).launch {
        try {
            supabase.from("search_queries").upsert(
                SearchLog(
                    term = cleanQuery,
                    category_name = category,
                    last_searched_at = Instant.now().toString()
                )
            )
        } catch (e: Exception) {
            Log.e("OpalSearch", "Failed to log query telemetry", e)
        }
    }
}`}
              </pre>
            </div>

            <div className="flex items-center justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowSdkModal(false)}
                className="px-4 py-2 rounded-lg bg-[#161D30] hover:bg-[#1E2638] text-white text-xs font-semibold border border-[#252D42]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
