import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Smartphone,
  Eye,
  Star,
  Image as ImageIcon,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { CategoryPill } from '../components/ui/CategoryPill';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { TopSearchesWidget } from '../components/dashboard/TopSearchesWidget';
import { usePosts } from '../context/PostsContext';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { posts, categoriesMap, isLoading, stats, error, refetch } = usePosts();

  // Local time greeting
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning 👋';
    if (hour < 18) return 'Good afternoon 👋';
    return 'Good evening 👋';
  }, []);

  // 5 newest posts by publish_date
  const recentPosts = useMemo(() => {
    return [...posts]
      .sort((a, b) => {
        const timeA = a.publish_date ? new Date(a.publish_date).getTime() : 0;
        const timeB = b.publish_date ? new Date(b.publish_date).getTime() : 0;
        return timeB - timeA;
      })
      .slice(0, 5);
  }, [posts]);

  // Format numbers for views
  const formatViews = (val: number) => {
    return new Intl.NumberFormat('en-US').format(val);
  };

  return (
    <div className="space-y-6">
      {/* Top row:
          on the left, a muted greeting 17px, and under it the page title "Dashboard" in white 28px bold.
          On the right, a yellow button "+ Add New App" that opens /apps/new. */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-[#8A93A8] text-[17px] leading-tight font-normal">
            {greeting}
          </p>
          <h1 className="text-white text-[28px] font-bold tracking-tight mt-1 leading-tight">
            Dashboard
          </h1>
        </div>

        <div>
          <Link to="/apps/new">
            <Button variant="primary">+ Add New App</Button>
          </Link>
        </div>
      </div>

      {/* Database Error Banner */}
      {error && !isLoading && (
        <div className="app-card p-4 sm:p-5 border-[#4A1D26] bg-[#2A1118]/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="text-[#FF6B6B] shrink-0 font-bold text-sm">Notice:</div>
            <div>
              <p className="text-[#F26D6D] text-xs leading-relaxed">{error}</p>
            </div>
          </div>
          <Button variant="secondary" onClick={() => refetch()} className="shrink-0">
            Retry
          </Button>
        </div>
      )}

      {/* Three stat cards in one row (3 columns, 10px gap, each card with 16px padding)
          On wide screens, the stat cards get larger spacing (lg:gap-4) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-[10px] lg:gap-4">
        {/* Card 1: TOTAL APPS */}
        <div className="app-card p-[16px] relative flex flex-col justify-between min-h-[128px]">
          <div className="flex items-start justify-between">
            <span className="text-[#8A93A8] text-[11px] font-semibold uppercase tracking-[0.12em]">
              TOTAL APPS
            </span>
            <div className="w-[32px] h-[44px] rounded-[10px] bg-[#1A2132] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-[#8A93A8]" />
            </div>
          </div>
          <div>
            <div className="text-white text-[36px] font-bold font-mono leading-none my-1">
              {isLoading ? <Skeleton className="h-9 w-16" /> : stats.totalApps}
            </div>
            <div className="text-[#8A93A8] text-[14px]">
              {isLoading ? (
                <Skeleton className="h-4 w-20" />
              ) : (
                `${stats.featuredCount} featured`
              )}
            </div>
          </div>
        </div>

        {/* Card 2: TOTAL VIEWS */}
        <div className="app-card p-[16px] relative flex flex-col justify-between min-h-[128px]">
          <div className="flex items-start justify-between">
            <span className="text-[#8A93A8] text-[11px] font-semibold uppercase tracking-[0.12em]">
              TOTAL VIEWS
            </span>
            <div className="w-[32px] h-[44px] rounded-[10px] bg-[#1A2132] flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5 text-[#8A93A8]" />
            </div>
          </div>
          <div>
            <div className="text-white text-[36px] font-bold font-mono leading-none my-1">
              {isLoading ? (
                <Skeleton className="h-9 w-24" />
              ) : (
                formatViews(stats.totalViews)
              )}
            </div>
            <div className="text-[#8A93A8] text-[14px]">across all apps</div>
          </div>
        </div>

        {/* Card 3: FEATURED APPS */}
        <div className="app-card p-[16px] relative flex flex-col justify-between min-h-[128px]">
          <div className="flex items-start justify-between">
            <span className="text-[#8A93A8] text-[11px] font-semibold uppercase tracking-[0.12em]">
              FEATURED APPS
            </span>
            <div className="w-[32px] h-[44px] rounded-[10px] bg-[#1A2132] flex items-center justify-center shrink-0">
              <Star className="w-5 h-5 text-[#8A93A8]" />
            </div>
          </div>
          <div>
            <div className="text-white text-[36px] font-bold font-mono leading-none my-1">
              {isLoading ? (
                <Skeleton className="h-9 w-12" />
              ) : (
                stats.featuredCount
              )}
            </div>
            <div className="text-[#8A93A8] text-[14px]">pinned in app</div>
          </div>
        </div>
      </div>

      {/* Top Searched Terms from Android App Widget */}
      <TopSearchesWidget />

      {/* Under the cards, a "Recent Apps" card:
          title "Recent Apps" (18px semibold) with the muted subtitle "Latest 5 added entries",
          and a yellow "View all →" link on the right that opens /apps. */}
      <div className="app-card overflow-hidden">
        {/* Card Header */}
        <div className="p-4 sm:p-5 flex items-center justify-between border-b border-[#1E2638]">
          <div>
            <h2 className="text-white text-[18px] font-semibold tracking-tight">
              Recent Apps
            </h2>
            <p className="text-[#8A93A8] text-sm mt-0.5">
              Latest 5 added entries
            </p>
          </div>
          <Link
            to="/apps"
            className="text-[#FFD60A] text-sm font-semibold hover:underline inline-flex items-center gap-1 transition-colors"
          >
            <span>View all</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>

        {/* Table header row with columns "APP" and "CATEGORY" (12px uppercase muted) */}
        <div className="bg-[#0D1322] px-4 py-2.5 flex items-center justify-between border-b border-[#1E2638] text-[12px] font-semibold uppercase tracking-[0.12em] text-[#8A93A8]">
          <span>APP</span>
          <span className="text-right">CATEGORY</span>
        </div>

        {/* 5 newest posts list */}
        <div className="divide-y divide-[#1E2638]">
          {isLoading ? (
            // Skeleton rows
            Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-[72px] flex items-center px-4 justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Skeleton className="w-[44px] h-[28px] rounded-[6px] shrink-0" />
                  <Skeleton className="h-5 w-48 sm:w-64" />
                </div>
                <Skeleton className="h-6 w-24 rounded-full shrink-0" />
              </div>
            ))
          ) : recentPosts.length === 0 ? (
            <div className="p-8 text-center">
              <EmptyState
                title="No recent apps"
                description="Create your first entry to see it listed here."
                action={
                  <Link to="/apps/new">
                    <Button variant="primary">+ Add App</Button>
                  </Link>
                }
              />
            </div>
          ) : (
            recentPosts.map((post) => {
              const categoryName = post.category_id
                ? categoriesMap[post.category_id] || 'General'
                : 'General';

              return (
                <div
                  key={post.id}
                  onClick={() => navigate(`/apps/${post.id}/edit`)}
                  className="h-[72px] flex items-center px-4 justify-between gap-4 hover:bg-[#161D30]/60 active:bg-[#161D30] transition-colors cursor-pointer group"
                >
                  {/* Left: Thumbnail 44x28px (radius 6px, object-fit cover) + Title in white 15px */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-[44px] h-[28px] rounded-[6px] bg-[#1A2132] border border-[#252D42] shrink-0 overflow-hidden flex items-center justify-center">
                      {post.thumbnail_url ? (
                        <img
                          src={post.thumbnail_url}
                          alt={post.title}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            // Fallback to neutral tile icon on image error
                            (e.currentTarget as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5 text-[#5A6378]" />
                      )}
                    </div>
                    <span className="text-white text-[15px] font-medium truncate group-hover:text-[#FFD60A] transition-colors">
                      {post.title}
                    </span>
                  </div>

                  {/* Right: Category pill */}
                  <div className="shrink-0">
                    <CategoryPill
                      name={categoryName}
                      id={post.category_id || post.id}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
