/**
 * Utilities for Multiple Independent Code Blocks (Part 1, Part 2, Part 3...)
 * displayed at the end of the article, separate from article text, with
 * reliable per-part copying that works in both Admin Panel and Android app.
 */

export interface CodeBlockPart {
  id: string;
  partNumber: number;
  label: string;
  content: string;
}

/**
 * Universal, reliable clipboard copy utility that never stops working
 * in browser iframes, after focus changes, or across multiple articles.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  const content = text ?? '';

  // 1. Try modern Async Clipboard API first if available and supported
  if (navigator?.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(content);
      return true;
    } catch {
      // Permission denied or document focus lost in iframe, proceed immediately to fallback
    }
  }

  // 2. Universal synchronous DOM fallback
  try {
    const el = document.createElement('textarea');
    el.value = content;
    el.setAttribute('tabindex', '-1');
    el.setAttribute('aria-hidden', 'true');
    // Position within active viewport so browser always permits copying
    el.style.position = 'fixed';
    el.style.top = '0';
    el.style.left = '0';
    el.style.width = '24px';
    el.style.height = '24px';
    el.style.padding = '0';
    el.style.border = 'none';
    el.style.outline = 'none';
    el.style.boxShadow = 'none';
    el.style.background = 'transparent';
    el.style.color = 'transparent';
    el.style.opacity = '0.01';
    el.style.zIndex = '99999';

    document.body.appendChild(el);
    el.focus();
    el.select();
    el.setSelectionRange(0, content.length);

    const successful = document.execCommand('copy');
    document.body.removeChild(el);

    if (successful) {
      return true;
    }
  } catch (err) {
    console.error('Fallback execCommand copy failed:', err);
  }

  return false;
}

/**
 * Universal clipboard read utility to paste text into prompt inputs on desktop and mobile.
 */
export async function readTextFromClipboard(): Promise<{ text: string | null; error?: string }> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
    try {
      const text = await navigator.clipboard.readText();
      return { text: text || '' };
    } catch (err: any) {
      console.warn('navigator.clipboard.readText error:', err);
      return {
        text: null,
        error:
          'Clipboard read permission denied by browser. On your mobile phone, you can also tap and hold inside the text box and tap "Paste".',
      };
    }
  }
  return {
    text: null,
    error: 'Clipboard reading not supported in this browser. Please tap and hold the box to paste.',
  };
}

/**
 * Parses article content and target_audience to separate the pure article body HTML
 * from the trailing code blocks so the article editor only edits article text,
 * and code blocks are managed as independent sequential parts.
 */
export function extractCodeBlocksFromContent(
  rawContent?: string | null,
  targetAudience?: any
): { articleHtml: string; parts: CodeBlockPart[] } {
  if (!rawContent || !rawContent.trim()) {
    const audienceParts = parseAudienceCodeBlocks(targetAudience);
    return { articleHtml: '', parts: audienceParts };
  }

  const parts: CodeBlockPart[] = [];
  const audienceParts = parseAudienceCodeBlocks(targetAudience);

  // If structured code_blocks exist in target_audience, prioritize them
  if (audienceParts.length > 0) {
    const cleanedHtml = stripCodeBlocksFromHtml(rawContent);
    return { articleHtml: cleanedHtml, parts: audienceParts };
  }

  // Otherwise, parse existing code blocks from HTML markup
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawContent, 'text/html');

    // 1. Look for structured .code-block-card elements
    const cards = doc.querySelectorAll('.code-block-card');
    if (cards.length > 0) {
      cards.forEach((card, idx) => {
        const partNum = parseInt(card.getAttribute('data-part') || String(idx + 1), 10) || (idx + 1);
        const label = card.getAttribute('data-part-label') || `Part ${partNum}`;
        const codeEl = card.querySelector('code') || card.querySelector('pre');
        const codeText = codeEl ? (codeEl.textContent || '') : '';

        parts.push({
          id: `part-${partNum}-${idx}`,
          partNumber: partNum,
          label,
          content: codeText,
        });

        card.remove();
      });

      const container = doc.querySelector('.code-blocks-container');
      if (container) container.remove();

      return {
        articleHtml: doc.body.innerHTML.trim(),
        parts,
      };
    }

    // 2. Look for legacy pre.prompt-box or pre elements
    const preElements = doc.querySelectorAll('pre.prompt-box, pre');
    if (preElements.length > 0) {
      preElements.forEach((pre, idx) => {
        const partNum = parseInt(pre.getAttribute('data-part') || String(idx + 1), 10) || (idx + 1);
        const label = pre.getAttribute('data-part-label') || `Part ${partNum}`;
        // Strip any embedded button text inside
        pre.querySelectorAll('button').forEach((b) => b.remove());
        const codeEl = pre.querySelector('code') || pre;
        const codeText = codeEl.textContent || '';

        parts.push({
          id: `part-${partNum}-${idx}`,
          partNumber: partNum,
          label,
          content: codeText,
        });

        pre.remove();
      });

      return {
        articleHtml: doc.body.innerHTML.trim(),
        parts,
      };
    }
  } catch (err) {
    console.error('Failed to parse code blocks from content:', err);
  }

  return { articleHtml: rawContent, parts: [] };
}

function parseAudienceCodeBlocks(targetAudience: any): CodeBlockPart[] {
  if (!targetAudience) return [];
  let parsed: any = targetAudience;
  if (typeof targetAudience === 'string') {
    try {
      parsed = JSON.parse(targetAudience);
    } catch {
      return [];
    }
  }
  if (typeof parsed !== 'object' || parsed === null) return [];
  const list = parsed.code_blocks || parsed.codeBlocks || parsed.code_parts;
  if (Array.isArray(list) && list.length > 0) {
    return list.map((item: any, idx: number) => {
      const partNum = item.part || item.partNumber || (idx + 1);
      return {
        id: item.id || `part-${partNum}-${idx}`,
        partNumber: partNum,
        label: item.label || `Part ${partNum}`,
        content: item.content || item.prompt || '',
      };
    });
  }
  return [];
}

export function stripCodeBlocksFromHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<div[^>]*class="[^"]*code-blocks-container[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<div[^>]*data-code-blocks="true"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<div[^>]*class="[^"]*code-block-card[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
    .trim();
}

/**
 * Assembles the full article HTML with the separate code block cards at the end.
 */
export function assembleContentWithCodeBlocks(
  articleHtml: string,
  parts: CodeBlockPart[]
): string {
  const cleanArticle = stripCodeBlocksFromHtml(articleHtml || '').trim();

  if (!parts || parts.length === 0) {
    return cleanArticle;
  }

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const cardsHtml = parts
    .map((p) => {
      return `
    <div class="code-block-card my-4" data-part="${p.partNumber}" data-part-label="${p.label}">
      <div class="code-block-part-header font-semibold text-sm mb-2 text-[#E6E9FF]">${p.label}</div>
      <pre class="prompt-box" data-part="${p.partNumber}" data-part-label="${p.label}" data-copy="true"><code>${escapeHtml(p.content)}</code></pre>
    </div>`.trim();
    })
    .join('\n\n');

  const containerHtml = `
<div class="code-blocks-container my-6 space-y-4" data-code-blocks="true">
  ${cardsHtml}
</div>`.trim();

  return cleanArticle ? `${cleanArticle}\n\n${containerHtml}` : containerHtml;
}
