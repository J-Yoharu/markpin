import { useMemo, useRef, useState } from 'react';
import { Check, FolderPlus, Plus, Tag, X } from 'lucide-react';

function normalize(value: string) {
  return value.trim().toLocaleLowerCase();
}

interface FolderAutocompleteProps {
  value: string;
  options: string[];
  placeholder: string;
  createLabel: (value: string) => string;
  onChange: (value: string) => void;
}

export function FolderAutocomplete({ value, options, placeholder, createLabel, onChange }: FolderAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const blurTimer = useRef<number | undefined>(undefined);
  const filtered = useMemo(() => {
    const needle = normalize(value);
    return options
      .filter((option) => !needle || normalize(option).includes(needle))
      .sort((a, b) => {
        const aStarts = normalize(a).startsWith(needle) ? 0 : 1;
        const bStarts = normalize(b).startsWith(needle) ? 0 : 1;
        return aStarts - bStarts || a.localeCompare(b);
      })
      .slice(0, 8);
  }, [options, value]);
  const exact = options.find((option) => normalize(option) === normalize(value));
  const canCreate = Boolean(value.trim()) && !exact;

  function select(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div className="autocomplete-field">
      <input
        value={value}
        onChange={(event) => { onChange(event.target.value); setOpen(true); }}
        onFocus={() => { if (blurTimer.current) window.clearTimeout(blurTimer.current); setOpen(true); }}
        onBlur={() => { blurTimer.current = window.setTimeout(() => setOpen(false), 140); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            select(exact ?? filtered[0] ?? value.trim());
          }
          if (event.key === 'Escape') setOpen(false);
        }}
        placeholder={placeholder}
        autoComplete="off"
        aria-expanded={open}
      />
      {open && (filtered.length > 0 || canCreate) && (
        <div className="autocomplete-menu" role="listbox">
          {filtered.map((option) => (
            <button type="button" key={option} onMouseDown={(event) => event.preventDefault()} onClick={() => select(option)}>
              <Tag size={15} />
              <span>{option}</span>
              {exact === option && <Check size={14} />}
            </button>
          ))}
          {canCreate && (
            <button type="button" className="create-option" onMouseDown={(event) => event.preventDefault()} onClick={() => select(value.trim())}>
              <FolderPlus size={15} />
              <span>{createLabel(value.trim())}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface TagsAutocompleteProps {
  values: string[];
  options: string[];
  placeholder: string;
  createLabel: (value: string) => string;
  onChange: (values: string[]) => void;
}

export function TagsAutocomplete({ values, options, placeholder, createLabel, onChange }: TagsAutocompleteProps) {
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const blurTimer = useRef<number | undefined>(undefined);
  const filtered = useMemo(() => {
    const needle = normalize(draft);
    const selected = new Set(values.map(normalize));
    return options
      .filter((option) => !selected.has(normalize(option)))
      .filter((option) => !needle || normalize(option).includes(needle))
      .sort((a, b) => {
        const aStarts = normalize(a).startsWith(needle) ? 0 : 1;
        const bStarts = normalize(b).startsWith(needle) ? 0 : 1;
        return aStarts - bStarts || a.localeCompare(b);
      })
      .slice(0, 8);
  }, [draft, options, values]);
  const exact = options.find((option) => normalize(option) === normalize(draft));
  const canCreate = Boolean(draft.trim()) && !exact && !values.some((value) => normalize(value) === normalize(draft));

  function add(value: string) {
    const clean = value.trim().replace(/^#/, '');
    if (!clean) return;
    const existing = values.find((item) => normalize(item) === normalize(clean));
    if (!existing) onChange([...values, clean]);
    setDraft('');
    setOpen(false);
  }

  function remove(value: string) {
    onChange(values.filter((item) => item !== value));
  }

  return (
    <div className="tags-autocomplete">
      <div className="tag-input-shell" onClick={(event) => event.currentTarget.querySelector('input')?.focus()}>
        {values.map((value) => (
          <span className="tag-chip" key={value}>#{value}<button type="button" onClick={(event) => { event.stopPropagation(); remove(value); }} aria-label={`Remover ${value}`}><X size={12} /></button></span>
        ))}
        <input
          value={draft}
          onChange={(event) => { setDraft(event.target.value); setOpen(true); }}
          onFocus={() => { if (blurTimer.current) window.clearTimeout(blurTimer.current); setOpen(true); }}
          onBlur={() => { blurTimer.current = window.setTimeout(() => setOpen(false), 140); }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ',') {
              event.preventDefault();
              add(exact ?? filtered[0] ?? draft);
            }
            if (event.key === 'Backspace' && !draft && values.length) remove(values.at(-1)!);
            if (event.key === 'Escape') setOpen(false);
          }}
          placeholder={values.length ? '' : placeholder}
          autoComplete="off"
          aria-expanded={open}
        />
      </div>
      {open && (filtered.length > 0 || canCreate) && (
        <div className="autocomplete-menu tags-menu" role="listbox">
          {filtered.map((option) => (
            <button type="button" key={option} onMouseDown={(event) => event.preventDefault()} onClick={() => add(option)}>
              <Tag size={15} /><span>#{option}</span><Plus size={14} />
            </button>
          ))}
          {canCreate && (
            <button type="button" className="create-option" onMouseDown={(event) => event.preventDefault()} onClick={() => add(draft)}>
              <Plus size={15} /><span>{createLabel(draft.trim())}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
