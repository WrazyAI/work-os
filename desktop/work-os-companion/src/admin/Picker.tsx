import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { useAnchoredMenu } from "../taskSurfaces";
import { ExitMotion } from "./ExitMotion";

export interface PickerOption<T extends string = string> {
  value: T;
  label: string;
  /** A second, quieter line: a role, or what a sort direction does. */
  hint?: string;
  lead?: ReactNode;
  disabled?: boolean;
}

type Shared<T extends string> = {
  options: ReadonlyArray<PickerOption<T>>;
  ariaLabel: string;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  /** Adds a filter field; the list itself never changes meaning. */
  searchLabel?: string;
  icon?: ReactNode;
  disabled?: boolean;
  className?: string;
  align?: "left" | "right";
  id?: string;
};

type PickerProps<T extends string> = Shared<T> & (
  | { multiple?: false; value: T; onChange: (value: T) => void }
  | { multiple: true; value: readonly T[]; onChange: (value: T[]) => void }
);

/** The one selection popover used across Tasks & Recaps. Focus stays on the
 * filter field (or the list when there is none) while arrows move the active
 * option, so it reads as a listbox to a keyboard and a screen reader alike. */
export function Picker<T extends string>(props: PickerProps<T>) {
  const { options, ariaLabel, placeholder, searchLabel, icon, disabled, className, align = "left", id } = props;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const { triggerRef, menuRef, style } = useAnchoredMenu(open, align);
  const focusRef = useRef<HTMLElement | null>(null);
  const chosen: readonly string[] = props.multiple ? props.value : [props.value];
  const selected = options.filter((option) => chosen.includes(option.value));

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? options.filter((option) => `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(needle)) : options;
  }, [options, query]);

  const show = () => {
    if (disabled) return;
    setQuery("");
    setActive(Math.max(0, options.findIndex((option) => chosen.includes(option.value))));
    setOpen(true);
  };
  const close = (restore = true) => {
    setOpen(false);
    if (restore) triggerRef.current?.focus({ preventScroll: true });
  };
  const choose = (option: PickerOption<T> | undefined) => {
    if (!option || option.disabled) return;
    if (props.multiple) {
      props.onChange(props.value.includes(option.value) ? props.value.filter((value) => value !== option.value) : [...props.value, option.value]);
      return;
    }
    if (option.value !== props.value) props.onChange(option.value);
    close();
  };

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [menuRef, open, triggerRef]);

  // The popover stays hidden until it is placed, and a hidden field refuses
  // focus. Focusing without a scroll keeps the page still while it settles.
  const placed = Object.keys(style).length > 0;
  useEffect(() => {
    if (open && placed) focusRef.current?.focus({ preventScroll: true });
  }, [open, placed]);

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [active, listId, open]);

  const onKeyDown = (event: KeyboardEvent) => {
    const last = shown.length - 1;
    if (event.key === "ArrowDown") setActive((index) => (index >= last ? 0 : index + 1));
    else if (event.key === "ArrowUp") setActive((index) => (index <= 0 ? Math.max(0, last) : index - 1));
    else if (event.key === "Home" && !searchLabel) setActive(0);
    else if (event.key === "End" && !searchLabel) setActive(Math.max(0, last));
    else if (event.key === "Enter" || (event.key === " " && !searchLabel)) choose(shown[active]);
    else if (event.key === "Escape") close();
    // Back to the trigger first, so the browser's own Tab carries on from there.
    else if (event.key === "Tab") { close(); return; }
    else return;
    event.preventDefault();
    // An open popover owns these keys: Escape must not also close the drawer.
    event.stopPropagation();
  };

  const text = props.multiple && selected.length > 1 ? `${selected.length} people` : selected[0]?.label ?? placeholder ?? "";
  const set = selected.length > 0 && (props.multiple || selected[0]?.value !== "");
  const activeId = shown.length ? `${listId}-${active}` : undefined;
  return <>
    <button
      type="button"
      id={id}
      ref={(node) => { triggerRef.current = node; }}
      className={`dk-picker${set ? " is-set" : ""}${className ? ` ${className}` : ""}`}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-label={`${ariaLabel}: ${text}`}
      disabled={disabled}
      onClick={() => (open ? close() : show())}
      onKeyDown={(event) => { if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) { event.preventDefault(); show(); } }}
    >
      {!props.multiple && selected[0]?.lead ? selected[0].lead : icon}
      <span>{text}</span>
      <ChevronDown size={15} aria-hidden />
    </button>
    {open ? createPortal(
      <div className="dk-pop" ref={menuRef} style={style} onKeyDown={onKeyDown}>
        {searchLabel ? (
          <label className="dk-pop-search">
            <Search size={15} aria-hidden />
            <input
              ref={(node) => { focusRef.current = node; }}
              type="search"
              value={query}
              placeholder={searchLabel}
              aria-label={searchLabel}
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={activeId}
              autoComplete="off"
              onChange={(event) => { setQuery(event.target.value); setActive(0); }}
            />
          </label>
        ) : null}
        <ul
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          aria-multiselectable={props.multiple || undefined}
          aria-activedescendant={searchLabel ? undefined : activeId}
          tabIndex={searchLabel ? undefined : -1}
          ref={(node) => { if (!searchLabel) focusRef.current = node; }}
        >
          {shown.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={chosen.includes(option.value)}
              aria-disabled={option.disabled || undefined}
              data-active={index === active || undefined}
              onPointerMove={() => { if (index !== active) setActive(index); }}
              onClick={() => choose(option)}
            >
              {option.lead}
              <span>{option.label}{option.hint ? <small>{option.hint}</small> : null}</span>
              {chosen.includes(option.value) ? <Check size={16} aria-hidden /> : null}
            </li>
          ))}
        </ul>
        {shown.length ? null : <p>No match for “{query.trim()}”.</p>}
        <ExitMotion layer=".dk-pop" duration={110} />
      </div>,
      document.body,
    ) : null}
  </>;
}
