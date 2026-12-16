import { useEffect, useMemo, useRef, useState } from 'react';
import provincesData from './data/provinces.json';
import { ThailandMap } from './components/ThailandMap';
import { RandomControls } from './components/RandomControls';
import { Infographic } from './components/Infographic';
import { ProvincePeek } from './components/ProvincePeek';
import { RegionFilter } from './components/RegionFilter';
import { ProvinceSearch } from './components/ProvinceSearch';
import { useTripState } from './hooks/useTripState';
import type { Province, RegionFilter as RegionFilterValue } from './types';
import './styles/app.css';

const provinces = provincesData as Province[];

function revealPinnedResult(attempt = 0) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = window.matchMedia('(max-width: 900px)').matches;
  const behavior: ScrollBehavior = reduceMotion ? 'auto' : 'smooth';
  if (narrow) {
    const panel = document.querySelector('.province-peek.is-pinned');
    if (!panel && attempt < 8) {
      window.requestAnimationFrame(() => revealPinnedResult(attempt + 1));
      return;
    }
    panel?.scrollIntoView({ block: 'start', behavior });
    return;
  }
  document.getElementById('trip-hero')?.scrollIntoView({ block: 'start', behavior });
}

export default function App() {
  const { visited, currentProvinceId, toggleVisited, clearVisited, setCurrent } = useTripState();
  const [region, setRegion] = useState<RegionFilterValue>('all');
  const [excludeCurrent, setExcludeCurrent] = useState(true);
  const [excludeVisited, setExcludeVisited] = useState(true);
  const [randomProvinceId, setRandomProvinceId] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [planProvinceId, setPlanProvinceId] = useState<string | null>(null);
  const [pinnedProvinceId, setPinnedProvinceId] = useState<string | null>(null);
  const [hoverProvinceId, setHoverProvinceId] = useState<string | null>(null);
  const spinTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimer.current) window.clearInterval(spinTimer.current);
    };
  }, []);

  const provincesById = useMemo(() => {
    const map = new Map<string, Province>();
    for (const p of provinces) map.set(p.id, p);
    return map;
  }, []);

  const pool = useMemo(() => {
    return provinces.filter((p) => {
      if (region !== 'all' && p.region !== region) return false;
      if (excludeCurrent && currentProvinceId && p.id === currentProvinceId) return false;
      if (excludeVisited && visited.has(p.id)) return false;
      return true;
    });
  }, [region, excludeCurrent, currentProvinceId, excludeVisited, visited]);

  const regionFilterIds = useMemo(() => {
    if (region === 'all') return null;
    return new Set(provinces.filter((p) => p.region === region).map((p) => p.id));
  }, [region]);

  const visitedList = useMemo(
    () =>
      provinces
        .filter((p) => visited.has(p.id))
        .sort((a, b) => a.nameTh.localeCompare(b.nameTh, 'th')),
    [visited],
  );

  const result = randomProvinceId ? provincesById.get(randomProvinceId) ?? null : null;
  const planProvince = planProvinceId ? provincesById.get(planProvinceId) ?? null : null;
  const currentProvince = currentProvinceId
    ? provincesById.get(currentProvinceId) ?? null
    : null;
  const hoverName = hoverProvinceId ? provincesById.get(hoverProvinceId)?.nameTh ?? null : null;
  const isPinned = Boolean(pinnedProvinceId);
  const pinnedProvince = pinnedProvinceId ? provincesById.get(pinnedProvinceId) ?? null : null;
  const previewProvince = hoverProvinceId ? provincesById.get(hoverProvinceId) ?? null : null;
  const bgSource = pinnedProvince ?? previewProvince;

  const openProvince = (id: string) => {
    setPinnedProvinceId(id);
    setHoverProvinceId(id);
  };

  const onRandom = () => {
    if (pool.length === 0 || spinning) return;
    setPlanProvinceId(null);
    setPinnedProvinceId(null);

    const finish = (id: string) => {
      if (spinTimer.current) {
        window.clearInterval(spinTimer.current);
        spinTimer.current = null;
      }
      setRandomProvinceId(id);
      setSpinning(false);
      openProvince(id);
      window.setTimeout(() => revealPinnedResult(), 0);
    };

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      finish(pick.id);
      return;
    }

    setSpinning(true);
    let ticks = 0;
    const maxTicks = 14;
    if (spinTimer.current) window.clearInterval(spinTimer.current);
    spinTimer.current = window.setInterval(() => {
      const temp = pool[Math.floor(Math.random() * pool.length)];
      setRandomProvinceId(temp.id);
      setHoverProvinceId(temp.id);
      ticks += 1;
      if (ticks >= maxTicks) {
        const finalPick = pool[Math.floor(Math.random() * pool.length)];
        finish(finalPick.id);
      }
    }, 70);
  };

  return (
    <div className={`app ${bgSource ? 'has-province-bg' : ''}`}>
      <div className="app-bg" aria-hidden="true">
        <div className="app-bg-base" />
        <div
          className={`app-bg-photo ${bgSource ? 'is-on' : ''}`}
          style={bgSource ? { backgroundImage: `url(${bgSource.coverImage})` } : undefined}
        />
        <div className="app-bg-veil" />
      </div>

      <section className={`hero ${isPinned ? 'is-detail-open' : ''}`} id="trip-hero">
        <div className="hero-copy">
          <h1 className="brand">
            <span>Thailand trip roulette</span>
            Thai Wander
          </h1>
          <p className="lede">
            สุ่มจังหวัดท่องเที่ยวบนแผนที่ไทย มาร์คว่าเคยไปไหน บอกว่าอยู่จังหวัดไหน
            แล้วสร้างแผนทริปเป็น infographic ได้ทันที
          </p>
          <p className="field-label" id="region-label">
            เลือกภาค
          </p>
          <RegionFilter value={region} onChange={setRegion} />
          <ProvinceSearch provinces={provinces} onSelect={openProvince} />
          <div className="cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onRandom}
              disabled={spinning || pool.length === 0}
            >
              {spinning ? 'กำลังสุ่ม…' : 'สุ่มทริป'}
            </button>
          </div>
          {!spinning && pool.length === 0 && <p className="pool-empty">ในภาคนี้ไปครบแล้ว</p>}
          <div className="exclude-options">
            <label className="exclude-row">
              <input
                type="checkbox"
                checked={excludeCurrent}
                disabled={!currentProvince}
                onChange={(e) => setExcludeCurrent(e.target.checked)}
              />
              ไม่สุ่มจังหวัดที่อยู่ตอนนี้
            </label>
            <label className="exclude-row">
              <input
                type="checkbox"
                checked={excludeVisited}
                onChange={(e) => setExcludeVisited(e.target.checked)}
              />
              ไม่สุ่มจังหวัดที่เคยไป
            </label>
          </div>
          <div className="legend">
            <span>
              <i className="visited" /> เคยไป {visitedList.length} จังหวัด
            </span>
            <span>
              <i className="current" />{' '}
              {currentProvince ? `อยู่ที่ ${currentProvince.nameTh}` : 'จังหวัดปัจจุบัน'}
            </span>
            <span>
              <i className="picked" /> {result ? `ผลสุ่ม ${result.nameTh}` : 'ผลสุ่ม'}
            </span>
          </div>
          <div className="visited-block">
            {visitedList.length > 0 ? (
              <>
                <ul className="visited-names">
                  {visitedList.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => openProvince(p.id)}>
                        {p.nameTh}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleVisited(p.id)}
                        aria-label={`เอา ${p.nameTh} ออกจากเคยไป`}
                      >
                        เอาออก
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" className="btn btn-ghost" onClick={clearVisited}>
                  ล้างรายการเคยไป
                </button>
              </>
            ) : (
              <p className="visited-empty">ยังไม่มีจังหวัดที่มาร์คว่าเคยไป</p>
            )}
          </div>
          <p className="sr-only" aria-live="polite">
            {!spinning && result ? `ผลสุ่ม ${result.nameTh}` : ''}
          </p>
        </div>

        <div className="map-stage" id="trip-map">
          {result && <p className="map-result">ผลสุ่ม {result.nameTh}</p>}
          <ThailandMap
            provincesById={provincesById}
            visited={visited}
            currentProvinceId={currentProvinceId}
            randomProvinceId={randomProvinceId}
            activeProvinceId={pinnedProvinceId}
            regionFilterIds={regionFilterIds}
            hoverName={hoverName}
            onProvinceClick={openProvince}
            onProvinceHover={setHoverProvinceId}
          />
          {!isPinned && (
            <ProvincePeek
              key={previewProvince?.id ?? 'empty'}
              province={previewProvince}
              pinned={false}
            />
          )}
        </div>

        {isPinned && pinnedProvince && (
          <ProvincePeek
            key={pinnedProvince.id}
            province={pinnedProvince}
            pinned
            visited={visited.has(pinnedProvince.id)}
            isCurrent={currentProvinceId === pinnedProvince.id}
            onToggleVisited={() => toggleVisited(pinnedProvince.id)}
            onToggleCurrent={() => setCurrent(pinnedProvince.id)}
            onCreatePlan={() => setPlanProvinceId(pinnedProvince.id)}
            onClose={() => {
              setPinnedProvinceId(null);
              setHoverProvinceId(null);
            }}
          />
        )}
      </section>

      <RandomControls
        poolSize={pool.length}
        result={result}
        spinning={spinning}
        onRandom={onRandom}
        onCreatePlan={() => {
          if (result) setPlanProvinceId(result.id);
        }}
      />

      {planProvince && (
        <Infographic
          province={planProvince}
          open
          onClose={() => setPlanProvinceId(null)}
        />
      )}
    </div>
  );
}
