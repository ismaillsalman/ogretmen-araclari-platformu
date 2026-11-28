import ExcelJS from 'exceljs';
import type {
  AnalyticRubric,
  HolisticRubric,
  MaarifScaleType,
} from '../../../core/db/types';
import {
  parseStudentLines,
  type ParseStudentsResult,
} from '../../../core/utils/studentParser';
import { sumScores } from './distribution';
import {
  EXCEL_COLORS,
  buildDefaultTitle,
  buildHolisticDefaultTitle,
} from './maarifDefaults';

export interface ResolvedMaarifStudent {
  id: string;
  studentNo: string;
  fullName: string;
  scores?: Array<number | null>;
  holisticScore?: number | null;
  locked?: boolean;
}

export interface ResolvedMaarifClass {
  id: string;
  schoolId: string;
  schoolName: string;
  name: string;
  title: string;
  students: ResolvedMaarifStudent[];
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const COL_WIDTHS = [6.2, 7.5, 23.5, 10.6, 9.2, 9.5, 10.0, 10.0, 8.2, 7.5];

export function sanitizeSheetName(name: string, usedNames?: Set<string>): string {
  let cleaned = String(name || 'Sınıf')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^'+|'+$/g, '')
    .trim() || 'Sınıf';

  if (cleaned.toLowerCase() === 'history') {
    cleaned = 'History Sınıfı';
  }

  const base = cleaned.slice(0, 31).replace(/^'+|'+$/g, '').trim() || 'Sınıf';
  if (!usedNames) return base;

  const isUsed = (val: string) =>
    usedNames.has(val.toLowerCase()) || usedNames.has(val.toLocaleLowerCase('tr-TR'));

  let candidate = base;
  let counter = 2;
  while (isUsed(candidate)) {
    const suffix = ` (${counter})`;
    candidate = base.slice(0, 31 - suffix.length).trim() + suffix;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  usedNames.add(candidate.toLocaleLowerCase('tr-TR'));
  return candidate;
}

export function sanitizeFileName(name: string): string {
  const trMap: Record<string, string> = {
    ç: 'c',
    Ç: 'C',
    ğ: 'g',
    Ğ: 'G',
    ı: 'i',
    I: 'I',
    İ: 'I',
    i: 'i',
    ö: 'o',
    Ö: 'O',
    ş: 's',
    Ş: 'S',
    ü: 'u',
    Ü: 'U',
  };
  const mapped = String(name || 'Sinif').replace(/[çÇğĞıIİöÖşŞüÜ]/g, (ch) => trMap[ch] || ch);
  return mapped.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Sinif';
}

function solidFill(argb: string): ExcelJS.Fill {
  return {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
  };
}

function applyBorderToRange(
  ws: ExcelJS.Worksheet,
  startRow: number,
  endRow: number,
  startCol: number,
  endCol: number,
  fillArgb?: string
): void {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const cell = ws.getCell(r, c);
      cell.border = THIN_BORDER;
      if (fillArgb) {
        cell.fill = solidFill(fillArgb);
      }
    }
  }
}

