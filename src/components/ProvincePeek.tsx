import { useState } from 'react';
import type { Highlight, Province } from '../types';
import { regionLabel } from '../data/regions';
import { SafeImage } from './SafeImage';
import { fetchWikiSummary, type WikiSummary } from '../lib/wikiSummary';
import './ProvincePeek.css';

type Props = {
  province: Province | null;
  pinned: boolean;
  visited?: boolean;
  isCurrent?: boolean;
  onToggleVisited?: () => void;
  onToggleCurrent?: () => void;
  onCreatePlan?: () => void;
  onClose?: () => void;
};

type PlaceState =
  | { status: 'idle' }
  | { status: 'loading'; place: Highlight }
  | { status: 'ready'; place: Highlight; wiki: WikiSummary }
  | { status: 'error'; place: Highlight; message: string };

function statusText(visited: boolean, isCurrent: boolean): string {
  if (visited && isCurrent) return 'จังหวัดนี้เคยไปแล้ว และเป็นจังหวัดปัจจุบัน';
  if (visited) return 'จังหวัดนี้เคยไปแล้ว';
  if (isCurrent) return 'จังหวัดนี้เป็นจังหวัดปัจจุบัน';
  return 'ยังไม่มาร์คจังหวัดนี้';
}

export function ProvincePeek({
  province,
  pinned,
  visited = false,
  isCurrent = false,
  onToggleVisited,
  onToggleCurrent,
  onCreatePlan,
  onClose,
}: Props) {
  const [placeState, setPlaceState] = useState<PlaceState>({ status: 'idle' });

  if (!province) return null;

  if (!pinned) {
    return (
      <aside className="province-peek" aria-live="polite">
        <p className="peek-region">{regionLabel(province.region)}</p>
        <h2>{province.nameTh}</h2>
        <p className="peek-en">{province.nameEn}</p>
        <p className="peek-vibe">{province.vibe}</p>
        <p className="peek-meta">
          แนะนำ {province.daysSuggested} วัน · ช่วงดี {province.bestTime}
        </p>
      </aside>
    );
  }

  const openPlace = async (place: Highlight) => {
    setPlaceState({ status: 'loading', place });
    try {
      const wiki = await fetchWikiSummary(place.title, province.nameTh);
      if (!wiki) {
        setPlaceState({
          status: 'error',
          place,
          message: 'ยังไม่พบสรุปวิกิของสถานที่นี้',
        });
        return;
      }
      setPlaceState({ status: 'ready', place, wiki });
    } catch {
      setPlaceState({
        status: 'error',
        place,
        message: 'โหลดสรุปวิกิไม่สำเร็จ ลองใหม่อีกครั้ง',
      });
    }
  };

  const selectedTitle = placeState.status === 'idle' ? null : placeState.place.title;

  return (
    <aside className="province-peek is-pinned" aria-live="polite">
      <div className="peek-toolbar">
        <p className="peek-status">{statusText(visited, isCurrent)}</p>
        <div className="peek-actions">
          {onCreatePlan && (
            <button type="button" className="btn btn-primary" onClick={onCreatePlan}>
              สร้างแผนทริป
            </button>
          )}
          {onToggleVisited && (
            <button
              type="button"
              className={`btn ${visited ? 'btn-ghost' : 'btn-secondary'}`}
              aria-pressed={visited}
              onClick={onToggleVisited}
            >
              {visited ? 'เอาออกจากเคยไป' : 'มาร์คว่าเคยไป'}
            </button>
          )}
          {onToggleCurrent && (
            <button
              type="button"
              className="btn btn-secondary"
              aria-pressed={isCurrent}
              onClick={onToggleCurrent}
            >
              {isCurrent ? 'เลิกตั้งเป็นจังหวัดปัจจุบัน' : 'ตั้งเป็นจังหวัดปัจจุบัน'}
            </button>
          )}
          {onClose && (
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              ปิด
            </button>
          )}
        </div>
      </div>

      <div className="peek-cover">
        <SafeImage
          src={
            placeState.status === 'ready' || placeState.status === 'loading'
              ? placeState.place.image
              : province.coverImage
          }
          alt={selectedTitle ?? province.nameTh}
        />
        <div className="peek-cover-text">
          <p className="peek-region">{regionLabel(province.region)}</p>
          <h2>{province.nameTh}</h2>
          <p className="peek-en">{province.nameEn}</p>
        </div>
      </div>

      <p className="peek-vibe">{province.vibe}</p>

      <div className="peek-block">
        <h3>ที่เที่ยวเด่น</h3>
        <p className="peek-hint">คลิกสถานที่เพื่อดูสรุปจากวิกิพีเดีย</p>
        <div className="peek-spots">
          {province.highlights.map((item) => {
            const active = selectedTitle === item.title;
            return (
              <button
                key={item.title}
                type="button"
                className={`peek-spot ${active ? 'is-active' : ''}`}
                onClick={() => openPlace(item)}
              >
                <SafeImage src={item.image} alt={item.title} />
                <span className="peek-spot-caption">{item.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {placeState.status !== 'idle' && (
        <section className="place-detail" aria-live="polite">
          <div className="place-detail-head">
            <h3>{placeState.place.title}</h3>
            <button
              type="button"
              className="place-detail-close"
              onClick={() => setPlaceState({ status: 'idle' })}
            >
              ปิดสรุป
            </button>
          </div>

          {placeState.status === 'loading' && (
            <p className="place-detail-status">กำลังดึงสรุปจากวิกิพีเดีย…</p>
          )}

          {placeState.status === 'error' && (
            <p className="place-detail-status is-error">{placeState.message}</p>
          )}

          {placeState.status === 'ready' && (
            <>
              <p className="place-detail-extract">{placeState.wiki.extract}</p>
              <p className="place-detail-meta">
                สรุปจากวิกิพีเดีย ({placeState.wiki.lang === 'th' ? 'ไทย' : 'อังกฤษ'}) ·{' '}
                <a href={placeState.wiki.url} target="_blank" rel="noreferrer">
                  อ่านต่อในวิกิ
                </a>
              </p>
            </>
          )}
        </section>
      )}

      <div className="peek-block">
        <h3>ของกินเด็ด</h3>
        <ul className="peek-foods">
          {province.foods.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      <p className="peek-meta">
        แนะนำ {province.daysSuggested} วัน · ช่วงดี {province.bestTime}
      </p>
    </aside>
  );
}
