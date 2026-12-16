import { useId, useState } from 'react';
import type { Province } from '../types';
import './ProvinceSearch.css';

type Props = {
  provinces: Province[];
  onSelect: (id: string) => void;
};

const MAX_RESULTS = 8;

function matchesQuery(province: Province, query: string): boolean {
  if (province.nameTh.includes(query)) return true;
  return province.nameEn.toLowerCase().includes(query.toLowerCase());
}

export function ProvinceSearch({ provinces, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputId = useId();
  const listId = useId();
  const trimmed = query.trim();
  const results = trimmed
    ? provinces.filter((province) => matchesQuery(province, trimmed)).slice(0, MAX_RESULTS)
    : [];
  const highlighted = results.length === 0 ? 0 : Math.min(activeIndex, results.length - 1);

  const choose = (id: string) => {
    onSelect(id);
    setQuery('');
    setActiveIndex(0);
  };

  return (
    <div className="province-search">
      <label className="field-label" htmlFor={inputId}>
        ค้นชื่อจังหวัด
      </label>
      <input
        id={inputId}
        className="province-search-input"
        type="search"
        value={query}
        placeholder="เช่น เชียงใหม่ หรือ Chiang Mai"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={results.length > 0}
        aria-controls={listId}
        aria-activedescendant={
          results[highlighted] ? `${listId}-${results[highlighted].id}` : undefined
        }
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && results.length > 0) {
            event.preventDefault();
            setActiveIndex((index) => (Math.min(index, results.length - 1) + 1) % results.length);
            return;
          }
          if (event.key === 'ArrowUp' && results.length > 0) {
            event.preventDefault();
            setActiveIndex((index) => {
              const current = Math.min(index, results.length - 1);
              return (current - 1 + results.length) % results.length;
            });
            return;
          }
          if (event.key === 'Enter' && results[highlighted]) {
            event.preventDefault();
            choose(results[highlighted].id);
            return;
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            setQuery('');
            setActiveIndex(0);
          }
        }}
      />
      {trimmed && results.length === 0 && <p className="province-search-empty">ไม่พบจังหวัด</p>}
      <ul id={listId} className="province-search-list" role="listbox" aria-label="ผลการค้นจังหวัด" hidden={results.length === 0}>
        {results.map((province, index) => (
          <li key={province.id}>
            <button
              id={`${listId}-${province.id}`}
              type="button"
              role="option"
              aria-selected={index === highlighted}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(province.id)}
            >
              <span>{province.nameTh}</span>
              <span className="province-search-en">{province.nameEn}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
