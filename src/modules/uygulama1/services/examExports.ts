import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextDirection,
  TextRun,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { downloadWorkbook } from '../../uygulama2/services/maarifExcel';
import {
  calculateTymmLevel,
  type ExamAnalysisSummary,
  type ExamQuestionInput,
  type ExamStudentInput,
} from './examCalculations';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function base64ToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const NO_CELL_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'auto' },
};

function buildSignatureTable(
  teacherName: string,
  managerName: string,
  teacherTitle: string,
  singleSignMode: boolean
): Table {
  const makeSignCell = (name: string, role: string) =>
    new TableCell({
      borders: NO_CELL_BORDERS,
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: name, bold: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: role })],
        }),
      ],
    });

  const signCells = singleSignMode
    ? [new TableCell({ borders: NO_CELL_BORDERS, children: [] }), makeSignCell(teacherName, teacherTitle)]
    : [makeSignCell(teacherName, teacherTitle), makeSignCell(managerName, 'Okul Müdürü')];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_CELL_BORDERS,
    rows: [new TableRow({ children: signCells })],
  });
}

export async function exportRawScoresToExcel(params: {
  className: string;
  headers: string[];
  students: Array<{ studentNo: string; fullName: string; rawScores: Record<string, string> }>;
}): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet('Öğrenci Listesi');

  const allHeaders = ['No', 'Ad Soyad', ...params.headers];
  ws.addRow(allHeaders);
  ws.getRow(1).font = { bold: true };

  ws.getColumn(1).width = 10;
  ws.getColumn(2).width = 30;
  for (let i = 0; i < params.headers.length; i++) {
    ws.getColumn(3 + i).width = 14;
  }

  for (const st of params.students) {
    const row = [
      st.studentNo,
      st.fullName,
      ...params.headers.map((h) => st.rawScores?.[h] ?? ''),
    ];
    ws.addRow(row);
  }

  const safeName = (params.className || 'Sinif_Listesi').replace(
    /[^a-z0-9üğışçöÜĞİŞÇÖ \-_]/gi,
    '_'
  );
  await downloadWorkbook(workbook, `${safeName}_Liste.xlsx`);
}

const NOTO_REGULAR_URLS = [
  'https://cdn.jsdelivr.net/gh/notofonts/noto-fonts@main/hinted/ttf/NotoSans/NotoSans-Regular.ttf',
  'https://cdn.jsdelivr.net/gh/googlefonts/noto-fonts@main/unhinted/ttf/NotoSans/NotoSans-Regular.ttf',
];

const NOTO_BOLD_URLS = [
  'https://cdn.jsdelivr.net/gh/notofonts/noto-fonts@main/hinted/ttf/NotoSans/NotoSans-Bold.ttf',
  'https://cdn.jsdelivr.net/gh/googlefonts/noto-fonts@main/unhinted/ttf/NotoSans/NotoSans-Bold.ttf',
];

let cachedNotoRegularBase64: string | null = null;
let cachedNotoBoldBase64: string | null = null;

export function resetPdfFontCacheForTest(): void {
  cachedNotoRegularBase64 = null;
  cachedNotoBoldBase64 = null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function isValidFontBuffer(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 10000) return false;
  const b = new Uint8Array(buffer, 0, 4);
  const isTtf = b[0] === 0x00 && b[1] === 0x01 && b[2] === 0x00 && b[3] === 0x00;
  const isOtf = b[0] === 0x4f && b[1] === 0x54 && b[2] === 0x54 && b[3] === 0x4f;
  const isAppleTtf = b[0] === 0x74 && b[1] === 0x72 && b[2] === 0x75 && b[3] === 0x65;
  return isTtf || isOtf || isAppleTtf;
}

