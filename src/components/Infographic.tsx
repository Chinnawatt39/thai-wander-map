import { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import type { Province } from '../types';
import { regionLabel } from '../data/regions';
import './Infographic.css';

type Props = {
  province: Province;
  open: boolean;
  onClose: () => void;
};

export function Infographic({ province, open, onClose }: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const [saving, setSaving] = useState(false);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const download = async () => {
    if (!cardRef.current) return;
    setSaving(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#0b2b36',
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `thai-wander-${province.id}.png`;
      a.click();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="infographic-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trip-plan-title"
      onClick={onClose}
    >
      <div className="infographic-shell" onClick={(event) => event.stopPropagation()}>
        <div className="infographic-toolbar">
          <button ref={closeRef} type="button" className="btn btn-ghost" onClick={onClose}>
            ปิด
          </button>
          <button type="button" className="btn btn-primary" onClick={download} disabled={saving}>
            {saving ? 'กำลังสร้างรูป…' : 'ดาวน์โหลด PNG'}
          </button>
        </div>

        <div className="infographic-card" ref={cardRef}>
          <header className="info-masthead">
            <p className="info-brand">Thai Wander</p>
            <p className="info-kicker">แผนทริป</p>
            <h2 id="trip-plan-title">{province.nameTh}</h2>
            <p className="info-en">
              {province.nameEn} · {regionLabel(province.region)}
            </p>
          </header>

          <dl className="info-facts">
            <div>
              <dt>จำนวนวัน</dt>
              <dd>{province.daysSuggested} วัน</dd>
            </div>
            <div>
              <dt>ช่วงดี</dt>
              <dd>{province.bestTime}</dd>
            </div>
          </dl>

          <section className="info-section">
            <h3>ที่เที่ยว</h3>
            <ol className="info-list">
              {province.highlights.map((item) => (
                <li key={item.title}>{item.title}</li>
              ))}
            </ol>
          </section>

          <section className="info-section">
            <h3>ของกิน</h3>
            <ol className="info-list">
              {province.foods.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </section>

          <p className="info-foot">แผนจากข้อมูลจังหวัด · Thai Wander</p>
        </div>
      </div>
    </div>
  );
}
