import React, { useState, useEffect, useRef } from 'react';
import {
  useEditor,
  EditorContent,
  ReactNodeViewRenderer,
  NodeViewWrapper,
  NodeViewContent,
  NodeViewProps,
} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Underline } from '@tiptap/extension-underline';
import { TextAlign } from '@tiptap/extension-text-align';
import { Link } from '@tiptap/extension-link';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { TextStyle } from '@tiptap/extension-text-style';
import { CharacterCount } from '@tiptap/extension-character-count';
import { Placeholder } from '@tiptap/extension-placeholder';
import CodeBlock from '@tiptap/extension-code-block';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Link as LinkIcon,
  Quote,
  Code,
  Table as TableIcon,
  Undo,
  Redo,
  Sparkles,
  X,
  Check,
  Copy,
} from 'lucide-react';
import { FontSize } from './fontSizeExtension';
import { Indent } from './indentExtension';
import { cleanGoogleDocsHtml, sanitizeEditorHtml } from './cleanHtml';

/**
 * Isolated clipboard copy utility:
 * Copies ONLY the passed text without copying external document selection,
 * article body, or surrounding elements.
 */
async function copyTextToClipboard(text: string): Promise<boolean> {
  const cleanText = text ?? '';

  // 1. Modern Clipboard API
  if (navigator?.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(cleanText);
      return true;
    } catch {
      // Fall through to isolated textarea fallback
    }
  }

  // 2. Strict isolated fallback without touching browser window selection
  try {
    const textarea = document.createElement('textarea');
    textarea.value = cleanText;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';

    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, cleanText.length);

    const success = document.execCommand('copy');
    document.body.removeChild(textarea);
    return success;
  } catch (err) {
    console.error('Failed to copy code block content:', err);
    return false;
  }
}

/**
 * Custom Prompt Box NodeView for CodeBlock:
 * Matches the reference screenshot with light neutral container (#EFF2EC),
 * dark charcoal monospace text, and an independent "Copy prompt" button
 * that operates strictly on this individual code block instance.
 */
