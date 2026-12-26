const VOID_TAGS = new Set([
  'br',
  'hr',
  'img',
  'input',
  'meta',
  'link',
  'source',
  'track',
  'wbr',
  'area',
  'base',
  'col',
  'embed',
  'param',
]);

function isMeaningfulNode(node: any): boolean {
  if (!node) return false;
  if (node.type === 'text') {
    return typeof node.value === 'string' && node.value.trim().length > 0;
  }
  if (node.type === 'element') {
    return true;
  }
  return false;
}

function createCursorElement(): any {
  return {
    type: 'element',
    tagName: 'span',
    properties: {
      'data-gemini-cursor': 'true',
    },
    children: [],
  };
}

function createCodeCursorBanner(): any {
  return {
    type: 'element',
    tagName: 'div',
    properties: {
      className: [
        'mt-1.5',
        'flex',
        'items-center',
        'gap-2',
        'text-xs',
        'text-sky-600',
        'dark:text-sky-400',
        'font-medium',
      ],
    },
    children: [
      createCursorElement(),
      {
        type: 'text',
        value: 'جاري كتابة الشفرة البرمجية...',
      },
    ],
  };
}

function insertAfterLastMeaningfulChild(children: any[], nodeToInsert: any) {
  let lastMeaningfulIdx = -1;
  for (let i = children.length - 1; i >= 0; i--) {
    if (isMeaningfulNode(children[i])) {
      lastMeaningfulIdx = i;
      break;
    }
  }
  if (lastMeaningfulIdx === -1) {
    children.push(nodeToInsert);
  } else {
    children.splice(lastMeaningfulIdx + 1, 0, nodeToInsert);
  }
}

/**
 * Rehype plugin that appends the Gemini writing cursor directly inside the last
 * meaningful inline/block element in the Markdown HAST tree (preserving RTL inline flow
 * across paragraphs, headings, lists, blockquotes, tables, and styled spans, while keeping
 * <pre><code> blocks untouched so code copying stays clean).
 */
export function rehypeGeminiCursor() {
  return (tree: any) => {
    if (!tree || !Array.isArray(tree.children)) return;

    const descendAndAttach = (container: any): boolean => {
      if (!container || !Array.isArray(container.children)) return false;

      // Find the last meaningful child node
      let targetIdx = -1;
      for (let i = container.children.length - 1; i >= 0; i--) {
        if (isMeaningfulNode(container.children[i])) {
          targetIdx = i;
          break;
        }
      }

      if (targetIdx === -1) {
        return false;
      }

      const lastChild = container.children[targetIdx];

      if (lastChild.type === 'text') {
        // Trim only trailing newlines on the very last text node so the cursor stays on the same line
        lastChild.value = lastChild.value.replace(/[\r\n]+$/g, '');
        insertAfterLastMeaningfulChild(container.children, createCursorElement());
        return true;
      }

      if (lastChild.type === 'element') {
        const tag = String(lastChild.tagName || '').toLowerCase();

        // Never inject inside <pre> or <code> (would pollute String(children) in MarkdownCodeBlock)
        if (tag === 'pre') {
          container.children.splice(targetIdx + 1, 0, createCodeCursorBanner());
          return true;
        }

        if (tag === 'code') {
          container.children.splice(targetIdx + 1, 0, createCursorElement());
          return true;
        }

        if (VOID_TAGS.has(tag) || tag === 'audio' || tag === 'video' || tag === 'svg') {
          container.children.splice(targetIdx + 1, 0, createCursorElement());
          return true;
        }

        // Try descending into the child element first
        if (Array.isArray(lastChild.children) && lastChild.children.length > 0) {
          if (descendAndAttach(lastChild)) {
            return true;
          }
        }

        // Fallback: append directly inside this element if it has no meaningful children
        if (!Array.isArray(lastChild.children)) {
          lastChild.children = [];
        }
        lastChild.children.push(createCursorElement());
        return true;
      }

      return false;
    };

    if (!descendAndAttach(tree)) {
      tree.children.push(createCursorElement());
    }
  };
}
