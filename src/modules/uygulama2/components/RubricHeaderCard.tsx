import React, { useEffect, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import type { AnalyticRubric, HolisticRubric, MaarifScaleType } from '../../../core/db/types';

interface RubricHeaderCardProps {
  title: string;
  scaleType?: MaarifScaleType;
  rubric?: AnalyticRubric | HolisticRubric;
  rubricCollapsed?: boolean;
  onSaveTitle: (nextTitle: string) => void;
}

export const RubricHeaderCard: React.FC<RubricHeaderCardProps> = ({
  title,
  onSaveTitle,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);

  useEffect(() => {
    setDraftTitle(title);
  }, [title]);

  return (
    <div className="maarif-title-banner flex items-center justify-between gap-3 rounded-t-xl bg-[#1f497d] px-4 py-3 text-white">
      {editing ? (
        <div className="no-print flex flex-1 items-center gap-2">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            maxLength={160}
            className="flex-1 rounded-lg bg-white px-3 py-1 text-sm font-bold text-slate-900 outline-none"
          />
          <button
            type="button"
            onClick={() => {
              onSaveTitle(draftTitle);
              setEditing(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
          >
            <Check className="h-3.5 w-3.5" /> Kaydet
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftTitle(title);
              setEditing(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-xs text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <>
          <h2 className="maarif-title-text flex-1 text-center text-sm font-bold tracking-wide md:text-base">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="no-print inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/25"
          >
            <Pencil className="h-3 w-3" /> Başlığı Düzenle
          </button>
        </>
      )}
    </div>
  );
};

interface MaarifTableStructureProps {
  scaleType: MaarifScaleType;
  rubric: AnalyticRubric | HolisticRubric;
}

export const MaarifTableColgroup: React.FC<MaarifTableStructureProps> = ({
  scaleType,
  rubric,
}) => {
  if (scaleType === 'holistic_5') {
    const hr = rubric as HolisticRubric;
    return (
      <colgroup>
        <col className="mhcol-seq" />
        <col className="mhcol-no" />
        <col className="mhcol-name" />
        {hr.levels.map((lvl) => (
          <col key={lvl.score} className="mhcol-lvl" />
        ))}
        <col className="mhcol-score" />
        <col className="mhcol-actions no-print" />
      </colgroup>
    );
  }

  return (
    <colgroup>
      <col className="mcol-seq" />
      <col className="mcol-no" />
      <col className="mcol-name" />
      <col className="mcol-crit mcol-crit-0" />
      <col className="mcol-crit mcol-crit-1" />
      <col className="mcol-crit mcol-crit-2" />
      <col className="mcol-crit mcol-crit-3" />
      <col className="mcol-crit mcol-crit-4" />
      <col className="mcol-crit mcol-crit-5" />
      <col className="mcol-total" />
      <col className="mcol-actions no-print" />
    </colgroup>
  );
};

export const MaarifTableHead: React.FC<MaarifTableStructureProps> = ({
  scaleType,
  rubric,
}) => {
  if (scaleType === 'holistic_5') {
    const hr = rubric as HolisticRubric;
    return (
      <thead>
        <tr className="rubric-row holistic-rubric-row">
          <th colSpan={3} className="rubric-header-cell">
            {hr.criteriaHeader || 'Ölçütler'}
          </th>
          {hr.levels.map((lvl) => (
            <td
              key={lvl.score}
              className={`holistic-desc-cell holistic-lvl-${lvl.score}`}
            >
              <ul className="holistic-bullet-list">
                {(lvl.items || []).map((it, idx) => (
                  <li key={idx}>{it}</li>
                ))}
              </ul>
            </td>
          ))}
          <th className="rubric-corner-blank" aria-hidden="true" />
          <th className="rubric-corner-blank no-print" aria-hidden="true" />
        </tr>
        <tr className="eval-cols-row">
          <th>Sıra</th>
          <th>Öğrenci No</th>
          <th className="eval-col-name">Öğrencinin Adı Soyadı</th>
          {hr.levels.map((lvl) => (
            <th key={lvl.score}>{lvl.label}</th>
          ))}
          <th>{hr.scoreHeader || 'Alınan Puan'}</th>
          <th className="no-print">İşlem</th>
        </tr>
      </thead>
    );
  }

  const ar = rubric as AnalyticRubric;
  return (
    <thead>
      <tr className="rubric-row rubric-head-row">
        <th colSpan={3} className="rubric-header-cell">
          {ar.criteriaHeader}
        </th>
        {ar.criteria.map((c) => (
          <th key={c.id} className="rubric-crit-header">
            {c.name}
          </th>
        ))}
        <th rowSpan={4} className="rubric-corner-blank" aria-hidden="true" />
        <th rowSpan={4} className="rubric-corner-blank no-print" aria-hidden="true" />
      </tr>
      {ar.levels.map((lvl, lvlIdx) => (
        <tr key={lvl.score} className={`rubric-row rubric-row-${lvl.score}`}>
          {lvlIdx === 0 && (
            <td colSpan={2} rowSpan={3} className="rubric-levels-label">
              {ar.levelsHeader}
            </td>
          )}
          <td className="rubric-level-title">{lvl.label}</td>
          {ar.criteria.map((c) => (
            <td key={c.id} className="rubric-desc-cell">
              {c.descriptions[lvl.score] || ''}
            </td>
          ))}
        </tr>
      ))}
      <tr className="eval-cols-row">
        <th>Sıra No</th>
        <th>Öğrenci No</th>
        <th className="eval-col-name">Öğrencinin Adı Soyadı</th>
        {ar.criteria.map((c) => (
          <th key={c.id}>{c.name}</th>
        ))}
        <th>Toplam Puan</th>
        <th className="no-print">İşlem</th>
      </tr>
    </thead>
  );
};
