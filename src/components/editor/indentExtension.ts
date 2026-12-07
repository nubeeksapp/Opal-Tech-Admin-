import { Extension } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    indent: {
      indent: () => ReturnType;
      outdent: () => ReturnType;
    };
  }
}

const clamp = (val: number, min: number, max: number) => Math.min(Math.max(val, min), max);

export const Indent = Extension.create({
  name: 'indent',

  addOptions() {
    return {
      types: ['paragraph', 'heading', 'blockquote', 'listItem'],
      minLevel: 0,
      maxLevel: 8,
      indentPx: 24,
    };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const ml = element.style.marginLeft || element.style.paddingLeft;
              if (ml) {
                const px = parseInt(ml, 10);
                if (!isNaN(px) && px > 0) {
                  return clamp(Math.round(px / 24), 0, 8);
                }
              }
              const di = parseInt(element.getAttribute('data-indent') || '0', 10);
              if (!isNaN(di) && di > 0) {
                return clamp(di, 0, 8);
              }
              const cls = element.getAttribute('class') || '';
              const match = cls.match(/(?:indent|ql-indent)-([0-8])/);
              if (match) {
                return clamp(parseInt(match[1], 10), 0, 8);
              }
              return 0;
            },
            renderHTML: (attributes) => {
              const level = attributes.indent || 0;
              if (level <= 0) return {};
              return {
                'data-indent': level,
                class: `indent-${level} ql-indent-${level}`,
                style: `margin-left: ${level * 24}px; padding-left: ${level * 24}px;`,
              };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      indent:
        () =>
        ({ tr, state, dispatch }) => {
          const { selection } = state;
          let changed = false;

          if (selection.empty) {
            // Find the single block node enclosing the cursor
            let depth = selection.$from.depth;
            while (depth > 0 && !this.options.types.includes(selection.$from.node(depth).type.name)) {
              depth--;
            }
            if (depth > 0) {
              const node = selection.$from.node(depth);
              const pos = selection.$from.before(depth);
              const parent = state.doc.resolve(pos).parent;
              // If node is a paragraph inside a listItem, skip it because the listItem itself is indented
              if (!(node.type.name === 'paragraph' && parent && parent.type.name === 'listItem')) {
                const currentIndent = typeof node.attrs.indent === 'number' ? node.attrs.indent : 0;
                const nextIndent = clamp(currentIndent + 1, 0, this.options.maxLevel);
                if (nextIndent !== currentIndent) {
                  tr.setNodeMarkup(pos, undefined, {
                    ...node.attrs,
                    indent: nextIndent,
                  });
                  changed = true;
                }
              }
            }
          } else {
            // Text is selected: adjust ONLY the nodes overlapping [from, to]
            const { from, to } = selection;
            state.doc.nodesBetween(from, to, (node, pos) => {
              if (this.options.types.includes(node.type.name)) {
                const parentNode = state.doc.resolve(pos).parent;
                if (node.type.name === 'paragraph' && parentNode && parentNode.type.name === 'listItem') {
                  return false;
                }

                const currentIndent = typeof node.attrs.indent === 'number' ? node.attrs.indent : 0;
                const nextIndent = clamp(currentIndent + 1, 0, this.options.maxLevel);
                if (nextIndent !== currentIndent) {
                  tr.setNodeMarkup(pos, undefined, {
                    ...node.attrs,
                    indent: nextIndent,
                  });
                  changed = true;
                }
                return false;
              }
            });
          }

          if (changed) {
            if (dispatch) {
              dispatch(tr);
            }
            return true;
          }
          return false;
        },

      outdent:
        () =>
        ({ tr, state, dispatch }) => {
          const { selection } = state;
          let changed = false;

          if (selection.empty) {
            // Find the single block node enclosing the cursor
            let depth = selection.$from.depth;
            while (depth > 0 && !this.options.types.includes(selection.$from.node(depth).type.name)) {
              depth--;
            }
            if (depth > 0) {
              const node = selection.$from.node(depth);
              const pos = selection.$from.before(depth);
              const parent = state.doc.resolve(pos).parent;
              // If node is a paragraph inside a listItem, skip it because the listItem itself is outdented
              if (!(node.type.name === 'paragraph' && parent && parent.type.name === 'listItem')) {
                const currentIndent = typeof node.attrs.indent === 'number' ? node.attrs.indent : 0;
                const nextIndent = clamp(currentIndent - 1, 0, this.options.maxLevel);
                if (nextIndent !== currentIndent) {
                  tr.setNodeMarkup(pos, undefined, {
                    ...node.attrs,
                    indent: nextIndent,
                  });
                  changed = true;
                }
              }
            }
          } else {
            // Text is selected: adjust ONLY the nodes overlapping [from, to]
            const { from, to } = selection;
            state.doc.nodesBetween(from, to, (node, pos) => {
              if (this.options.types.includes(node.type.name)) {
                const parentNode = state.doc.resolve(pos).parent;
                if (node.type.name === 'paragraph' && parentNode && parentNode.type.name === 'listItem') {
                  return false;
                }

                const currentIndent = typeof node.attrs.indent === 'number' ? node.attrs.indent : 0;
                const nextIndent = clamp(currentIndent - 1, 0, this.options.maxLevel);
                if (nextIndent !== currentIndent) {
                  tr.setNodeMarkup(pos, undefined, {
                    ...node.attrs,
                    indent: nextIndent,
                  });
                  changed = true;
                }
                return false;
              }
            });
          }

          if (changed) {
            if (dispatch) {
              dispatch(tr);
            }
            return true;
          }
          return false;
        },
    };
  },
});
