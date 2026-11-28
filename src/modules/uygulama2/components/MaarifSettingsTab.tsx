import React, { useEffect, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import type { AnalyticRubric, HolisticRubric, MaarifScaleRecord } from '../../../core/db/types';
import { useToast } from '../../../core/ui/ToastProvider';
import { cloneDeep } from '../services/maarifDefaults';

interface MaarifSettingsTabProps {
  scale: MaarifScaleRecord;
  onSaveScale: (
    scaleId: string,
    patch: { name: string; subtitle: string; rubricJson: AnalyticRubric | HolisticRubric }
  ) => Promise<void>;
  onResetRubric: (scaleId: string) => Promise<void>;
}

function buildHolisticDrafts(
  r: AnalyticRubric | HolisticRubric,
  scaleType: MaarifScaleRecord['scaleType']
): Record<number, string> {
  if (scaleType !== 'holistic_5') return {};
  const hr = r as HolisticRubric;
  const drafts: Record<number, string> = {};
  for (const lvl of hr.levels) {
    drafts[lvl.score] = lvl.items.join('\n');
  }
  return drafts;
}

export const MaarifSettingsTab: React.FC<MaarifSettingsTabProps> = ({
  scale,
  onSaveScale,
  onResetRubric,
}) => {
  const { showToast } = useToast();
  const [name, setName] = useState(scale.name);
  const [subtitle, setSubtitle] = useState(scale.subtitle);
  const [rubric, setRubric] = useState<AnalyticRubric | HolisticRubric>(() =>
    cloneDeep(scale.rubricJson)
  );
  const [holisticDrafts, setHolisticDrafts] = useState<Record<number, string>>(() =>
    buildHolisticDrafts(scale.rubricJson, scale.scaleType)
  );

  useEffect(() => {
    setName(scale.name);
    setSubtitle(scale.subtitle);
    const cloned = cloneDeep(scale.rubricJson);
    setRubric(cloned);
    setHolisticDrafts(buildHolisticDrafts(cloned, scale.scaleType));
  }, [scale]);

  const handleSave = async () => {
    let nextRubric = rubric;
    if (scale.scaleType === 'holistic_5') {
      const hr = cloneDeep(rubric as HolisticRubric);
      hr.levels = hr.levels.map((lvl) => ({
        ...lvl,
        items: (holisticDrafts[lvl.score] ?? lvl.items.join('\n'))
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      }));
      nextRubric = hr;
      setRubric(hr);
      setHolisticDrafts(buildHolisticDrafts(hr, 'holistic_5'));
    }
    await onSaveScale(scale.id, {
      name: name.trim() || scale.name,
      subtitle: subtitle.trim() || scale.subtitle,
      rubricJson: nextRubric,
    });
    showToast('Ölçek ve ölçüt açıklamaları güncellendi.', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Ölçüt Adları ve Puan Açıklamaları ({scale.name})
            </h2>
            <p className="text-xs text-slate-500">
              Burada yapılan değişiklikler seçili ölçeğin tablo başlıklarına ve Excel çıktısına anında
              yansır.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                if (window.confirm('Seçili ölçeğin rubrik metinleri varsayılana sıfırlansın mı?')) {
                  await onResetRubric(scale.id);
                  showToast('Varsayılan ölçüt metinlerine sıfırlandı.', 'info');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Varsayılana Sıfırla
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1f497d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#16365e]"
            >
              <Save className="h-3.5 w-3.5" /> Değişiklikleri Kaydet
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Seçili Ölçek Adı</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Ölçek Kısa Açıklaması (Sol Menü)
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {scale.scaleType === 'analytic_6x3' ? (
          (() => {
            const ar = rubric as AnalyticRubric;
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {ar.levels.map((lvl, lIdx) => (
                    <div key={lvl.score} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">
                        {lvl.score} Puan Kademe Etiketi
                      </label>
                      <input
                        type="text"
                        value={lvl.label}
                        onChange={(e) => {
                          const next = cloneDeep(ar);
                          next.levels[lIdx].label = e.target.value;
                          setRubric(next);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {ar.criteria.map((crit, cIdx) => (
                    <div
                      key={crit.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5"
                    >
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[#1f497d]">
                          {cIdx + 1}. Ölçüt Adı
                        </label>
                        <input
                          type="text"
                          value={crit.name}
                          onChange={(e) => {
                            const next = cloneDeep(ar);
                            next.criteria[cIdx].name = e.target.value;
                            setRubric(next);
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                        />
                      </div>
                      {([1, 2, 3] as const).map((lvl) => (
                        <div key={lvl}>
                          <label className="mb-0.5 block text-[11px] font-medium text-slate-500">
                            {lvl} Puan Açıklaması
                          </label>
                          <textarea
                            rows={2}
                            value={crit.descriptions[lvl]}
                            onChange={(e) => {
                              const next = cloneDeep(ar);
                              next.criteria[cIdx].descriptions[lvl] = e.target.value;
                              setRubric(next);
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()
        ) : (
          (() => {
            const hr = rubric as HolisticRubric;
            return (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {hr.levels.map((lvl, lIdx) => (
                  <div
                    key={lvl.score}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2"
                  >
                    <label className="block text-xs font-bold text-[#1f497d]">
                      {lvl.score} Puan Başlığı
                    </label>
                    <input
                      type="text"
                      value={lvl.label}
                      onChange={(e) => {
                        const next = cloneDeep(hr);
                        next.levels[lIdx].label = e.target.value;
                        setRubric(next);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    />
                    <label className="block text-[11px] font-medium text-slate-500">
                      Ölçüt Maddeleri (Her satır bir madde)
                    </label>
                    <textarea
                      rows={5}
                      value={holisticDrafts[lvl.score] ?? lvl.items.join('\n')}
                      onChange={(e) => {
                        const value = e.target.value;
                        setHolisticDrafts((prev) => ({
                          ...prev,
                          [lvl.score]: value,
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
};
