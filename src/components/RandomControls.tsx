import type { Province } from '../types';
import { regionLabel } from '../data/regions';
import './RandomControls.css';

type Props = {
  poolSize: number;
  result: Province | null;
  spinning: boolean;
  onRandom: () => void;
  onCreatePlan: () => void;
};

export function RandomControls({ poolSize, result, spinning, onRandom, onCreatePlan }: Props) {
  return (
    <section className="panel controls" id="controls">
      <div className="panel-head">
        <h2>แผนจากผลสุ่ม</h2>
        <p className="panel-meta">ภาคที่เลือกไว้ด้านบนมีผลกับปุ่มนี้ แล้วสร้างแผนจากจังหวัดที่ได้</p>
      </div>

      <div className="controls-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onRandom}
          disabled={spinning || poolSize === 0}
        >
          {spinning ? 'กำลังสุ่ม…' : `สุ่มอีกครั้งจาก ${poolSize} จังหวัด`}
        </button>
        <button type="button" className="btn btn-primary" onClick={onCreatePlan} disabled={!result}>
          สร้างแผนทริป
        </button>
      </div>
      {!spinning && poolSize === 0 && <p className="pool-empty">ในภาคนี้ไปครบแล้ว</p>}

      {result && (
        <div className="result-banner" aria-live="polite">
          <div>
            <div className="result-kicker">{regionLabel(result.region)}</div>
            <strong>{result.nameTh}</strong>
            <div className="result-en">{result.nameEn}</div>
          </div>
          <p className="result-vibe">{result.vibe}</p>
        </div>
      )}
    </section>
  );
}