async function fetchFontBase64(urls: string[]): Promise<string | null> {
  if (typeof fetch !== 'function') return null;
  for (const url of urls) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;
    try {
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (!isValidFontBuffer(buf)) continue;
      return arrayBufferToBase64(buf);
    } catch {
      // Sonraki yedek URL'yi dene
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return null;
}

export async function loadTurkishPdfFonts(doc: jsPDF): Promise<'NotoSans' | 'helvetica'> {
  try {
    if (!cachedNotoRegularBase64) {
      cachedNotoRegularBase64 = await fetchFontBase64(NOTO_REGULAR_URLS);
    }
    if (!cachedNotoBoldBase64) {
      cachedNotoBoldBase64 = await fetchFontBase64(NOTO_BOLD_URLS);
    }
    if (!cachedNotoRegularBase64 || !cachedNotoBoldBase64) {
      doc.setFont('helvetica', 'normal');
      return 'helvetica';
    }

    doc.addFileToVFS('NotoSans-Regular.ttf', cachedNotoRegularBase64);
    doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
    doc.addFileToVFS('NotoSans-Bold.ttf', cachedNotoBoldBase64);
    doc.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
    doc.setFont('NotoSans', 'normal');
    return 'NotoSans';
  } catch {
    doc.setFont('helvetica', 'normal');
    return 'helvetica';
  }
}

function transliterateForHelvetica(text: string): string {
  return String(text || '')
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'G')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 'S')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I');
}

export async function exportAnalysisToPdf(params: {
  header1: string;
  header2: string;
  teacherSign: string;
  managerSign: string;
  singleSignMode: boolean;
  filename: string;
  summary: ExamAnalysisSummary;
  questions: ExamQuestionInput[];
  students: ExamStudentInput[];
  chart1DataUrl?: string | null;
  chart2DataUrl?: string | null;
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm' });
  const fontName = await loadTurkishPdfFonts(doc);
  const t = (val: string) => (fontName === 'helvetica' ? transliterateForHelvetica(val) : val);

  doc.setFontSize(15);
  doc.setTextColor(0, 0, 0);
  doc.text(t(params.header1), 105, 15, { align: 'center' });
  doc.setFontSize(13);
  doc.text(t(params.header2), 105, 22, { align: 'center' });
  doc.setDrawColor(0, 0, 0);
  doc.line(14, 27, 196, 27);

  autoTable(doc, {
    startY: 34,
    margin: { left: 20, right: 20 },
    styles: { fontSize: 10, cellPadding: 3, font: fontName },
    body: [
      [
        t('Öğrenci Sayısı'),
        `${params.summary.totalStudents} (Giren: ${params.summary.attendingCount})`,
      ],
      [
        'Ortalama',
        `${params.summary.averageScore.toFixed(2)} (%${params.summary.averagePercentage.toFixed(2)})`,
      ],
      [
        t('Başarı Oranı'),
        t(`%${params.summary.successPercentage.toFixed(2)} (${params.summary.successCount} Kişi)`),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [124, 58, 237] },
  });

  const lastTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 70;
  const finalY = lastTableY + 10;
  doc.text(t('Kazanım Analizi'), 20, finalY);

  const qBody = params.summary.questionStats
    .filter((q) => q.maxScore > 0)
    .map((q) => [
      `${q.questionIndex + 1}`,
      t(q.outcomeText || '-'),
      `${q.average.toFixed(2)} / ${q.maxScore}`,
      `%${q.percentage.toFixed(1)}`,
    ]);

  autoTable(doc, {
    startY: finalY + 5,
    head: [[t('No'), t('Kazanım'), t('Ortalama'), t('Başarı %')]],
    body: qBody,
    margin: { left: 20, right: 20 },
    styles: { fontSize: 8, font: fontName },
    headStyles: { fillColor: [124, 58, 237] },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const val = parseFloat(String(data.cell.raw || '0').replace('%', ''));
        data.cell.styles.textColor =
          val >= params.summary.passThreshold ? [22, 101, 52] : [220, 38, 38];
      }
    },
  });

  let yPos =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? finalY + 30) +
    10;
  if (params.chart1DataUrl || params.chart2DataUrl) {
    if (yPos + 60 > 280) {
      doc.addPage();
      yPos = 20;
    }
    if (params.chart1DataUrl) {
      try {
        doc.addImage(params.chart1DataUrl, 'PNG', 15, yPos, 85, 50);
      } catch {
        // Grafik yoksa devam et
      }
    }
    if (params.chart2DataUrl) {
      try {
        doc.addImage(
          params.chart2DataUrl,
          'PNG',
          params.chart1DataUrl ? 110 : 15,
          yPos,
          85,
          50
        );
      } catch {
        // Grafik yoksa devam et
      }
    }
  }

  doc.addPage();
  doc.text(t('Öğrenci Listesi'), 20, 20);
  const sBody = params.students.map((s, idx) => {
    const isSuccess =
      params.summary.maxTotalScore > 0 &&
      (s.totalScore / params.summary.maxTotalScore) * 100 >= params.summary.passThreshold;
    return [
      idx + 1,
      s.studentNo,
      t(s.fullName),
      ...params.questions.map((q) => (s.isAbsent ? '-' : s.scores[q.questionIndex] ?? 0)),
      s.isAbsent ? '-' : s.totalScore,
      t(s.isAbsent ? 'GİRMEDİ' : isSuccess ? 'BAŞARILI' : 'BAŞARISIZ'),
    ];
  });
  const head = [
    t('Sıra'),
    'No',
    'Ad Soyad',
    ...params.questions.map((q) => `${q.questionIndex + 1}`),
    'Top',
    'Drm',
  ];

  autoTable(doc, {
    startY: 25,
    head: [head],
    body: sBody,
    styles: { fontSize: 8, font: fontName, halign: 'center' },
    headStyles: { fillColor: [124, 58, 237] },
  });

  let signY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100) + 20;
  if (signY + 30 > 280) {
    doc.addPage();
    signY = 20;
  }

  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);
  if (params.singleSignMode) {
    doc.text(t(params.teacherSign), 160, signY, { align: 'center' });
    doc.text(t('Ders Öğretmeni'), 160, signY + 5, { align: 'center' });
  } else {
    doc.text(t(params.teacherSign), 50, signY, { align: 'center' });
    doc.text(t('Ders Öğretmeni'), 50, signY + 5, { align: 'center' });
    doc.text(t(params.managerSign), 160, signY, { align: 'center' });
    doc.text(t('Okul Müdürü'), 160, signY + 5, { align: 'center' });
  }

  doc.save(params.filename);
}

