"use client";

import {
  chipIdFromTap,
  extractPlainText,
  getCursorOffset,
  keepCaretOnChip,
  plainTextLength,
  renderEditableContent,
  setCursorOffset,
  type CompletedParamState,
  type Segment,
} from "@magicx-eng/ai-autocomplete-vanilla";
import React from "react";

import { inkFor } from "@/components/picker/glyph";

// The composer's contentEditable field, wired to the AI Autocomplete SDK the way the SDK's own
// field is (adapted from its useContentEditableEditor): understood parameters render as inline
// chips, completed ones with an icon, and typing, caret moves, chip taps, re-edit and paste all go
// through the SDK.
export type EditableOptions = {
  segments: readonly Segment[];
  placeholder: string;
  newParamId: string | null;
  editingParam: CompletedParamState | null;
  editingIdentified: { id: string } | null;
  editingAnchor: number | null;
  caretOffset: number | null;
  isFocused: boolean;
  handleTextChange: (value: string) => void;
  handleKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
  handleCaretAfterInput: (offset: number | null) => void;
  handleCaretMove: (offset: number | null) => void;
  startEditingParam: (id: string) => void;
  replaceEditingRange: (replacement: string) => boolean;
  setFocused: (focused: boolean) => void;
  // The word that joins each chip into the sentence ("for" before "2 people"), by parameter id:
  // drawn before the chip, non-editable, so the SDK never reads it as typed text.
  joins?: Record<string, string>;
  // Icons for chips the SDK draws without one (parameters it recognized in typed words), by the
  // chip's words ("words:the mission"); `key` names the icon for the fade-in bookkeeping.
  chipIcons?: Record<string, { key: string; name: string; svg: string }>;
};

let plaintextOnly: boolean | undefined;
function supportsPlaintextOnly(): boolean {
  if (plaintextOnly !== undefined) return plaintextOnly;
  const probe = document.createElement("div");
  probe.setAttribute("contenteditable", "plaintext-only");
  plaintextOnly = probe.contentEditable === "plaintext-only";
  return plaintextOnly;
}

// Whether a collapsed selection sits inside a chip's text rather than at its start or end.
function caretStrictlyInside(sel: Selection, chip: HTMLElement): boolean {
  const range = chip.ownerDocument.createRange();
  range.selectNodeContents(chip);
  range.setEnd(sel.anchorNode!, sel.anchorOffset);
  const before = range.toString().length;
  return before > 0 && before < (chip.textContent ?? "").length;
}

// A device used by touch, where focusing the box opens the on-screen keyboard.
const TOUCH = () =>
  typeof matchMedia === "function" &&
  matchMedia("(hover: none) and (pointer: coarse)").matches;

