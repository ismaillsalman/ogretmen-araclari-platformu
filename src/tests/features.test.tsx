import 'fake-indexeddb/auto';
import React, { useEffect } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkspaceProvider, useWorkspace } from '../core/context/WorkspaceContext';
import { resetAllLocalData } from '../core/db/localDb';
import { ToastProvider } from '../core/ui/ToastProvider';
import { BulkStudentImportCard } from '../modules/roster/BulkStudentImportCard';
import { OtherScalesTab } from '../modules/uygulama1/components/OtherScalesTab';
import { useExamStore } from '../modules/uygulama1/store/useExamStore';
import { Uygulama2Routes } from '../modules/uygulama2/routes';
import { HOLISTIC_SCALE_ID } from '../modules/uygulama2/services/maarifDefaults';
import { useMaarifStore } from '../modules/uygulama2/store/useMaarifStore';

let mockSupabaseClient: unknown = null;

vi.mock('../core/db/supabaseClient', () => ({
  getSupabaseClient: () => mockSupabaseClient,
}));

afterEach(() => {
  cleanup();
  mockSupabaseClient = null;
  document.documentElement.classList.remove('dark');
  vi.restoreAllMocks();
});

describe('Section 4: Missing features regression suite', () => {
  it('useExamStore.deleteSession blocks deleting the last session and deletes extra sessions cleanly', async () => {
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
      expect(latestStore?.sessions.length).toBe(1);
    });

    const firstId = latestStore!.sessions[0].id;
    const deletedOnly = await latestStore!.deleteSession(firstId);
    expect(deletedOnly).toBe(false);

    await latestStore!.createSession('Matematik', '1. Dönem', '2. Yazılı');
    await waitFor(() => {
      expect(latestStore!.sessions.length).toBe(2);
    });

    const secondId = latestStore!.activeSession!.id;
    const deletedSecond = await latestStore!.deleteSession(secondId);
    expect(deletedSecond).toBe(true);
    await waitFor(() => {
      expect(latestStore!.sessions.length).toBe(1);
      expect(latestStore!.activeSession?.id).toBe(firstId);
    });
  });

  it('BulkStudentImportCard parses lines, appends only valid rows, and replaces on confirm', async () => {
    const onBulkImport = vi.fn().mockResolvedValue(2);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <ToastProvider>
        <BulkStudentImportCard
          targetLabel="Okul · 6-A"
          existingStudentNos={['104']}
          onBulkImport={onBulkImport}
        />
      </ToastProvider>
    );

    const textarea = screen.getByPlaceholderText(/Her satıra bir öğrenci/i);
    fireEvent.change(textarea, {
      target: {
        value: '104\tMevcut Öğrenci\n108\tMehmet Kaya\n112\tZeynep Şahin\n999\t',
      },
    });

    expect(screen.getByText('Geçerli: 2')).toBeTruthy();
    expect(screen.getByText('Tekrar: 1')).toBeTruthy();
    expect(screen.getByText('Hatalı: 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Seçili Sınıfa Ekle \(2\)/i }));
    await waitFor(() => {
      expect(onBulkImport).toHaveBeenCalledWith(
        [
          { studentNo: '108', fullName: 'Mehmet Kaya' },
          { studentNo: '112', fullName: 'Zeynep Şahin' },
        ],
        'append'
      );
    });

    fireEvent.change(textarea, {
      target: {
        value: '104\tMevcut Öğrenci\n108\tMehmet Kaya\n108\tTekrar Batch',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Mevcut Listeyi Değiştir \(2\)/i }));
    await waitFor(() => {
      expect(onBulkImport).toHaveBeenCalledWith(
        [
          { studentNo: '104', fullName: 'Mevcut Öğrenci' },
          { studentNo: '108', fullName: 'Mehmet Kaya' },
        ],
        'replace'
      );
    });
  });

  it('OtherScalesTab allows editing and persisting custom criteria headers', async () => {
    const loadRubricForm = vi.fn().mockResolvedValue(null);
    const saveRubricForm = vi.fn().mockResolvedValue(undefined);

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
          students={[]}
          loadRubricForm={loadRubricForm}
          saveRubricForm={saveRubricForm}
        />
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Kriterleri Düzenle/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Kriterleri Düzenle/i }));
    const inputs = screen.getAllByDisplayValue('Kaynak bilgisi sorgulama');
    fireEvent.change(inputs[0], { target: { value: 'Özel Kriter Başlığı 1' } });

    fireEvent.click(screen.getByRole('button', { name: /^Kaydet$/i }));
    await waitFor(() => {
      expect(saveRubricForm).toHaveBeenCalledTimes(1);
    });
    expect(saveRubricForm.mock.calls[0][0].criteriaJson[0]).toBe('Özel Kriter Başlığı 1');
    expect(screen.getByText('Özel Kriter Başlığı 1')).toBeTruthy();
  });

  it('WorkspaceContext toggles dark class on documentElement when theme updates', async () => {
    await resetAllLocalData();

    let latestCtx: ReturnType<typeof useWorkspace> | null = null;
    const Probe: React.FC = () => {
      const ctx = useWorkspace();
      useEffect(() => {
        latestCtx = ctx;
      });
      return <div data-testid="theme">{ctx.settings.theme}</div>;
    };

    render(
      <WorkspaceProvider>
        <Probe />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(latestCtx?.ready).toBe(true);
    });

    await latestCtx!.updateSettings({ theme: 'dark' });
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    await latestCtx!.updateSettings({ theme: 'light' });
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
  });

  it('Uygulama2Routes holistic table shows studentNo column and empty-state row when filtered empty', async () => {
    await resetAllLocalData();

    let latestCtx: ReturnType<typeof useWorkspace> | null = null;
    const Helper: React.FC = () => {
      const ctx = useWorkspace();
      useEffect(() => {
        latestCtx = ctx;
      });
      return null;
    };

    render(
      <MemoryRouter initialEntries={['/uygulama2/tablo']}>
        <ToastProvider>
          <WorkspaceProvider>
            <Helper />
            <Routes>
              <Route path="/uygulama2/*" element={<Uygulama2Routes />} />
            </Routes>
          </WorkspaceProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(latestCtx?.ready).toBe(true);
      expect(screen.getByText('Kendi Dinamometremizi Yapıyoruz')).toBeTruthy();
    });

    await latestCtx!.updateSettings({ activeMaarifScaleId: HOLISTIC_SCALE_ID });

    await waitFor(() => {
      expect(screen.getByText('Öğrenci No')).toBeTruthy();
      expect(screen.getByText('104')).toBeTruthy();
    });

    const searchInput = screen.getByPlaceholderText('No veya ad ara...');
    fireEvent.change(searchInput, { target: { value: 'OlmayanÖğrenciXYZ' } });

    await waitFor(() => {
      expect(screen.getByText('Öğrenci bulunamadı.')).toBeTruthy();
    });
  });

  it('useExamStore and useMaarifStore mark workspace syncStatus pending on module writes', async () => {
    await resetAllLocalData();

    mockSupabaseClient = {
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: 'u1', email: 'hoca@okul.edu.tr' } } },
        }),
        onAuthStateChange: () => ({
          data: { subscription: { unsubscribe: () => {} } },
        }),
      },
      from: () => ({
        upsert: async () => ({ error: null }),
        select: () => ({ eq: async () => ({ data: [], error: null }) }),
        delete: () => ({ eq: () => ({ in: async () => ({ error: null }) }) }),
      }),
    };

    let latestCtx: ReturnType<typeof useWorkspace> | null = null;
    let latestExam: ReturnType<typeof useExamStore> | null = null;
    let latestMaarif: ReturnType<typeof useMaarifStore> | null = null;

    const Probe: React.FC = () => {
      const ctx = useWorkspace();
      const exam = useExamStore();
      const maarif = useMaarifStore();
      useEffect(() => {
        latestCtx = ctx;
        latestExam = exam;
        latestMaarif = maarif;
      });
      return <div data-testid="sync">{ctx.syncStatus}</div>;
    };

    render(
      <WorkspaceProvider>
        <Probe />
      </WorkspaceProvider>
    );

    await waitFor(() => {
      expect(latestCtx?.user?.email).toBe('hoca@okul.edu.tr');
      expect(latestExam?.activeSession).not.toBeNull();
      expect(latestMaarif?.activeScale).not.toBeNull();
    });

    await latestCtx!.syncPush();
    await waitFor(() => {
      expect(screen.getByTestId('sync').textContent).toBe('synced');
    });

    await latestExam!.updateSession({ courseName: 'Fizik' });
    await waitFor(() => {
      expect(screen.getByTestId('sync').textContent).toBe('pending');
    });

    await latestCtx!.syncPush();
    await waitFor(() => {
      expect(screen.getByTestId('sync').textContent).toBe('synced');
    });

    await latestMaarif!.setHolisticScore('stu_sample_1', 5);
    await waitFor(() => {
      expect(screen.getByTestId('sync').textContent).toBe('pending');
    });
  });
});
