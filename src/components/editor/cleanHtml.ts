import DOMPurify from 'dompurify';

/**
 * Robust Google Docs HTML Cleaner:
 * Preserves text, headings, lists, tables, links, bold, italic, underline, strikethrough,
 * while stripping proprietary wrapper tags, internal GUIDs, fonts, and inline color styles.
 */
export function cleanGoogleDocsHtml(html: string): string {
  if (!html || !html.trim()) return '';

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // Remove any embedded copy buttons inside pre or prompt-box so button text is not ingested as code
    doc.querySelectorAll('pre button, .prompt-box button, [data-copy-button]').forEach((btn) => {
      btn.remove();
    });

    // 1. Remove Google Docs outer wrapper <b id="docs-internal-guid-..." style="font-weight:normal;">
    const docsWrappers = doc.querySelectorAll('b[id^="docs-internal-guid"], [id^="docs-internal-guid"]');
    docsWrappers.forEach((wrapper) => {
      wrapper.removeAttribute('id');
      if (wrapper.tagName === 'B') {
        const style = wrapper.getAttribute('style') || '';
        if (style.includes('font-weight:normal') || style.includes('font-weight: normal')) {
          // Unwrap wrapper
          const parent = wrapper.parentNode;
          if (parent) {
            while (wrapper.firstChild) {
              parent.insertBefore(wrapper.firstChild, wrapper);
            }
            parent.removeChild(wrapper);
          }
        }
      }
    });

    // 2. Process paragraphs with heading classes (e.g. class="title", class="subtitle")
    const paragraphs = Array.from(doc.querySelectorAll('p'));
    paragraphs.forEach((p) => {
      const cls = (p.getAttribute('class') || '').toLowerCase();
      const style = (p.getAttribute('style') || '').toLowerCase();

      if (cls.includes('title') || style.includes('font-size: 24pt') || style.includes('font-size: 26pt') || style.includes('font-size: 32px')) {
        const h1 = doc.createElement('h1');
        h1.innerHTML = p.innerHTML;
        p.replaceWith(h1);
      } else if (cls.includes('subtitle') || style.includes('font-size: 18pt') || style.includes('font-size: 20pt') || style.includes('font-size: 24px')) {
        const h2 = doc.createElement('h2');
        h2.innerHTML = p.innerHTML;
        p.replaceWith(h2);
      } else if (style.includes('font-size: 14pt') || style.includes('font-size: 16pt') || style.includes('font-size: 20px')) {
        const h3 = doc.createElement('h3');
        h3.innerHTML = p.innerHTML;
        p.replaceWith(h3);
      }
    });

    // 3. Process spans bottom-up to transform formatting without breaking child nodes
    const spans = Array.from(doc.querySelectorAll('span')).reverse();
    spans.forEach((span) => {
      const style = span.getAttribute('style') || '';
      if (!style) return;

      const isBold = /font-weight\s*:\s*(700|800|900|bold|bolder)/i.test(style);
      const isItalic = /font-style\s*:\s*italic/i.test(style);
      const isUnderline = /text-decoration(?:-line)?\s*:[^;]*underline/i.test(style);
      const isStrike = /text-decoration(?:-line)?\s*:[^;]*line-through/i.test(style);
      const fontSizeMatch = style.match(/font-size\s*:\s*([0-9.]+(?:px|pt|em|rem))/i);

      let target: Node = span;

      // Wrap or transform
      if (isStrike) {
        const s = doc.createElement('s');
        while (target.firstChild) s.appendChild(target.firstChild);
        target.appendChild(s);
      }
      if (isUnderline) {
        const u = doc.createElement('u');
        while (target.firstChild) u.appendChild(target.firstChild);
        target.appendChild(u);
      }
      if (isItalic) {
        const em = doc.createElement('em');
        while (target.firstChild) em.appendChild(target.firstChild);
        target.appendChild(em);
      }
      if (isBold) {
        const strong = doc.createElement('strong');
        while (target.firstChild) strong.appendChild(target.firstChild);
        target.appendChild(strong);
      }

      if (fontSizeMatch) {
        span.setAttribute('style', `font-size: ${fontSizeMatch[1].toLowerCase()};`);
      } else {
        span.removeAttribute('style');
      }
    });

    // 4. Unwrap redundant spans that have no attributes
    const remainingSpans = Array.from(doc.querySelectorAll('span'));
    remainingSpans.forEach((span) => {
      if (!span.hasAttributes()) {
        const parent = span.parentNode;
        if (parent) {
          while (span.firstChild) {
            parent.insertBefore(span.firstChild, span);
          }
          parent.removeChild(span);
        }
      }
    });

    // 5. Clean attributes across all elements: remove classes, colors, backgrounds, font-families
    const allElements = doc.querySelectorAll('*');
    allElements.forEach((el) => {
      // Keep allowed functional classes (indentation, prompt-box, code-block cards)
      const cls = el.getAttribute('class') || '';
      const allowedClasses = cls.match(/\b(?:indent-[0-8]|ql-indent-[0-8]|prompt-box|code-blocks-container|code-block-card|code-block-part-header)\b/g);
      if (allowedClasses && allowedClasses.length > 0) {
        el.setAttribute('class', Array.from(new Set(allowedClasses)).join(' '));
      } else {
        el.removeAttribute('class');
      }
      el.removeAttribute('dir');

      // For elements, strip all inline styles except allowed alignments, font-size and indentation
      const style = el.getAttribute('style') || '';
      const textAlignMatch = style.match(/text-align\s*:\s*(left|center|right|justify)/i);
      const marginLeftMatch = style.match(/margin-left\s*:\s*([0-9.]+(?:px|em|rem|%))/i);
      const paddingLeftMatch = style.match(/padding-left\s*:\s*([0-9.]+(?:px|em|rem|%))/i);
      const fontSizeMatch = style.match(/font-size\s*:\s*([0-9.]+(?:px|pt|em|rem))/i);
      const keptStyles: string[] = [];
      if (textAlignMatch) keptStyles.push(`text-align: ${textAlignMatch[1].toLowerCase()}`);
      if (marginLeftMatch) keptStyles.push(`margin-left: ${marginLeftMatch[1]}`);
      if (paddingLeftMatch) keptStyles.push(`padding-left: ${paddingLeftMatch[1]}`);
      if (fontSizeMatch) keptStyles.push(`font-size: ${fontSizeMatch[1]}`);
      if (keptStyles.length > 0) {
        el.setAttribute('style', keptStyles.join('; ') + ';');
      } else {
        el.removeAttribute('style');
      }
    });

    return doc.body.innerHTML;
  } catch (err) {
    console.error('Failed to clean Google Docs paste:', err);
    return html;
  }
}

