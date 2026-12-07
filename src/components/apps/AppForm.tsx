import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Image as ImageIcon,
  Link as LinkIcon,
  Info,
  Loader2,
  AlertCircle,
  X,
  Upload,
  Copy,
  Code,
  ShieldAlert,
  Sparkles,
  Layers,
  Check,
  Plus,
  Trash2,
  ClipboardPaste,
  ArrowDown,
  ArrowUp,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { RichTextEditor } from '../editor/RichTextEditor';
import { formatToCleanArticleText, sanitizeEditorHtml } from '../editor/cleanHtml';
import { convertPlainTextToRichHtml } from '../../utils/textMigration';
import {
  parseGeneratePromptConfig,
  serializeGeneratePromptConfig,
  dividePromptIntoScenes,
  combineScenesIntoPrompt,
  stripGeneratePromptSection,
  extractAudienceItems,
  type PromptScene,
} from '../../utils/promptScenes';
import {
  type CodeBlockPart,
  extractCodeBlocksFromContent,
  assembleContentWithCodeBlocks,
  copyTextToClipboard,
  readTextFromClipboard,
} from '../../utils/codeBlockParts';
import { MOBILE_APP_LABEL } from '../../config/appConfig';
import { usePosts } from '../../context/PostsContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { uploadThumbnail, syncAllDefaultCategories, normalizeCategoryId } from '../../lib/supabase';
import type { Post, Category } from '../../types/database';

/**
 * Prepares initial content for the rich text editor:
 * - If the article is already rich HTML (content_format === 'rich_html_v1' or contains HTML tags),
 *   it sanitizes the HTML while preserving all supported rich formatting (headings, bold, lists, tables, code, etc.).
 * - If the article is legacy plain text, it safely converts plain text into semantic HTML
 *   (preserving newlines as <p>/<br>, bullets as <ul><li>, and escaping raw characters to avoid misinterpretation).
 */
export function prepareInitialEditorContent(rawContent?: string | null, format?: string | null): string {
  if (!rawContent || !rawContent.trim()) return '';
  let stripped = stripPlayStoreBadge(rawContent);
  stripped = stripGeneratePromptSection(stripped);

  // Strip any button elements embedded inside pre blocks so they are not parsed into code content
  stripped = stripped.replace(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/gi, (_, attrs, inner) => {
    const cleanedInner = inner.replace(/<button\b[\s\S]*?<\/button>/gi, '');
    return `<pre${attrs}>${cleanedInner}</pre>`;
  });

  // Check if content already contains HTML markup
  const hasHtml = /<(?:p|h[1-6]|ul|ol|li|table|blockquote|pre|strong|b|em|i|u|s|code|br|a|div|span)\b[^>]*>/i.test(stripped);
  if (format === 'rich_html_v1' || hasHtml) {
    return sanitizeEditorHtml(stripped);
  }

  // Requirement 7: Keep existing plain-text articles working. Do not blindly interpret plain text as HTML.
  return convertPlainTextToRichHtml(stripped);
}

export function normalizePlayStoreUrl(input: string): string {
  let trimmed = input.trim();
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = 'https://' + trimmed;
  }
  return trimmed;
}

export function isGooglePlayStoreUrl(urlString: string): boolean {
  if (!urlString || !urlString.trim()) return false;
  try {
    const normalized = normalizePlayStoreUrl(urlString);
    const parsed = new URL(normalized);
    const hostname = parsed.hostname.toLowerCase();
    return (
      hostname === 'play.google.com' ||
      hostname.endsWith('.play.google.com') ||
      hostname === 'market.android.com'
    );
  } catch {
    return false;
  }
}