export function populateClassWorksheet(
  workbook: ExcelJS.Workbook,
  cls: ResolvedMaarifClass,
  rubric: AnalyticRubric,
  sheetName = 'Değerlendirme Tablosu'
): ExcelJS.Worksheet {
  const colors = EXCEL_COLORS;
  const ws = workbook.addWorksheet(sheetName);

  for (let colIdx = 0; colIdx < COL_WIDTHS.length; colIdx++) {
    ws.getColumn(colIdx + 1).width = COL_WIDTHS[colIdx];
  }

  ws.mergeCells('A1:J1');
  ws.getRow(1).height = 30;
  const titleCell = ws.getCell('A1');
  titleCell.value = cls.title || buildDefaultTitle(cls.name, cls.schoolName);
  titleCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: colors.titleText } };
  titleCell.fill = solidFill(colors.titleBg);
  titleCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

  ws.mergeCells('A2:C2');
  ws.getRow(2).height = 27;
  applyBorderToRange(ws, 2, 2, 1, 3, colors.rubricHeaderBg);
  const criteriaHeaderCell = ws.getCell('A2');
  criteriaHeaderCell.value = rubric.criteriaHeader || 'ÖLÇÜTLER';
  criteriaHeaderCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: colors.black } };
  criteriaHeaderCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

  for (let c = 0; c < 6; c++) {
    const cCell = ws.getCell(2, 4 + c);
    cCell.value = rubric.criteria[c].name;
    cCell.font = { name: 'Arial', size: 9, bold: true, color: { argb: colors.black } };
    cCell.fill = solidFill(colors.rubricHeaderBg);
    cCell.border = THIN_BORDER;
    cCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }

  ws.mergeCells('A3:B5');
  applyBorderToRange(ws, 3, 5, 1, 2, colors.rubricHeaderBg);
  const levelsHeaderCell = ws.getCell('A3');
  levelsHeaderCell.value = rubric.levelsHeader || 'Puan Kademeleri\nve\nAçıklamaları';
  levelsHeaderCell.font = { name: 'Arial', size: 9, bold: true, color: { argb: colors.black } };
  levelsHeaderCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

  const levelHeights = [71.25, 72.75, 86.25];
  const levelColors = [colors.level1Bg, colors.level2Bg, colors.level3Bg];

  for (let lvlIdx = 0; lvlIdx < 3; lvlIdx++) {
    const rowNum = 3 + lvlIdx;
    const scoreNum = (lvlIdx + 1) as 1 | 2 | 3;
    ws.getRow(rowNum).height = levelHeights[lvlIdx];

    const lvlLabelCell = ws.getCell(rowNum, 3);
    lvlLabelCell.value = rubric.levels[lvlIdx].label;
    lvlLabelCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: colors.black } };
    lvlLabelCell.fill = solidFill(levelColors[lvlIdx]);
    lvlLabelCell.border = THIN_BORDER;
    lvlLabelCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    for (let critIdx = 0; critIdx < 6; critIdx++) {
      const descCell = ws.getCell(rowNum, 4 + critIdx);
      descCell.value = rubric.criteria[critIdx].descriptions[scoreNum] || '';
      descCell.font = { name: 'Arial', size: 8, bold: false, color: { argb: colors.black } };
      descCell.fill = solidFill(levelColors[lvlIdx]);
      descCell.border = THIN_BORDER;
      descCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }
  }

  ws.getRow(6).height = 44.25;
  const tableHeaders = [
    'Sıra No',
    'Öğrenci No',
    'Öğrencinin Adı Soyadı',
    rubric.criteria[0].name,
    rubric.criteria[1].name,
    rubric.criteria[2].name,
    rubric.criteria[3].name,
    rubric.criteria[4].name,
    rubric.criteria[5].name,
    'Toplam Puan',
  ];
  const headerFontSizes = [11, 9, 11, 11, 11, 11, 9, 11, 11, 9];

  for (let h = 0; h < tableHeaders.length; h++) {
    const hCell = ws.getCell(6, h + 1);
    hCell.value = tableHeaders[h];
    hCell.font = {
      name: 'Arial',
      size: headerFontSizes[h],
      bold: true,
      color: { argb: colors.tableHeaderText },
    };
    hCell.fill = solidFill(colors.tableHeaderBg);
    hCell.border = THIN_BORDER;
    hCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }

  const students = Array.isArray(cls.students) ? cls.students : [];
  const rowCount = students.length > 0 ? students.length : 20;
  const firstStudentRow = 7;
  const lastStudentRow = firstStudentRow + rowCount - 1;

  const validationSpec: ExcelJS.DataValidation = {
    type: 'list',
    allowBlank: true,
    formulae: ['"1,2,3"'],
    showErrorMessage: true,
    errorStyle: 'error',
    errorTitle: 'Geçersiz Giriş',
    error: 'Lütfen 1, 2 veya 3 değerlerinden birini girin.',
  };

  for (let s = 0; s < rowCount; s++) {
    const excelRowNum = firstStudentRow + s;
    const student = students[s] || null;
    ws.getRow(excelRowNum).height = 19;

    const seqCell = ws.getCell(excelRowNum, 1);
    seqCell.value = s + 1;
    seqCell.font = { name: 'Calibri', size: 11, color: { argb: colors.black } };
    seqCell.border = THIN_BORDER;
    seqCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const noCell = ws.getCell(excelRowNum, 2);
    const rawNo = student?.studentNo ? String(student.studentNo).trim() : '';
    noCell.value = /^[1-9]\d*$/.test(rawNo) ? Number(rawNo) : rawNo || null;
    noCell.font = { name: 'Calibri', size: 11, color: { argb: colors.black } };
    noCell.border = THIN_BORDER;
    noCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const nameCell = ws.getCell(excelRowNum, 3);
    nameCell.value = student?.fullName ? student.fullName : null;
    nameCell.font = { name: 'Calibri', size: 11, color: { argb: colors.black } };
    nameCell.border = THIN_BORDER;
    nameCell.alignment = { horizontal: 'left', vertical: 'middle' };

    const scores = student && Array.isArray(student.scores) ? student.scores : [];
    const scoreSummary = sumScores(scores);

    for (let k = 0; k < 6; k++) {
      const scoreCell = ws.getCell(excelRowNum, 4 + k);
      const val = scores[k];
      scoreCell.value = typeof val === 'number' && val >= 1 && val <= 3 ? val : null;
      scoreCell.font = { name: 'Calibri', size: 11, color: { argb: colors.black } };
      scoreCell.border = THIN_BORDER;
      scoreCell.alignment = { horizontal: 'center', vertical: 'middle' };
      scoreCell.dataValidation = validationSpec;
    }

    const totalCell = ws.getCell(excelRowNum, 10);
    totalCell.value = {
      formula: `IF(COUNTA(D${excelRowNum}:I${excelRowNum})>0,SUM(D${excelRowNum}:I${excelRowNum}),"")`,
      result: scoreSummary.sum !== null ? scoreSummary.sum : '',
    };
    totalCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: colors.black } };
    totalCell.border = THIN_BORDER;
    totalCell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  ws.pageSetup = {
    paperSize: 9,
    orientation: 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    printArea: `A1:J${lastStudentRow}`,
    margins: {
      left: 0.25,
      right: 0.25,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };

  return ws;
}

