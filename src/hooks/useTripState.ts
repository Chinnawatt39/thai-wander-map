import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'thai-wander-map:v1';

type Persisted = {
  visited: string[];
  currentProvinceId: string | null;
};

function load(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { visited: [], currentProvinceId: null };
    const parsed = JSON.parse(raw) as Persisted;
    return {
      visited: Array.isArray(parsed.visited) ? parsed.visited : [],
      currentProvinceId: parsed.currentProvinceId ?? null,
    };
  } catch {
    return { visited: [], currentProvinceId: null };
  }
}

export function useTripState() {
  const [visited, setVisited] = useState<Set<string>>(() => new Set(load().visited));
  const [currentProvinceId, setCurrentProvinceId] = useState<string | null>(
    () => load().currentProvinceId,
  );

  useEffect(() => {
    const payload: Persisted = {
      visited: [...visited],
      currentProvinceId,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [visited, currentProvinceId]);

  const toggleVisited = useCallback((id: string) => {
    setVisited((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearVisited = useCallback(() => {
    setVisited(new Set());
  }, []);

  const setCurrent = useCallback((id: string) => {
    setCurrentProvinceId((prev) => (prev === id ? null : id));
  }, []);

  return {
    visited,
    currentProvinceId,
    toggleVisited,
    clearVisited,
    setCurrent,
  };
}
