import 'fake-indexeddb/auto';
import React, { useEffect } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkspaceProvider, useWorkspace } from '../core/context/WorkspaceContext';
import { localDb, resetAllLocalData } from '../core/db/localDb';
import { ToastProvider } from '../core/ui/ToastProvider';
import { RosterPage } from '../modules/roster/RosterPage';
import { SettingsPage } from '../modules/settings/SettingsPage';
import { EokulImportTab } from '../modules/uygulama1/components/EokulImportTab';
import { OtherScalesTab } from '../modules/uygulama1/components/OtherScalesTab';
import { PERFORMANCE_MODES } from '../modules/uygulama1/services/examCalculations';
import { useExamStore } from '../modules/uygulama1/store/useExamStore';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Functional and UX fixes regression suite', () => {
  it('EokulImportTab allows single-cell plain paste, parses tabular paste, and syncs initialFormat', async () => {
    const onSaveToClass = vi.fn().mockResolvedValue(1);
    const onClearClassStudents = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <ToastProvider>
        <EokulImportTab
          initialFormat="ortaokul"
          onSaveToClass={onSaveToClass}
          onClearClassStudents={onClearClassStudents}
        />
      </ToastProvider>
    );

    const firstInput = screen.getByPlaceholderText('Yapıştır...');
    const singlePasteEvent = createEvent.paste(firstInput, {
      clipboardData: {
        getData: (type: string) => (type === 'text' ? '105' : ''),
      },
    });
    fireEvent(firstInput, singlePasteEvent);
    expect(singlePasteEvent.defaultPrevented).toBe(false);

    const tablePasteEvent = createEvent.paste(firstInput, {
      clipboardData: {
        getData: (type: string) => (type === 'text' ? '101\tAli Veli\t85' : ''),
      },
    });
    fireEvent(firstInput, tablePasteEvent);
    expect(tablePasteEvent.defaultPrevented).toBe(true);
    await waitFor(() => {
      expect(screen.getByDisplayValue('Ali Veli')).toBeTruthy();
    });

    rerender(
      <ToastProvider>
        <EokulImportTab
          initialFormat="lise"
          onSaveToClass={onSaveToClass}
          onClearClassStudents={onClearClassStudents}
        />
      </ToastProvider>
    );

    expect(screen.getByText('1. Perf')).toBeTruthy();
  });

  it('WorkspaceContext blocks moving a school’s last class and prunes examRubricForms on delete/clear', async () => {
    await resetAllLocalData();

    let latestCtx: ReturnType<typeof useWorkspace> | null = null;
    const Probe: React.FC = () => {
      const ctx = useWorkspace();
      useEffect(() => {
        latestCtx = ctx;
      });
      return <div data-testid="ws">{ctx.ready ? 'ready' : 'loading'}</div>;
    };

    render(
      <WorkspaceProvider>
        <Probe />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('ws').textContent).toBe('ready');
    });

    const otherSchool = await latestCtx!.addSchool('İkinci Okul');
    await waitFor(() => {
      expect(latestCtx!.schools.length).toBe(2);
    });

    const originalClass = latestCtx!.classes.find((c) => c.schoolId !== otherSchool.id)!;
    const movedLast = await latestCtx!.moveClassToSchool(originalClass.id, otherSchool.id);
    expect(movedLast).toBe(false);

    await localDb.examRubricForms.put({
      id: `${originalClass.id}__participation`,
      classId: originalClass.id,
      formType: 'participation',
      mode: 'default',
      headerMeta: {},
      criteriaJson: ['K1'],
      scoresJson: {
        stu_sample_1: { criteriaScores: [5], totalScore: 5 },
        stu_sample_2: { criteriaScores: [4], totalScore: 4 },
      },
      updatedAt: new Date().toISOString(),
    });

    await latestCtx!.deleteStudent('stu_sample_1');
    const afterDeleteForm = await localDb.examRubricForms.get(`${originalClass.id}__participation`);
    expect(afterDeleteForm?.scoresJson.stu_sample_1).toBeUndefined();
    expect(afterDeleteForm?.scoresJson.stu_sample_2).toBeDefined();

    await latestCtx!.clearClassStudents(originalClass.id);
    const afterClearForm = await localDb.examRubricForms.get(`${originalClass.id}__participation`);
    expect(afterClearForm?.scoresJson).toEqual({});
  });

  it('useExamStore deduplicates numberless students and resets questions to 5x20=100 with resized scores', async () => {
    await resetAllLocalData();

    let latestStore: ReturnType<typeof useExamStore> | null = null;
    const Probe: React.FC = () => {
      const store = useExamStore();
      useEffect(() => {
        latestStore = store;
      });
      return <div data-testid="exam">{store.loading ? 'loading' : 'ready'}</div>;
    };

    render(
      <WorkspaceProvider>
        <Probe />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('exam').textContent).toBe('ready');
      expect(latestStore?.activeSession).not.toBeNull();
    });

    const countBefore = latestStore!.joinedStudents.length;
    await latestStore!.importEokulGridStudents(
      [{ studentNo: '', fullName: 'Numarasız Öğrenci', rawScores: { '1. Yazılı': '70' } }],
      ['1. Yazılı'],
      'sadece_isim'
    );
    await waitFor(() => {
      expect(latestStore!.joinedStudents.length).toBe(countBefore + 1);
    });

    await latestStore!.importEokulGridStudents(
      [{ studentNo: '', fullName: 'numarasız   öğrenci', rawScores: { '1. Yazılı': '75' } }],
      ['1. Yazılı'],
      'sadece_isim'
    );
    await waitFor(() => {
      expect(latestStore!.joinedStudents.length).toBe(countBefore + 1);
    });

    await latestStore!.setQuestionCount(3);
    await waitFor(() => {
      expect(latestStore!.questions.length).toBe(3);
    });

    await latestStore!.resetQuestionSettings();
    await waitFor(() => {
      expect(latestStore!.questions.length).toBe(5);
      expect(latestStore!.questions.every((q) => q.maxScore === 20)).toBe(true);
    });
  });

  it('SettingsPage syncs form inputs when workspace settings change externally', async () => {
    await resetAllLocalData();

    let latestCtx: ReturnType<typeof useWorkspace> | null = null;
    const Probe: React.FC = () => {
      const ctx = useWorkspace();
      useEffect(() => {
        latestCtx = ctx;
      });
      return <SettingsPage />;
    };

    render(
      <ToastProvider>
        <WorkspaceProvider>
          <Probe />
        </WorkspaceProvider>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(latestCtx?.ready).toBe(true);
    });

    await latestCtx!.updateSettings({
      teacherName: 'Ayşe Öğretmen',
      schoolManager: 'Mehmet Müdür',
      educationYear: '2026-2027',
    });

    await waitFor(() => {
      expect((screen.getByPlaceholderText('Ad Soyad') as HTMLInputElement).value).toBe(
        'Ayşe Öğretmen'
      );
      expect((screen.getByPlaceholderText('Müdür Adı Soyadı') as HTMLInputElement).value).toBe(
        'Mehmet Müdür'
      );
      expect((screen.getByPlaceholderText('2025-2026') as HTMLInputElement).value).toBe(
        '2026-2027'
      );
    });
  });

  it('OtherScalesTab confirms before resetting existing scores on mode toggle', async () => {
    const loadRubricForm = vi.fn(async () => ({
      id: 'cls_1__performance_high',
      classId: 'cls_1',
      formType: 'performance_high' as const,
      mode: 'mode5',
      headerMeta: {},
      criteriaJson: PERFORMANCE_MODES.mode5.headers,
      scoresJson: {
        stu_1: { criteriaScores: [20, 20, 20, 20, 20], totalScore: 100 },
      },
      updatedAt: new Date().toISOString(),
    }));
    const saveRubricForm = vi.fn().mockResolvedValue(undefined);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    render(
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
          students={[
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
          ]}
          loadRubricForm={loadRubricForm}
          saveRubricForm={saveRubricForm}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Performans Ölçeği \(Lise\)/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Performans Ödevi Moduna Geç/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Performans Ödevi Moduna Geç/i }));
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(saveRubricForm).not.toHaveBeenCalled();
  });

  it('RosterPage asks confirmation before deleting a student and aborts when cancelled', async () => {
    await resetAllLocalData();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    render(
      <MemoryRouter>
        <ToastProvider>
          <WorkspaceProvider>
            <RosterPage />
          </WorkspaceProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Ayşe Yılmaz')).toBeTruthy();
    });

    const deleteButtons = screen.getAllByTitle('Öğrenciyi sil');
    fireEvent.click(deleteButtons[0]);

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue('Ayşe Yılmaz')).toBeTruthy();
  });
});