export function populateHolisticWorksheet(
  workbook: ExcelJS.Workbook,
  cls: ResolvedMaarifClass,
  rubric: HolisticRubric,
  sheetName = 'Bütüncül Ölçek'
): ExcelJS.Worksheet {
  const colors = EXCEL_COLORS;
  const ws = workbook.addWorksheet(sheetName);

  const holisticWidths = [5.5, 22, 15, 14.5, 15, 16.5, 14, 10];
  for (let colIdx = 0; colIdx < holisticWidths.length; colIdx++) {
    ws.getColumn(colIdx + 1).width = holisticWidths[colIdx];
  }

  ws.mergeCells('A1:H1');
  ws.getRow(1).height = 34;
  const titleCell = ws.getCell('A1');
  titleCell.value = cls.title || buildHolisticDefaultTitle(cls.name, cls.schoolName);
  titleCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: colors.titleText } };
  titleCell.fill = solidFill(colors.titleBg);
  titleCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

  ws.mergeCells('A2:B2');
  ws.getRow(2).height = 175;
  applyBorderToRange(ws, 2, 2, 1, 2, colors.rubricHeaderBg);
  const critHeader = ws.getCell('A2');
  critHeader.value = rubric.criteriaHeader || 'Ölçütler';
  critHeader.font = { name: 'Arial', size: 10, bold: true, color: { argb: colors.black } };
  critHeader.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

  const h2Cell = ws.getCell(2, 8);
  h2Cell.border = THIN_BORDER;
  h2Cell.fill = solidFill(colors.rubricHeaderBg);

  const levelFills = [
    colors.holistic5Bg,
    colors.holistic4Bg,
    colors.holistic3Bg,
    colors.holistic2Bg,
    colors.holistic1Bg,
  ];

  const levels = rubric.levels || [];
  for (let l = 0; l < 5; l++) {
    const lvlObj = levels[l] || { items: [] };
    const descCell = ws.getCell(2, 3 + l);
    descCell.value = (lvlObj.items || []).map((it) => `● ${it}`).join('\n');
    descCell.font = { name: 'Arial', size: 8, bold: false, color: { argb: colors.black } };
    descCell.fill = solidFill(levelFills[l]);
    descCell.border = THIN_BORDER;
    descCell.alignment = { horizontal: 'left', vertical: 'top', wrapText: true };
  }

  ws.getRow(3).height = 34;
  const headers = [
    'Sıra',
    'Öğrencinin Adı Soyadı',
    levels[0]?.label || 'Çok iyi (5 puan)',
    levels[1]?.label || 'İyi (4 puan)',
    levels[2]?.label || 'Yeterli (3 puan)',
    levels[3]?.label || 'Geliştirilmeli (2 puan)',
    levels[4]?.label || 'Yetersiz (1 puan)',
    rubric.scoreHeader || 'Alınan Puan',
  ];
  for (let h = 0; h < headers.length; h++) {
    const hCell = ws.getCell(3, h + 1);
    hCell.value = headers[h];
    hCell.font = {
      name: 'Arial',
      size: 9.5,
      bold: true,
      color: { argb: colors.tableHeaderText },
    };
    hCell.fill = solidFill(colors.tableHeaderBg);
    hCell.border = THIN_BORDER;
    hCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }

  const students = Array.isArray(cls.students) ? cls.students : [];
  const rowCount = students.length > 0 ? students.length : 20;
  const firstStudentRow = 4;
  const lastStudentRow = firstStudentRow + rowCount - 1;

  const checkValidationSpec: ExcelJS.DataValidation = {
    type: 'list',
    allowBlank: true,
    formulae: ['"✓"'],
    showErrorMessage: true,
    errorStyle: 'error',
    errorTitle: 'Geçersiz İşaret',
    error: 'Lütfen yalnızca ✓ işaretini seçin veya boş bırakın.',
  };

  for (let s = 0; s < rowCount; s++) {
    const excelRowNum = firstStudentRow + s;
    const student = students[s] || null;
    ws.getRow(excelRowNum).height = 19;

    const seqCell = ws.getCell(excelRowNum, 1);
    seqCell.value = s + 1;
    seqCell.font = { name: 'Calibri', size: 11, color: { argb: colors.black } };
    seqCell.border = THIN_BORDER;
    seqCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const nameCell = ws.getCell(excelRowNum, 2);
    nameCell.value = student?.fullName ? student.fullName : null;
    nameCell.font = { name: 'Calibri', size: 11, color: { argb: colors.black } };
    nameCell.border = THIN_BORDER;
    nameCell.alignment = { horizontal: 'left', vertical: 'middle' };

    const chosen = student && typeof student.holisticScore === 'number' ? student.holisticScore : null;
    for (let k = 0; k < 5; k++) {
      const levelScore = levels[k] ? levels[k].score : 5 - k;
      const markCell = ws.getCell(excelRowNum, 3 + k);
      markCell.value = chosen === levelScore ? '✓' : null;
      markCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: colors.black } };
      markCell.border = THIN_BORDER;
      markCell.alignment = { horizontal: 'center', vertical: 'middle' };
      markCell.dataValidation = checkValidationSpec;
    }

    const scoreCell = ws.getCell(excelRowNum, 8);
    const rowCheckRange = `C${excelRowNum}:G${excelRowNum}`;
    scoreCell.value = {
      formula: `IF(COUNTIF(${rowCheckRange},"✓")>1,"HATA",IF(C${excelRowNum}="✓",5,IF(D${excelRowNum}="✓",4,IF(E${excelRowNum}="✓",3,IF(F${excelRowNum}="✓",2,IF(G${excelRowNum}="✓",1,""))))))`,
      result: chosen !== null ? chosen : '',
    };
    scoreCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: colors.black } };
    scoreCell.border = THIN_BORDER;
    scoreCell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  ws.pageSetup = {
    paperSize: 9,
    orientation: 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    printArea: `A1:H${lastStudentRow}`,
    margins: {
      left: 0.25,
      right: 0.25,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };

  return ws;
}