export async function exportAnalysisToDocx(params: {
  header1: string;
  header2: string;
  teacherSign: string;
  managerSign: string;
  singleSignMode: boolean;
  filename: string;
  summary: ExamAnalysisSummary;
  questions: ExamQuestionInput[];
  students: ExamStudentInput[];
  chart1DataUrl?: string | null;
  chart2DataUrl?: string | null;
}): Promise<void> {
  const titleSection = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: params.header1.toLocaleUpperCase('tr-TR'),
          font: 'Times New Roman',
          bold: true,
          size: 28,
          color: '000000',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 300 },
      children: [
        new TextRun({
          text: params.header2.toLocaleUpperCase('tr-TR'),
          font: 'Times New Roman',
          bold: true,
          size: 22,
          color: '000000',
        }),
      ],
    }),
  ];

  const statsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: 'f3f4f6' },
            children: [new Paragraph({ children: [new TextRun({ text: 'Öğrenci Sayısı', bold: true })] })],
          }),
          new TableCell({
            children: [
              new Paragraph(`${params.summary.totalStudents} (Giren: ${params.summary.attendingCount})`),
            ],
          }),
          new TableCell({
            shading: { fill: 'f3f4f6' },
            children: [new Paragraph({ children: [new TextRun({ text: 'Sınıf Ortalaması', bold: true })] })],
          }),
          new TableCell({
            children: [new Paragraph(params.summary.averageScore.toFixed(2))],
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: 'f3f4f6' },
            children: [new Paragraph({ children: [new TextRun({ text: 'Başarı Oranı', bold: true })] })],
          }),
          new TableCell({
            children: [new Paragraph(`%${params.summary.successPercentage.toFixed(2)}`)],
          }),
          new TableCell({
            shading: { fill: 'f3f4f6' },
            children: [new Paragraph({ children: [new TextRun({ text: 'Başarılı Öğrenci', bold: true })] })],
          }),
          new TableCell({
            children: [new Paragraph(`${params.summary.successCount} Kişi`)],
          }),
        ],
      }),
    ],
  });

  const objRows = [
    new TableRow({
      children: ['Soru', 'Kazanım', 'Max Puan', 'Ortalama', 'Başarı %'].map(
        (t) =>
          new TableCell({
            shading: { fill: '7C3AED' },
            children: [
              new Paragraph({ children: [new TextRun({ text: t, bold: true, color: 'ffffff' })] }),
            ],
          })
      ),
    }),
    ...params.summary.questionStats
      .filter((q) => q.maxScore > 0)
      .map(
        (q) =>
          new TableRow({
            children: [
              new TableCell({ children: [new Paragraph(String(q.questionIndex + 1))] }),
              new TableCell({ children: [new Paragraph(q.outcomeText || '-')] }),
              new TableCell({ children: [new Paragraph(String(q.maxScore))] }),
              new TableCell({ children: [new Paragraph(q.average.toFixed(2))] }),
              new TableCell({
                shading: { fill: q.percentage >= params.summary.passThreshold ? 'dcfce7' : 'fee2e2' },
                children: [new Paragraph(`%${q.percentage.toFixed(1)}`)],
              }),
            ],
          })
      ),
  ];

  const objectiveTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: objRows,
  });

  const chartParagraphs: Paragraph[] = [];
  for (const dataUrl of [params.chart1DataUrl, params.chart2DataUrl]) {
    if (!dataUrl) continue;
    try {
      chartParagraphs.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 200 },
          children: [
            new ImageRun({
              data: base64ToUint8Array(dataUrl),
              transformation: { width: 480, height: 240 },
              type: 'png',
            }),
          ],
        })
      );
    } catch {
      // Grafik dönüştürülemezse atla
    }
  }

  const sHeaderRow = new TableRow({
    children: [
      new TableCell({
        shading: { fill: 'e5e7eb' },
        children: [new Paragraph({ children: [new TextRun({ text: 'No', bold: true })] })],
      }),
      new TableCell({
        shading: { fill: 'e5e7eb' },
        children: [new Paragraph({ children: [new TextRun({ text: 'Ad Soyad', bold: true })] })],
      }),
      ...params.questions.map(
        (q) =>
          new TableCell({
            shading: { fill: 'e5e7eb' },
            children: [
              new Paragraph({
                children: [new TextRun({ text: `S${q.questionIndex + 1}`, bold: true, size: 20 })],
              }),
            ],
          })
      ),
      new TableCell({
        shading: { fill: 'e5e7eb' },
        children: [new Paragraph({ children: [new TextRun({ text: 'Top', bold: true })] })],
      }),
      new TableCell({
        shading: { fill: 'e5e7eb' },
        children: [new Paragraph({ children: [new TextRun({ text: 'Drm', bold: true })] })],
      }),
    ],
  });

  const sBodyRows = params.students.map((s) => {
    const isSuccess =
      params.summary.maxTotalScore > 0 &&
      (s.totalScore / params.summary.maxTotalScore) * 100 >= params.summary.passThreshold;
    const statusText = s.isAbsent ? 'GİRMEDİ' : isSuccess ? 'BAŞARILI' : 'BAŞARISIZ';
    const statusColor = s.isAbsent ? 'FFFFFF' : isSuccess ? 'd1fae5' : 'fee2e2';

    return new TableRow({
      children: [
        new TableCell({ children: [new Paragraph(s.studentNo)] }),
        new TableCell({ children: [new Paragraph(s.fullName)] }),
        ...params.questions.map((q) => {
          const val = s.isAbsent ? '-' : String(s.scores[q.questionIndex] ?? 0);
          return new TableCell({ children: [new Paragraph(val)] });
        }),
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: s.isAbsent ? '-' : String(s.totalScore), bold: true })],
            }),
          ],
        }),
        new TableCell({
          shading: { fill: statusColor },
          children: [new Paragraph(statusText)],
        }),
      ],
    });
  });

  const studentTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [sHeaderRow, ...sBodyRows],
  });

  const signTable = buildSignatureTable(
    params.teacherSign,
    params.managerSign,
    'Ders Öğretmeni',
    params.singleSignMode
  );

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
        children: [
          ...titleSection,
          new Paragraph({ text: 'Genel İstatistikler', heading: 'Heading2' }),
          statsTable,
          new Paragraph({
            text: 'Kazanım Bazlı Analiz',
            heading: 'Heading2',
            spacing: { before: 400 },
          }),
          objectiveTable,
          ...chartParagraphs,
          new Paragraph({
            text: 'Öğrenci Sonuç Listesi',
            heading: 'Heading2',
            pageBreakBefore: true,
          }),
          studentTable,
          new Paragraph({ text: '', spacing: { before: 800 } }),
          signTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, params.filename);
}