const PromptBoxNodeView: React.FC<NodeViewProps> = ({ node, getPos, editor }) => {
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Strictly extract text only from this specific code block
    let promptText = '';

    // 1. Query current live node from editor state at this node's exact document position
    if (typeof getPos === 'function' && editor?.state?.doc) {
      try {
        const pos = getPos();
        if (typeof pos === 'number') {
          const currentNode = editor.state.doc.nodeAt(pos);
          if (currentNode) {
            promptText = currentNode.textContent;
          }
        }
      } catch (err) {
        console.warn('Could not read node from position:', err);
      }
    }

    // 2. Fallback to node prop of this specific NodeView
    if (!promptText && node?.textContent) {
      promptText = node.textContent;
    }

    // 3. Fallback to DOM content inside this specific node view instance
    if (!promptText && containerRef.current) {
      const contentEl = containerRef.current.querySelector('[data-node-view-content]');
      if (contentEl) {
        promptText = (contentEl as HTMLElement).innerText || contentEl.textContent || '';
      }
    }

    // Copy strictly this code block's text
    const success = await copyTextToClipboard(promptText);

    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const showCopyButton = node.attrs['data-copy'] !== 'false';

  return (
    <NodeViewWrapper className="prompt-box-wrapper my-4">
      <div
        ref={containerRef}
        className="prompt-box rounded-[18px] bg-[#EFF2EC] border border-[#E0E4DC] p-5 sm:p-6 shadow-xs text-[#1E1E1E]"
      >
        <pre className="m-0 p-0 bg-transparent border-0 font-mono text-[14.5px] sm:text-[15px] leading-[1.7] text-[#1E1E1E] whitespace-pre-wrap break-words outline-none">
          <NodeViewContent<'code'>
            as="code"
            className="font-mono text-[14.5px] sm:text-[15px] leading-[1.7] text-[#1E1E1E] whitespace-pre-wrap break-words outline-none select-text block"
          />
        </pre>
        {showCopyButton && (
          <div className="mt-4 pt-3 border-t border-[#E0E4DC]/70 flex items-center justify-start">
            <button
              type="button"
              contentEditable={false}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleCopy}
              className="h-[42px] px-5 rounded-[12px] bg-[#0D1117] hover:bg-[#1E232B] active:bg-black text-white text-[14px] font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-xs select-none focus:outline-none focus:ring-2 focus:ring-[#0D1117]/30"
              title="Copy prompt"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#3DDC84]" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-white" />
                  <span>Copy prompt</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
};

// Custom CodeBlock extension that renders the PromptBoxNodeView and preserves attributes
const CustomCodeBlock = CodeBlock.extend({
  addAttributes() {
    return {
      'data-copy': {
        default: 'true',
        parseHTML: (element) => element.getAttribute('data-copy') || 'true',
        renderHTML: (attributes) => {
          return {
            'data-copy': attributes['data-copy'] || 'true',
            class: 'prompt-box',
          };
        },
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'pre',
        preserveWhitespace: 'full',
      },
      {
        tag: 'div.prompt-box',
        preserveWhitespace: 'full',
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ['pre', { ...HTMLAttributes, class: 'prompt-box' }, ['code', 0]];
  },
  addNodeView() {
    return ReactNodeViewRenderer(PromptBoxNodeView);
  },
});

interface RichTextEditorProps {
  value: string;
  onChange: (html: string, plainText: string, charCount: number) => void;
  placeholder?: string;
  minHeight?: string;
  enableCodeBlockCopy?: boolean;
  onToggleCodeBlockCopy?: (show: boolean) => void;
  onAddCodeBlock?: () => void;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = 'Describe the app in detail... Paste directly from Google Docs to keep formatting.',
  minHeight = '430px',
  enableCodeBlockCopy = true,
  onToggleCodeBlockCopy,
  onAddCodeBlock,
}) => {
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const lastEmittedValueRef = useRef<string>(value || '');

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
        codeBlock: false, // Replaced with CustomCodeBlock below
      }),
      CustomCodeBlock,
      Indent,
      Underline,
      TextStyle,
      FontSize,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
      CharacterCount,
      Placeholder.configure({
        placeholder,
      }),
    ],
    content: value || '',
    editorProps: {
      transformPastedHTML(html) {
        return cleanGoogleDocsHtml(html);
      },
      handlePaste(view, event) {
        const html = event.clipboardData?.getData('text/html');
        const text = event.clipboardData?.getData('text/plain') || '';

        // If rich HTML is available in clipboard (Google Docs, web pages, rich editors),
        // clean and insert as rich formatted nodes
        if (html && html.trim()) {
          const cleaned = cleanGoogleDocsHtml(html);
          if (cleaned && cleaned.trim()) {
            editor?.commands.insertContent(cleaned);
            return true;
          }
        }

        // If clipboard only has plain text, but that text contains raw HTML markup
        // (e.g. prepared HTML from external editors, AI, or templates),
        // parse and insert it as formatted content rather than stripping tags
        if (text && /<(?:p|span|div|br|strong|em|u|s|h[1-6]|ul|ol|li|table|blockquote|pre|code|a)\b[^>]*>/i.test(text)) {
          const cleaned = cleanGoogleDocsHtml(text);
          if (cleaned && cleaned.trim()) {
            editor?.commands.insertContent(cleaned);
            return true;
          }
        }

        return false;
      },
      attributes: {
        class: 'tiptap-editor-content focus:outline-none',
        style: `min-height: ${minHeight};`,
      },
    },
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      const plainText = editor.getText();
      const count = editor.storage.characterCount.characters();
      const sanitized = sanitizeEditorHtml(html);
      lastEmittedValueRef.current = sanitized;
      onChange(sanitized, plainText, count);
    },
  });

  // Keep content in sync only if value changes externally (e.g. on article load or reset)
  useEffect(() => {
    if (editor && value) {
      if (value === lastEmittedValueRef.current) {
        return;
      }
      if (!editor.isFocused && editor.getHTML() !== value) {
        lastEmittedValueRef.current = value;
        editor.commands.setContent(value, { emitUpdate: false });
      }
    }
  }, [value, editor]);

  if (!editor) {
    return (
      <div
        className="rounded-[14px] bg-[#111726] border border-[#1E2638] flex items-center justify-center text-[#8A93A8]"
        style={{ minHeight }}
      >
        Loading rich text editor...
      </div>
    );
  }

  // Link Dialog Handlers with saved selection state
  const [savedLinkRange, setSavedLinkRange] = useState<{ from: number; to: number } | null>(null);

  const handleOpenLinkModal = () => {
    if (!editor) return;
    const previousUrl = editor.getAttributes('link').href || '';
    setLinkUrl(previousUrl);
    setSavedLinkRange({
      from: editor.state.selection.from,
      to: editor.state.selection.to,
    });
    setShowLinkDialog(true);
  };

  const handleApplyLink = () => {
    if (!editor) return;
    if (savedLinkRange) {
      editor.commands.setTextSelection(savedLinkRange);
    }
    if (linkUrl.trim() === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else {
      let finalUrl = linkUrl.trim();
      if (!/^https?:\/\//i.test(finalUrl)) {
        finalUrl = `https://${finalUrl}`;
      }
      if (savedLinkRange && savedLinkRange.from === savedLinkRange.to) {
        editor.chain().focus().insertContent(`<a href="${finalUrl}" target="_blank" rel="noopener noreferrer">${finalUrl}</a>`).run();
      } else {
        editor.chain().focus().extendMarkRange('link').setLink({ href: finalUrl }).run();
      }
    }
    setShowLinkDialog(false);
  };

  const handleRemoveLink = () => {
    if (!editor) return;
    if (savedLinkRange) {
      editor.commands.setTextSelection(savedLinkRange);
    }
    editor.chain().focus().unsetLink().run();
    setShowLinkDialog(false);
  };

  // Clear formatting handler:
  // Clears formatting marks and styles from selection, without wiping the whole document
  const handleClearFormatting = () => {
    if (!editor) return;
    if (editor.state.selection.empty) {
      editor.chain().focus().unsetAllMarks().unsetFontSize().run();
    } else {
      editor.chain().focus().unsetAllMarks().unsetFontSize().clearNodes().run();
    }
  };

  // Indent and Outdent handlers:
  // In list items, increases/decreases list nesting level; in paragraphs/headings, shifts indentation
  const handleOutdent = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!editor) return;
    if (editor.isActive('listItem') && editor.can().liftListItem('listItem')) {
      editor.chain().focus().liftListItem('listItem').run();
    } else {
      editor.commands.outdent();
    }
  };

  const handleIndent = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!editor) return;
    if (editor.isActive('listItem') && editor.can().sinkListItem('listItem')) {
      editor.chain().focus().sinkListItem('listItem').run();
    } else {
      editor.commands.indent();
    }
  };

  const canOutdent = Boolean(
    editor && (
      (editor.isActive('listItem') && editor.can().liftListItem('listItem')) ||
      editor.can().outdent()
    )
  );

  const canIndent = Boolean(
    editor && (
      (editor.isActive('listItem') && editor.can().sinkListItem('listItem')) ||
      editor.can().indent()
    )
  );

  // Button style helper
  const getBtnClass = (isActive: boolean, isDisabled = false) => {
    return `h-[40px] px-3 rounded-[8px] text-[14px] font-medium transition-all flex items-center justify-center cursor-pointer select-none focus-ring-accent ${
      isDisabled
        ? 'text-[#5A6378] cursor-not-allowed opacity-50'
        : isActive
        ? 'bg-[#FFD60A] text-[#1A1F71] font-semibold'
        : 'text-[#8A93A8] hover:text-white hover:bg-[#161D30]'
    }`;
  };

  return (
    <div className="rounded-[14px] bg-[#111726] border border-[#1E2638] overflow-hidden focus-within:border-[#FFD60A]/80 transition-colors">
      {/* Toolbar on a darker background (#0D1322) with a 1px divider below it */}
      <div className="bg-[#0D1322] border-b border-[#1E2638] p-2.5 space-y-2 select-none">
        {/* Row 1: B, I, U, S | H1, H2, H3, P (P is active by default) */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={getBtnClass(editor.isActive('bold'))}
            title="Bold"
          >
            <strong>B</strong>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={getBtnClass(editor.isActive('italic'))}
            title="Italic"
          >
            <em>I</em>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={getBtnClass(editor.isActive('underline'))}
            title="Underline"
          >
            <u>U</u>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={getBtnClass(editor.isActive('strike'))}
            title="Strikethrough"
          >
            <s>S</s>
          </button>

          {/* Thin vertical separator */}
          <div className="h-[24px] w-[1px] bg-[#1E2638] mx-1.5 self-center" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            className={getBtnClass(editor.isActive('heading', { level: 1 }))}
            title="Heading 1"
          >
            H1
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={getBtnClass(editor.isActive('heading', { level: 2 }))}
            title="Heading 2"
          >
            H2
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={getBtnClass(editor.isActive('heading', { level: 3 }))}
            title="Heading 3"
          >
            H3
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setParagraph().run()}
            className={getBtnClass(editor.isActive('paragraph') && !editor.isActive('heading'))}
            title="Paragraph"
          >
            P
          </button>
        </div>

        {/* Row 2: a "Size" dropdown (Small 14px, Normal 16px, Large 20px, Extra large 24px) | "• List", "1. List", "←" (outdent), "→" (indent) */}
        <div className="flex flex-wrap items-center gap-1">
          <div className="relative">
            <select
              aria-label="Font size"
              value={editor.getAttributes('textStyle').fontSize || ''}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  editor.chain().focus().unsetFontSize().run();
                } else {
                  editor.chain().focus().setFontSize(val).run();
                }
              }}
              className="h-[40px] px-3 pr-8 rounded-[8px] bg-[#111726] border border-[#252D42] text-[13px] text-white focus:outline-none focus:border-[#FFD60A] cursor-pointer"
            >
              <option value="">Size: Normal</option>
              <option value="14px">Small (14px)</option>
              <option value="16px">Normal (16px)</option>
              <option value="20px">Large (20px)</option>
              <option value="24px">Extra large (24px)</option>
            </select>
          </div>

          <div className="h-[24px] w-[1px] bg-[#1E2638] mx-1.5 self-center" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={getBtnClass(editor.isActive('bulletList'))}
            title="Bullet list"
          >
            &bull; List
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={getBtnClass(editor.isActive('orderedList'))}
            title="Numbered list"
          >
            1. List
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleOutdent}
            className={getBtnClass(false, !canOutdent)}
            disabled={!canOutdent}
            title="Decrease indent / Nesting (←)"
          >
            &larr;
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleIndent}
            className={getBtnClass(false, !canIndent)}
            disabled={!canIndent}
            title="Increase indent / Nesting (→)"
          >
            &rarr;
          </button>
        </div>

        {/* Row 3: align left, align center, align right, justify (icons made of lines) | Link, Quote */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
            className={getBtnClass(editor.isActive({ textAlign: 'left' }))}
            title="Align Left"
          >
            <AlignLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
            className={getBtnClass(editor.isActive({ textAlign: 'center' }))}
            title="Align Center"
          >
            <AlignCenter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
            className={getBtnClass(editor.isActive({ textAlign: 'right' }))}
            title="Align Right"
          >
            <AlignRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign('justify').run()}
            className={getBtnClass(editor.isActive({ textAlign: 'justify' }))}
            title="Justify"
          >
            <AlignJustify className="w-4 h-4" />
          </button>

          <div className="h-[24px] w-[1px] bg-[#1E2638] mx-1.5 self-center" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleOpenLinkModal}
            className={getBtnClass(editor.isActive('link'))}
            title="Link"
          >
            <LinkIcon className="w-4 h-4 mr-1.5" />
            <span>Link</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={getBtnClass(editor.isActive('blockquote'))}
            title="Quote"
          >
            <Quote className="w-4 h-4 mr-1.5" />
            <span>Quote</span>
          </button>
        </div>

        {/* Row 4: Code, Code block, Code Block Copy Option Toggle, Horizontal Rule, Table | Undo */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleCode().run()}
            className={getBtnClass(editor.isActive('code'))}
            title="Inline code"
          >
            <Code className="w-4 h-4 mr-1" />
            <span>Code</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (onAddCodeBlock) {
                onAddCodeBlock();
              } else {
                (editor.chain().focus() as any)
                  .toggleCodeBlock({ 'data-copy': enableCodeBlockCopy ? 'true' : 'false' })
                  .run();
              }
            }}
            className={getBtnClass(editor.isActive('codeBlock'))}
            title="Add independent Code Block (Part)"
          >
            <Code className="w-4 h-4 mr-1" />
            <span>Code block</span>
          </button>

          {/* Code Block Copy Option: Quick toggle in toolbar */}
          {onToggleCodeBlockCopy && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onToggleCodeBlockCopy(!enableCodeBlockCopy)}
              className={`h-[40px] px-2.5 rounded-[8px] text-[13px] font-medium transition-all flex items-center gap-1.5 border ${
                enableCodeBlockCopy
                  ? 'bg-[#111A5E] border-[#1E2A80] text-[#FFD60A]'
                  : 'bg-[#161D30] border-[#252D42] text-[#8A93A8]'
              }`}
              title="Show or hide Copy button for code blocks"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Btn: {enableCodeBlockCopy ? 'ON' : 'OFF'}</span>
            </button>
          )}

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            className={getBtnClass(false)}
            title="Horizontal rule"
          >
            &mdash;
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            className={getBtnClass(editor.isActive('table'))}
            title="Insert 3x3 Table"
          >
            <TableIcon className="w-4 h-4 mr-1.5" />
            <span>Table</span>
          </button>

          <div className="h-[24px] w-[1px] bg-[#1E2638] mx-1.5 self-center" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className={getBtnClass(false, !editor.can().undo())}
            title="Undo"
          >
            <Undo className="w-4 h-4 mr-1" />
            <span>Undo</span>
          </button>
        </div>

        {/* Row 5: Redo, Clear, and right-aligned "Google Docs paste supported" */}
        <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[#1E2638]/60">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className={getBtnClass(false, !editor.can().redo())}
            title="Redo"
          >
            <Redo className="w-4 h-4 mr-1" />
            <span>Redo</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClearFormatting}
            className={getBtnClass(false)}
            title="Clear formatting"
          >
            <Sparkles className="w-4 h-4 mr-1 text-[#FFD60A]" />
            <span>Clear</span>
          </button>

          {/* Right-aligned text */}
          <div className="ml-auto text-[#8A93A8] text-[12px] font-medium tracking-wide pr-1 self-center flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3DDC84]" />
            <span>Google Docs paste supported</span>
          </div>
        </div>

        {/* Small Link Dialog */}
        {showLinkDialog && (
          <div className="mt-2 p-3 bg-[#111726] border border-[#252D42] rounded-[10px] flex flex-wrap items-center gap-2 animate-in fade-in duration-100">
            <span className="text-xs text-[#8A93A8] font-semibold uppercase">URL:</span>
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://example.com"
              className="custom-input flex-1 min-w-[200px] h-[36px] text-xs"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleApplyLink();
                }
              }}
            />
            <button
              type="button"
              onClick={handleApplyLink}
              className="h-[36px] px-3 rounded-[8px] bg-[#FFD60A] text-[#1A1F71] text-xs font-semibold flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply</span>
            </button>
            {editor.isActive('link') && (
              <button
                type="button"
                onClick={handleRemoveLink}
                className="h-[36px] px-3 rounded-[8px] bg-[#2A1118] border border-[#4A1D26] text-[#FF6B6B] text-xs font-semibold"
              >
                Remove
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowLinkDialog(false)}
              className="h-[36px] w-[36px] rounded-[8px] text-[#8A93A8] hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Writing Area in the card color (#111726) */}
      <div className="bg-[#111726] p-1 relative">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};