export function isValidAppUrl(urlString: string): boolean {
  if (!urlString || !urlString.trim()) return true; // Optional field
  try {
    const normalized = normalizePlayStoreUrl(urlString);
    const parsed = new URL(normalized);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// Alias for backward compatibility
export const isValidPlayStoreUrl = isValidAppUrl;

export function getLinkButtonText(urlString: string): 'Open' | 'Get it now' {
  return isGooglePlayStoreUrl(urlString) ? 'Open' : 'Get it now';
}

export function stripPlayStoreBadge(contentHtml: string): string {
  if (!contentHtml) return '';
  let cleaned = contentHtml;

  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(cleaned, 'text/html');
      doc.querySelectorAll('.playstore-link-container, [data-playstore-badge]').forEach((el) => el.remove());
      cleaned = doc.body.innerHTML;
    } catch {
      // Fallback to regex below
    }
  }

  return cleaned
    .replace(/<div[^>]*data-playstore-badge="true"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<div[^>]*class="[^"]*playstore-link-container[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
    .trim();
}

export function attachPlayStoreLinkToContent(
  contentHtml: string,
  playStoreUrl?: string | null
): string {
  const cleaned = stripPlayStoreBadge(contentHtml || '');

  // If no link is added, do not render any badge or placeholder
  if (!playStoreUrl || !playStoreUrl.trim()) {
    return cleaned;
  }

  const normalizedUrl = normalizePlayStoreUrl(playStoreUrl.trim());
  const isPlayStore = isGooglePlayStoreUrl(normalizedUrl);
  const buttonText = isPlayStore ? 'Open' : 'Get it now';
  const linkType = isPlayStore ? 'playstore' : 'external';

  // Render a clean, non-overlapping link button at the bottom/end of the article
  // If Play Store link: Displays "Open"
  // If other link: Displays "Get it now"
  const playStoreBadgeHtml = `
<div class="playstore-link-container" data-playstore-badge="true" data-link-type="${linkType}" data-button-text="${buttonText}" style="display: block; width: 100%; clear: both; margin-top: 36px; margin-bottom: 24px; padding-top: 20px; border-top: 1px solid #1E2638; text-align: center; position: static;">
  <a href="${normalizedUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; justify-content: center; gap: 10px; background-color: ${isPlayStore ? '#01875F' : '#0066FF'}; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-weight: 600; font-size: 15px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25); position: static;">
    ${
      isPlayStore
        ? `<svg style="width: 22px; height: 22px; fill: currentColor; vertical-align: middle; flex-shrink: 0;" viewBox="0 0 24 24">
      <path d="M3.609 1.814L13.792 12 3.61 22.186a2.404 2.404 0 0 1-.61-1.636V3.45c0-.623.23-1.198.609-1.636zm11.238 11.24l2.12-2.12-10.74-6.2c-.378-.218-.804-.265-1.206-.164l9.826 8.484zm0 1.892l-9.826 8.484c.402.101.828.054 1.206-.164l10.74-6.2-2.12-2.12zm1.096-1.096l3.197-1.846a1.999 1.999 0 0 0 0-3.468l-3.197-1.846-2.316 2.316 2.316 2.344z"/>
    </svg>`
        : `<svg style="width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2.2; vertical-align: middle; flex-shrink: 0;" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
      <polyline points="15 3 21 3 21 9"></polyline>
      <line x1="10" y1="14" x2="21" y2="3"></line>
    </svg>`
    }
    <span>${buttonText}</span>
  </a>
</div>`.trim();

  return `${cleaned}\n${playStoreBadgeHtml}`;
}

interface AppFormProps {
  initialPost?: Post | null;
  isEditMode?: boolean;
}

export const AppForm: React.FC<AppFormProps> = ({ initialPost, isEditMode = false }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefillTopic = searchParams.get('topic') || searchParams.get('title') || '';
  const prefillCategory = searchParams.get('category') || '';

  const { categories, addApp, editApp, refetch, addCategory } = usePosts();
  const { isAdmin, authorizeAsAdmin, hasLiveSession } = useAuth();
  const { showToast } = useToast();

  // Admin authorization modal state
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState('nbekele79@gmail.com');
  const [adminModalError, setAdminModalError] = useState<string | null>(null);

  // Category sync & creation state
  const [isSyncingCategories, setIsSyncingCategories] = useState(false);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);

  // Form Fields State
  const [title, setTitle] = useState(initialPost?.title || prefillTopic);
  const [categoryId, setCategoryId] = useState(initialPost?.category_id || '');
  const [year, setYear] = useState<number>(initialPost?.year || new Date().getFullYear());
  const [playStoreUrl, setPlayStoreUrl] = useState(initialPost?.play_store_url || '');

  // Synchronize categoryId if prefillCategory query param is provided
  useEffect(() => {
    if (!categoryId && prefillCategory && categories.length > 0) {
      const match = categories.find(
        (c) => c.id === prefillCategory || c.name.toLowerCase() === prefillCategory.toLowerCase()
      );
      if (match) {
        setCategoryId(match.id);
      }
    }
  }, [prefillCategory, categories, categoryId]);

  // Synchronize categoryId if initialPost category_id was stored as name rather than id
  useEffect(() => {
    const postCatId = initialPost?.category_id;
    if (postCatId && categories.length > 0 && !categoryId) {
      const match = categories.find(
        (c) => c.id === postCatId || c.name.toLowerCase() === postCatId.toLowerCase()
      );
      if (match) {
        setCategoryId(match.id);
      }
    }
  }, [initialPost, categories, categoryId]);

  // Sync categories on-demand with Opal Tech Android app
  const handleSyncCategories = async () => {
    setIsSyncingCategories(true);
    try {
      await syncAllDefaultCategories();
      await refetch();
      showToast('Categories synchronized with Opal Tech Android app ("Opal Tech", "Tech Tips", "Online Jobs", "App Review")', 'success');
    } catch {
      showToast('Failed to sync categories', 'error');
    } finally {
      setIsSyncingCategories(false);
    }
  };

  // Add new category and instantly sync with Android app
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setIsCreatingCategory(true);
    const res = await addCategory(newCategoryName.trim());
    setIsCreatingCategory(false);
    if (res.success && res.data) {
      setCategoryId(res.data.id);
      setNewCategoryName('');
      setShowAddCategoryModal(false);
      showToast(`Category "${res.data.name}" added and synced with Android app!`, 'success');
    } else {
      showToast(res.error || 'Failed to add category', 'error');
    }
  };

  // Extract article body and code block parts separately so they never mix
  const initialExtractedContent = useMemo(() => {
    const rawPrepared = prepareInitialEditorContent(initialPost?.content, initialPost?.content_format);
    return extractCodeBlocksFromContent(rawPrepared, initialPost?.target_audience);
  }, [initialPost]);

  const [content, setContent] = useState<string>(() => initialExtractedContent.articleHtml);
  const [codeBlockParts, setCodeBlockParts] = useState<CodeBlockPart[]>(() => initialExtractedContent.parts);
  const [copiedPartId, setCopiedPartId] = useState<string | null>(null);
  const codeBlocksContainerRef = useRef<HTMLDivElement>(null);

  const [plainTextDescription, setPlainTextDescription] = useState('');
  const [charCount, setCharCount] = useState(0);
  const [isFeatured, setIsFeatured] = useState<boolean>(initialPost?.is_featured || false);
  const [enableCodeBlockCopy, setEnableCodeBlockCopy] = useState<boolean>(() => {
    if (initialPost?.content) {
      return !initialPost.content.includes('data-copy="false"');
    }
    return true;
  });

  // Add a new independent code block part at the end of the article:
  // First click: Part 1, Second click: Part 2, Third click: Part 3, etc.
  const handleAddCodeBlockPart = () => {
    setIsDirty(true);
    setCodeBlockParts((prev) => {
      const nextNum = prev.length + 1;
      const newPart: CodeBlockPart = {
        id: `part-${Date.now()}-${nextNum}`,
        partNumber: nextNum,
        label: `Part ${nextNum}`,
        content: '',
      };
      return [...prev, newPart];
    });

    setTimeout(() => {
      codeBlocksContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 150);
  };

  const handleUpdateCodeBlockPart = (id: string, text: string) => {
    setIsDirty(true);
    setCodeBlockParts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, content: text } : p))
    );
  };

  const handleRemoveCodeBlockPart = (id: string) => {
    setIsDirty(true);
    setCodeBlockParts((prev) => {
      const filtered = prev.filter((p) => p.id !== id);
      return filtered.map((p, idx) => ({
        ...p,
        partNumber: idx + 1,
        label: `Part ${idx + 1}`,
      }));
    });
  };

  const handleCopyCodeBlockPart = async (part: CodeBlockPart) => {
    await copyTextToClipboard(part.content);
    setCopiedPartId(part.id);
    setTimeout(() => {
      setCopiedPartId(null);
    }, 2000);
  };

  // Thumbnail file and preview state
  const [thumbnailUrl, setThumbnailUrl] = useState(initialPost?.thumbnail_url || '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Generate Prompt Section State
  const initialPromptConfig = useMemo(() => {
    return parseGeneratePromptConfig(initialPost?.target_audience, initialPost);
  }, [initialPost]);

  const [generatePromptEnabled, setGeneratePromptEnabled] = useState<boolean>(initialPromptConfig.enabled);
  const [generatePromptText, setGeneratePromptText] = useState<string>(initialPromptConfig.prompt);
  const [generatePromptScenes, setGeneratePromptScenes] = useState<number>(initialPromptConfig.num_scenes || 1);

  // Individual Part Cards State: Separate card for each part
  const [individualScenes, setIndividualScenes] = useState<PromptScene[]>(() => {
    if (initialPromptConfig.scenes && initialPromptConfig.scenes.length > 0) {
      return initialPromptConfig.scenes;
    }
    if (initialPromptConfig.prompt?.trim()) {
      return dividePromptIntoScenes(initialPromptConfig.prompt, initialPromptConfig.num_scenes || 1);
    }
    const count = Math.max(1, initialPromptConfig.num_scenes || 1);
    return Array.from({ length: count }).map((_, i) => ({
      id: `scene-${i + 1}`,
      part: i + 1,
      label: `Part ${i + 1}`,
      content: '',
      char_count: 0,
    }));
  });

  const [bigPromptPasted, setBigPromptPasted] = useState(false);
  const [bigPromptCopied, setBigPromptCopied] = useState(false);
  const [pastedPartIndex, setPastedPartIndex] = useState<number | null>(null);
  const [copiedPartIndex, setCopiedPartIndex] = useState<number | null>(null);

  // Paste prompt into the big general Generate prompt card
  const handlePasteBigPrompt = async () => {
    const res = await readTextFromClipboard();
    if (res.text !== null) {
      setGeneratePromptText(res.text);
      setIsDirty(true);
      setBigPromptPasted(true);
      showToast('Prompt pasted into general card!', 'success');
      setTimeout(() => setBigPromptPasted(false), 2000);
    } else {
      showToast(res.error || 'Could not access clipboard. Tap and hold to paste.', 'error');
    }
  };

  // Copy prompt from big general Generate prompt card
  const handleCopyBigPrompt = async () => {
    if (!generatePromptText) return;
    const ok = await copyTextToClipboard(generatePromptText);
    if (ok) {
      setBigPromptCopied(true);
      showToast('General prompt copied!', 'success');
      setTimeout(() => setBigPromptCopied(false), 2000);
    }
  };

  // Update a specific part card's prompt content
  const handleUpdateSceneContent = (partNumber: number, newContent: string) => {
    setIsDirty(true);
    setIndividualScenes((prev) =>
      prev.map((s) =>
        s.part === partNumber
          ? { ...s, content: newContent, char_count: newContent.length }
          : s
      )
    );
  };

  // Paste prompt directly into an individual part card
  const handlePasteIntoScene = async (partNumber: number) => {
    const res = await readTextFromClipboard();
    if (res.text !== null) {
      handleUpdateSceneContent(partNumber, res.text);
      setPastedPartIndex(partNumber);
      showToast(`Prompt pasted into Part ${partNumber}!`, 'success');
      setTimeout(() => setPastedPartIndex(null), 2000);
    } else {
      showToast(res.error || 'Could not access clipboard. Tap and hold to paste.', 'error');
    }
  };

  // Copy an individual part card's prompt
  const handleCopySceneContent = async (partNumber: number, partContent: string) => {
    if (!partContent) return;
    const ok = await copyTextToClipboard(partContent);
    if (ok) {
      setCopiedPartIndex(partNumber);
      showToast(`Part ${partNumber} prompt copied!`, 'success');
      setTimeout(() => setCopiedPartIndex(null), 2000);
    }
  };

  // Change scene count (e.g. clicking Part 2, Part 3, stepper, etc.)
  const handleSetSceneCount = (count: number) => {
    const target = Math.max(1, Math.min(20, count));
    setGeneratePromptScenes(target);
    setIsDirty(true);
    setIndividualScenes((prev) => {
      if (prev.length === target) return prev;
      if (prev.length < target) {
        const added: PromptScene[] = [];
        for (let i = prev.length + 1; i <= target; i++) {
          added.push({
            id: `scene-${Date.now()}-${i}`,
            part: i,
            label: `Part ${i}`,
            content: '',
            char_count: 0,
          });
        }
        return [...prev, ...added];
      } else {
        return prev.slice(0, target);
      }
    });
  };

  // Add another separate part card
  const handleAddSceneCard = () => {
    const nextPart = individualScenes.length + 1;
    if (nextPart > 20) return;
    setIsDirty(true);
    setGeneratePromptScenes(nextPart);
    setIndividualScenes((prev) => [
      ...prev,
      {
        id: `scene-${Date.now()}-${nextPart}`,
        part: nextPart,
        label: `Part ${nextPart}`,
        content: '',
        char_count: 0,
      },
    ]);
  };

  // Remove a part card
  const handleRemoveSceneCard = (partNumber: number) => {
    if (individualScenes.length <= 1) return;
    setIsDirty(true);
    setIndividualScenes((prev) => {
      const filtered = prev.filter((s) => s.part !== partNumber);
      const reindexed = filtered.map((s, idx) => ({
        ...s,
        part: idx + 1,
        label: `Part ${idx + 1}`,
      }));
      setGeneratePromptScenes(reindexed.length);
      return reindexed;
    });
  };

  // Distribute big prompt into separate cards
  const handleDistributeBigPrompt = () => {
    if (!generatePromptText.trim()) {
      showToast('General prompt is empty. Paste a prompt into the general card first.', 'error');
      return;
    }
    const divided = dividePromptIntoScenes(generatePromptText, generatePromptScenes);
    setIndividualScenes(divided);
    setIsDirty(true);
    showToast(`Divided prompt across ${divided.length} separate part cards!`, 'success');
  };

  // Combine separate part cards into big prompt
  const handleCombinePartsToBig = () => {
    const combined = combineScenesIntoPrompt(individualScenes);
    if (!combined.trim()) {
      showToast('Individual part cards are empty. Enter prompt text in the cards first.', 'error');
      return;
    }
    setGeneratePromptText(combined);
    setIsDirty(true);
    showToast('Combined part cards into the general prompt card!', 'success');
  };

  // Validation & Submission State
  const [errors, setErrors] = useState<{
    title?: string;
    category?: string;
    year?: string;
    playStoreUrl?: string;
    content?: string;
    generatePrompt?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showCancelPrompt, setShowCancelPrompt] = useState(false);

  // Toggle code block copy attribute
  const handleToggleCodeCopy = (enabled: boolean) => {
    setEnableCodeBlockCopy(enabled);
    setIsDirty(true);
    setContent((prev) => {
      if (!prev) return prev;
      return prev.replace(/<pre(\s+[^>]*)?>/gi, (match, attrs = '') => {
        const cleanAttrs = attrs.replace(/\s*data-copy=(['"])(.*?)\1/gi, '');
        return `<pre${cleanAttrs} data-copy="${enabled ? 'true' : 'false'}">`;
      });
    });
  };

  // Set default category when categories load if adding new post
  useEffect(() => {
    if (!categoryId && categories.length > 0) {
      if (prefillCategory) {
        const matched = categories.find(
          (c) =>
            c.id.toLowerCase() === prefillCategory.toLowerCase() ||
            c.name.toLowerCase() === prefillCategory.toLowerCase()
        );
        if (matched) {
          setCategoryId(matched.id);
          return;
        }
      }

      const techTips = categories.find(
        (c) => c.name?.toLowerCase() === 'tech tips' || c.name?.toLowerCase().includes('tech tips')
      );
      if (techTips) {
        setCategoryId(techTips.id);
      } else {
        setCategoryId(categories[0].id);
      }
    }
  }, [categories, categoryId, prefillCategory]);

  // Set initial post values when initialPost is provided in edit mode
  useEffect(() => {
    if (initialPost) {
      setTitle(initialPost.title || '');
      setCategoryId(normalizeCategoryId(initialPost.category_id || ''));
      setYear(initialPost.year || new Date().getFullYear());
      setPlayStoreUrl(initialPost.play_store_url || '');
      const rawPrepared = prepareInitialEditorContent(initialPost.content, initialPost.content_format);
      const extracted = extractCodeBlocksFromContent(rawPrepared, initialPost.target_audience);
      setContent(extracted.articleHtml);
      setCodeBlockParts(extracted.parts);
      setIsFeatured(Boolean(initialPost.is_featured));
      setThumbnailUrl(initialPost.thumbnail_url || '');
      if (initialPost.content) {
        setEnableCodeBlockCopy(!initialPost.content.includes('data-copy="false"'));
      }
      const promptConfig = parseGeneratePromptConfig(initialPost.target_audience, initialPost);
      setGeneratePromptEnabled(promptConfig.enabled);
      setGeneratePromptText(promptConfig.prompt);
      setGeneratePromptScenes(promptConfig.num_scenes || 1);
      if (promptConfig.scenes && promptConfig.scenes.length > 0) {
        setIndividualScenes(promptConfig.scenes);
      } else if (promptConfig.prompt?.trim()) {
        setIndividualScenes(dividePromptIntoScenes(promptConfig.prompt, promptConfig.num_scenes || 1));
      } else {
        const count = Math.max(1, promptConfig.num_scenes || 1);
        setIndividualScenes(
          Array.from({ length: count }).map((_, i) => ({
            id: `scene-${i + 1}`,
            part: i + 1,
            label: `Part ${i + 1}`,
            content: '',
            char_count: 0,
          }))
        );
      }
    }
  }, [initialPost]);

  // Track unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty]);

  // File validation and handling
  const handleFileSelection = (file: File) => {
    if (!isAdmin) {
      showToast('Permission denied: Only admin (nbekele79@gmail.com) can upload thumbnails.', 'error');
      return;
    }

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    const maxSizeBytes = 5 * 1024 * 1024; // 5 MB

    if (!allowedTypes.includes(file.type)) {
      showToast('Accept only PNG, JPG, and WebP images.', 'error');
      return;
    }

    if (file.size > maxSizeBytes) {
      showToast('Image file size exceeds 5 MB limit.', 'error');
      return;
    }

    setSelectedFile(file);
    setIsDirty(true);
    // Create object URL for instant preview
    const previewUrl = URL.createObjectURL(file);
    setThumbnailUrl(previewUrl);
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (!isAdmin) {
      showToast('Permission denied: Only admin (nbekele79@gmail.com) can upload thumbnails.', 'error');
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelection(e.dataTransfer.files[0]);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAdmin) {
      showToast('Permission denied: Only admin (nbekele79@gmail.com) can upload thumbnails.', 'error');
      return;
    }
    if (e.target.files && e.target.files[0]) {
      handleFileSelection(e.target.files[0]);
    }
  };

  const handleRemoveThumbnail = () => {
    if (!isAdmin) {
      showToast('Permission denied: Only admin (nbekele79@gmail.com) can remove thumbnails.', 'error');
      return;
    }
    setSelectedFile(null);
    setThumbnailUrl('');
    setIsDirty(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Rich Text Editor Change
  const handleEditorChange = (sanitizedHtml: string, plainText: string, count: number) => {
    setContent(sanitizedHtml);
    setPlainTextDescription(plainText);
    setCharCount(count);
    setIsDirty(true);
    if (errors.content && plainText.trim().length > 0) {
      setErrors((prev) => ({ ...prev, content: undefined }));
    }
  };

  // Validation
  const validateForm = () => {
    const newErrors: typeof errors = {};

    if (!title.trim()) {
      newErrors.title = 'App title is required.';
    }

    if (!categoryId) {
      newErrors.category = 'Please select a category.';
    }

    if (!year || isNaN(year) || year < 2000 || year > 2100) {
      newErrors.year = 'Please enter a valid year between 2000 and 2100.';
    }

    if (playStoreUrl.trim()) {
      const trimmedUrl = playStoreUrl.trim();
      if (!isValidAppUrl(trimmedUrl)) {
        newErrors.playStoreUrl =
          'Please enter a valid link (e.g. https://play.google.com/store/apps/details?id=... or https://example.com).';
      }
    }

    // Strip HTML to test if description is empty
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = stripPlayStoreBadge(content);
    const strippedText = tempDiv.textContent?.trim() || plainTextDescription.trim();

    if (!strippedText) {
      newErrors.content = 'Detailed description is required.';
    }

    const hasPromptContent =
      generatePromptText.trim().length > 0 ||
      individualScenes.some((s) => s.content.trim().length > 0);
    if (generatePromptEnabled && !hasPromptContent) {
      newErrors.generatePrompt =
        'Please enter a prompt in the general card or individual part cards, or disable the Generate Prompt section.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Form Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAdmin) {
      showToast('Permission denied: Only admin (nbekele79@gmail.com) can upload, edit, or save apps.', 'error');
      return;
    }

    if (!validateForm()) {
      showToast('Please fix the errors in the form before saving.', 'error');
      return;
    }

    setIsSubmitting(true);

    try {
      const postId = isEditMode && initialPost ? initialPost.id : crypto.randomUUID();

      // Upload banner image if a new file was chosen
      let finalThumbnailUrl = thumbnailUrl;
      if (selectedFile) {
        const uploadRes = await uploadThumbnail(selectedFile, postId);
        if (uploadRes.error) {
          showToast(`Image upload note: ${uploadRes.error}`, 'error');
        } else if (uploadRes.url) {
          finalThumbnailUrl = uploadRes.url;
        }
      }

      const normalizedLink = playStoreUrl.trim()
        ? normalizePlayStoreUrl(playStoreUrl.trim())
        : null;
      const isPlayStore = isGooglePlayStoreUrl(normalizedLink || '');
      const linkButtonText = getLinkButtonText(normalizedLink || '');

      // Clean article content of any old embedded prompt container and link badges
      const cleanedArticleHtml = stripPlayStoreBadge(stripGeneratePromptSection(content));

      // Combine article text and independent code block parts at the end
      const combinedContent = assembleContentWithCodeBlocks(cleanedArticleHtml, codeBlockParts);

      // Ensure code blocks reflect the user's Copy Button setting
      const baseContent = combinedContent
        ? combinedContent.replace(/<pre(\s+[^>]*)?>/gi, (match, attrs = '') => {
            const cleanAttrs = attrs.replace(/\s*data-copy=(['"])(.*?)\1/gi, '');
            return `<pre${cleanAttrs} data-copy="${enableCodeBlockCopy ? 'true' : 'false'}">`;
          })
        : combinedContent;

      // Sanitize the HTML while preserving all supported rich-text elements (headings, bold, lists, tables, code, etc.)
      const formattedContent = sanitizeEditorHtml(baseContent);

      // CRITICAL: Ensure content stored in the database is pure article HTML!
      // Do NOT embed the Play Store button or prompt cards into content HTML!
      // - play_store_url is saved in its own column posts.play_store_url and target_audience.link_info
      // - Prompt scenes are saved in target_audience.generate_prompt and target_audience.scenes
      // This permanently stops duplicate Play Store buttons and duplicate prompt text in the Android app.
      const finalCleanContent = stripPlayStoreBadge(stripGeneratePromptSection(formattedContent));

      // Generate summary: plain-text snippet for cards (first 160 characters of clean article text with '...' when cut)
      const plainText = formatToCleanArticleText(finalCleanContent);
      let summary = plainText.slice(0, 160).trim();
      if (plainText.length > 160) {
        summary += '...';
      }

      // Extract genuine "Who It's For" bullet items (List<String>)
      // Explicitly prevents metadata objects (code_blocks, link_info, generate_prompt) from leaking as bullet points!
      const audienceItems: string[] = extractAudienceItems(initialPost?.target_audience);

      // Prepare individual prompt scenes
      const finalScenes: PromptScene[] = individualScenes.map((s, idx) => ({
        id: s.id || `scene-${idx + 1}`,
        part: idx + 1,
        label: s.label?.trim() || `Part ${idx + 1}`,
        content: s.content || '',
        char_count: (s.content || '').length,
      }));

      const combinedPromptText = (generatePromptText || combineScenesIntoPrompt(finalScenes)).trim();
      const hasAnyPromptContent =
        combinedPromptText.length > 0 || finalScenes.some((s) => s.content.trim().length > 0);
      const isPromptActive = generatePromptEnabled && hasAnyPromptContent;

      const generatePromptPayload = {
        enabled: isPromptActive,
        entry_mode: 'individual' as const,
        prompt: combinedPromptText,
        num_scenes: finalScenes.length > 0 ? finalScenes.length : generatePromptScenes,
        has_individual_scenes: true,
        scenes: finalScenes,
      };

      const normalizedCatId = normalizeCategoryId(categoryId);
      const sceneStrings = isPromptActive ? finalScenes.map((s) => s.content.trim()).filter(Boolean) : [];
      const numScenesCount = isPromptActive ? (sceneStrings.length > 0 ? sceneStrings.length : (finalScenes.length || generatePromptScenes)) : 0;

      // Extract genuine "Who It's For" bullet items (List<String>)
      const extractedAudience = extractAudienceItems(initialPost?.target_audience);
      const finalAudienceList: string[] = extractedAudience.length > 0
        ? extractedAudience
        : (Array.isArray(initialPost?.target_audience)
            ? initialPost.target_audience.filter((x: any) => typeof x === 'string' && !x.startsWith('{'))
            : []);

      if (isEditMode && initialPost) {
        // Edit Mode: update all live Supabase fields
        const updatePayload: Partial<Post> = {
          title: title.trim(),
          category_id: normalizedCatId,
          year: Number(year),
          play_store_url: normalizedLink,
          content: finalCleanContent,
          summary,
          thumbnail_url: finalThumbnailUrl || null,
          is_featured: isFeatured,
          content_format: 'rich_html_v1',
          target_audience: finalAudienceList,
          prompt: isPromptActive ? combinedPromptText : '',
          generate_prompt: isPromptActive ? combinedPromptText : '',
          generate_prompt_enabled: Boolean(isPromptActive),
          scene_count: numScenesCount,
          scenes: sceneStrings,
          key_features: initialPost.key_features || [],
          view_count: typeof initialPost.view_count === 'number' ? initialPost.view_count : (initialPost.views_count ?? 0),
          views_count: typeof initialPost.views_count === 'number' ? initialPost.views_count : (initialPost.view_count ?? 0),
          updated_at: new Date().toISOString(),
        };

        const res = await editApp(initialPost.id, updatePayload);
        if (!res.success) {
          showToast(res.error || 'Failed to save changes.', 'error');
          setIsSubmitting(false);
          return;
        }

        setIsDirty(false);
        showToast('Changes saved', 'success');
        navigate('/apps');
      } else {
        // Add Mode
        const newPost: Post = {
          id: postId,
          title: title.trim(),
          category_id: normalizedCatId,
          year: Number(year),
          play_store_url: normalizedLink,
          content: finalCleanContent,
          summary,
          thumbnail_url: finalThumbnailUrl || null,
          is_featured: isFeatured,
          publish_date: new Date().toISOString(),
          view_count: 0,
          views_count: 0,
          content_format: 'rich_html_v1',
          is_published: true,
          target_audience: finalAudienceList,
          prompt: isPromptActive ? combinedPromptText : '',
          generate_prompt: isPromptActive ? combinedPromptText : '',
          generate_prompt_enabled: Boolean(isPromptActive),
          scene_count: numScenesCount,
          scenes: sceneStrings,
          key_features: [],
        };

        const res = await addApp(newPost);
        if (!res.success) {
          showToast(res.error || 'Failed to add app.', 'error');
          setIsSubmitting(false);
          return;
        }

        setIsDirty(false);
        showToast('App added', 'success');
        navigate('/apps');
      }
    } catch (err: any) {
      showToast(err?.message || 'Unexpected error occurred while saving.', 'error');
      setIsSubmitting(false);
    }
  };

  const handleCancelClick = () => {
    if (isDirty) {
      setShowCancelPrompt(true);
    } else {
      navigate('/apps');
    }
  };

  // Date and Time formatting for info box in Edit mode
  const formattedCreated = (() => {
    if (!initialPost?.publish_date) return { date: '—', time: '—' };
    const d = new Date(initialPost.publish_date);
    const date = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const pad = (n: number) => String(n).padStart(2, '0');
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return { date, time };
  })();

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* PAGE HEADER:
          - Breadcrumb in muted 16px: "Manage Apps" (link) / "Add New App" in white. (On edit page: "Manage Apps / Edit App").
          - Title "Add New App" in 28px bold white (edit page: "Edit App").
          - Muted subtitle: "App entries will be displayed in the Opal Tech Android app." */}
      <div>
        <nav className="text-[16px] text-[#8A93A8] flex items-center gap-2 mb-1.5 font-normal">
          <Link to="/apps" className="hover:text-white transition-colors">
            Manage Apps
          </Link>
          <span>/</span>
          <span className="text-white font-medium">
            {isEditMode ? 'Edit App' : 'Add New App'}
          </span>
        </nav>
        <h1 className="text-white text-[28px] font-bold tracking-tight leading-tight">
          {isEditMode ? 'Edit App' : 'Add New App'}
        </h1>
        <p className="text-[#8A93A8] text-sm mt-1">
          App entries will be displayed in the {MOBILE_APP_LABEL}.
        </p>
      </div>

      {/* Guest Mode Notice */}
      {!isAdmin && (
        <div className="app-card p-4 border-[#252D42] bg-[#111726] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-[#FFD60A] shrink-0" />
            <p className="text-[#8A93A8]">
              <span className="text-white font-semibold">Viewing as Guest:</span> Anyone can browse the admin panel directly. Only <span className="text-[#FFD60A] font-semibold">nbekele79@gmail.com</span> can upload thumbnails, create, or edit apps.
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

      {/* Notice if logged in locally without live Supabase session */}
      {isAdmin && !hasLiveSession && (
        <div className="app-card p-4 border-[#F59E0B]/30 bg-[#241708] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-sm">
          <div className="flex items-start sm:items-center gap-3">
            <AlertCircle className="w-5 h-5 text-[#FFD60A] shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-white font-semibold text-xs sm:text-sm">
                Supabase Session Inactive (Offline / Mock Mode)
              </p>
              <p className="text-[#D1D5DB] text-xs mt-0.5 leading-relaxed">
                Database-level RLS requires a live Supabase Auth session for <strong className="text-white font-mono">nbekele79@gmail.com</strong>. Since Email logins are disabled in your Supabase dashboard, saving will be blocked by RLS until enabled.
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="px-3 py-1.5 rounded-[8px] bg-[#FFD60A] text-[#1A1F71] hover:bg-[#FFE047] text-xs font-bold shrink-0 transition-colors whitespace-nowrap"
          >
            Go to Login & Fix Guide
          </Link>
        </div>
      )}

      {/* The form sits inside one large card:
          background #111726, border, radius 16px, padding 20px with 28px vertical space between fields */}
      <form
        onSubmit={handleSubmit}
        className="app-card p-[20px] space-y-[28px] border-[#1E2638] shadow-2xl"
      >
        {/* 1. BANNER IMAGE (not required):
            YouTube thumbnail aspect ratio: 16:9 (1280×720px) */}
        <div>
          <label className="field-label">BANNER IMAGE</label>
          <div
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            className={`relative w-full aspect-video rounded-[14px] border border-dashed transition-all overflow-hidden flex flex-col items-center justify-center text-center ${
              thumbnailUrl ? 'p-0 border-solid border-[#252D42]' : 'p-4'
            } ${
              isDragging
                ? 'border-[#FFD60A] bg-[#16203D]'
                : 'border-[#2A3350] bg-[#0D1220]/50 hover:bg-[#0D1220]'
            }`}
          >
            {thumbnailUrl ? (
              // Preview State (16:9 YouTube Thumbnail aspect ratio)
              <div className="relative w-full h-full flex items-center justify-center group overflow-hidden">
                <img
                  src={thumbnailUrl}
                  alt="Banner preview"
                  className="w-full h-full object-cover rounded-[13px]"
                />
                <div className="absolute top-3 left-3 bg-[#0A0E1A]/85 backdrop-blur-sm border border-[#252D42] text-[#FFD60A] text-[11px] font-semibold px-2 py-0.5 rounded-[6px] pointer-events-none shadow">
                  16:9 YouTube Thumbnail
                </div>
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity rounded-[13px] flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-[36px] px-3.5 rounded-[8px] bg-[#111A5E] border border-[#1E2A80] text-[#E6E9FF] text-xs font-semibold hover:bg-[#162277] transition-colors"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveThumbnail}
                    className="h-[36px] px-3.5 rounded-[8px] bg-[#2A1118] border border-[#4A1D26] text-[#F26D6D] text-xs font-semibold hover:bg-[#381620] transition-colors"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              // Empty Dropzone
              <div className="flex flex-col items-center justify-center select-none p-4">
                <div className="w-[52px] h-[52px] rounded-[12px] bg-[#1A2132] flex items-center justify-center text-[#8A93A8] mb-2.5 shadow-sm">
                  <ImageIcon className="w-6 h-6 text-[#8A93A8]" />
                </div>
                <div className="text-sm text-[#8A93A8]">
                  <span>Drag &amp; drop or </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[#FFD60A] font-semibold hover:underline focus:outline-none"
                  >
                    browse
                  </button>
                </div>
                <div className="text-[#5A6378] text-[14px] mt-1">
                  PNG, JPG, WebP – 16:9 YouTube thumbnail (recommended 1280×720px)
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png, image/jpeg, image/webp"
              onChange={handleFileInputChange}
              className="hidden"
            />
          </div>
        </div>

        {/* 2. APP TITLE * : text input, placeholder "e.g. Google Photos" */}
        <div>
          <label htmlFor="app-title-input" className="field-label">
            APP TITLE<span className="required"> *</span>
          </label>
          <input
            id="app-title-input"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setIsDirty(true);
              if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
            }}
            placeholder="e.g. Google Photos"
            className="custom-input w-full"
          />
          {errors.title && (
            <p className="text-[#FF6B6B] text-xs mt-1.5 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{errors.title}</span>
            </p>
          )}
        </div>

        {/* 3. CATEGORY * and YEAR * side by side (50% each, 12px gap) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-[12px]">
          {/* CATEGORY * */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="app-category-select" className="field-label mb-0">
                CATEGORY<span className="required"> *</span>
              </label>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-[#10B981] bg-[#10B981]/10 px-2 py-0.5 rounded-full font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
                  4 App Categories
                </span>
                <button
                  type="button"
                  onClick={handleSyncCategories}
                  disabled={isSyncingCategories}
                  title="Sync categories with Opal Tech Android app"
                  className="text-xs text-[#8A93A8] hover:text-[#FFFFFF] transition-colors flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[#1E2638]"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncingCategories ? 'animate-spin text-[#0066FF]' : ''}`} />
                  <span>Sync</span>
                </button>
              </div>
            </div>

            <div className="relative">
              <select
                id="app-category-select"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setIsDirty(true);
                  if (errors.category) {
                    setErrors((prev) => ({ ...prev, category: undefined }));
                  }
                }}
                className="custom-input w-full cursor-pointer appearance-none pr-9"
              >
                <option value="" disabled>
                  Select category
                </option>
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
            </div>
            {errors.category && (
              <p className="text-[#FF6B6B] text-xs mt-1.5 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.category}</span>
              </p>
            )}
          </div>

          {/* YEAR * */}
          <div>
            <label htmlFor="app-year-input" className="field-label">
              YEAR<span className="required"> *</span>
            </label>
            <input
              id="app-year-input"
              type="number"
              min={2000}
              max={2100}
              value={year}
              onChange={(e) => {
                setYear(parseInt(e.target.value, 10));
                setIsDirty(true);
                if (errors.year) setErrors((prev) => ({ ...prev, year: undefined }));
              }}
              className="custom-input w-full font-mono"
            />
            {errors.year && (
              <p className="text-[#FF6B6B] text-xs mt-1.5 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.year}</span>
              </p>
            )}
          </div>
        </div>

        {/* 4. LINK: accepts Google Play Store links (displays "Open") and other links (displays "Get it now") */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="app-playstore-input" className="field-label mb-0">
              LINK
            </label>
            {playStoreUrl.trim() && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full font-semibold transition-all ${
                  isGooglePlayStoreUrl(playStoreUrl)
                    ? 'bg-[#01875F]/20 text-[#00E676] border border-[#01875F]/40'
                    : 'bg-[#0066FF]/20 text-[#60A5FA] border border-[#0066FF]/40'
                }`}
              >
                {isGooglePlayStoreUrl(playStoreUrl) ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00E676]"></span>
                    Play Store Link &rarr; App displays &quot;Open&quot;
                  </>
                ) : (
                  <>
                    <ExternalLink className="w-3 h-3" />
                    Other Link &rarr; App displays &quot;Get it now&quot;
                  </>
                )}
              </span>
            )}
          </div>

          <div className="relative">
            {playStoreUrl.trim() && isGooglePlayStoreUrl(playStoreUrl) ? (
              <svg
                className="w-4 h-4 text-[#00E676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M3.609 1.814L13.792 12 3.61 22.186a2.404 2.404 0 0 1-.61-1.636V3.45c0-.623.23-1.198.609-1.636zm11.238 11.24l2.12-2.12-10.74-6.2c-.378-.218-.804-.265-1.206-.164l9.826 8.484zm0 1.892l-9.826 8.484c.402.101.828.054 1.206-.164l10.74-6.2-2.12-2.12zm1.096-1.096l3.197-1.846a1.999 1.999 0 0 0 0-3.468l-3.197-1.846-2.316 2.316 2.316 2.344z" />
              </svg>
            ) : (
              <LinkIcon className="w-4 h-4 text-[#5A6378] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <input
              id="app-playstore-input"
              type="url"
              value={playStoreUrl}
              onChange={(e) => {
                setPlayStoreUrl(e.target.value);
                setIsDirty(true);
                if (errors.playStoreUrl) {
                  setErrors((prev) => ({ ...prev, playStoreUrl: undefined }));
                }
              }}
              placeholder="https://play.google.com/store/apps/details?id=... or https://example.com"
              className="custom-input w-full pl-10"
            />
          </div>
          {errors.playStoreUrl ? (
            <p className="text-[#FF6B6B] text-xs mt-1.5 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{errors.playStoreUrl}</span>
            </p>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[#8A93A8] text-xs mt-1.5">
              <span>
                Accepts Google Play Store links (displays <strong className="text-[#00E676] font-semibold">&quot;Open&quot;</strong> on app) and other links (displays <strong className="text-[#60A5FA] font-semibold">&quot;Get it now&quot;</strong> on app).
              </span>
              <span className="text-[#5A6378]">Leave blank to omit.</span>
            </div>
          )}
        </div>

        {/* 5. DETAILED DESCRIPTION * & 6. Character Count:
            rich text editor with placeholder "Describe the app in detail... Paste directly from Google Docs to keep formatting."
            Minimum editor body height 430px.
            Under the editor, a muted 14px line: "{n} characters – formatting is preserved and rendered in the Android app" */}
        <div>
          <label className="field-label">
            DETAILED DESCRIPTION<span className="required"> *</span>
          </label>
          <RichTextEditor
            value={content}
            onChange={handleEditorChange}
            placeholder="Describe the app in detail... Paste directly from Google Docs to keep formatting."
            minHeight="430px"
            enableCodeBlockCopy={enableCodeBlockCopy}
            onToggleCodeBlockCopy={handleToggleCodeCopy}
            onAddCodeBlock={handleAddCodeBlockPart}
          />
          {errors.content && (
            <p className="text-[#FF6B6B] text-xs mt-1.5 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{errors.content}</span>
            </p>
          )}

          {/* 6. Character count indicator line */}
          <p className="text-[#8A93A8] text-[14px] mt-2">
            <span className="font-mono text-white">{charCount}</span> characters – formatting
            is preserved and rendered in the Android app
          </p>

          {/* Multiple Independent Code Blocks (Part 1, Part 2, Part 3...) */}
          <div ref={codeBlocksContainerRef} className="mt-5 border border-[#1E2638] rounded-[14px] p-5 bg-[#0D1220]/70 space-y-4 shadow-sm">
            {/* Header & Add Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2638]">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#111A5E] border border-[#1E2A80] flex items-center justify-center text-[#FFD60A] shrink-0">
                  <Code className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-white text-sm font-semibold flex items-center gap-2">
                    <span>INDEPENDENT CODE BLOCKS ({codeBlockParts.length})</span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-[#FFD60A]/10 text-[#FFD60A] border border-[#FFD60A]/30 font-bold">
                      Sequential Parts
                    </span>
                  </div>
                  <p className="text-[#8A93A8] text-xs mt-0.5">
                    Each code block appears at the end of the article, separate from article text, with its own part name and independent copy button.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddCodeBlockPart}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#111A5E] hover:bg-[#182375] text-[#FFD60A] text-xs font-semibold border border-[#1E2A80] transition-colors cursor-pointer self-start sm:self-center shrink-0"
                title="Add sequential code block part"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Code Block (Part {codeBlockParts.length + 1})</span>
              </button>
            </div>

            {/* Code Block Cards List */}
            {codeBlockParts.length === 0 ? (
              <div className="border border-dashed border-[#1E2638] rounded-[10px] p-4 text-center bg-[#090D18]">
                <p className="text-[#8A93A8] text-xs">
                  No code blocks added yet. Click <span className="text-[#FFD60A] font-medium">"Code block"</span> in the editor toolbar or click <span className="text-white font-medium">"+ Add Code Block"</span> above to add <span className="text-[#FFD60A] font-mono">Part 1</span>.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {codeBlockParts.map((part) => {
                  const isCopied = copiedPartId === part.id;
                  return (
                    <div
                      key={part.id}
                      className="border border-[#1E2638] rounded-[12px] bg-[#0A0E1A] overflow-hidden shadow-sm transition-all"
                    >
                      {/* Part Card Header */}
                      <div className="flex items-center justify-between px-4 py-2.5 bg-[#141A29] border-b border-[#1E2638]">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] border border-[#FFD60A]/30 text-xs font-mono font-bold tracking-wider">
                            {part.label}
                          </span>
                          <span className="text-xs text-[#8A93A8]">
                            Prompt Box &bull; <span className="font-mono text-white">{part.content.length}</span> chars
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* Independent Copy Button for this specific part */}
                          <button
                            type="button"
                            onClick={() => handleCopyCodeBlockPart(part)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-xs font-medium transition-all cursor-pointer ${
                              isCopied
                                ? 'bg-[#3DDC84] text-[#0A0E1A] font-bold'
                                : 'bg-[#1E2638] hover:bg-[#252F48] text-[#E6E9FF] border border-[#2B354F]'
                            }`}
                            title={`Copy only ${part.label} content`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#0A0E1A]" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-[#FFD60A]" />
                                <span>Copy {part.label}</span>
                              </>
                            )}
                          </button>

                          {/* Delete / Remove this part */}
                          <button
                            type="button"
                            onClick={() => handleRemoveCodeBlockPart(part.id)}
                            className="p-1.5 rounded-[7px] text-[#8A93A8] hover:text-[#FF6B6B] hover:bg-[#FF6B6B]/10 transition-colors"
                            title={`Remove ${part.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Part Code Content Input Area */}
                      <div className="p-3.5 bg-[#0D1220]">
                        <textarea
                          value={part.content}
                          onChange={(e) => handleUpdateCodeBlockPart(part.id, e.target.value)}
                          placeholder={`Enter or paste prompt / code for ${part.label}...`}
                          rows={4}
                          className="w-full bg-[#111726] text-[#E6E9FF] font-mono text-[13px] leading-relaxed p-3 rounded-[8px] border border-[#1E2638] focus:border-[#FFD60A] focus:outline-none resize-y placeholder:text-[#5A6378]"
                        />
                        <div className="flex items-center justify-between text-[11px] text-[#8A93A8] mt-1.5 px-0.5">
                          <span>Copies strictly this part's content without mixing with other parts.</span>
                          <span className="font-mono">{part.content.split('\n').length} lines</span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Quick button to append next part */}
                <button
                  type="button"
                  onClick={handleAddCodeBlockPart}
                  className="w-full py-2.5 rounded-[10px] border border-dashed border-[#1E2A80] bg-[#111A5E]/20 hover:bg-[#111A5E]/50 text-[#FFD60A] text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Another Code Block (Part {codeBlockParts.length + 1})</span>
                </button>
              </div>
            )}

            {/* Code Block Copy Option Control Box */}
            <div className="mt-2 pt-3 border-t border-[#1E2638] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div>
                  <div className="text-white text-xs font-semibold flex items-center gap-2">
                    <span>Show Copy Button on Front Page</span>
                    {enableCodeBlockCopy ? (
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.2 rounded bg-[#3DDC84]/10 text-[#3DDC84] border border-[#3DDC84]/30 font-bold">
                        Visible
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.2 rounded bg-[#FF6B6B]/10 text-[#FF6B6B] border border-[#FF6B6B]/30 font-bold">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="text-[#8A93A8] text-[11px] mt-0.5">
                    Controls whether the interactive Copy button appears below code block parts on the front page and Android app.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enableCodeBlockCopy}
                onClick={() => handleToggleCodeCopy(!enableCodeBlockCopy)}
                className={`w-[44px] h-[24px] rounded-full p-0.5 transition-colors relative cursor-pointer focus-ring-accent shrink-0 ${
                  enableCodeBlockCopy ? 'bg-[#FFD60A]' : 'bg-[#252D42]'
                }`}
                title={enableCodeBlockCopy ? 'Copy button will be shown' : 'Copy button will be hidden'}
              >
                <div
                  className={`w-[20px] h-[20px] rounded-full bg-white transition-transform ${
                    enableCodeBlockCopy ? 'translate-x-[20px]' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* GENERATE PROMPT (OPTIONAL):
            Admin-controlled prompt section for the Android app.
            Allows entering a prewritten prompt and setting the number of scenes for All Scenes mode. */}
        <div className="border border-[#1E2638] rounded-[14px] p-5 bg-[#0D1220]/70 space-y-4 shadow-sm">
          {/* Header & Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2638]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-gradient-to-br from-[#E040FB]/20 to-[#00E5FF]/20 border border-[#E040FB]/40 flex items-center justify-center text-[#E040FB] shrink-0 shadow-sm">
                <Sparkles className="w-5 h-5 text-[#00E5FF]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-white text-[15px] font-bold tracking-wide">
                    GENERATE PROMPT
                  </span>
                  <span className="text-[11px] font-semibold text-[#8A93A8] uppercase tracking-wider bg-[#1E2638] px-2 py-0.5 rounded-full">
                    Optional
                  </span>
                  {generatePromptEnabled ? (
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-[#00E5FF]/10 text-[#00E5FF] border border-[#00E5FF]/30 font-bold">
                      Active on Android
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-[#8A93A8]/10 text-[#8A93A8] border border-[#8A93A8]/20 font-medium">
                      Disabled
                    </span>
                  )}
                </div>
                <p className="text-[#8A93A8] text-xs mt-0.5">
                  Provide a prewritten prompt for this article and configure scene division for the Android app.
                </p>
              </div>
            </div>

            {/* Toggle switch */}
            <div className="flex items-center gap-2.5 self-start sm:self-center">
              <span className="text-xs text-[#8A93A8]">
                {generatePromptEnabled ? 'Enabled' : 'Disabled'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={generatePromptEnabled}
                onClick={() => {
                  setGeneratePromptEnabled(!generatePromptEnabled);
                  setIsDirty(true);
                  if (errors.generatePrompt) {
                    setErrors((prev) => ({ ...prev, generatePrompt: undefined }));
                  }
                }}
                className={`w-[48px] h-[28px] rounded-full p-1 transition-colors relative cursor-pointer focus-ring-accent shrink-0 ${
                  generatePromptEnabled ? 'bg-[#FFD60A]' : 'bg-[#252D42]'
                }`}
                title={generatePromptEnabled ? 'Disable Generate Prompt section' : 'Enable Generate Prompt section'}
              >
                <div
                  className={`w-[20px] h-[20px] rounded-full bg-white transition-transform ${
                    generatePromptEnabled ? 'translate-x-[20px]' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* When disabled notice */}
          {!generatePromptEnabled && (
            <p className="text-[#5A6378] text-xs italic">
              Generate Prompt section is currently disabled for this article. The Android app will not show any Generate button, blank container, or prompt section.
            </p>
          )}

          {/* When enabled: Inputs and Scene Division Preview */}
          {generatePromptEnabled && (
            <div className="space-y-4 pt-1 animate-in fade-in duration-150">
              {/* Big General Generate Prompt Card */}
              <div className="border border-[#1E2638] rounded-[12px] bg-[#111726] overflow-hidden shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-3 bg-[#161D30] border-b border-[#1E2638] gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#FFD60A]" />
                    <label htmlFor="generate-prompt-textarea" className="text-white text-xs font-bold uppercase tracking-wider">
                      COMPLETE PREWRITTEN PROMPT (GENERAL)<span className="text-[#FF6B6B]"> *</span>
                    </label>
                    <span className="text-[#8A93A8] text-xs font-mono ml-1">
                      {generatePromptText.length} chars • {generatePromptText.trim() ? generatePromptText.trim().split(/\s+/).length : 0} words
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Functional PASTE BUTTON inside big general card */}
                    <button
                      type="button"
                      onClick={handlePasteBigPrompt}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-xs font-semibold transition-all cursor-pointer ${
                        bigPromptPasted
                          ? 'bg-[#3DDC84] text-[#0A0E1A]'
                          : 'bg-[#111A5E] hover:bg-[#182375] text-[#FFD60A] border border-[#1E2A80]'
                      }`}
                      title="Paste prompt from phone clipboard into general card"
                    >
                      {bigPromptPasted ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0A0E1A]" />
                          <span>Pasted!</span>
                        </>
                      ) : (
                        <>
                          <ClipboardPaste className="w-3.5 h-3.5 text-[#FFD60A]" />
                          <span>Paste Prompt</span>
                        </>
                      )}
                    </button>

                    {/* Copy button for big general card */}
                    <button
                      type="button"
                      onClick={handleCopyBigPrompt}
                      disabled={!generatePromptText.trim()}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-xs font-medium transition-all cursor-pointer ${
                        bigPromptCopied
                          ? 'bg-[#3DDC84] text-[#0A0E1A] font-bold'
                          : 'bg-[#1E2638] hover:bg-[#252F48] text-[#E6E9FF] border border-[#2B354F] disabled:opacity-40'
                      }`}
                      title="Copy complete general prompt"
                    >
                      {bigPromptCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0A0E1A]" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#8A93A8]" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    {generatePromptText.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setGeneratePromptText('');
                          setIsDirty(true);
                        }}
                        className="p-1.5 rounded-[7px] text-[#8A93A8] hover:text-[#FF6B6B] hover:bg-[#FF6B6B]/10 transition-colors"
                        title="Clear general prompt"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-4 bg-[#0D1220]">
                  <textarea
                    id="generate-prompt-textarea"
                    rows={5}
                    value={generatePromptText}
                    onChange={(e) => {
                      setGeneratePromptText(e.target.value);
                      setIsDirty(true);
                      if (errors.generatePrompt) {
                        setErrors((prev) => ({ ...prev, generatePrompt: undefined }));
                      }
                    }}
                    placeholder="Enter or paste the complete prompt text for this article (e.g., Attire, Pose, Environment, Lighting, Composition instructions)..."
                    className="w-full bg-[#111726] text-[#E6E9FF] font-mono text-[13.5px] leading-relaxed p-3.5 rounded-[8px] border border-[#1E2638] focus:border-[#FFD60A] focus:outline-none resize-y min-h-[120px] placeholder:text-[#5A6378]"
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-2 pt-2 border-t border-[#1E2638] text-xs">
                    <p className="text-[#8A93A8]">
                      This complete prompt is saved with the article and delivered to the Opal Tech Android app for prompt copying and generation.
                    </p>
                    {generatePromptText.trim() && individualScenes.length > 1 && (
                      <button
                        type="button"
                        onClick={handleDistributeBigPrompt}
                        className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline font-semibold cursor-pointer shrink-0"
                        title="Divide this prompt across the separate part cards below"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                        <span>Distribute to Part Cards</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {errors.generatePrompt && (
                <p className="text-[#FF6B6B] text-xs flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{errors.generatePrompt}</span>
                </p>
              )}

              {/* Number of Scenes Setting Controller */}
              <div className="bg-[#111726] border border-[#1E2638] rounded-[10px] p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label htmlFor="num-scenes-input" className="text-white text-xs font-semibold uppercase tracking-wider block">
                      NUMBER OF SCENES (PARTS)
                    </label>
                    <p className="text-[#8A93A8] text-xs mt-0.5">
                      Determines how many parts are created. Click a preset (e.g. 2) to display separate cards for each part below.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-center">
                    {/* Stepper minus */}
                    <button
                      type="button"
                      onClick={() => handleSetSceneCount(generatePromptScenes - 1)}
                      disabled={generatePromptScenes <= 1}
                      className="w-8 h-8 rounded-[8px] bg-[#1A2132] hover:bg-[#252D42] disabled:opacity-40 text-white font-bold flex items-center justify-center transition-colors border border-[#252D42] cursor-pointer"
                      title="Decrease scenes"
                    >
                      -
                    </button>

                    <input
                      id="num-scenes-input"
                      type="number"
                      min={1}
                      max={20}
                      value={generatePromptScenes}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val)) {
                          handleSetSceneCount(val);
                        }
                      }}
                      className="custom-input w-16 text-center font-mono font-bold text-sm h-8 py-0"
                    />

                    {/* Stepper plus */}
                    <button
                      type="button"
                      onClick={() => handleSetSceneCount(generatePromptScenes + 1)}
                      disabled={generatePromptScenes >= 20}
                      className="w-8 h-8 rounded-[8px] bg-[#1A2132] hover:bg-[#252D42] disabled:opacity-40 text-white font-bold flex items-center justify-center transition-colors border border-[#252D42] cursor-pointer"
                      title="Increase scenes"
                    >
                      +
                    </button>

                    {/* Quick Presets */}
                    <div className="flex items-center gap-1 ml-2">
                      {[1, 2, 3, 4, 5].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => handleSetSceneCount(count)}
                          className={`px-2.5 py-1 rounded-[6px] text-xs font-mono font-semibold transition-colors cursor-pointer border ${
                            generatePromptScenes === count
                              ? 'bg-[#FFD60A] text-[#1A1F71] border-[#FFD60A]'
                              : 'bg-[#161D30] text-[#8A93A8] border-[#252D42] hover:text-white'
                          }`}
                        >
                          {count}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* SEPARATE CARDS FOR EACH PART */}
              <div className="border border-[#1E2638] rounded-[12px] p-4 bg-[#0B0F1C] space-y-3.5">
                {/* Parts Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#1E2638] gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#00E5FF]" />
                    <span className="text-white text-xs font-bold uppercase tracking-wider">
                      SEPARATE PART CARDS ({individualScenes.length} {individualScenes.length === 1 ? 'PART' : 'PARTS'})
                    </span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-[#00E5FF]/10 text-[#00E5FF] border border-[#00E5FF]/30 font-bold">
                      Independent Prompts
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {individualScenes.some((s) => s.content.trim()) && (
                      <button
                        type="button"
                        onClick={handleCombinePartsToBig}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#161D30] hover:bg-[#1E2638] text-xs font-medium text-[#FFD60A] border border-[#252D42] transition-colors cursor-pointer"
                        title="Combine all part cards into the general prompt above"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                        <span>Combine to General Card</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleAddSceneCard}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#111A5E] hover:bg-[#182375] text-[#FFD60A] text-xs font-semibold border border-[#1E2A80] transition-colors cursor-pointer"
                      title="Add another part card"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Part</span>
                    </button>
                  </div>
                </div>

                {/* Individual Scene Cards List */}
                <div className="space-y-3.5">
                  {individualScenes.map((scene) => (
                    <div
                      key={scene.id || `scene-${scene.part}`}
                      className="border border-[#1E2638] rounded-[12px] bg-[#0A0E1A] overflow-hidden shadow-sm transition-all"
                    >
                      {/* Card Header with Part Name and Action Buttons */}
                      <div className="flex items-center justify-between px-4 py-2.5 bg-[#141A29] border-b border-[#1E2638]">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/30 text-xs font-mono font-bold tracking-wider">
                            {scene.label}
                          </span>
                          <span className="text-xs text-[#8A93A8]">
                            Prompt Part &bull; <span className="font-mono text-white">{scene.content.length}</span> chars
                            {scene.content.trim() ? ` • ${scene.content.trim().split(/\s+/).length} words` : ''}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* Functional PASTE BUTTON inside this specific card */}
                          <button
                            type="button"
                            onClick={() => handlePasteIntoScene(scene.part)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-xs font-semibold transition-all cursor-pointer ${
                              pastedPartIndex === scene.part
                                ? 'bg-[#3DDC84] text-[#0A0E1A]'
                                : 'bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 text-[#00E5FF] border border-[#00E5FF]/40'
                            }`}
                            title={`Paste prompt from clipboard into ${scene.label}`}
                          >
                            {pastedPartIndex === scene.part ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#0A0E1A]" />
                                <span>Pasted!</span>
                              </>
                            ) : (
                              <>
                                <ClipboardPaste className="w-3.5 h-3.5 text-[#00E5FF]" />
                                <span>Paste</span>
                              </>
                            )}
                          </button>

                          {/* Copy button for this specific part */}
                          <button
                            type="button"
                            onClick={() => handleCopySceneContent(scene.part, scene.content)}
                            disabled={!scene.content.trim()}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-xs font-medium transition-all cursor-pointer ${
                              copiedPartIndex === scene.part
                                ? 'bg-[#3DDC84] text-[#0A0E1A] font-bold'
                                : 'bg-[#1E2638] hover:bg-[#252F48] text-[#E6E9FF] border border-[#2B354F] disabled:opacity-40'
                            }`}
                            title={`Copy ${scene.label} prompt`}
                          >
                            {copiedPartIndex === scene.part ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#0A0E1A]" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-[#8A93A8]" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          {/* Delete this part card if more than 1 part */}
                          {individualScenes.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSceneCard(scene.part)}
                              className="p-1.5 rounded-[7px] text-[#8A93A8] hover:text-[#FF6B6B] hover:bg-[#FF6B6B]/10 transition-colors"
                              title={`Remove ${scene.label}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Card Textarea Body for writing/adding prompt inside each card separately */}
                      <div className="p-3.5 bg-[#0D1220]">
                        <textarea
                          value={scene.content}
                          onChange={(e) => handleUpdateSceneContent(scene.part, e.target.value)}
                          placeholder={`Enter or paste prompt for ${scene.label} separately (e.g. Attire, Subject, Pose, or Environment instructions)...`}
                          rows={4}
                          className="w-full bg-[#111726] text-[#E6E9FF] font-mono text-[13px] leading-relaxed p-3 rounded-[8px] border border-[#1E2638] focus:border-[#00E5FF] focus:outline-none resize-y placeholder:text-[#5A6378]"
                        />
                        <div className="flex items-center justify-between text-[11px] text-[#8A93A8] mt-1.5 px-0.5">
                          <span>
                            In the Android app, selecting All Scenes will provide this as <strong className="text-white">{scene.label}</strong>.
                          </span>
                          <span className="font-mono">{scene.content ? scene.content.split('\n').length : 0} lines</span>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Add next part card button */}
                  <button
                    type="button"
                    onClick={handleAddSceneCard}
                    className="w-full py-2.5 rounded-[10px] border border-dashed border-[#00E5FF]/40 bg-[#00E5FF]/5 hover:bg-[#00E5FF]/10 text-[#00E5FF] text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Another Part Card (Part {individualScenes.length + 1})</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 7. FEATURED:
            a bordered box (radius 10px) containing a toggle switch
            (off by default, white thumb on a dark gray track, yellow track when on)
            and the label "Mark as featured" in muted 18px. It saves to is_featured. */}
        <div className="border border-[#1E2638] rounded-[10px] p-4 bg-[#0D1220]/40 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Toggle Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={isFeatured}
              onClick={() => {
                setIsFeatured(!isFeatured);
                setIsDirty(true);
              }}
              className={`w-[48px] h-[28px] rounded-full p-1 transition-colors relative cursor-pointer focus-ring-accent ${
                isFeatured ? 'bg-[#FFD60A]' : 'bg-[#252D42]'
              }`}
            >
              <div
                className={`w-[20px] h-[20px] rounded-full bg-white transition-transform ${
                  isFeatured ? 'translate-x-[20px]' : 'translate-x-0'
                }`}
              />
            </button>
            <span className="text-[#8A93A8] text-[18px] font-medium select-none">
              Mark as featured
            </span>
          </div>
          {isFeatured && (
            <span className="text-xs font-semibold text-[#FFD60A] uppercase tracking-wider bg-[#FFD60A]/10 px-2.5 py-1 rounded-full border border-[#FFD60A]/30">
              Featured Active
            </span>
          )}
        </div>

        {/* 8. INFO BOX:
            background #0F1A5A with a 1px border #1E2A80, radius 12px, padding 16px
            with a yellow circled "i" icon and the text:
            "Auto-filled on save: Date Added (server timestamp), Time Added (HH:MM:SS), View Count (starts at 0). These cannot be edited manually."
            The words "Auto-filled on save:" are bold white and the rest is muted.
            In edit mode, show the real date, time and view count in this box as read-only text. */}
        <div className="bg-[#0F1A5A] border border-[#1E2A80] rounded-[12px] p-[16px] flex items-start gap-3">
          <Info className="w-5 h-5 text-[#FFD60A] shrink-0 mt-0.5" />
          <div className="text-sm leading-relaxed">
            {isEditMode && initialPost ? (
              <div>
                <span className="text-white font-bold">Post Metadata: </span>
                <span className="text-[#8A93A8]">
                  Date Added:{' '}
                  <span className="text-white font-medium">{formattedCreated.date}</span>, Time:{' '}
                  <span className="text-white font-mono">{formattedCreated.time}</span>, Views:{' '}
                  <span className="text-white font-mono">
                    {Number(initialPost.view_count || 0).toLocaleString()}
                  </span>
                  . These cannot be edited manually.
                </span>
              </div>
            ) : (
              <div>
                <span className="text-white font-bold">Auto-filled on save: </span>
                <span className="text-[#8A93A8]">
                  Date Added (server timestamp), Time Added (HH:MM:SS), View Count (starts at 0).
                  These cannot be edited manually.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 9. BUTTONS ROW:
            right aligned: navy "Cancel" button (returns to /apps)
            and a yellow "+ Add App" button (edit mode label: "Save Changes").
            Disable the buttons and show a spinner while saving. */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={handleCancelClick}
            disabled={isSubmitting}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            disabled={isSubmitting || !isAdmin}
            title={!isAdmin ? 'Only admin (nbekele79@gmail.com) can save apps' : undefined}
          >
            {isEditMode
              ? isAdmin
                ? 'Save Changes'
                : 'Save Changes (Admin Only)'
              : isAdmin
              ? '+ Add App'
              : '+ Add App (Admin Only)'}
          </Button>
        </div>
      </form>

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
                  <AlertCircle className="w-4 h-4 shrink-0" />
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

      {/* Unsaved Changes Confirmation Modal */}
      {showCancelPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="app-card w-full max-w-[400px] p-6 shadow-2xl border-[#252D42] space-y-4">
            <h3 className="text-white text-lg font-bold">Discard unsaved changes?</h3>
            <p className="text-[#8A93A8] text-sm leading-relaxed">
              You have made modifications to this app entry that have not yet been saved. Leaving
              now will discard these changes.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                variant="secondary"
                onClick={() => setShowCancelPrompt(false)}
              >
                Keep Editing
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setShowCancelPrompt(false);
                  navigate('/apps');
                }}
              >
                Discard &amp; Exit
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