export async function exportScaleFormToDocx(params: {
  mainTitle: string;
  subTitle: string;
  teacherSign: string;
  managerSign: string;
  teacherRoleLabel?: string;
  singleSignMode: boolean;
  filename: string;
  groupHeaders: Array<{ title: string; colSpan: number; fill?: string }>;
  criteriaHeaders: string[];
  rows: Array<{
    seq: number;
    studentNo: string;
    fullName: string;
    scores: number[];
    totalScore: number;
  }>;
}): Promise<void> {
  const headerRow1 = new TableRow({
    children: [
      new TableCell({
        rowSpan: 2,
        verticalAlign: 'center',
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: 'SIRA', font: 'Calibri', size: 16, bold: true })],
          }),
        ],
      }),
      new TableCell({
        rowSpan: 2,
        verticalAlign: 'center',
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: 'NO', font: 'Calibri', size: 16, bold: true })],
          }),
        ],
      }),
      new TableCell({
        rowSpan: 2,
        verticalAlign: 'center',
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: 'ADI SOYADI', font: 'Calibri', size: 16, bold: true })],
          }),
        ],
      }),
      ...params.groupHeaders.map(
        (g) =>
          new TableCell({
            columnSpan: g.colSpan,
            shading: { fill: g.fill || 'F3F4F6' },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: g.title, font: 'Calibri', size: 14, bold: true })],
              }),
            ],
          })
      ),
      new TableCell({
        rowSpan: 2,
        verticalAlign: 'center',
        shading: { fill: 'FEF3C7' },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: 'PUAN', font: 'Calibri', size: 16, bold: true })],
          }),
        ],
      }),
    ],
  });

  const headerRow2 = new TableRow({
    height: { value: 2800, rule: HeightRule.ATLEAST },
    children: params.criteriaHeaders.map(
      (text) =>
        new TableCell({
          textDirection: TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT,
          verticalAlign: 'center',
          children: [
            new Paragraph({
              alignment: AlignmentType.LEFT,
              children: [new TextRun({ text, font: 'Calibri', size: 16 })],
            }),
          ],
        })
    ),
  });

  const dataRows = params.rows.map((r) => {
    const score = r.totalScore || 0;
    const color =
      score < 50 ? 'FEE2E2' : score < 70 ? 'FEF3C7' : score < 85 ? 'DBEAFE' : 'DCFCE7';

    return new TableRow({
      children: [
        new TableCell({
          children: [
            new Paragraph({ children: [new TextRun({ text: String(r.seq), font: 'Calibri', size: 16 })] }),
          ],
        }),
        new TableCell({
          children: [
            new Paragraph({ children: [new TextRun({ text: r.studentNo, font: 'Calibri', size: 16 })] }),
          ],
        }),
        new TableCell({
          children: [
            new Paragraph({ children: [new TextRun({ text: r.fullName, font: 'Calibri', size: 16 })] }),
          ],
        }),
        ...params.criteriaHeaders.map(
          (_, idx) =>
            new TableCell({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: String(r.scores[idx] ?? 0), font: 'Calibri', size: 16 }),
                  ],
                }),
              ],
            })
        ),
        new TableCell({
          shading: { fill: color },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({ text: String(score), font: 'Calibri', size: 16, bold: true }),
              ],
            }),
          ],
        }),
      ],
    });
  });

  const signTable = buildSignatureTable(
    params.teacherSign,
    params.managerSign,
    params.teacherRoleLabel || 'Ders Öğretmeni',
    params.singleSignMode
  );

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 567, bottom: 567, left: 567, right: 567 } } },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: params.mainTitle.toLocaleUpperCase('tr-TR'),
                font: 'Calibri',
                size: 24,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: params.subTitle.toLocaleUpperCase('tr-TR'),
                font: 'Calibri',
                size: 20,
                bold: true,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            columnWidths: [
              300,
              400,
              2400,
              ...Array<number>(params.criteriaHeaders.length).fill(450),
              500,
            ],
            rows: [headerRow1, headerRow2, ...dataRows],
          }),
          new Paragraph({ text: '', spacing: { before: 400 } }),
          signTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, params.filename);
}

