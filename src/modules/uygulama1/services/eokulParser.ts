import type ExcelJS from 'exceljs';
import type { UploadFormat } from '../../../core/db/types';

export interface UploadFormatOption {
  value: UploadFormat;
  label: string;
  subtitle: string;
  headers: string[];
}

export const UPLOAD_FORMATS: UploadFormatOption[] = [
  {
    value: 'ortaokul',
    label: 'ORTAOKUL',
    subtitle: 'E-Okul',
    headers: ['1. Yazılı', '2. Yazılı', '1. Proje', '2. Proje', '1. Ders Et.', '2. Ders Et.', '3. Ders Et.'],
  },
  {
    value: 'tr_ing_orta',
    label: 'ORTAOKUL (Türkçe/Yabancı Dil)',
    subtitle: 'E-Okul (Dinleme/Konuşma)',
    headers: [
      '1. Yazılı',
      '1. Dinleme',
      '1. Konuşma',
      '1. Sınav Ort.',
      '2. Yazılı',
      '2. Dinleme',
      '2. Konuşma',
      '2. Sınav Ort.',
      '1. Proje',
      '2. Proje',
      '1. Ders Et.',
      '2. Ders Et.',
      '3. Ders Et.',
    ],
  },
  {
    value: 'lise',
    label: 'LİSE',
    subtitle: 'E-Okul',
    headers: [
      '1. Yazılı',
      '2. Yazılı',
      '3. Yazılı',
      '4. Yazılı',
      '5. Yazılı',
      '6. Yazılı',
      '1. Perf',
      '2. Perf',
      '3. Perf',
      '1. Uyg',
      '2. Uyg',
      '3. Uyg',
      'Proje',
    ],
  },
  {
    value: 'tr_ing_lise',
    label: 'LİSE (TDE/Yabancı Dil)',
    subtitle: 'E-Okul (Dinleme/Konuşma)',
    headers: [
      '1. Yazılı',
      '1. Dinleme',
      '1. Konuşma',
      '1. Sınav Ort.',
      '2. Yazılı',
      '2. Dinleme',
      '2. Konuşma',
      '2. Sınav Ort.',
      '3. Sınav',
      '4. Sınav',
      '5. Sınav',
      '6. Sınav',
      '1. Perf.',
      '2. Perf.',
      '3. Perf.',
      '1. Uyg.',
      '2. Uyg.',
      '3. Uyg.',
      'Proje',
    ],
  },
  {
    value: 'sadece_isim',
    label: 'Sadece Numara ve Ad Soyad',
    subtitle: 'Temel Liste',
    headers: [],
  },
];

export function getHeadersForFormat(format: UploadFormat): string[] {
  return UPLOAD_FORMATS.find((f) => f.value === format)?.headers ?? [];
}

export interface GridPasteRow {
  studentNo: string;
  fullName: string;
  values: string[];
}

function getCellValueFromDom(cell: HTMLElement): string {
  const inputs = Array.from(cell.querySelectorAll('input'));
  for (const inp of inputs) {
    if (inp.type !== 'hidden' && inp.style.display !== 'none') {
      return inp.value;
    }
  }
  return (cell.textContent || '').trim();
}

function findMainTable(htmlContent: string): HTMLTableElement | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlContent, 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));
  let mainTable: HTMLTableElement | null = null;
  let maxCells = 0;

  for (const table of tables) {
    const count = table.querySelectorAll('td').length;
    if (count > maxCells) {
      maxCells = count;
      mainTable = table;
    }
  }
  return mainTable;
}

