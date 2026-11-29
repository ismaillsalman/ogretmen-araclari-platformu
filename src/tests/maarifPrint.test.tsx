import 'fake-indexeddb/auto';
import React, { useEffect } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkspaceProvider, useWorkspace } from '../core/context/WorkspaceContext';
import { resetAllLocalData } from '../core/db/localDb';
import { ToastProvider } from '../core/ui/ToastProvider';
import { Uygulama2Routes } from '../modules/uygulama2/routes';
import { HOLISTIC_SCALE_ID } from '../modules/uygulama2/services/maarifDefaults';

vi.mock('../core/db/supabaseClient', () => ({
  getSupabaseClient: () => null,
}));

afterEach(() => {
  cleanup();
  document.body.classList.remove('maarif-print-mode');
  document.getElementById('maarif-print-page-style')?.remove();
  vi.restoreAllMocks();
});

function renderMaarifTable(initialEntry = '/uygulama2/tablo') {
  let latestCtx: ReturnType<typeof useWorkspace> | null = null;
  const Helper: React.FC = () => {
    const ctx = useWorkspace();
    useEffect(() => {
      latestCtx = ctx;
    });
    return null;
  };

  const view = render(
    <MemoryRouter initialEntries={[initialEntry]}>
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

  return {
    ...view,
    getCtx: () => latestCtx!,
  };
}

describe('Maarif A4 print layout and unified table regression suite', () => {
  it('renders unified table with rubric rows, colgroup, and student rows for both analytic and holistic scales', async () => {
    await resetAllLocalData();
    const { getCtx } = renderMaarifTable();

    await waitFor(() => {
      expect(getCtx()?.ready).toBe(true);
      expect(document.querySelector('table.maarif-eval-table')).not.toBeNull();
    });

    const analyticTable = document.querySelector('table.maarif-eval-table')!;
    expect(analyticTable.querySelectorAll('colgroup col').length).toBe(11);
    expect(analyticTable.querySelector('col.mcol-seq')).not.toBeNull();
    expect(analyticTable.querySelector('col.mcol-actions.no-print')).not.toBeNull();
    expect(analyticTable.querySelectorAll('thead tr.rubric-row').length).toBe(4);
    expect(analyticTable.querySelector('thead tr.eval-cols-row')).not.toBeNull();
    expect(analyticTable.querySelectorAll('tbody tr.eval-row').length).toBe(8);
    expect(analyticTable.querySelector('tbody .maarif-print-only')).not.toBeNull();

    await getCtx().updateSettings({ activeMaarifScaleId: HOLISTIC_SCALE_ID });

    await waitFor(() => {
      expect(
        document.querySelector('table.maarif-eval-table.mode-holistic')
      ).not.toBeNull();
    });

    const holisticTable = document.querySelector('table.maarif-eval-table.mode-holistic')!;
    expect(holisticTable.querySelectorAll('colgroup col').length).toBe(10);
    expect(holisticTable.querySelector('col.mhcol-no')).not.toBeNull();
    expect(holisticTable.querySelector('col.mhcol-actions.no-print')).not.toBeNull();
    expect(holisticTable.querySelectorAll('thead tr.rubric-row.holistic-rubric-row').length).toBe(1);
    expect(holisticTable.querySelectorAll('tbody tr.eval-row').length).toBe(8);
    expect(screen.getByText('Öğrenci No')).toBeTruthy();
  });

  it('keeps rubric rows in the DOM with rubric-collapsed class when rubricCollapsed is true', async () => {
    await resetAllLocalData();
    const { getCtx } = renderMaarifTable();

    await waitFor(() => {
      expect(getCtx()?.ready).toBe(true);
      expect(document.querySelector('table.maarif-eval-table')).not.toBeNull();
    });

    await getCtx().updateSettings({
      uiPrefs: { ...getCtx().settings.uiPrefs, rubricCollapsed: true },
    });

    await waitFor(() => {
      const table = document.querySelector('table.maarif-eval-table');
      expect(table?.classList.contains('rubric-collapsed')).toBe(true);
      expect(table?.querySelectorAll('thead tr.rubric-row').length).toBe(4);
    });
  });

  it('injects @page A4 portrait style and body.maarif-print-mode on mount and cleans them up on unmount or route leave', async () => {
    await resetAllLocalData();
    const { getCtx, unmount } = renderMaarifTable();

    await waitFor(() => {
      expect(getCtx()?.ready).toBe(true);
      expect(document.body.classList.contains('maarif-print-mode')).toBe(true);
    });

    const styleEl = document.getElementById('maarif-print-page-style');
    expect(styleEl).not.toBeNull();
    expect(styleEl?.textContent).toContain('size: A4 portrait');
    expect(styleEl?.textContent).toContain('margin: 6mm');

    fireEvent.click(screen.getByText('Ölçek & Rubrik Ayarları'));
    await waitFor(() => {
      expect(document.body.classList.contains('maarif-print-mode')).toBe(false);
      expect(document.getElementById('maarif-print-page-style')).toBeNull();
    });

    fireEvent.click(screen.getByText('Değerlendirme Tablosu'));
    await waitFor(() => {
      expect(document.body.classList.contains('maarif-print-mode')).toBe(true);
      expect(document.getElementById('maarif-print-page-style')).not.toBeNull();
    });

    unmount();
    expect(document.body.classList.contains('maarif-print-mode')).toBe(false);
    expect(document.getElementById('maarif-print-page-style')).toBeNull();
  });

  it('applies maarif-print-compact for 27-35 students and maarif-print-dense for 36+ students', async () => {
    await resetAllLocalData();
    const { getCtx } = renderMaarifTable();

    await waitFor(() => {
      expect(getCtx()?.ready).toBe(true);
      expect(document.querySelector('.maarif-print-sheet')).not.toBeNull();
    });

    const rows28 = Array.from({ length: 28 }, (_, i) => ({
      studentNo: String(200 + i),
      fullName: `Öğrenci ${i + 1}`,
    }));
    await getCtx().bulkAddOrReplaceStudents(rows28, 'replace');

    await waitFor(() => {
      const sheet = document.querySelector('.maarif-print-sheet');
      expect(sheet?.classList.contains('maarif-print-compact')).toBe(true);
      expect(sheet?.classList.contains('maarif-print-dense')).toBe(false);
    });

    const rows38 = Array.from({ length: 38 }, (_, i) => ({
      studentNo: String(300 + i),
      fullName: `Öğrenci ${i + 1}`,
    }));
    await getCtx().bulkAddOrReplaceStudents(rows38, 'replace');

    await waitFor(() => {
      const sheet = document.querySelector('.maarif-print-sheet');
      expect(sheet?.classList.contains('maarif-print-dense')).toBe(true);
      expect(sheet?.classList.contains('maarif-print-compact')).toBe(false);
    });
  });

  it('temporarily clears active search filter on beforeprint and restores it on afterprint', async () => {
    await resetAllLocalData();
    const { getCtx } = renderMaarifTable();

    await waitFor(() => {
      expect(getCtx()?.ready).toBe(true);
      expect(document.querySelectorAll('tbody tr.eval-row').length).toBe(8);
    });

    const searchInput = screen.getByPlaceholderText('No veya ad ara...') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: '104' } });

    await waitFor(() => {
      expect(document.querySelectorAll('tbody tr.eval-row').length).toBe(1);
    });

    fireEvent(window, new Event('beforeprint'));
    expect(document.querySelectorAll('tbody tr.eval-row').length).toBe(8);

    fireEvent(window, new Event('afterprint'));
    await waitFor(() => {
      expect(document.querySelectorAll('tbody tr.eval-row').length).toBe(1);
      expect(searchInput.value).toBe('104');
    });
  });
});