export async function exportTymmReportToDocx(params: {
  header1: string;
  header2: string;
  teacherSign: string;
  managerSign: string;
  singleSignMode: boolean;
  filename: string;
  questions: ExamQuestionInput[];
  students: ExamStudentInput[];
}): Promise<void> {
  const activeQuestions = params.questions.filter((q) => q.maxScore > 0);

  const headerRow1 = new TableRow({
    children: [
      new TableCell({
        rowSpan: 2,
        verticalAlign: 'center',
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: 'NO', font: 'Calibri', size: 16, bold: true })],
          }),
        ],
      }),
      new TableCell({
        rowSpan: 2,
        verticalAlign: 'center',
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: 'ADI SOYADI', font: 'Calibri', size: 16, bold: true })],
          }),
        ],
      }),
      ...activeQuestions.map(
        (q) =>
          new TableCell({
            textDirection: TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT,
            verticalAlign: 'center',
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                children: [
                  new TextRun({
                    text: q.outcomeText || 'Kazanım Yok',
                    font: 'Calibri',
                    size: 16,
                  }),
                ],
              }),
            ],
          })
      ),
    ],
  });

  const headerRow2 = new TableRow({
    children: activeQuestions.map(
      (q) =>
        new TableCell({
          shading: { fill: 'F3F4F6' },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({ text: `S${q.questionIndex + 1}`, font: 'Calibri', size: 16, bold: true }),
              ],
            }),
          ],
        })
    ),
  });

  const bodyRows = params.students.map(
    (st) =>
      new TableRow({
        children: [
          new TableCell({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: st.studentNo, font: 'Calibri', size: 16 })],
              }),
            ],
          }),
          new TableCell({
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: st.isAbsent ? `${st.fullName} (GİRMEDİ)` : st.fullName,
                    font: 'Calibri',
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
          ...activeQuestions.map((q) => {
            if (st.isAbsent) {
              return new TableCell({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: '-', font: 'Calibri', size: 16 })],
                  }),
                ],
              });
            }
            const lvl = calculateTymmLevel(st.scores[q.questionIndex] ?? 0, q.maxScore);
            const fill =
              lvl === 1
                ? 'FEE2E2'
                : lvl === 2
                  ? 'FEF3C7'
                  : lvl === 3
                    ? 'DBEAFE'
                    : lvl === 4
                      ? 'DCFCE7'
                      : 'FFFFFF';
            return new TableCell({
              shading: { fill },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: String(lvl), font: 'Calibri', size: 16, bold: true }),
                  ],
                }),
              ],
            });
          }),
        ],
      })
  );

  const signTable = buildSignatureTable(
    params.teacherSign,
    params.managerSign,
    'Ders Öğretmeni',
    params.singleSignMode
  );

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 567, bottom: 567, left: 567, right: 567 } } },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: params.header1.toLocaleUpperCase('tr-TR'),
                font: 'Calibri',
                size: 24,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: params.header2.toLocaleUpperCase('tr-TR'),
                font: 'Calibri',
                size: 20,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: 'Ölçek: 1 (%0–24), 2 (%25–49), 3 (%50–74), 4 (%75–100)',
                font: 'Calibri',
                size: 16,
                italics: true,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow1, headerRow2, ...bodyRows],
          }),
          new Paragraph({ text: '', spacing: { before: 400 } }),
          signTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, params.filename);
}