export function processComplexHtmlToGrid(htmlContent: string): string[][] {
  const mainTable = findMainTable(htmlContent);
  if (!mainTable) return [];

  const rows = Array.from(mainTable.rows);
  const grid: string[][] = Array.from({ length: rows.length }, () => []);
  const junk = new Set([
    'Y',
    'D',
    'K',
    'Ort',
    'Ort.',
    'Sınav',
    'Proje',
    'YDKOrt',
    'YDKOrt.',
    'Ders Et.',
    'Dav',
    'Dav.',
  ]);

  for (let r = 0; r < rows.length; r++) {
    const cells = Array.from(rows[r].cells);
    let c = 0;

    for (const cell of cells) {
      while (grid[r] && grid[r][c] !== undefined) c++;

      const nestedTable = cell.querySelector('table');
      if (nestedTable) {
        const nestedCells = Array.from(nestedTable.querySelectorAll('td'));
        let addedCount = 0;

        for (const nCell of nestedCells) {
          const val = (nCell.textContent || '').trim();
          const isNumber = !Number.isNaN(parseFloat(val.replace(',', '.')));
          const isJunk =
            junk.has(val) ||
            (!isNumber && val.length < 5 && Array.from(junk).some((j) => val.includes(j)));
          if (!isJunk) {
            if (!grid[r]) grid[r] = [];
            grid[r][c + addedCount] = val;
            addedCount++;
          }
        }

        if (addedCount === 0) {
          grid[r][c] = '';
          addedCount = 1;
        }
        c += addedCount;
      } else {
        const cellValue = getCellValueFromDom(cell);
        const colspan = parseInt(cell.getAttribute('colspan') || '1', 10);
        const rowspan = parseInt(cell.getAttribute('rowspan') || '1', 10);

        for (let rs = 0; rs < rowspan; rs++) {
          for (let cs = 0; cs < colspan; cs++) {
            const targetRow = r + rs;
            if (!grid[targetRow]) grid[targetRow] = [];
            grid[targetRow][c + cs] = rs === 0 && cs === 0 ? cellValue : '';
          }
        }
        c += colspan;
      }
    }
  }

  return grid.filter((row) => row && row.length > 0 && row.some((cell) => cell !== ''));
}

export function processSimpleHtmlToGrid(htmlContent: string): string[][] {
  const mainTable = findMainTable(htmlContent);
  if (!mainTable) return [];

  const rows = Array.from(mainTable.rows);
  const grid: string[][] = Array.from({ length: rows.length }, () => []);

  for (let r = 0; r < rows.length; r++) {
    const cells = Array.from(rows[r].cells);
    let c = 0;
    for (const cell of cells) {
      while (grid[r] && grid[r][c] !== undefined) c++;
      const cellValue = getCellValueFromDom(cell);
      const colspan = parseInt(cell.getAttribute('colspan') || '1', 10);
      const rowspan = parseInt(cell.getAttribute('rowspan') || '1', 10);
      for (let rs = 0; rs < rowspan; rs++) {
        for (let cs = 0; cs < colspan; cs++) {
          const targetRow = r + rs;
          if (!grid[targetRow]) grid[targetRow] = [];
          grid[targetRow][c + cs] = rs === 0 && cs === 0 ? cellValue : '';
        }
      }
      c += colspan;
    }
  }

  return grid.filter((row) => row && row.length > 0 && row.some((cell) => cell !== ''));
}

export function processPlainTextToGrid(text: string): string[][] {
  return String(text || '')
    .split(/\r\n|\n|\r/)
    .filter((row) => row.trim() !== '')
    .map((row) => row.split('\t'));
}

export function matrixToGridRows(matrix: string[][], colCount: number): GridPasteRow[] {
  const out: GridPasteRow[] = [];
  for (const rowData of matrix) {
    if (!rowData || rowData.length < 2) continue;
    const studentNo = String(rowData[0] ?? '').trim();
    const fullName = String(rowData[1] ?? '').trim();
    if (!studentNo && !fullName) continue;
    const values = Array.from({ length: colCount }, (_, i) => {
      const v = rowData[2 + i];
      return v !== undefined && v !== null ? String(v).trim() : '';
    });
    out.push({ studentNo, fullName, values });
  }
  return out;
}

