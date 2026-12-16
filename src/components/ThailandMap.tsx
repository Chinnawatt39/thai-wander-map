import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { provincePaths } from '../data/map/provincePaths';
import type { Province } from '../types';
import './ThailandMap.css';

type Props = {
  provincesById: Map<string, Province>;
  visited: Set<string>;
  currentProvinceId: string | null;
  randomProvinceId: string | null;
  activeProvinceId: string | null;
  regionFilterIds: Set<string> | null;
  hoverName: string | null;
  onProvinceClick: (id: string) => void;
  onProvinceHover: (id: string | null) => void;
};

const VIEW = { w: 720, h: 1280 };
const MIN_SCALE = 0.7;
const MAX_SCALE = 3.2;
const BUTTON_ZOOM = 1.25;

type MapTransform = { x: number; y: number; scale: number };

function clampScale(scale: number) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

function clientToSvg(svg: SVGSVGElement, clientX: number, clientY: number) {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const mapped = pt.matrixTransform(ctm.inverse());
  return { x: mapped.x, y: mapped.y };
}

function clientToLocal(svg: SVGSVGElement, clientX: number, clientY: number, t: MapTransform) {
  const point = clientToSvg(svg, clientX, clientY);
  if (!point || t.scale === 0) return null;
  return { x: (point.x - t.x) / t.scale, y: (point.y - t.y) / t.scale };
}

function zoomAt(t: MapTransform, nextScale: number, local: { x: number; y: number } | null): MapTransform {
  const scale = clampScale(nextScale);
  if (!local) return { ...t, scale };
  return {
    scale,
    x: t.x + local.x * (t.scale - scale),
    y: t.y + local.y * (t.scale - scale),
  };
}

function wheelPixels(e: WheelEvent) {
  let dy = e.deltaY;
  if (e.deltaMode === 1) dy *= 16;
  else if (e.deltaMode === 2) dy *= 800;
  return dy;
}

function provinceIdFromPoint(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y);
  if (!el) return null;
  const node = el instanceof Element ? el : null;
  return node?.closest?.('[data-province-id]')?.getAttribute('data-province-id') ?? null;
}

function provinceLabel(
  province: Province | undefined,
  id: string,
  visited: Set<string>,
  currentProvinceId: string | null,
  randomProvinceId: string | null,
): string {
  const name = province?.nameTh ?? id;
  const marks = [
    visited.has(id) ? 'เคยไปแล้ว' : '',
    currentProvinceId === id ? 'จังหวัดปัจจุบัน' : '',
    randomProvinceId === id ? 'ผลสุ่ม' : '',
  ].filter(Boolean);
  return marks.length ? `${name} ${marks.join(' ')}` : name;
}

