import React, { useEffect, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import type { AnalyticRubric, HolisticRubric, MaarifScaleType } from '../../../core/db/types';

interface RubricHeaderCardProps {
  title: string;
  scaleType: MaarifScaleType;
  rubric: AnalyticRubric | HolisticRubric;
  rubricCollapsed: boolean;
  onSaveTitle: (nextTitle: string) => void;
}

export const RubricHeaderCard: React.FC<RubricHeaderCardProps> = ({
  title,
  scaleType,
  rubric,
  rubricCollapsed,
  onSaveTitle,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);

  useEffect(() => {
    setDraftTitle(title);
  }, [title]);

  return (
    <div className="space-y-0">
      {/* Başlık Bandı (A1:J1) */}
      <div className="flex items-center justify-between gap-3 rounded-t-xl bg-[#1f497d] px-4 py-3 text-white">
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
            <h2 className="flex-1 text-center text-sm font-bold tracking-wide md:text-base">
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

      {/* Açılır/Kapanır Rubrik Tablosu */}
      {!rubricCollapsed &&
        (scaleType === 'analytic_6x3' ? (
          (() => {
            const r = rubric as AnalyticRubric;
            const levelColors = ['bg-[#f2dcdb]', 'bg-[#fff2cc]', 'bg-[#e2efda]'];
            return (
              <div className="overflow-x-auto border-x border-b border-[#9eb0c4]">
                <table className="w-full min-w-[780px] border-collapse text-[11px] text-slate-900">
                  <thead>
                    <tr className="bg-[#dce6f1]">
                      <th colSpan={2} className="border border-[#9eb0c4] px-2 py-2 text-center font-bold">
                        {r.criteriaHeader}
                      </th>
                      {r.criteria.map((c) => (
                        <th key={c.id} className="border border-[#9eb0c4] px-2 py-2 text-center font-bold">
                          {c.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.levels.map((lvl, idx) => (
                      <tr key={lvl.score} className={levelColors[idx]}>
                        {idx === 0 && (
                          <td
                            rowSpan={3}
                            className="w-28 border border-[#9eb0c4] bg-[#dce6f1] px-2 py-2 text-center font-bold whitespace-pre-line"
                          >
                            {r.levelsHeader}
                          </td>
                        )}
                        <td className="w-36 border border-[#9eb0c4] px-2 py-2 text-center font-bold">
                          {lvl.label}
                        </td>
                        {r.criteria.map((c) => (
                          <td key={c.id} className="border border-[#9eb0c4] px-2 py-2 text-center">
                            {c.descriptions[lvl.score]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()
        ) : (
          (() => {
            const hr = rubric as HolisticRubric;
            const fills = [
              'bg-[#e2efda]',
              'bg-[#edf7ed]',
              'bg-[#fff2cc]',
              'bg-[#fce4d6]',
              'bg-[#f2dcdb]',
            ];
            return (
              <div className="overflow-x-auto border-x border-b border-[#9eb0c4]">
                <table className="w-full min-w-[780px] border-collapse text-[11px] text-slate-900">
                  <tbody>
                    <tr>
                      <td className="w-28 border border-[#9eb0c4] bg-[#dce6f1] px-2 py-3 text-center font-bold">
                        {hr.criteriaHeader}
                      </td>
                      {hr.levels.map((lvl, idx) => (
                        <td
                          key={lvl.score}
                          className={`border border-[#9eb0c4] p-2 align-top ${fills[idx]}`}
                        >
                          <div className="mb-1.5 font-bold text-slate-900">{lvl.label}</div>
                          <ul className="space-y-1 text-[10.5px] leading-snug">
                            {lvl.items.map((it, ii) => (
                              <li key={ii}>● {it}</li>
                            ))}
                          </ul>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            );
          })()
        ))}
    </div>
  );
};