function extractExcelCellString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (val instanceof Date) return '';
  if (typeof val === 'object') {
    const obj = val as unknown as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((p: { text?: string }) => p.text || '').join('').trim();
    }
    if (obj.result !== undefined && obj.result !== null) {
      return String(obj.result).trim();
    }
    if (obj.text !== undefined) {
      return String(obj.text).trim();
    }
  }
  return '';
}

function normalizeHeaderLabel(value: string): string {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('tr-TR');
}

function isNumericCell(value: string): boolean {
  const s = String(value || '').trim();
  return s !== '' && !Number.isNaN(Number(s));
}

export async function parseExamExcelBuffer(
  arrayBuffer: ArrayBuffer,
  format: UploadFormat
): Promise<string[][]> {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);
  const ws = workbook.worksheets[0];
  if (!ws) return [];

  const sheetData: string[][] = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const maxCol = Math.max(25, row.cellCount || 25);
    const rowArr: string[] = [];
    for (let c = 1; c <= maxCol; c++) {
      rowArr.push(extractExcelCellString(row.getCell(c).value));
    }
    sheetData.push(rowArr);
  }

  const targetHeaders = getHeadersForFormat(format);

  // Önce başlık satırı taraması (özellikle exportRawScoresToExcel çıktısı veya başlık içeren dosyalar)
  let detectedHeaderRow = -1;
  let detectedNoCol = -1;
  let detectedNameCol = -1;
  const detectedHeaderCols = new Map<number, number>();

  for (let r = 0; r < Math.min(6, sheetData.length); r++) {
    const row = sheetData[r];
    let noCol = -1;
    let nameCol = -1;
    const headerMap = new Map<number, number>();

    for (let c = 0; c < row.length; c++) {
      const norm = normalizeHeaderLabel(row[c]);
      if (!norm) continue;
      if (
        nameCol === -1 &&
        (norm.includes('adı soyadı') ||
          norm.includes('adi soyadi') ||
          norm === 'ad soyad' ||
          norm === 'isim' ||
          norm === 'öğrenci adı' ||
          norm === 'ogrenci adi')
      ) {
        nameCol = c;
      } else if (
        noCol === -1 &&
        !norm.includes('sıra') &&
        !norm.includes('sira') &&
        (norm.includes('öğrenci no') ||
          norm.includes('ogrenci no') ||
          norm === 'okul no' ||
          norm === 'numara' ||
          norm === 'no')
      ) {
        noCol = c;
      } else if (targetHeaders.length > 0) {
        const matchIdx = targetHeaders.findIndex((h) => normalizeHeaderLabel(h) === norm);
        if (matchIdx !== -1 && !headerMap.has(matchIdx)) {
          headerMap.set(matchIdx, c);
        }
      }
    }

    if (nameCol !== -1 && (format === 'sadece_isim' || headerMap.size > 0)) {
      detectedHeaderRow = r;
      detectedNoCol = noCol;
      detectedNameCol = nameCol;
      headerMap.forEach((colIdx, hdrIdx) => detectedHeaderCols.set(hdrIdx, colIdx));
      break;
    }
  }

  if (detectedHeaderRow !== -1) {
    const matchedRows: string[][] = [];
    for (let r = detectedHeaderRow + 1; r < sheetData.length; r++) {
      const row = sheetData[r];
      if (!row) continue;
      const firstNorm = normalizeHeaderLabel(row[0] || '');
      if (firstNorm === 'sınıf ortalaması' || firstNorm === 'sinif ortalamasi') break;
      const stuNo = detectedNoCol !== -1 ? (row[detectedNoCol] ?? '').trim() : '';
      const stuName = (row[detectedNameCol] ?? '').trim();
      if (!stuNo && !stuName) continue;
      if (!stuName) continue;

      const parsedRow = [stuNo, stuName];
      for (let h = 0; h < targetHeaders.length; h++) {
        const colIdx = detectedHeaderCols.get(h);
        parsedRow.push(colIdx !== undefined ? (row[colIdx] ?? '') : '');
      }
      matchedRows.push(parsedRow);
    }
    return matchedRows;
  }

  const processed: string[][] = [];

  if (format === 'ortaokul' || format === 'tr_ing_orta') {
    for (let i = 3; i < sheetData.length; i++) {
      const row = sheetData[i];
      if (!row || row.length < 3) continue;
      const seqNo = String(row[0] || '').trim();
      if (!isNumericCell(seqNo)) break;
      const parsedRow = [row[1] || '', row[2] || ''];
      if (format === 'ortaokul') {
        parsedRow.push(
          row[3] ?? '',
          row[4] ?? '',
          row[7] ?? '',
          row[8] ?? '',
          row[9] ?? '',
          row[10] ?? '',
          row[11] ?? ''
        );
      } else {
        for (let j = 0; j < 13; j++) {
          parsedRow.push(row[3 + j] ?? '');
        }
      }
      processed.push(parsedRow);
    }
    return processed;
  }

  if (format === 'lise' || format === 'tr_ing_lise') {
    // e-Okul lise şablonlarında D ve E sütunları (index 3-4) boş ayırıcı olabiliyor
    const firstDataRow = sheetData.find((r, idx) => idx >= 4 && isNumericCell(r?.[0] || ''));
    const hasEmptySpacerCols =
      firstDataRow && !(firstDataRow[3] || '').trim() && !(firstDataRow[4] || '').trim();
    const trIngStartCol = hasEmptySpacerCols ? 5 : 3;

    for (let i = 4; i < sheetData.length; i++) {
      const row = sheetData[i];
      if (!row || row.length < 3) continue;
      const seqNo = String(row[0] || '').trim();
      if (!isNumericCell(seqNo)) break;
      const parsedRow = [row[1] || '', row[2] || ''];
      if (format === 'lise') {
        parsedRow.push(
          row[5] ?? '',
          row[6] ?? '',
          row[7] ?? '',
          row[8] ?? '',
          row[9] ?? '',
          '',
          row[11] ?? '',
          row[12] ?? '',
          row[13] ?? '',
          row[14] ?? '',
          row[15] ?? '',
          row[16] ?? '',
          row[17] ?? ''
        );
      } else {
        for (let j = 0; j < 19; j++) {
          parsedRow.push(row[trIngStartCol + j] ?? '');
        }
      }
      processed.push(parsedRow);
    }
    return processed;
  }

  // sadece_isim
  for (let i = 0; i < sheetData.length; i++) {
    const row = sheetData[i];
    if (!row || row.length < 2) continue;
    const c0 = (row[0] || '').trim();
    const c1 = (row[1] || '').trim();
    const c2 = (row[2] || '').trim();

    if (isNumericCell(c0) && isNumericCell(c1) && c2) {
      processed.push([c1, c2]);
    } else if (isNumericCell(c0) && c1 && !isNumericCell(c1)) {
      processed.push([c0, c1]);
    } else if (!c0 && isNumericCell(c1) && c2) {
      processed.push([c1, c2]);
    }
  }
  return processed;
}

export function mergeSplitGridRows(
  rows: GridPasteRow[],
  colCount: number
): { rows: GridPasteRow[]; mergeCount: number } {
  const result: GridPasteRow[] = [];
  let mergeCount = 0;

  for (let i = 0; i < rows.length - 1; i += 2) {
    const upper = rows[i];
    const lower = rows[i + 1];
    const mergedValues = Array.from({ length: colCount }, (_, c) => {
      const lv = lower.values[c]?.trim();
      return lv ? lv : upper.values[c] || '';
    });
    result.push({
      studentNo: upper.studentNo.trim() ? upper.studentNo : lower.studentNo,
      fullName: upper.fullName.trim() ? upper.fullName : lower.fullName,
      values: mergedValues,
    });
    mergeCount++;
  }

  if (rows.length % 2 === 1) {
    result.push(rows[rows.length - 1]);
  }

  return { rows: result, mergeCount };
}
