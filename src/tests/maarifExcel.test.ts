import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOLISTIC_RUBRIC,
  DEFAULT_RUBRIC,
  buildDefaultTitle,
  buildHolisticDefaultTitle,
  createDefaultMaarifSeed,
} from '../modules/uygulama2/services/maarifDefaults';
import {
  buildAllClassesWorkbook,
  buildSingleClassWorkbook,
  importStudentsFromXlsxBuffer,
  type ResolvedMaarifClass,
} from '../modules/uygulama2/services/maarifExcel';

describe('Maarif Excel', () => {
  it('builds single analytic_6x3 workbook with expected colors, merges, formulas and reimports cleanly', async () => {
    const seed = createDefaultMaarifSeed();
    const cls: ResolvedMaarifClass = {
      id: 'cls_6a',
      schoolId: 'sch_default',
      schoolName: 'Varsayılan Okul',
      name: '6-A',
      title: buildDefaultTitle('6-A', 'Varsayılan Okul'),
      students: seed.sampleStudents.map((st, idx) => ({
        id: st.id,
        studentNo: st.studentNo,
        fullName: st.fullName,
        scores: seed.evaluations[idx].scores ?? [null, null, null, null, null, null],
        locked: false,
      })),
    };

    const wb = buildSingleClassWorkbook(cls, DEFAULT_RUBRIC, 'analytic_6x3');
    const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    expect(buffer.byteLength).toBeGreaterThan(3000);

    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(buffer);
    const ws = reloaded.getWorksheet('Değerlendirme Tablosu');
    expect(ws).toBeDefined();
    expect(ws!.getCell('A1').value).toBe(cls.title);
    expect((ws!.getCell('A1').fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FF1F497D');
    expect(ws!.getCell('C3').value).toBe('Yetersiz (1 Puan)');
    expect(ws!.getCell('B7').value).toBe(104);
    expect(ws!.getCell('C7').value).toBe('Ayşe Yılmaz');
    expect((ws!.getCell('J7').value as ExcelJS.CellFormulaValue).formula).toBe(
      'IF(COUNTA(D7:I7)>0,SUM(D7:I7),"")'
    );
    expect((ws!.getCell('J7').value as ExcelJS.CellFormulaValue).result).toBe(18);
    expect(ws!.getCell('D7').dataValidation.formulae).toEqual(['"1,2,3"']);

    const reimported = await importStudentsFromXlsxBuffer(buffer, [], 0);
    expect(reimported.summary.total).toBe(cls.students.length);
    expect(reimported.rows[0].studentNo).toBe('104');
    expect(reimported.rows[0].fullName).toBe('Ayşe Yılmaz');
  });

  it('builds all classes workbook with unique sanitized worksheet tab names', () => {
    const classes: ResolvedMaarifClass[] = [
      { id: 'c1', schoolId: 's1', schoolName: 'Okul', name: '6-A', title: 'T1', students: [] },
      {
        id: 'c2',
        schoolId: 's1',
        schoolName: 'Okul',
        name: '8/A: Çok Uzun Sınıf Adı Denemesi 12345',
        title: 'T2',
        students: [],
      },
      {
        id: 'c3',
        schoolId: 's1',
        schoolName: 'Okul',
        name: '8/A: Çok Uzun Sınıf Adı Denemesi 99999',
        title: 'T3',
        students: [],
      },
    ];

    const wb = buildAllClassesWorkbook(classes, DEFAULT_RUBRIC, 'analytic_6x3');
    expect(wb.worksheets).toHaveLength(3);
    const names = wb.worksheets.map((w) => w.name);
    expect(new Set(names).size).toBe(3);
    for (const name of names) {
      expect(name.length).toBeLessThanOrEqual(31);
      expect(/[\\/?*[\]:]/.test(name)).toBe(false);
    }
  });

  it('builds holistic_5 workbook with checkmarks and COUNTIF formula', async () => {
    const cls: ResolvedMaarifClass = {
      id: 'cls_6a',
      schoolId: 'sch_default',
      schoolName: 'Varsayılan Okul',
      name: '6-A',
      title: buildHolisticDefaultTitle('6-A', 'Varsayılan Okul'),
      students: [
        { id: 'st1', studentNo: '104', fullName: 'Ayşe Yılmaz', holisticScore: 5, locked: false },
        { id: 'st2', studentNo: '108', fullName: 'Mehmet Kaya', holisticScore: 3, locked: false },
      ],
    };

    const wb = buildSingleClassWorkbook(cls, DEFAULT_HOLISTIC_RUBRIC, 'holistic_5');
    const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(buf);
    const ws = reloaded.getWorksheet('Değerlendirme Tablosu');
    expect(ws).toBeDefined();
    expect(ws!.getCell('A2').value).toBe('Ölçütler');
    expect(ws!.getCell('B4').value).toBe('Ayşe Yılmaz');
    expect(ws!.getCell('C4').value).toBe('✓');
    expect(ws!.getCell('C4').dataValidation.formulae).toEqual(['"✓"']);
    expect((ws!.getCell('H4').value as ExcelJS.CellFormulaValue).result).toBe(5);
  });
});