/**
 * Converts any HTML, rich-text markup, or tagged text into clean, human-readable
 * formatted article text without raw HTML tags, with proper paragraph spacing,
 * section headers, and bullet lists, conforming to the mobile frontend display.
 */
export function formatToCleanArticleText(input: string): string {
  if (!input) return '';
  let text = input;

  // 1. Strip playstore badge container if present
  text = text.replace(/<div[^>]*data-playstore-badge="true"[^>]*>[\s\S]*?<\/div>/gi, '');
  text = text.replace(/<div[^>]*class="[^"]*playstore-link-container[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '');

  // 2. Strip scripts and styles
  text = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  text = text.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');

  // 3. Remove zero-width characters and BOM
  text = text.replace(/[\u200B\u200C\u200D\uFEFF]/g, '');

  // 4. Handle headers -> newlines before and after
  text = text.replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, '\n\n$1\n\n');

  // 5. Handle lists
  text = text.replace(/<li[^>]*>(.*?)<\/li>/gi, '\n• $1');
  text = text.replace(/<\/?(?:ul|ol)[^>]*>/gi, '\n');

  // 6. Handle block tags: p, div, blockquote, pre
  text = text.replace(/<br\s*[\/]?>/gi, '\n');
  text = text.replace(/<\/p>/gi, '\n\n');
  text = text.replace(/<p[^>]*>/gi, '');
  text = text.replace(/<\/div>/gi, '\n');
  text = text.replace(/<div[^>]*>/gi, '');
  text = text.replace(/<\/blockquote>/gi, '\n\n');
  text = text.replace(/<blockquote[^>]*>/gi, '');

  // 7. Strip remaining HTML tags
  text = text.replace(/<[^>]+>/g, '');

  // 8. Decode HTML entities
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#([0-9]+);/g, (_, code) => String.fromCharCode(Number(code)));

  // 9. Clean up line-by-line whitespace
  const lines = text.split('\n').map((l) => l.trimEnd());
  text = lines.join('\n');

  // 10. Normalize consecutive empty lines to max 2 newlines (one blank line between paragraphs)
  text = text.replace(/\n{3,}/g, '\n\n');

  return text.trim();
}

function getPurifier() {
  if (DOMPurify && typeof (DOMPurify as any).sanitize === 'function') {
    return DOMPurify;
  }
  if (typeof DOMPurify === 'function') {
    if (typeof window !== 'undefined') {
      return (DOMPurify as any)(window);
    }
  }
  return null;
}

/**
 * DOMPurify allowlist sanitizer:
 * Allowed tags: p, br, strong, em, u, s, h1 to h3, ul, ol, li, a with href and target,
 * blockquote, code, pre, hr, table, thead, tbody, tr, th, td, span with font-size style,
 * and button with code-copy-btn / data-copy attributes.
 */
export function sanitizeEditorHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return '';

  const purifier = getPurifier();
  if (!purifier || typeof purifier.sanitize !== 'function') {
    return dirtyHtml;
  }

  return purifier.sanitize(dirtyHtml, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'h1',
      'h2',
      'h3',
      'ul',
      'ol',
      'li',
      'a',
      'blockquote',
      'code',
      'pre',
      'hr',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'span',
      'button',
      'div',
      'svg',
      'path',
      'polyline',
      'line',
    ],
    ALLOWED_ATTR: [
      'href',
      'target',
      'rel',
      'style',
      'class',
      'colspan',
      'rowspan',
      'data-copy',
      'data-show-copy',
      'data-copy-button',
      'data-playstore-badge',
      'data-link-type',
      'data-button-text',
      'data-indent',
      'data-action',
      'data-part',
      'data-part-label',
      'data-code-blocks',
      'type',
      'title',
      'viewBox',
      'fill',
      'stroke',
      'stroke-width',
      'stroke-linecap',
      'stroke-linejoin',
      'x1',
      'y1',
      'x2',
      'y2',
      'points',
      'xmlns',
      'd',
      'width',
      'height',
    ],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });
}