export function useEditable(opts: EditableOptions) {
  const {
    segments,
    placeholder,
    newParamId,
    editingParam,
    editingIdentified,
    editingAnchor,
    caretOffset,
    isFocused,
    handleTextChange,
    handleKeyDown,
    handleCaretAfterInput,
    handleCaretMove,
    startEditingParam,
    replaceEditingRange,
    setFocused,
    joins,
    chipIcons,
  } = opts;
  const ref = React.useRef<HTMLDivElement>(null);
  const composing = React.useRef(false);
  const lastParamId = React.useRef("");
  const lastEditingId = React.useRef("");
  const caretRef = React.useRef<number | null>(null);
  const lastInputAt = React.useRef(0);
  // Chip icons already shown (chip id + icon): the field is rebuilt on every keystroke, and only
  // an icon's first appearance should fade in.
  const shownIcons = React.useRef(new Set<string>());
  // When each newly picked chip started its highlight. The SDK keeps marking the newest chip, so
  // every keystroke's rebuild would replay it; a rebuilt chip resumes it where it was instead.
  const pickedAt = React.useRef(new Map<string, number>());
  // When a chip was last open for changing, and the chips that took an opened chip's place: those
  // settle in softly instead of fading in from nothing.
  const editedAt = React.useRef(0);
  const replaced = React.useRef(new Set<string>());
  const wasEditing = React.useRef(false);
  // Where the caret belongs once typing over an open chip has redrawn the field: right after the
  // typed text.
  const typedOver = React.useRef<number | null>(null);
  React.useEffect(() => {
    caretRef.current = caretOffset;
  });

  // A caret landing inside a chip opens it; leaving the edited region closes it.
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const doc = el.ownerDocument;
    const onSelectionChange = () => {
      const sel = doc.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      if (!sel.anchorNode || !el.contains(sel.anchorNode)) return;
      const anchor = sel.anchorNode;
      const startEl =
        anchor.nodeType === Node.ELEMENT_NODE
          ? (anchor as Element)
          : anchor.parentElement;
      const strong = sel.isCollapsed
        ? startEl?.closest<HTMLElement>("strong[data-param-id]")
        : null;
      // Only a caret strictly inside a chip opens it. One at a chip's edge is where the field puts
      // it after typing turns the text into a chip (e.g. typing an option exactly); opening the
      // chip there would put typing into re-edit and replace it. Taps open chips on their own.
      const enclosing =
        strong && caretStrictlyInside(sel, strong)
          ? (strong.dataset.paramId ?? null)
          : null;
      const open = editingParam?.id ?? editingIdentified?.id ?? null;
      if (enclosing && enclosing !== open) {
        startEditingParam(enclosing);
        return;
      }
      if (performance.now() - lastInputAt.current < 50) return;
      handleCaretMove(getCursorOffset(el));
    };
    doc.addEventListener("selectionchange", onSelectionChange);
    return () => doc.removeEventListener("selectionchange", onSelectionChange);
  }, [editingParam, editingIdentified, startEditingParam, handleCaretMove]);

  // A tap opens the chip actually hit (touch browsers park the caret elsewhere).
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onClick = (e: MouseEvent) => {
      const id = chipIdFromTap(el, e.target);
      if (!id) return;
      startEditingParam(id);
      keepCaretOnChip(el, id);
    };
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, [startEditingParam]);

  // Render before paint so the caret is restored without a flicker; keep this before the two
  // caret effects below.
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const text = extractPlainText(el);
    const caret = isFocused ? getCursorOffset(el) : null;
    // The rebuild replaces the field's content; text scrolled past the line limit stays put.
    const scrolled = el.scrollTop;
    renderEditableContent({
      input: el,
      segments: segments as Segment[],
      newParamId,
      editingParamId: editingParam?.id ?? null,
      placeholderText: placeholder,
      isFocused,
      showChipIcons: true,
      showChipImages: false,
    });
    addJoins(el, joins ?? {});
    addIcons(el, chipIcons ?? {});
    // When typing turns text into a chip that ends at the caret (an option typed exactly), the
    // rebuild restores the caret one character short, inside the chip, and the next keystroke
    // lands in it. Same text, so the caret belongs exactly where it was.
    if (
      caret != null &&
      extractPlainText(el) === text &&
      getCursorOffset(el) !== caret
    )
      setCursorOffset(el, caret);
    // A chip wider than the box wraps like text; every other chip stays whole on its line.
    const room = el.clientWidth;
    for (const chip of el.querySelectorAll<HTMLElement>("strong[data-seg]"))
      if (chip.offsetWidth > room) chip.classList.add("is-long");
    if (typedOver.current != null) {
      setCursorOffset(el, typedOver.current);
      typedOver.current = null;
    }
    if (el.scrollTop !== scrolled) el.scrollTop = scrolled;
    el.scrollLeft = 0;
    if (isFocused) revealCaret(el);
    const now = performance.now();
    // Stamped while a chip is open and on the render that closes it: its replacement arrives on
    // that render or just after.
    if (editingParam || wasEditing.current) editedAt.current = now;
    wasEditing.current = !!editingParam;
    for (const chip of el.querySelectorAll<HTMLElement>(
      "strong.magicx-aia-shimmer-sweep[data-param-id]",
    )) {
      const id = chip.dataset.paramId!;
      const at = pickedAt.current.get(id);
      if (at === undefined) {
        pickedAt.current.set(id, now);
        if (now - editedAt.current < 400) replaced.current.add(id);
      } else chip.style.animationDelay = `-${Math.round(now - at)}ms`;
      if (replaced.current.has(id)) chip.classList.add("is-replaced");
    }
    for (const chip of el.querySelectorAll<HTMLElement>(
      "strong[data-param-id]",
    )) {
      const icon = chip.querySelector(".magicx-aia-segment-icon");
      if (!icon) continue;
      const key =
        chip.dataset.iconKey ??
        `${chip.dataset.paramId}:${chip.dataset.aiaIcon ?? ""}`;
      if (shownIcons.current.has(key)) icon.classList.add("is-settled");
      else shownIcons.current.add(key);
      // Each icon in its own muted ink, as in the pickers.
      const name = chip.dataset.aiaIcon;
      if (name) (icon as HTMLElement).style.color = inkFor(name);
    }
    // A chip's joining word lands with it.
    for (const join of el.querySelectorAll<HTMLElement>(".chip-join")) {
      const chip = join.nextElementSibling as HTMLElement | null;
      if (
        chip?.classList.contains("magicx-aia-shimmer-sweep") &&
        !chip.classList.contains("is-replaced")
      ) {
        join.classList.add("is-new");
        join.style.animationDelay = chip.style.animationDelay;
      }
    }
  }, [
    segments,
    placeholder,
    newParamId,
    editingParam,
    isFocused,
    joins,
    chipIcons,
  ]);

  // After a pick, the caret goes to the end of the new chip.
  React.useLayoutEffect(() => {
    const previous = lastParamId.current;
    const current = newParamId ?? "";
    lastParamId.current = current;
    if (!current || current === previous) return;
    const el = ref.current;
    if (!el) return;
    // On a touch device a tapped option must not bring the keyboard up. The box takes no focus:
    // the SDK is told it is still in use, so the next question comes.
    if (TOUCH() && document.activeElement !== el) {
      setFocused(true);
      el.scrollTop = el.scrollHeight;
      return;
    }
    el.focus();
    // Never inside the new chip: a typed exact match becomes a chip with the SDK's caret one short
    // of its end, and the next keystroke would land in it.
    const chip = el.querySelector(
      `strong[data-param-id="${CSS.escape(current)}"]`,
    );
    const chipEnd = chip ? plainOffsetAfter(el, chip) : 0;
    const end = plainTextLength(el);
    const at = Math.max(caretRef.current ?? end, chipEnd);
    setCursorOffset(el, at);
    // Past the line limit, a pick added at the end is brought into view.
    if (at >= end) el.scrollTop = el.scrollHeight;
    else revealCaret(el);
  }, [newParamId]);

  // Entering re-edit parks the caret at the end of the chip: still inside the edited region, so
  // typing replaces the chip, and next to the chip itself. (At the region's start it would sit
  // before the chip's joining words: "Plan| a trip to Tokyo".)
  React.useLayoutEffect(() => {
    const previous = lastEditingId.current;
    const current = editingParam?.id ?? "";
    lastEditingId.current = current;
    if (!current || current === previous || editingAnchor == null) return;
    const el = ref.current;
    if (!el) return;
    const chip = el.querySelector(
      `strong[data-param-id="${CSS.escape(current)}"]`,
    );
    setCursorOffset(el, chip ? plainOffsetAfter(el, chip) : editingAnchor);
  }, [editingParam, editingAnchor]);

  const fireInput = React.useCallback(() => {
    if (composing.current) return;
    const el = ref.current;
    if (!el) return;
    const raw = extractPlainText(el);
    const capitalize = raw.length > 0 && raw[0] !== raw[0].toUpperCase();
    handleTextChange(capitalize ? raw[0].toUpperCase() + raw.slice(1) : raw);
  }, [handleTextChange]);

  // React's onBeforeInput misses delete* input types, so listen natively.
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onBeforeInput = (e: Event) => {
      const t = (e as InputEvent).inputType;
      if (
        t === "insertParagraph" ||
        t === "insertLineBreak" ||
        t === "insertFromDrop"
      ) {
        e.preventDefault();
        return;
      }
      // Backspace against a chip takes the whole chip, never a letter of it.
      if (
        t === "deleteContentBackward" &&
        !editingParam &&
        deleteChipBefore(el)
      ) {
        e.preventDefault();
        lastInputAt.current = performance.now();
        fireInput();
        handleCaretAfterInput(getCursorOffset(el));
        return;
      }
      if (t.startsWith("insert") || t.startsWith("delete")) {
        const replacement = t.startsWith("delete")
          ? ""
          : ((e as InputEvent).data ?? "");
        if (replaceEditingRange(replacement)) {
          e.preventDefault();
          if (editingAnchor != null)
            typedOver.current = editingAnchor + replacement.length;
          lastInputAt.current = performance.now();
          return;
        }
        // A caret parked on the field itself right after a chip (where a new chip leaves it):
        // Chrome would carry the typed text back to the last plain text before a non-editable
        // joining word, mid-sentence, so the text goes in right after the chip here instead.
        const data = (e as InputEvent).data;
        if (t === "insertText" && data && insertAfterChip(el, data)) {
          e.preventDefault();
          lastInputAt.current = performance.now();
          fireInput();
          handleCaretAfterInput(getCursorOffset(el));
        }
      }
    };
    el.addEventListener("beforeinput", onBeforeInput);
    return () => el.removeEventListener("beforeinput", onBeforeInput);
  }, [
    replaceEditingRange,
    fireInput,
    handleCaretAfterInput,
    editingAnchor,
    editingParam,
  ]);

  const props = {
    ref,
    contentEditable: (supportsPlaintextOnly()
      ? "plaintext-only"
      : "true") as unknown as boolean,
    suppressContentEditableWarning: true,
    role: "textbox",
    "aria-multiline": false,
    spellCheck: false,
    enterKeyHint: "send" as const,
    onInput: () => {
      lastInputAt.current = performance.now();
      fireInput();
      const el = ref.current;
      if (el) handleCaretAfterInput(getCursorOffset(el));
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => handleKeyDown(e),
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: () => {
      composing.current = false;
      fireInput();
    },
    onPaste: (e: React.ClipboardEvent<HTMLDivElement>) => {
      e.preventDefault();
      const el = ref.current;
      if (!el) return;
      const text = (e.clipboardData.getData("text/plain") ?? "").replace(
        /\r?\n/g,
        " ",
      );
      const sel = el.ownerDocument.getSelection();
      if (!text || !sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (!el.contains(range.startContainer)) return;
      range.deleteContents();
      const node = el.ownerDocument.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      fireInput();
    },
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  };
  return { ref, props };
}

// Past the line limit the field scrolls; the line the caret is on stays in view. (The browser does
// this for its own edits, but not when the field is rebuilt under the caret.)
function revealCaret(el: HTMLElement) {
  if (el.scrollHeight <= el.clientHeight) return;
  const sel = el.ownerDocument.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return;
  if (!sel.anchorNode || !el.contains(sel.anchorNode)) return;
  if ((getCursorOffset(el) ?? 0) >= plainTextLength(el)) {
    el.scrollTop = el.scrollHeight;
    return;
  }
  const caret = sel.getRangeAt(0).getClientRects()[0];
  if (!caret) return;
  const box = el.getBoundingClientRect();
  if (caret.bottom > box.bottom) el.scrollTop += caret.bottom - box.bottom + 6;
  else if (caret.top < box.top) el.scrollTop -= box.top - caret.top + 6;
}

// The caret offset just after a chip, counted the SDK's way: text in non-editable parts (joining
// words, icons) is not part of the field's text.
function plainOffsetAfter(el: HTMLElement, chip: Element): number {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let offset = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const follows = chip.compareDocumentPosition(node);
    if (follows & Node.DOCUMENT_POSITION_FOLLOWING && !chip.contains(node))
      break;
    if (!node.parentElement?.closest('[contenteditable="false"]'))
      offset += (node as Text).length;
  }
  return offset;
}

