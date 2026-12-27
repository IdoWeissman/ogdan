/** Longest bracketed text held back to see whether it closes. */
const MAX_TAG = 120;

/**
 * Streams answer text, dropping made-up source tags such as "[itinerary]": the app links only [S1],
 * so anything else shows up raw. "[S1, S2]" becomes separate ids, without any that has no source.
 * "[S1 itinerary]" goes: an id with words after it has pointed to the wrong source. A whole sentence
 * loses only its brackets. Brackets stay when `known` finds their text in the trip's data or the
 * question, and in Markdown links and checkboxes.
 */
export function cleanTags(
  emit: (text: string) => void,
  { known, isSource }: { known: (text: string) => boolean; isSource: (id: string) => boolean },
) {
  let held = '';

  const cleaned = (space: string, inner: string, next: string) => {
    if (/^S\d+([,;\s]+S\d+)*$/.test(inner)) {
      const ids = [...new Set(inner.match(/S\d+/g))].filter(isSource);
      return ids.length ? space + ids.map((id) => `[${id}]`).join(' ') : '';
    }
    if (next === '(' || inner.trim().length < 2 || known(inner)) return `${space}[${inner}]`;
    return /\s.*[.!?]$/.test(inner) ? space + inner : '';
  };

  const drain = (end: boolean) => {
    let out = '';
    for (;;) {
      const open = held.search(/ *\[/);
      if (open < 0) {
        // Spaces wait too: they go with the tag if one follows.
        const ready = end ? held.length : held.trimEnd().length;
        out += held.slice(0, ready);
        held = held.slice(ready);
        break;
      }
      out += held.slice(0, open);
      held = held.slice(open);
      const tag = new RegExp(`^( *)\\[([^\\][\\n]{0,${MAX_TAG}})\\]`).exec(held);
      const next = tag ? held.charAt(tag[0].length) : '';
      if (tag && (next || end)) {
        out += cleaned(tag[1]!, tag[2]!, next);
        held = held.slice(tag[0].length);
      } else if (!end && (tag || new RegExp(`^ *\\[[^\\][\\n]{0,${MAX_TAG}}$`).test(held))) {
        break; // may still become a tag
      } else {
        const bracket = held.indexOf('[') + 1;
        out += held.slice(0, bracket);
        held = held.slice(bracket);
      }
    }
    if (out) emit(out);
  };

  return {
    push(text: string) {
      held += text;
      drain(false);
    },
    /** Sends what is still held back; call it when a reply ends. */
    flush() {
      drain(true);
    },
  };
}