function buildSchoolClassTabName(schoolName: string, className: string): string {
  const cleanCls =
    String(className || 'Sınıf')
      .replace(/[\\/?*[\]:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Sınıf';
  const cleanSch = String(schoolName || '')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanSch) return cleanCls;
  const sep = ' - ';
  if (cleanCls.length + sep.length >= 29) return cleanCls;
  const maxSchoolLen = 28 - cleanCls.length - sep.length;
  const schPart = cleanSch.slice(0, maxSchoolLen).trim();
  return schPart ? `${schPart}${sep}${cleanCls}` : cleanCls;
}

export function buildSingleClassWorkbook(
  cls: ResolvedMaarifClass,
  rubric: AnalyticRubric | HolisticRubric,
  scaleType: MaarifScaleType
): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Maarif Değerlendirme Ölçekleri Uygulaması';
  workbook.created = new Date();
  if (scaleType === 'holistic_5') {
    populateHolisticWorksheet(workbook, cls, rubric as HolisticRubric, 'Değerlendirme Tablosu');
  } else {
    populateClassWorksheet(workbook, cls, rubric as AnalyticRubric, 'Değerlendirme Tablosu');
  }
  return workbook;
}

export function buildAllClassesWorkbook(
  classes: ResolvedMaarifClass[],
  rubric: AnalyticRubric | HolisticRubric,
  scaleType: MaarifScaleType,
  options: { includeSchoolInTabName?: boolean } = {}
): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Maarif Değerlendirme Ölçekleri Uygulaması';
  workbook.created = new Date();
  const usedNames = new Set<string>();

  for (const cls of classes) {
    const rawTabName =
      options.includeSchoolInTabName && cls.schoolName
        ? buildSchoolClassTabName(cls.schoolName, cls.name)
        : cls.name;
    const tabName = sanitizeSheetName(rawTabName, usedNames);
    if (scaleType === 'holistic_5') {
      populateHolisticWorksheet(workbook, cls, rubric as HolisticRubric, tabName);
    } else {
      populateClassWorksheet(workbook, cls, rubric as AnalyticRubric, tabName);
    }
  }
  return workbook;
}

