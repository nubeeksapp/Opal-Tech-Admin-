import React, { useState, useMemo } from 'react';
import {
  Download,
  Play,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  X,
  FileCode,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { usePosts } from '../context/PostsContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { convertPlainTextToRichHtml } from '../utils/textMigration';
import { stripPlayStoreBadge } from '../components/apps/AppForm';
import { stripGeneratePromptSection, extractAudienceItems } from '../utils/promptScenes';
import { updatePost } from '../lib/supabase';
import type { Post } from '../types/database';

export const MigratePage: React.FC = () => {
  const { posts, isLoading, error, refetch } = usePosts();
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [failedList, setFailedList] = useState<Array<{ title: string; id: string; error: string }>>([]);

  // Compute counts:
  // a = posts where content is not empty and content_format is not "rich_html_v1"
  // b = posts where content_format = "rich_html_v1"
  // c = posts where content is null or empty
  const { needMigration, alreadyMigrated, invalidPosts } = useMemo(() => {
    const need: Post[] = [];
    const already: Post[] = [];
    const invalid: Post[] = [];

    posts.forEach((post) => {
      const hasContent = Boolean(post.content && post.content.trim());
      if (!hasContent) {
        invalid.push(post);
      } else if (post.content_format === 'rich_html_v1') {
        already.push(post);
      } else {
        need.push(post);
      }
    });

    return {
      needMigration: need,
      alreadyMigrated: already,
      invalidPosts: invalid,
    };
  }, [posts]);

  const countA = needMigration.length;
  const countB = alreadyMigrated.length;
  const countC = invalidPosts.length;

  const [isCleaningBadges, setIsCleaningBadges] = useState(false);

  // Identify posts containing embedded HTML badges, prompt boxes, or corrupted target_audience
  const postsWithBadges = useMemo(() => {
    return posts.filter((post) => {
      const c = post.content || '';
      const hasPlayStoreBadge = c.includes('playstore-link-container') || c.includes('data-playstore-badge');
      const hasPromptContainer =
        c.includes('generate-prompt') ||
        c.includes('article-generate-prompt-container') ||
        c.includes('prompt-box-main') ||
        c.includes('prompt-box');
      const hasCorruptedAudience =
        (typeof post.target_audience === 'string' && post.target_audience.includes('link_info')) ||
        (typeof post.target_audience === 'object' &&
          post.target_audience !== null &&
          !Array.isArray(post.target_audience) &&
          !Array.isArray(post.target_audience.items) &&
          post.target_audience.link_info);
      return hasPlayStoreBadge || hasPromptContainer || Boolean(hasCorruptedAudience);
    });
  }, [posts]);

  const handleCleanCorruptedBadges = async () => {
    if (!isAdmin) {
      showToast('Permission denied: Only admin can clean database posts.', 'error');
      return;
    }
    if (postsWithBadges.length === 0) {
      showToast('No articles contain corrupted badges or leaked prompts.', 'info');
      return;
    }
    setIsCleaningBadges(true);
    let cleaned = 0;
    try {
      for (const post of postsWithBadges) {
        const cleanContent = stripPlayStoreBadge(stripGeneratePromptSection(post.content || ''));
        const cleanAudienceItems = extractAudienceItems(post.target_audience);
        let cleanAudience = post.target_audience;
        if (typeof cleanAudience === 'string') {
          try {
            cleanAudience = JSON.parse(cleanAudience);
          } catch {
            cleanAudience = {};
          }
        }
        if (typeof cleanAudience === 'object' && cleanAudience !== null && !Array.isArray(cleanAudience)) {
          cleanAudience = {
            ...cleanAudience,
            items: cleanAudienceItems,
          };
        } else {
          cleanAudience = {
            items: cleanAudienceItems,
          };
        }

        const res = await updatePost(post.id, {
          content: cleanContent,
          target_audience: cleanAudience,
        });
        if (!res.error) {
          cleaned++;
        }
      }
      showToast(`Cleaned ${cleaned} posts of embedded badges and duplicate prompts!`, 'success');
      await refetch();
    } catch (err: any) {
      showToast(`Clean failed: ${err?.message || 'Error occurred'}`, 'error');
    } finally {
      setIsCleaningBadges(false);
    }
  };

  // First 3 items needing migration for preview
  const previewItems = useMemo(() => {
    return needMigration.slice(0, 3).map((post) => ({
      post,
      convertedHtml: convertPlainTextToRichHtml(post.content || ''),
    }));
  }, [needMigration]);

  // Download JSON backup utility
  const handleDownloadBackup = () => {
    try {
      const dateStr = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
      const filename = `posts-backup-${dateStr}.json`;
      const blob = new Blob([JSON.stringify(posts, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Backup downloaded as ${filename}`, 'success');
    } catch {
      showToast('Failed to generate JSON backup download', 'error');
    }
  };

  // Perform migration in batches of 20
  const handleExecuteMigration = async () => {
    setShowConfirmModal(false);
    if (!isAdmin) {
      showToast('Permission denied: Only admin (nbekele79@gmail.com) can execute migrations.', 'error');
      return;
    }
    setIsMigrating(true);
    setProgressPercent(0);
    setProcessedCount(0);
    setFailedList([]);

    // 1. Auto-download backup first
    handleDownloadBackup();

    const totalToMigrate = needMigration.length;
    if (totalToMigrate === 0) {
      setIsMigrating(false);
      return;
    }

    const BATCH_SIZE = 20;
    let successful = 0;
    const failures: Array<{ title: string; id: string; error: string }> = [];

    try {
      for (let i = 0; i < totalToMigrate; i += BATCH_SIZE) {
        const batch = needMigration.slice(i, i + BATCH_SIZE);

        // Process batch items in parallel
        await Promise.all(
          batch.map(async (post) => {
            try {
              // Never touch posts that are already "rich_html_v1"
              if (post.content_format === 'rich_html_v1') return;

              const richHtml = convertPlainTextToRichHtml(post.content || '');
              const res = await updatePost(post.id, {
                content: richHtml,
                content_format: 'rich_html_v1',
              });

              if (res.error) {
                failures.push({
                  title: post.title,
                  id: post.id,
                  error: res.error,
                });
              } else {
                successful++;
              }
            } catch (err: any) {
              failures.push({
                title: post.title,
                id: post.id,
                error: err?.message || 'Update failed',
              });
            }
          })
        );

        const currentProcessed = Math.min(i + batch.length, totalToMigrate);
        setProcessedCount(currentProcessed);
        setProgressPercent(Math.round((currentProcessed / totalToMigrate) * 100));
      }

      setFailedList(failures);

      // Result toast with successes and failures count
      if (failures.length === 0) {
        showToast(
          `Migration completed: ${successful} documents converted to rich_html_v1`,
          'success'
        );
      } else {
        showToast(
          `Migration finished: ${successful} succeeded, ${failures.length} failed`,
          'error'
        );
      }

      // Refresh counts after migration
      await refetch();
    } catch (err: any) {
      showToast(`Migration process halted: ${err?.message || 'Error occurred'}`, 'error');
    } finally {
      setIsMigrating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Title & Subtitle */}
      <div>
        <h1 className="text-white text-[28px] font-bold tracking-tight leading-tight">
          Rich-text migration
        </h1>
        <p className="text-[#8A93A8] text-sm mt-1">
          Back up, preview, and convert existing descriptions before releasing the Android update.
        </p>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="app-card p-6 space-y-4">
          <Skeleton className="h-6 w-72" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {/* Error state */}
      {error && !isLoading && (
        <div className="app-card p-6 border-[#4A1D26] bg-[#2A1118]/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#FF6B6B] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-white font-semibold text-sm">Failed to load posts</h3>
              <p className="text-[#F26D6D] text-xs mt-0.5">{error}</p>
            </div>
          </div>
          <Button variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {/* Status card (card style, padding 20px) */}
      {!isLoading && (
        <div className="app-card p-[20px] space-y-5 border-[#1E2638] shadow-2xl">
          {/* One line of text in white 17px:
              "{a} need migration · {b} already migrated · {c} invalid"
              a = bold white, b = bold green (#3DDC84), c = bold red (#FF6B6B) */}
          <div className="text-[17px] text-white leading-normal flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-white font-mono">{countA}</span>
            <span>need migration &middot;</span>
            <span className="font-bold text-[#3DDC84] font-mono">{countB}</span>
            <span>already migrated &middot;</span>
            <span className="font-bold text-[#FF6B6B] font-mono">{countC}</span>
            <span>invalid</span>
          </div>

          {/* Under the text, two buttons stacked with 12px gap:
              - a navy "Download JSON backup" button
              - a yellow "Migrate {a} documents" button. When a is 0 the yellow button is disabled and dimmed (olive tone, reduced opacity). */}
          <div className="flex flex-col gap-[12px] pt-1">
            <Button
              type="button"
              variant="secondary"
              onClick={handleDownloadBackup}
              className="w-full flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4 text-[#6FA0F0]" />
              <span>Download JSON backup</span>
            </Button>

            <button
              type="button"
              onClick={() => {
                if (!isAdmin) {
                  showToast('Permission denied: Only admin (nbekele79@gmail.com) can execute migrations.', 'error');
                  return;
                }
                setShowConfirmModal(true);
              }}
              disabled={countA === 0 || isMigrating || !isAdmin}
              title={!isAdmin ? 'Only admin (nbekele79@gmail.com) can execute migrations' : undefined}
              className={`h-[41px] rounded-[10px] text-[16px] font-semibold transition-all flex items-center justify-center gap-2 focus-ring-accent ${
                countA === 0 || !isAdmin
                  ? 'bg-[#7A6B0A] text-[#1A1F71]/60 opacity-40 cursor-not-allowed border-none'
                  : 'bg-[#FFD60A] text-[#1A1F71] hover:brightness-105 active:scale-[0.99] cursor-pointer'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {isAdmin ? `Migrate ${countA} documents` : `Migrate ${countA} documents (Admin Only)`}
              </span>
            </button>
          </div>

          {/* Progress Bar during active batch migration */}
          {isMigrating && (
            <div className="space-y-2 pt-3 border-t border-[#1E2638]">
              <div className="flex justify-between text-xs text-[#8A93A8]">
                <span>
                  Processing batch: {processedCount} of {countA} documents
                </span>
                <span className="font-mono text-white font-bold">{progressPercent}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#0D1220] overflow-hidden border border-[#252D42]">
                <div
                  className="h-full bg-[#FFD60A] transition-all duration-200"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Embedded Badges & Duplicate Prompts Cleanup Tool */}
      {!isLoading && (
        <div className="app-card p-5 border-[#1E2638] bg-[#0E1424] space-y-4 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#00E5FF]/10 border border-[#00E5FF]/20 flex items-center justify-center text-[#00E5FF] shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-white text-base font-bold flex items-center gap-2">
                  <span>Badge &amp; Prompt Cleanup</span>
                  <span
                    className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full ${
                      postsWithBadges.length > 0
                        ? 'bg-[#FFD60A]/15 text-[#FFD60A] border border-[#FFD60A]/30'
                        : 'bg-[#3DDC84]/15 text-[#3DDC84] border border-[#3DDC84]/30'
                    }`}
                  >
                    {postsWithBadges.length > 0 ? `${postsWithBadges.length} Need Cleaning` : 'All Clean'}
                  </span>
                </h3>
                <p className="text-[#8A93A8] text-xs mt-0.5">
                  Permanently strips embedded Play Store badge HTML from article content and cleans leaked metadata from "Who It's For".
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCleanCorruptedBadges}
              disabled={postsWithBadges.length === 0 || isCleaningBadges || !isAdmin}
              className={`px-4 py-2 rounded-[9px] text-xs font-semibold transition-all flex items-center justify-center gap-2 shrink-0 ${
                postsWithBadges.length === 0 || !isAdmin
                  ? 'bg-[#1E2638] text-[#5A6378] cursor-not-allowed border border-[#252D42]'
                  : 'bg-[#00E5FF] text-[#0A0E1A] hover:brightness-110 active:scale-[0.98] cursor-pointer font-bold shadow-md shadow-[#00E5FF]/20'
              }`}
            >
              {isCleaningBadges ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Cleaning {postsWithBadges.length} posts...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Clean {postsWithBadges.length} Articles</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* When a is 0, show a second card with centered green text 20px:
          "Every document is marked rich_html_v1 and ready for the Android release." */}
      {!isLoading && countA === 0 && (
        <div className="app-card p-8 border-[#17503F] bg-[#0E2E26]/40 text-center space-y-2 shadow-lg animate-in fade-in">
          <ShieldCheck className="w-8 h-8 text-[#3DDC84] mx-auto mb-1" />
          <h2 className="text-[#3DDC84] text-[20px] font-bold leading-snug">
            Every document is marked rich_html_v1 and ready for the Android release.
          </h2>
          <p className="text-xs text-[#8A93A8]">
            All descriptions have been converted to sanitized HTML conforming to the mobile schema.
          </p>
        </div>
      )}

      {/* When a is greater than 0, show a preview list under the status card with the title
          and a short before and after sample of the first 3 documents that need migration. */}
      {!isLoading && countA > 0 && (
        <div className="app-card p-6 space-y-5 border-[#1E2638]">
          <div className="flex items-center justify-between border-b border-[#1E2638] pb-3">
            <div>
              <h2 className="text-white text-base font-bold">Migration Sample Preview</h2>
              <p className="text-xs text-[#8A93A8] mt-0.5">
                Showing before and after transformation for the first {previewItems.length} documents.
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-[#111A5E] border border-[#1E2A80] text-[#E6E9FF] font-mono">
              First 3 Entries
            </span>
          </div>

          <div className="space-y-4">
            {previewItems.map(({ post, convertedHtml }) => (
              <div
                key={post.id}
                className="rounded-[12px] bg-[#0D1220] border border-[#252D42] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-white font-semibold text-sm truncate max-w-md">
                    {post.title}
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#1A2132] text-[#8A93A8]">
                    Format: {post.content_format || 'legacy_plain'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* Before: Raw Plain Text */}
                  <div className="space-y-1.5 bg-[#111726] p-3 rounded-[8px] border border-[#1E2638]">
                    <div className="text-[#8A93A8] font-semibold uppercase tracking-wider text-[11px]">
                      Before (Raw Text)
                    </div>
                    <pre className="text-[#8A93A8] whitespace-pre-wrap font-sans text-xs leading-relaxed max-h-36 overflow-y-auto">
                      {post.content || '(Empty content)'}
                    </pre>
                  </div>

                  {/* After: Converted HTML Preview */}
                  <div className="space-y-1.5 bg-[#111726] p-3 rounded-[8px] border border-[#1E2638]">
                    <div className="text-[#3DDC84] font-semibold uppercase tracking-wider text-[11px] flex items-center gap-1">
                      <span>After (rich_html_v1)</span>
                      <ArrowRight className="w-3 h-3" />
                    </div>
                    <div
                      className="text-white text-xs leading-relaxed max-h-36 overflow-y-auto space-y-1.5 [&_ul]:list-disc [&_ul]:pl-4 [&_a]:text-[#FFD60A] [&_a]:underline"
                      dangerouslySetInnerHTML={{ __html: convertedHtml }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Failed documents listing (if any failed during migration) */}
      {failedList.length > 0 && (
        <div className="app-card p-6 border-[#4A1D26] bg-[#2A1118]/80 space-y-3">
          <div className="flex items-center gap-2 text-[#FF6B6B] font-bold text-sm">
            <AlertTriangle className="w-4 h-4" />
            <span>{failedList.length} documents failed to update</span>
          </div>
          <p className="text-xs text-[#F26D6D]">
            These documents stayed untouched. You can review the issues below and retry:
          </p>
          <div className="space-y-2 mt-2">
            {failedList.map((item) => (
              <div
                key={item.id}
                className="p-2.5 rounded-[8px] bg-[#0D1220] border border-[#4A1D26] text-xs flex justify-between items-center"
              >
                <span className="text-white font-medium">{item.title}</span>
                <span className="text-[#FF6B6B] font-mono">{item.error}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confirmation Dialog before migration:
          - Automatically downloads backup
          - Explains batch processing and DOMPurify sanitization
          - Navy "Cancel" button and yellow "Start Migration" button */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="app-card w-full max-w-[440px] p-6 shadow-2xl border-[#252D42] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#FFD60A]/10 border border-[#FFD60A]/30 flex items-center justify-center text-[#FFD60A]">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <h3 className="text-white text-lg font-bold">
                  Migrate {countA} documents?
                </h3>
              </div>
              <button
                onClick={() => setShowConfirmModal(false)}
                className="text-[#8A93A8] hover:text-white p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-sm text-[#8A93A8] space-y-2 leading-relaxed">
              <p>
                The migration will convert {countA} post descriptions into sanitized HTML and tag them as{' '}
                <strong className="text-white font-mono">rich_html_v1</strong>.
              </p>
              <div className="p-3 rounded-[10px] bg-[#0F1A5A] border border-[#1E2A80] text-xs text-[#E6E9FF] flex items-start gap-2">
                <Download className="w-4 h-4 text-[#FFD60A] shrink-0 mt-0.5" />
                <span>
                  A full JSON backup (<code className="text-[#FFD60A]">posts-backup-*.json</code>)
                  will be downloaded to your device automatically before changes are applied.
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                variant="secondary"
                onClick={() => setShowConfirmModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleExecuteMigration}
              >
                Start Migration
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