export function ThailandMap({
  provincesById,
  visited,
  currentProvinceId,
  randomProvinceId,
  activeProvinceId,
  regionFilterIds,
  hoverName,
  onProvinceClick,
  onProvinceHover,
}: Props) {
  const [transform, setTransform] = useState<MapTransform>({ x: 0, y: 0, scale: 1 });
  const [focusId, setFocusId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const transformRef = useRef(transform);
  transformRef.current = transform;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{
    startDist: number;
    startScale: number;
    local: { x: number; y: number } | null;
  } | null>(null);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
    captured: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const lastHover = useRef<string | null>(null);

  const zoomed =
    Math.abs(transform.scale - 1) > 0.001 ||
    Math.abs(transform.x) > 0.5 ||
    Math.abs(transform.y) > 0.5;

  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const svg = svgRef.current;
      if (!svg) return;
      const dy = wheelPixels(e);
      setTransform((t) => zoomAt(t, t.scale * Math.exp(-dy * 0.0018), clientToLocal(svg, e.clientX, e.clientY, t)));
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2) e.preventDefault();
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  const visibleIds = provincePaths
    .map((p) => p.id)
    .filter((id) => regionFilterIds === null || regionFilterIds.has(id));
  const tabOwner =
    focusId && visibleIds.includes(focusId) ? focusId : (visibleIds[0] ?? provincePaths[0]?.id);

  const setHover = (id: string | null) => {
    if (lastHover.current === id) return;
    lastHover.current = id;
    onProvinceHover(id);
  };

  const focusProvince = (id: string) => {
    setFocusId(id);
    setHover(id);
    svgRef.current?.querySelector<SVGPathElement>(`[data-province-id="${id}"]`)?.focus();
  };

  const moveFocus = (delta: number) => {
    const list = visibleIds.length ? visibleIds : provincePaths.map((p) => p.id);
    if (!list.length) return;
    const current = focusId && list.includes(focusId) ? list.indexOf(focusId) : 0;
    const next = list[(current + delta + list.length) % list.length];
    focusProvince(next);
  };

  const applyPinch = () => {
    const gesture = pinch.current;
    const svg = svgRef.current;
    if (!gesture || !svg || pointers.current.size < 2) return;
    const pts = [...pointers.current.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    const midSvg = clientToSvg(svg, mid.x, mid.y);
    const scale = clampScale(gesture.startScale * (dist / gesture.startDist));
    const next = midSvg && gesture.local
      ? {
          scale,
          x: midSvg.x - gesture.local.x * scale,
          y: midSvg.y - gesture.local.y * scale,
        }
      : { ...transformRef.current, scale };
    transformRef.current = next;
    setTransform(next);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('button')) return;

    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2) {
      if (drag.current?.captured) {
        try {
          e.currentTarget.releasePointerCapture(drag.current.pointerId);
        } catch {
          /* already released */
        }
      }
      drag.current = null;
      const pts = [...pointers.current.values()];
      const svg = svgRef.current;
      const t = transformRef.current;
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      pinch.current = {
        startDist: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
        startScale: t.scale,
        local: svg ? clientToLocal(svg, mid.x, mid.y, t) : null,
      };
      applyPinch();
      return;
    }

    const t = transformRef.current;
    const canDragTouch =
      Math.abs(t.scale - 1) > 0.001 || Math.abs(t.x) > 0.5 || Math.abs(t.y) > 0.5;
    if (e.pointerType === 'touch' && !canDragTouch) return;

    drag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: t.x,
      origY: t.y,
      moved: false,
      captured: false,
    };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointers.current.has(e.pointerId)) {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinch.current && pointers.current.size >= 2) {
      applyPinch();
      return;
    }

    const d = drag.current;
    if (d && d.pointerId === e.pointerId) {
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (!d.moved && Math.hypot(dx, dy) > 5) {
        d.moved = true;
        if (!d.captured) {
          e.currentTarget.setPointerCapture(e.pointerId);
          d.captured = true;
        }
      }
      if (d.moved) {
        const svg = svgRef.current;
        const start = svg ? clientToSvg(svg, d.startX, d.startY) : null;
        const now = svg ? clientToSvg(svg, e.clientX, e.clientY) : null;
        if (start && now) {
          setTransform((t) => ({
            ...t,
            x: d.origX + (now.x - start.x),
            y: d.origY + (now.y - start.y),
          }));
        }
        return;
      }
    }

    setHover(provinceIdFromPoint(e.clientX, e.clientY));
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;

    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    suppressClick.current = d.moved;
    if (d.captured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* already released */
      }
    }
    drag.current = null;
    setHover(provinceIdFromPoint(e.clientX, e.clientY));
  };

  const onPointerLeave = () => {
    if (drag.current?.moved || pinch.current) return;
    const active = document.activeElement;
    if (active && svgRef.current?.contains(active)) return;
    setHover(null);
  };

  const zoomBy = (factor: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    setTransform((t) => zoomAt(t, t.scale * factor, clientToLocal(svg, cx, cy, t)));
  };

  const resetView = () => setTransform({ x: 0, y: 0, scale: 1 });

  const onKeyDown = (e: ReactKeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      moveFocus(1);
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(-1);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      const list = visibleIds.length ? visibleIds : provincePaths.map((p) => p.id);
      if (list[0]) focusProvince(list[0]);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      const list = visibleIds.length ? visibleIds : provincePaths.map((p) => p.id);
      const last = list[list.length - 1];
      if (last) focusProvince(last);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const id = focusId ?? tabOwner;
      if (!id) return;
      e.preventDefault();
      onProvinceClick(id);
    }
  };

  return (
    <div
      ref={shellRef}
      className={`map-shell${zoomed ? ' is-zoomed' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={onPointerLeave}
    >
      {hoverName && <div className="map-tooltip">{hoverName}</div>}
      <div className="map-zoom" role="group" aria-label="ซูมแผนที่">
        <button
          type="button"
          aria-label="ขยายแผนที่"
          disabled={transform.scale >= MAX_SCALE - 0.001}
          onClick={() => zoomBy(BUTTON_ZOOM)}
        >
          +
        </button>
        <button
          type="button"
          aria-label="ย่อแผนที่"
          disabled={transform.scale <= MIN_SCALE + 0.001}
          onClick={() => zoomBy(1 / BUTTON_ZOOM)}
        >
          −
        </button>
        <button type="button" aria-label="รีเซ็ตแผนที่" onClick={resetView} disabled={!zoomed}>
          รีเซ็ต
        </button>
      </div>
      <svg
        ref={svgRef}
        className="thailand-map"
        viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
        role="group"
        aria-label="แผนที่ประเทศไทย"
        onKeyDown={onKeyDown}
      >
        <defs>
          <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <pattern id="visited-fill" width="7" height="7" patternUnits="userSpaceOnUse">
            <rect width="7" height="7" fill="#9bc7d2" />
            <path d="M0 7 L7 0" stroke="#0b2b36" strokeWidth="0.85" />
          </pattern>
          <pattern id="current-fill" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="#d8d1c7" />
            <circle cx="2" cy="2" r="0.95" fill="#0b2b36" />
          </pattern>
          <pattern id="random-fill" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="var(--map-random)" />
            <path d="M0 4 H8" stroke="#0b2b36" strokeWidth="1.1" />
          </pattern>
        </defs>
        <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.scale})`}>
          {provincePaths.map((p) => {
            const dimmed = regionFilterIds !== null && !regionFilterIds.has(p.id);
            const isVisited = visited.has(p.id);
            const isCurrent = currentProvinceId === p.id;
            const isRandom = randomProvinceId === p.id;
            const isActive = activeProvinceId === p.id;
            const classes = [
              'province',
              isVisited ? 'is-visited' : '',
              isCurrent ? 'is-current' : '',
              isRandom ? 'is-random' : '',
              isActive ? 'is-active' : '',
              dimmed ? 'is-dim' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <path
                key={p.id}
                d={p.d}
                data-province-id={p.id}
                className={classes}
                role="button"
                tabIndex={p.id === tabOwner ? 0 : -1}
                aria-label={provinceLabel(
                  provincesById.get(p.id),
                  p.id,
                  visited,
                  currentProvinceId,
                  randomProvinceId,
                )}
                style={
                  isRandom
                    ? { fill: 'url(#random-fill)' }
                    : isCurrent
                      ? { fill: 'url(#current-fill)' }
                      : isVisited
                        ? { fill: 'url(#visited-fill)' }
                        : undefined
                }
                filter={isRandom || isCurrent || isActive ? 'url(#glow)' : undefined}
                onFocus={() => {
                  setFocusId(p.id);
                  setHover(p.id);
                }}
                onClick={() => {
                  if (suppressClick.current) {
                    suppressClick.current = false;
                    return;
                  }
                  setFocusId(p.id);
                  onProvinceClick(p.id);
                }}
              >
                <title>{provincesById.get(p.id)?.nameTh ?? p.nameEn}</title>
              </path>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
