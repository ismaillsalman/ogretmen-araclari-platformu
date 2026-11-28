import 'fake-indexeddb/auto';
import React, { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import { WorkspaceProvider } from '../core/context/WorkspaceContext';
import { BirlesmeDB, ensureInitialLocalData, resetAllLocalData } from '../core/db/localDb';
import { pullAllFromCloud, pushAllToCloud } from '../core/db/syncService';
import type { MaarifScaleRecord } from '../core/db/types';
import { ToastProvider } from '../core/ui/ToastProvider';
import { OtherScalesTab } from '../modules/uygulama1/components/OtherScalesTab';
import { OutcomeManagerModal } from '../modules/uygulama1/components/OutcomeManagerModal';
import { parseExamExcelBuffer } from '../modules/uygulama1/services/eokulParser';
import { PERFORMANCE_MODES } from '../modules/uygulama1/services/examCalculations';
import {
  loadTurkishPdfFonts,
  resetPdfFontCacheForTest,
} from '../modules/uygulama1/services/examExports';
import { useExamStore } from '../modules/uygulama1/store/useExamStore';
import { MaarifSettingsTab } from '../modules/uygulama2/components/MaarifSettingsTab';
import { DEFAULT_HOLISTIC_RUBRIC } from '../modules/uygulama2/services/maarifDefaults';

let mockSupabaseClient: unknown = null;

vi.mock('../core/db/supabaseClient', () => ({
  getSupabaseClient: () => mockSupabaseClient,
}));

afterEach(() => {
  cleanup();
  mockSupabaseClient = null;
  resetPdfFontCacheForTest();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Critical fixes regression suite', () => {
  it('OutcomeManagerModal preserves textarea edits across keystrokes and saves outcomes', async () => {
    const onSaveCourse = vi.fn().mockResolvedValue(undefined);
    const onDeleteCourse = vi.fn().mockResolvedValue(undefined);

    render(
      <ToastProvider>
        <OutcomeManagerModal
          open={true}
          onClose={vi.fn()}
          outcomePools={{ Matematik: ['M.1.1'] }}
          onSaveCourse={onSaveCourse}
          onDeleteCourse={onDeleteCourse}
        />
      </ToastProvider>
    );

    const textarea = screen.getByPlaceholderText('Her satıra bir kazanım yazın...') as HTMLTextAreaElement;
    expect(textarea.value).toBe('M.1.1');

    fireEvent.change(textarea, { target: { value: 'M.1.1\nM.1.2 Yeni Kazanım' } });
    expect(textarea.value).toBe('M.1.1\nM.1.2 Yeni Kazanım');

    fireEvent.click(screen.getByRole('button', { name: /Kaydet/i }));
    await waitFor(() => {
      expect(onSaveCourse).toHaveBeenCalledWith('Matematik', ['M.1.1', 'M.1.2 Yeni Kazanım']);
    });
  });

  it('MaarifSettingsTab preserves trailing spaces and Enter newlines in holistic rubric textarea', async () => {
    const onSaveScale = vi.fn().mockResolvedValue(undefined);
    const onResetRubric = vi.fn().mockResolvedValue(undefined);
    const holisticScale: MaarifScaleRecord = {
      id: 'scale_h',
      name: 'Bütüncül Test',
      subtitle: '1-5 Puan',
      scaleType: 'holistic_5',
      rubricJson: DEFAULT_HOLISTIC_RUBRIC,
      sortOrder: 0,
      updatedAt: new Date().toISOString(),
    };

    const { container } = render(
      <ToastProvider>
        <MaarifSettingsTab
          scale={holisticScale}
          onSaveScale={onSaveScale}
          onResetRubric={onResetRubric}
        />
      </ToastProvider>
    );

    const textareas = container.querySelectorAll('textarea');
    expect(textareas.length).toBe(5);
    const firstTextarea = textareas[0] as HTMLTextAreaElement;
    const editedWithTrailingSpaceAndNewline = `${firstTextarea.value}\nYeni ölçüt maddesi `;

    fireEvent.change(firstTextarea, { target: { value: editedWithTrailingSpaceAndNewline } });
    expect(firstTextarea.value).toBe(editedWithTrailingSpaceAndNewline);

    fireEvent.click(screen.getByRole('button', { name: /Değişiklikleri Kaydet/i }));
    await waitFor(() => {
      expect(onSaveScale).toHaveBeenCalledTimes(1);
    });
    const savedPatch = onSaveScale.mock.calls[0][1];
    expect(savedPatch.rubricJson.levels[0].items).toContain('Yeni ölçüt maddesi');
  });

  it('useExamStore applyRawColumnToTotals updates targetTotal and distributes scores cleanly', async () => {
    await resetAllLocalData();

    let latestStore: ReturnType<typeof useExamStore> | null = null;
    const Probe: React.FC = () => {
      const store = useExamStore();
      useEffect(() => {
        latestStore = store;
      });
      return <div data-testid="probe">{store.loading ? 'loading' : 'ready'}</div>;
    };

    render(
      <WorkspaceProvider>
        <Probe />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('probe').textContent).toBe('ready');
      expect(latestStore?.joinedStudents.length).toBeGreaterThan(0);
    });

    await latestStore!.importEokulGridStudents(
      [{ studentNo: '104', fullName: 'Ayşe Yılmaz', rawScores: { '1. Yazılı': '86' } }],
      ['1. Yazılı'],
      'ortaokul'
    );

    await waitFor(() => {
      const ayse = latestStore!.joinedStudents.find((s) => s.studentNo === '104');
      expect(ayse?.rawScores['1. Yazılı']).toBe('86');
    });

    const updatedCount = await latestStore!.applyRawColumnToTotals('1. Yazılı');
    expect(updatedCount).toBe(1);

    await waitFor(() => {
      const ayse = latestStore!.joinedStudents.find((s) => s.studentNo === '104');
      expect(ayse?.targetTotal).toBe(86);
      expect(ayse?.totalScore).toBe(0);
    });

    await latestStore!.distributeAllTotals({});

    await waitFor(() => {
      const ayse = latestStore!.joinedStudents.find((s) => s.studentNo === '104');
      expect(ayse?.totalScore).toBe(86);
      expect(ayse?.scores.reduce((a, b) => a + b, 0)).toBe(86);
    });
  });

  describe('syncService multi-user conflict key and error checks', () => {
    let db: BirlesmeDB;

    beforeEach(async () => {
      db = new BirlesmeDB(`sync_test_${Math.random().toString(36).slice(2)}`);
      await ensureInitialLocalData(db);
    });

    it('pushAllToCloud uses composite conflict key (user_id,id) on all user tables', async () => {
      const upsertCalls: Array<{ table: string; options: unknown }> = [];
      mockSupabaseClient = {
        from: (table: string) => ({
          upsert: async (_rows: unknown, options: unknown) => {
            upsertCalls.push({ table, options });
            return { error: null };
          },
          select: () => ({
            eq: async () => ({ data: [], error: null }),
          }),
          delete: () => ({
            eq: () => ({
              in: async () => ({ error: null }),
            }),
          }),
        }),
      };

      const res = await pushAllToCloud('user-1', db);
      expect(res.ok).toBe(true);
      const nonSettingsCalls = upsertCalls.filter((c) => c.table !== 'user_settings');
      expect(nonSettingsCalls.length).toBeGreaterThan(0);
      for (const call of nonSettingsCalls) {
        expect(call.options).toEqual({ onConflict: 'user_id,id' });
      }
      const settingsCall = upsertCalls.find((c) => c.table === 'user_settings');
      expect(settingsCall?.options).toEqual({ onConflict: 'user_id' });
    });

    it('pullAllFromCloud returns error when secondary table query fails', async () => {
      mockSupabaseClient = {
        from: (table: string) => ({
          select: () => ({
            eq: () => {
              if (table === 'user_settings') {
                return {
                  maybeSingle: async () => ({ data: null, error: null }),
                };
              }
              if (table === 'exam_sessions') {
                return Promise.resolve({
                  data: null,
                  error: new Error('exam_sessions failed'),
                });
              }
              return Promise.resolve({ data: [], error: null });
            },
          }),
        }),
      };

      const res = await pullAllFromCloud('user-1', db);
      expect(res.ok).toBe(false);
      expect(res.error).toContain('exam_sessions failed');
    });
  });

  it('loadTurkishPdfFonts registers NotoSans TTF via addFileToVFS and falls back safely on fetch error', async () => {
    const validTtfBuffer = new Uint8Array(12000);
    validTtfBuffer[0] = 0x00;
    validTtfBuffer[1] = 0x01;
    validTtfBuffer[2] = 0x00;
    validTtfBuffer[3] = 0x00;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () => validTtfBuffer.buffer,
      })
    );

    const doc = new jsPDF();
    const vfsSpy = vi.spyOn(doc, 'addFileToVFS').mockImplementation(() => doc);
    const addFontSpy = vi.spyOn(doc, 'addFont').mockImplementation((_psName, fontName) => fontName);
    const setFontSpy = vi.spyOn(doc, 'setFont').mockImplementation(() => doc);

    const fontOk = await loadTurkishPdfFonts(doc);
    expect(fontOk).toBe('NotoSans');
    expect(vfsSpy).toHaveBeenCalledWith('NotoSans-Regular.ttf', expect.any(String));
    expect(vfsSpy).toHaveBeenCalledWith('NotoSans-Bold.ttf', expect.any(String));
    expect(addFontSpy).toHaveBeenCalledWith('NotoSans-Regular.ttf', 'NotoSans', 'normal');
    expect(addFontSpy).toHaveBeenCalledWith('NotoSans-Bold.ttf', 'NotoSans', 'bold');
    expect(setFontSpy).toHaveBeenCalledWith('NotoSans', 'normal');

    resetPdfFontCacheForTest();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const fallbackDoc = new jsPDF();
    const fallbackSetFontSpy = vi.spyOn(fallbackDoc, 'setFont').mockImplementation(() => fallbackDoc);
    const fontFallback = await loadTurkishPdfFonts(fallbackDoc);
    expect(fontFallback).toBe('helvetica');
    expect(fallbackSetFontSpy).toHaveBeenCalledWith('helvetica', 'normal');
  });

  it('OtherScalesTab renders 7 headers for saved mode7 and reloads when classId changes', async () => {
    const loadRubricForm = vi.fn(async (formType: string) => {
      if (formType === 'performance_high') {
        return {
          id: 'cls_1__performance_high',
          classId: 'cls_1',
          formType: 'performance_high' as const,
          mode: 'mode7',
          headerMeta: {},
          criteriaJson: PERFORMANCE_MODES.mode7.headers,
          scoresJson: {
            stu_1: { criteriaScores: [10, 10, 10, 10, 10, 30, 10], totalScore: 90 },
          },
          updatedAt: new Date().toISOString(),
        };
      }
      return null;
    });
    const saveRubricForm = vi.fn().mockResolvedValue(undefined);

    const students = [
      {
        studentId: 'stu_1',
        studentNo: '101',
        fullName: 'Ali Veli',
        scores: [0, 0, 0, 0, 0],
        totalScore: 0,
        targetTotal: 0,
        isAbsent: false,
        rawScores: {},
      },
    ];

    const { rerender } = render(
      <ToastProvider>
        <OtherScalesTab
          classId="cls_1"
          schoolName="Okul A"
          educationYear="2025-2026"
          className="6-A"
          courseName="Fen Bilimleri"
          term="1. Dönem"
          teacherName="Öğretmen"
          managerName="Müdür"
          singleSignMode={false}
          importedHeaders={[]}
          students={students}
          loadRubricForm={loadRubricForm}
          saveRubricForm={saveRubricForm}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Performans Ölçeği \(Lise\)/i }));

    await waitFor(() => {
      expect(screen.getByText(PERFORMANCE_MODES.mode7.headers[6])).toBeTruthy();
    });

    for (const header of PERFORMANCE_MODES.mode7.headers) {
      expect(screen.getByText(header)).toBeTruthy();
    }

    const row = screen.getByText('Ali Veli').closest('tr');
    const rowInputs = row?.querySelectorAll('input[type="number"]');
    // 7 criteria inputs + 1 total input = 8 inputs
    expect(rowInputs?.length).toBe(8);

    const callsBeforeSwitch = loadRubricForm.mock.calls.length;
    rerender(
      <ToastProvider>
        <OtherScalesTab
          classId="cls_2"
          schoolName="Okul B"
          educationYear="2025-2026"
          className="6-A"
          courseName="Fen Bilimleri"
          term="1. Dönem"
          teacherName="Öğretmen"
          managerName="Müdür"
          singleSignMode={false}
          importedHeaders={[]}
          students={students}
          loadRubricForm={loadRubricForm}
          saveRubricForm={saveRubricForm}
        />
      </ToastProvider>
    );

    await waitFor(() => {
      expect(loadRubricForm.mock.calls.length).toBeGreaterThan(callsBeforeSwitch);
    });
  });

  it('parseExamExcelBuffer parses sadece_isim (2-col & 3-col), tr_ing_orta and tr_ing_lise accurately', async () => {
    // 1) sadece_isim 2 columns (No | Ad Soyad)
    const wb2 = new ExcelJS.Workbook();
    const ws2 = wb2.addWorksheet('Liste');
    ws2.addRow(['101', 'Ali Veli']);
    ws2.addRow(['102', 'Ayşe Yılmaz']);
    const buf2 = (await wb2.xlsx.writeBuffer()) as ArrayBuffer;
    const res2 = await parseExamExcelBuffer(buf2, 'sadece_isim');
    expect(res2).toEqual([
      ['101', 'Ali Veli'],
      ['102', 'Ayşe Yılmaz'],
    ]);

    // 2) sadece_isim 3 columns (Sıra | No | Ad Soyad)
    const wb3 = new ExcelJS.Workbook();
    const ws3 = wb3.addWorksheet('Liste');
    ws3.addRow(['1', '101', 'Ali Veli']);
    const buf3 = (await wb3.xlsx.writeBuffer()) as ArrayBuffer;
    const res3 = await parseExamExcelBuffer(buf3, 'sadece_isim');
    expect(res3).toEqual([['101', 'Ali Veli']]);

    // 3) tr_ing_orta (header rows 1-3, student row 4 with 13 score columns)
    const wbOrta = new ExcelJS.Workbook();
    const wsOrta = wbOrta.addWorksheet('Orta');
    wsOrta.addRow(['Başlık']);
    wsOrta.addRow(['Sütunlar']);
    wsOrta.addRow(['Alt']);
    wsOrta.addRow([
      '1',
      '104',
      'Ayşe Yılmaz',
      '80',
      '85',
      '90',
      '85',
      '70',
      '75',
      '80',
      '75',
      '95',
      '',
      '100',
      '90',
      '85',
    ]);
    const bufOrta = (await wbOrta.xlsx.writeBuffer()) as ArrayBuffer;
    const resOrta = await parseExamExcelBuffer(bufOrta, 'tr_ing_orta');
    expect(resOrta).toHaveLength(1);
    expect(resOrta[0].slice(0, 5)).toEqual(['104', 'Ayşe Yılmaz', '80', '85', '90']);
    expect(resOrta[0]).toHaveLength(15);

    // 4) tr_ing_lise (header rows 1-4, student row 5 with spacer D/E cols + 19 score columns)
    const wbLise = new ExcelJS.Workbook();
    const wsLise = wbLise.addWorksheet('Lise');
    wsLise.addRow(['1']);
    wsLise.addRow(['2']);
    wsLise.addRow(['3']);
    wsLise.addRow(['4']);
    wsLise.addRow([
      '1',
      '205',
      'Mehmet Kaya',
      '',
      '',
      '75',
      '80',
      '85',
      '80',
      '70',
      '75',
      '80',
      '75',
      '',
      '',
      '',
      '',
      '90',
      '95',
      '100',
      '',
      '',
      '',
      '88',
    ]);
    const bufLise = (await wbLise.xlsx.writeBuffer()) as ArrayBuffer;
    const resLise = await parseExamExcelBuffer(bufLise, 'tr_ing_lise');
    expect(resLise).toHaveLength(1);
    expect(resLise[0].slice(0, 5)).toEqual(['205', 'Mehmet Kaya', '75', '80', '85']);
    expect(resLise[0][20]).toBe('88');
    expect(resLise[0]).toHaveLength(21);
  });
});