// Backspace with the caret just after a chip (or at the end of its words) removes the chip whole,
// with its joining word, and leaves the caret where it stood. After a chip that was tapped in, the
// space that follows it goes with it; after words the user typed, only a caret right against the
// chip counts, so correcting a space never takes the word before it. False when the caret is not
// against a chip (the browser deletes as usual).
function deleteChipBefore(el: HTMLElement): boolean {
  const doc = el.ownerDocument;
  const sel = doc.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
  if (!sel.focusNode || !el.contains(sel.focusNode)) return false;
  const caret = sel.getRangeAt(0);
  let chip: HTMLElement | undefined;
  let atItsEnd = false;
  for (const c of el.querySelectorAll<HTMLElement>("strong[data-param-id]")) {
    if (c.contains(caret.startContainer)) {
      // Inside the chip: only at the very end of its words.
      const rest = doc.createRange();
      rest.selectNodeContents(c);
      rest.setStart(caret.startContainer, caret.startOffset);
      if (rest.toString() !== "") return false;
      chip = c;
      atItsEnd = true;
      break;
    }
    const end = doc.createRange();
    end.selectNodeContents(c);
    end.collapse(false);
    // The last chip that ends at or before the caret.
    if (end.compareBoundaryPoints(Range.START_TO_START, caret) <= 0) chip = c;
  }
  if (!chip) return false;
  if (!atItsEnd) {
    const gap = doc.createRange();
    gap.selectNodeContents(chip);
    gap.collapse(false);
    gap.setEnd(caret.startContainer, caret.startOffset);
    const between = gap.toString();
    if (between.replace(/[\s\u00a0]/g, "") !== "") return false;
    if (between !== "" && chip.dataset.seg !== "completed") return false;
    gap.deleteContents();
  }
  const join = chip.previousSibling;
  if (join instanceof HTMLElement && join.matches(".chip-join")) join.remove();
  const at = doc.createRange();
  at.setStartBefore(chip);
  at.collapse(true);
  chip.remove();
  sel.removeAllRanges();
  sel.addRange(at);
  return true;
}

