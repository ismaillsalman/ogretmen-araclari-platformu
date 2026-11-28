import React from 'react';
import { Puzzle, Users } from 'lucide-react';
import { useWorkspace } from '../../core/context/WorkspaceContext';

export const Uygulama3Routes: React.FC = () => {
  const { activeSchool, activeClass, activeClassStudents } = useWorkspace();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Puzzle className="h-6 w-6" />
          </div>
          <div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              /uygulama3 · Modül Şablonu
            </span>
            <h1 className="mt-1 text-xl font-bold text-slate-900">
              3. Uygulama İçin Hazır Modüler Alan
            </h1>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Bu modül, platforma eklenecek yeni araçlar için hazır bir iskelettir. Çekirdek{' '}
          <code>WorkspaceContext</code> üzerinden ortak okul, sınıf ve öğrenci verilerine doğrudan
          erişir ve kendi tablolarını <code>app3_*</code> önekiyle çakışmasız şekilde saklayabilir.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">AKTİF OKUL</div>
            <div className="mt-1 font-bold text-slate-900">{activeSchool?.name || '-'}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">AKTİF SINIF</div>
            <div className="mt-1 font-bold text-slate-900">{activeClass?.name || '-'}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <Users className="h-3.5 w-3.5" /> ÖĞRENCİ HAVUZU
            </div>
            <div className="mt-1 font-bold text-slate-900">{activeClassStudents.length} öğrenci</div>
          </div>
        </div>
      </div>
    </div>
  );
};
