import { sanitizeEditorHtml } from '../components/editor/cleanHtml';

/**
 * Escapes raw HTML characters to prevent XSS and formatting breakage
 */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Replaces bare HTTP/HTTPS URLs with sanitized anchor tags
 */
export function linkifyUrls(str: string): string {
  const urlRegex = /(https?:\/\/[^\s<]+)/g;
  return str.replace(urlRegex, (url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
  });
}

/**
 * Converts legacy plain-text description to semantic HTML:
 * - Escapes raw HTML characters
 * - Splits paragraphs on blank lines into <p>
 * - Keeps single line breaks as <br>
 * - Turns lines starting with "- " or "• " into <ul><li> lists
 * - Turns bare URLs into links
 * - Sanitizes the output with DOMPurify
 */
export function convertPlainTextToRichHtml(plainText: string): string {
  if (!plainText || !plainText.trim()) {
    return '';
  }

  // Normalize line endings
  const normalized = plainText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Split into paragraph blocks on blank lines (one or more empty lines)
  const blocks = normalized.split(/\n\s*\n/);

  const htmlBlocks: string[] = [];

  for (const block of blocks) {
    const trimmedBlock = block.trim();
    if (!trimmedBlock) continue;

    const lines = trimmedBlock.split('\n');
    let inList = false;
    let listItems: string[] = [];
    let paragraphLines: string[] = [];

    const flushParagraph = () => {
      if (paragraphLines.length > 0) {
        const textWithBreaks = paragraphLines.join('<br>');
        htmlBlocks.push(`<p>${textWithBreaks}</p>`);
        paragraphLines = [];
      }
    };

    const flushList = () => {
      if (listItems.length > 0) {
        htmlBlocks.push(`<ul>${listItems.map((li) => `<li>${li}</li>`).join('')}</ul>`);
        listItems = [];
        inList = false;
      }
    };

    for (const rawLine of lines) {
      const trimmedLine = rawLine.trim();

      // Check if line starts with "- " or "• "
      const isBullet = /^[-•]\s+/.test(trimmedLine);

      if (isBullet) {
        flushParagraph();
        inList = true;
        const itemContent = trimmedLine.replace(/^[-•]\s+/, '');
        const escaped = escapeHtml(itemContent);
        const linkified = linkifyUrls(escaped);
        listItems.push(linkified);
      } else {
        if (inList) {
          flushList();
        }
        const escaped = escapeHtml(rawLine);
        const linkified = linkifyUrls(escaped);
        paragraphLines.push(linkified);
      }
    }

    // Flush any remaining
    flushParagraph();
    flushList();
  }

  const combinedHtml = htmlBlocks.join('');
  return sanitizeEditorHtml(combinedHtml);
}