// Types `data` right after a chip when the caret sits on the field itself just after one, and puts
// the caret after it. False when the caret is anywhere else (the browser types there as usual).
function insertAfterChip(el: HTMLElement, data: string): boolean {
  const sel = el.ownerDocument.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
  if (sel.focusNode !== el) return false;
  const before = el.childNodes[sel.focusOffset - 1];
  if (
    !(before instanceof HTMLElement) ||
    !before.matches("strong[data-param-id]")
  )
    return false;
  const next = before.nextSibling;
  let node: Text;
  let end: number;
  if (next instanceof Text) {
    next.insertData(0, data);
    node = next;
    end = data.length;
  } else {
    node = el.ownerDocument.createTextNode(data);
    before.after(node);
    end = data.length;
  }
  const range = el.ownerDocument.createRange();
  range.setStart(node, end);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
  return true;
}

// Draws each chip's joining word before it ("find a table for [2 people]"), unless the words
// before the chip already end with it (the user typed "for 2 people").
function addJoins(el: HTMLElement, joins: Record<string, string>) {
  const doc = el.ownerDocument;
  // The field is not always rebuilt; the words drawn last time go first.
  for (const old of el.querySelectorAll(".chip-join")) old.remove();
  for (const chip of el.querySelectorAll<HTMLElement>(
    "strong[data-param-id]",
  )) {
    const join = joins[chip.dataset.paramId ?? ""];
    if (!join) continue;
    const range = doc.createRange();
    range.selectNodeContents(el);
    range.setEndBefore(chip);
    const before = range.toString().trimEnd().toLowerCase();
    if (before === "" || before.endsWith(` ${join}`) || before === join)
      continue;
    const span = doc.createElement("span");
    span.className = "chip-join";
    span.setAttribute("contenteditable", "false");
    span.textContent = `${join}\u00a0`;
    chip.before(span);
  }
}

// Puts an icon on each chip the SDK drew without one, the way it draws its own: a non-editable span
// before the words.
function addIcons(
  el: HTMLElement,
  icons: Record<string, { key: string; name: string; svg: string }>,
) {
  for (const chip of el.querySelectorAll<HTMLElement>(
    "strong[data-param-id]",
  )) {
    if (chip.dataset.seg !== "identified") continue;
    const words = chip.textContent ?? "";
    const icon = icons[`words:${words.trim().toLowerCase()}`];
    if (!icon) continue;
    const old = chip.querySelector(":scope > .magicx-aia-segment-icon");
    if (old && chip.dataset.aiaIcon === icon.name) continue;
    old?.remove();
    const span = el.ownerDocument.createElement("span");
    span.className = "magicx-aia-segment-icon";
    span.setAttribute("contenteditable", "false");
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = icon.svg;
    chip.prepend(span);
    chip.dataset.aiaIcon = icon.name;
    chip.dataset.iconKey = icon.key;
  }
}
