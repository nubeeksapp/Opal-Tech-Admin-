import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  ChevronDown,
  RotateCcw,
  Eye,
  Pencil,
  Trash2,
  AlertTriangle,
  Image as ImageIcon,
  X,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { CategoryPill } from '../components/ui/CategoryPill';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { usePosts } from '../context/PostsContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { normalizeCategoryId } from '../lib/supabase';
import type { Post, Category } from '../types/database';

export const ManageAppsPage: React.FC = () => {
  const navigate = useNavigate();
  const { posts, categories, categoriesMap, isLoading, error, refetch, deleteApp } = usePosts();
  const { isAdmin, authorizeAsAdmin } = useAuth();
  const { showToast } = useToast();

  // Admin authorization modal state
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState('nbekele79@gmail.com');
  const [adminModalError, setAdminModalError] = useState<string | null>(null);

  // Filters state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Deletion modal state
  const [postToDelete, setPostToDelete] = useState<Post | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Filtered & sorted posts (sort by publish_date, newest first)
  const filteredPosts = useMemo(() => {
    return posts
      .filter((post) => {
        // Search by title and summary
        const query = searchTerm.trim().toLowerCase();
        const matchesQuery =
          !query ||
          (post.title && post.title.toLowerCase().includes(query)) ||
          (post.summary && post.summary.toLowerCase().includes(query));

        // Category filter (supports exact and normalized IDs)
        const matchesCat =
          !selectedCategory ||
          post.category_id === selectedCategory ||
          normalizeCategoryId(post.category_id) === selectedCategory;

        return matchesQuery && matchesCat;
      })
      .sort((a, b) => {
        const timeA = a.publish_date ? new Date(a.publish_date).getTime() : 0;
        const timeB = b.publish_date ? new Date(b.publish_date).getTime() : 0;
        return timeB - timeA;
      });
  }, [posts, searchTerm, selectedCategory]);

  // Handle manual refresh button
  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refetch();
      showToast('App catalog synchronized', 'info');
    } catch {
      showToast('Failed to refresh data', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Format date helper: "Jul 25, 2026" and "14:30:00"
  const formatDateAndTime = (dateStr: string | null) => {
    if (!dateStr) return { date: '—', time: '—' };
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return { date: dateStr, time: '—' };
      const dateFormatted = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const pad = (n: number) => String(n).padStart(2, '0');
      const timeFormatted = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      return { date: dateFormatted, time: timeFormatted };
    } catch {
      return { date: '—', time: '—' };
    }
  };

  // Execute deletion
  const handleConfirmDelete = async () => {
    if (!postToDelete) return;
    if (!isAdmin) {
      showToast('Permission denied: Only admin (nbekele79@gmail.com) can remove apps.', 'error');
      setPostToDelete(null);
      return;
    }
    setIsDeleting(true);

    try {
      const res = await deleteApp(postToDelete.id);
      if (res.success) {
        showToast(`"${postToDelete.title}" deleted successfully`, 'success');
        setPostToDelete(null);
      } else {
        showToast(res.error || 'Failed to delete app', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Error executing delete operation', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleClearFilters = () => {
    setSearchTerm('');
    setSelectedCategory('');
  };

  return (
    <div className="space-y-6">
      {/* Header:
          title "Manage Apps" (28px bold white) with the muted line "{filtered} of {total} apps" below it,
          and a yellow "+ Add App" button on the right. */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-white text-[28px] font-bold tracking-tight leading-tight">
            Manage Apps
          </h1>
          <p className="text-[#8A93A8] text-sm mt-1">
            {isLoading
              ? 'Loading catalog...'
              : `${filteredPosts.length} of ${posts.length} apps`}
          </p>
        </div>

        <div>
          <Link to="/apps/new">
            <Button variant="primary">+ Add App</Button>
          </Link>
        </div>
      </div>

      {/* Guest Mode Notice */}
      {!isAdmin && (
        <div className="app-card p-4 border-[#252D42] bg-[#111726] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-[#FFD60A] shrink-0" />
            <p className="text-[#8A93A8]">
              <span className="text-white font-semibold">Viewing as Guest:</span> Direct entry is enabled. You can browse all apps, but only <span className="text-[#FFD60A] font-semibold">nbekele79@gmail.com</span> is authorized to upload, edit, or remove content.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setAdminModalError(null);
              setShowAdminModal(true);
            }}
            className="px-3.5 py-1.5 rounded-[8px] bg-[#1A237E] hover:bg-[#283593] border border-[#3949AB] text-[#FFD60A] text-xs font-semibold shrink-0 cursor-pointer transition-colors"
          >
            I am nbekele79@gmail.com
          </button>
        </div>
      )}

      {/* Filter card (background #111726, radius 16px, padding 16px) */}
      <div className="app-card p-[16px] space-y-3">
        {/* Full-width search input with a magnifier icon and placeholder "Search apps..." */}
        <div className="relative w-full">
          <Search className="w-5 h-5 text-[#5A6378] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search apps..."
            className="custom-input w-full pl-11 pr-10"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5A6378] hover:text-white transition-colors p-1"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Row with Category select and Refresh button */}
        <div className="flex items-center gap-3">
          {/* Category Select (width about 160px) */}
          <div className="relative w-[170px] sm:w-[190px]">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-[#0D1220] border border-[#252D42] rounded-[10px] h-[44px] text-[15px] text-white pl-3.5 pr-9 appearance-none cursor-pointer focus:border-[#FFD60A] focus:outline-none transition-colors"
            >
              <option value="">All categories</option>
              {categories
                .filter((cat) => ['opal_tech', 'tech_tips', 'online_jobs', 'app_review'].includes(normalizeCategoryId(cat.id || cat.name)))
                .reduce<Category[]>((acc, current) => {
                  const norm = normalizeCategoryId(current.id || current.name);
                  if (!acc.some((c) => normalizeCategoryId(c.id || c.name) === norm)) {
                    acc.push({ ...current, id: norm });
                  }
                  return acc;
                }, [])
                .map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[#8A93A8] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Square icon button (refresh icon, 44px) that refetches data and spins while loading */}
          <button
            onClick={handleRefresh}
            disabled={isLoading || isRefreshing}
            className="w-[44px] h-[44px] rounded-[10px] bg-[#0D1220] border border-[#252D42] text-[#8A93A8] hover:text-white hover:border-[#1E2638] flex items-center justify-center cursor-pointer transition-colors focus-ring-accent disabled:opacity-60 shrink-0"
            aria-label="Refresh apps catalog"
            title="Refresh apps"
          >
            <RotateCcw
              className={`w-5 h-5 ${
                isLoading || isRefreshing ? 'animate-spin text-[#FFD60A]' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Error State with Retry Button */}
      {error && !isLoading && (
        <div className="app-card p-6 border-[#4A1D26] bg-[#2A1118]/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#FF6B6B] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-white font-semibold text-sm">Failed to connect to database</h3>
              <p className="text-[#F26D6D] text-xs mt-0.5">{error}</p>
            </div>
          </div>
          <Button variant="secondary" onClick={handleRefresh}>
            Retry
          </Button>
        </div>
      )}

      {/* Table card with a sticky header row, horizontally scrollable on small screens (minimum table width 900px) */}
      <div className="app-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            {/* Sticky Header Row:
                Columns: APP, CATEGORY, YEAR, VIEWS, FEATURED, DATE ADDED, ACTIONS */}
            <thead>
              <tr className="bg-[#0D1322] border-b border-[#1E2638] text-[12px] font-semibold uppercase tracking-[0.12em] text-[#8A93A8]">
                <th className="py-3 px-4 w-[34%]">APP</th>
                <th className="py-3 px-4 w-[14%]">CATEGORY</th>
                <th className="py-3 px-4 w-[8%]">YEAR</th>
                <th className="py-3 px-4 w-[10%]">VIEWS</th>
                <th className="py-3 px-4 w-[10%]">FEATURED</th>
                <th className="py-3 px-4 w-[12%]">DATE ADDED</th>
                <th className="py-3 px-4 w-[12%] text-right">ACTIONS</th>
              </tr>
            </thead>

            {/* Table Rows: about 68px tall with 1px dividers */}
            <tbody className="divide-y divide-[#1E2638]">
              {isLoading ? (
                // Skeleton Rows
                Array.from({ length: 6 }).map((_, index) => (
                  <tr key={index} className="h-[68px]">
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-3">
                        <Skeleton className="w-[52px] h-[36px] rounded-[6px] shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <Skeleton className="h-4 w-44" />
                          <Skeleton className="h-3 w-56" />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <Skeleton className="h-6 w-24 rounded-full" />
                    </td>
                    <td className="px-4 py-2">
                      <Skeleton className="h-4 w-12" />
                    </td>
                    <td className="px-4 py-2">
                      <Skeleton className="h-4 w-16" />
                    </td>
                    <td className="px-4 py-2">
                      <Skeleton className="h-4 w-10" />
                    </td>
                    <td className="px-4 py-2">
                      <div className="space-y-1">
                        <Skeleton className="h-3.5 w-20" />
                        <Skeleton className="h-3 w-16" />
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <Skeleton className="h-[34px] w-16 rounded-[8px]" />
                        <Skeleton className="h-[34px] w-16 rounded-[8px]" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : filteredPosts.length === 0 ? (
                // Empty State ("No apps found") with clear-filters button
                <tr>
                  <td colSpan={7} className="p-8 text-center">
                    <EmptyState
                      title="No apps found"
                      description={
                        searchTerm || selectedCategory
                          ? 'No applications match your active search or category filters.'
                          : 'Your public.posts catalog is currently empty. Add your first app!'
                      }
                      action={
                        searchTerm || selectedCategory ? (
                          <Button variant="secondary" onClick={handleClearFilters}>
                            Clear filters
                          </Button>
                        ) : (
                          <Link to="/apps/new">
                            <Button variant="primary">+ Add App</Button>
                          </Link>
                        )
                      }
                    />
                  </td>
                </tr>
              ) : (
                filteredPosts.map((post) => {
                  const categoryName = post.category_id
                    ? categoriesMap[post.category_id] || 'General'
                    : 'General';

                  const { date, time } = formatDateAndTime(post.publish_date);

                  return (
                    <tr
                      key={post.id}
                      className="h-[68px] hover:bg-[#161D30]/60 transition-colors group"
                    >
                      {/* APP: thumbnail 52x36px, title in white 16px medium, summary in muted 14px */}
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-[52px] h-[36px] rounded-[6px] bg-[#1A2132] border border-[#252D42] shrink-0 overflow-hidden flex items-center justify-center">
                            {post.thumbnail_url ? (
                              <img
                                src={post.thumbnail_url}
                                alt={post.title}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  (e.currentTarget as HTMLElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-[#5A6378]" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-white text-[16px] font-medium truncate leading-snug">
                              {post.title}
                            </div>
                            <div className="text-[#8A93A8] text-[14px] truncate leading-snug">
                              {post.summary || 'No summary available'}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* CATEGORY: pill as defined in design system */}
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <CategoryPill
                          name={categoryName}
                          id={post.category_id || post.id}
                        />
                      </td>

                      {/* YEAR: value in white 16px */}
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="text-white text-[16px] font-mono">
                          {post.year || '—'}
                        </span>
                      </td>

                      {/* VIEWS: eye icon in muted color and view_count in white */}
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-white text-[15px] font-mono">
                          <Eye className="w-4 h-4 text-[#8A93A8]" />
                          <span>{Number(post.view_count ?? post.views_count ?? 0).toLocaleString()}</span>
                        </div>
                      </td>

                      {/* FEATURED: "Yes" in yellow bold when is_featured is true, otherwise "No" in faint color */}
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {post.is_featured ? (
                          <span className="text-[#FFD60A] font-bold text-[14px]">
                            Yes
                          </span>
                        ) : (
                          <span className="text-[#5A6378] font-normal text-[14px]">
                            No
                          </span>
                        )}
                      </td>

                      {/* DATE ADDED: date in white, time under it in JetBrains Mono, muted, HH:mm:ss */}
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="text-white text-[14px] font-medium leading-tight">
                          {date}
                        </div>
                        <div className="text-[#8A93A8] text-[12px] font-mono leading-tight mt-0.5">
                          {time}
                        </div>
                      </td>

                      {/* ACTIONS: navy "Edit" button with pencil icon, danger "Delete" button with trash icon, 8px gap */}
                      <td className="px-4 py-2.5 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-2">
                          {/* Navy Edit Button */}
                          <button
                            onClick={() => navigate(`/apps/${post.id}/edit`)}
                            className="h-[34px] px-3 rounded-[8px] bg-[#111A5E] border border-[#1E2A80] text-[#E6E9FF] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#162277] transition-colors focus-ring-accent cursor-pointer"
                            title="Edit app"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          {/* Danger Delete Button */}
                          <button
                            onClick={() => {
                              if (!isAdmin) {
                                showToast('Permission denied: Only admin (nbekele79@gmail.com) can remove apps.', 'error');
                                return;
                              }
                              setPostToDelete(post);
                            }}
                            className={`h-[34px] px-3 rounded-[8px] bg-[#2A1118] border border-[#4A1D26] text-[#F26D6D] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#381620] transition-colors focus-ring-accent cursor-pointer ${
                              !isAdmin ? 'opacity-50' : ''
                            }`}
                            title={!isAdmin ? 'Only admin (nbekele79@gmail.com) can remove apps' : 'Delete app'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal:
          centered confirmation dialog: title "Delete this app?",
          the post title in the body, and the warning
          "This removes it from the Android app immediately. This cannot be undone."
          with a navy "Cancel" button and a red "Delete" button. */}
      {postToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="app-card w-full max-w-[420px] p-6 shadow-2xl border-[#252D42] space-y-4">
            {/* Dialog Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#2A1118] border border-[#4A1D26] flex items-center justify-center text-[#FF6B6B]">
                  <Trash2 className="w-4 h-4" />
                </div>
                <h3 className="text-white text-lg font-bold">
                  Delete this app?
                </h3>
              </div>
              <button
                onClick={() => setPostToDelete(null)}
                className="text-[#8A93A8] hover:text-white p-1 rounded-md transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Dialog Body */}
            <div className="space-y-2 text-sm text-[#8A93A8] leading-relaxed">
              <p>
                Are you sure you want to delete{' '}
                <strong className="text-white font-semibold">
                  "{postToDelete.title}"
                </strong>
                ?
              </p>
              <p className="text-[#FF6B6B] text-xs bg-[#2A1118]/80 p-2.5 rounded-lg border border-[#4A1D26]/80">
                This removes it from the Android app immediately. This cannot be undone.
              </p>
            </div>

            {/* Dialog Actions: Navy "Cancel" button and Red "Delete" button */}
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                variant="secondary"
                onClick={() => setPostToDelete(null)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmDelete}
                isLoading={isDeleting}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Authorization Modal */}
      {showAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="app-card w-full max-w-[420px] p-6 shadow-2xl border-[#252D42] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#111A5E] border border-[#1E2A80] flex items-center justify-center text-[#FFD60A]">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <h3 className="text-white text-lg font-bold">Admin Authorization</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="text-[#8A93A8] hover:text-white p-1 rounded-md transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-[#8A93A8] text-sm leading-relaxed">
              Anyone can enter and browse this admin panel, but only{' '}
              <strong className="text-white font-semibold">nbekele79@gmail.com</strong> has permission to upload, edit, or remove content and thumbnails.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = authorizeAsAdmin(adminEmailInput);
                if (res.success) {
                  setShowAdminModal(false);
                  showToast('Admin access activated for ' + adminEmailInput, 'success');
                } else {
                  setAdminModalError(res.error || 'Unauthorized email');
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-semibold text-[#8A93A8] uppercase tracking-wider block mb-1">
                  Admin Email
                </label>
                <input
                  type="email"
                  value={adminEmailInput}
                  onChange={(e) => {
                    setAdminEmailInput(e.target.value);
                    setAdminModalError(null);
                  }}
                  placeholder="nbekele79@gmail.com"
                  className="custom-input w-full"
                  required
                />
              </div>

              {adminModalError && (
                <div className="text-xs text-[#FF6B6B] bg-[#2A1118] border border-[#4A1D26] p-2.5 rounded-lg flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{adminModalError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowAdminModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Confirm Admin
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