export async function downloadWorkbook(workbook: ExcelJS.Workbook, filename: string): Promise<void> {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

function extractCellText(cellValue: ExcelJS.CellValue): string {
  if (cellValue === null || cellValue === undefined) return '';
  if (typeof cellValue === 'string' || typeof cellValue === 'number' || typeof cellValue === 'boolean') {
    return String(cellValue).trim();
  }
  if (cellValue instanceof Date) return '';
  if (typeof cellValue === 'object') {
    const obj = cellValue as unknown as Record<string, unknown>;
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

export async function importStudentsFromXlsxBuffer(
  arrayBuffer: ArrayBuffer,
  existingStudentNos: string[] = [],
  sheetIndex = 0
): Promise<ParseStudentsResult> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const sheetNames = workbook.worksheets.map((s) => s.name);
  const chosenIndex =
    Number.isInteger(sheetIndex) && sheetIndex >= 0 && sheetIndex < workbook.worksheets.length
      ? sheetIndex
      : 0;

  const ws = workbook.worksheets[chosenIndex];
  if (!ws) {
    const emptyRes = parseStudentLines('', existingStudentNos);
    emptyRes.sheetNames = sheetNames;
    emptyRes.selectedSheetIndex = 0;
    return emptyRes;
  }

  const maxCheckRow = Math.min(12, ws.rowCount);
  let headerRowNum = -1;
  let noCol = -1;
  let nameCol = -1;

  for (let r = 1; r <= maxCheckRow; r++) {
    const row = ws.getRow(r);
    const colCount = Math.min(15, row.cellCount || 10);
    let foundNo = -1;
    let foundName = -1;

    for (let c = 1; c <= colCount; c++) {
      const txt = extractCellText(row.getCell(c).value).replace(/\s+/g, ' ').trim();
      const lower = txt.toLocaleLowerCase('tr-TR');
      if (!lower) continue;

      if (
        lower.includes('adı soyadı') ||
        lower.includes('adi soyadi') ||
        lower === 'ad soyad' ||
        lower === 'isim' ||
        lower === 'öğrenci adı' ||
        lower === 'ogrenci adi'
      ) {
        foundName = c;
      } else if (
        !lower.includes('sıra') &&
        !lower.includes('sira') &&
        (lower.includes('öğrenci no') ||
          lower.includes('ogrenci no') ||
          lower === 'okul no' ||
          lower === 'numara' ||
          lower === 'no')
      ) {
        foundNo = c;
      }
    }

    if (foundName !== -1) {
      headerRowNum = r;
      nameCol = foundName;
      noCol = foundNo;
      break;
    }
  }

  const lines: string[] = [];

  if (headerRowNum !== -1) {
    for (let sr = headerRowNum + 1; sr <= ws.rowCount; sr++) {
      const dataRow = ws.getRow(sr);
      const firstCellLower = extractCellText(dataRow.getCell(1).value).toLocaleLowerCase('tr-TR');
      if (firstCellLower === 'sınıf ortalaması' || firstCellLower === 'sinif ortalamasi') {
        break;
      }
      const studentNo = noCol !== -1 ? extractCellText(dataRow.getCell(noCol).value) : '';
      const fullName = extractCellText(dataRow.getCell(nameCol).value);
      if (!studentNo && !fullName) continue;
      lines.push(noCol !== -1 ? `${studentNo}\t${fullName}` : fullName);
    }
  } else {
    for (let rr = 1; rr <= ws.rowCount; rr++) {
      const genericRow = ws.getRow(rr);
      const values: string[] = [];
      let lastNonEmpty = 0;
      const limitCol = Math.min(6, genericRow.cellCount || 6);
      for (let cc = 1; cc <= limitCol; cc++) {
        const cellVal = extractCellText(genericRow.getCell(cc).value);
        values.push(cellVal);
        if (cellVal) lastNonEmpty = cc;
      }
      if (lastNonEmpty === 0) continue;
      lines.push(values.slice(0, lastNonEmpty).join('\t'));
    }
  }

  const parsed = parseStudentLines(lines.join('\n'), existingStudentNos);
  parsed.sheetNames = sheetNames;
  parsed.selectedSheetIndex = chosenIndex;
  return parsed;
}
