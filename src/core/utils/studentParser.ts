/**
 * Toplu öğrenci listesi ayrıştırıcısı ve CSV karakter kodlaması çözücüsü.
 * Excel, Word, e-Okul ve düz metin yapıştırmalarını destekler.
 */

export interface ParsedStudentRow {
  lineNumber: number;
  studentNo: string;
  fullName: string;
  status: 'valid' | 'duplicate' | 'error';
  messages: string[];
  dupBatch: boolean;
  dupExisting: boolean;
}

export interface ParseStudentsResult {
  rows: ParsedStudentRow[];
  skippedHeader: boolean;
  summary: {
    total: number;
    valid: number;
    duplicate: number;
    error: number;
  };
  sheetNames?: string[];
  selectedSheetIndex?: number;
}

function normalizeSpace(str: string): string {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function isDigitsOnly(str: string): boolean {
  return /^\d+$/.test(String(str || '').trim());
}

function isLikelyStudentNo(str: string): boolean {
  const s = String(str || '').trim();
  return /^\d{1,12}$/.test(s) || /^[A-Za-z0-9]{1,4}[-/]\d{1,10}$/.test(s);
}

function isHeaderRow(cells: string[]): boolean {
  const joined = cells
    .map((c) => normalizeSpace(c).toLocaleLowerCase('tr-TR'))
    .join(' | ');

  if (!joined) {
    return false;
  }

  const exactHeaderPhrases = [
    'öğrenci no',
    'ogrenci no',
    'öğrencinin adı soyadı',
    'ogrencinin adi soyadi',
    'adı soyadı',
    'adi soyadi',
    'ad soyad',
    'sıra no',
    'sira no',
    'numara',
    'okul no',
  ];

  for (const phrase of exactHeaderPhrases) {
    if (joined.includes(phrase)) {
      return true;
    }
  }

  if (cells.length >= 2) {
    const c0 = normalizeSpace(cells[0]).toLocaleLowerCase('tr-TR');
    const c1 = normalizeSpace(cells[1]).toLocaleLowerCase('tr-TR');
    if (
      (c0 === 'no' || c0 === 'numara') &&
      (c1 === 'ad' || c1 === 'isim' || c1 === 'öğrenci' || c1 === 'ogrenci')
    ) {
      return true;
    }
  }

  return false;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  if (delimiter === ',' || delimiter === ';') {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  return line.split(delimiter).map((part) => part.trim());
}

function extractFromSingleString(text: string): { studentNo: string; fullName: string } {
  const trimmed = normalizeSpace(text);
  if (!trimmed) {
    return { studentNo: '', fullName: '' };
  }

  const tokens = trimmed.split(' ');
  if (tokens.length === 1) {
    if (isLikelyStudentNo(tokens[0])) {
      return { studentNo: tokens[0], fullName: '' };
    }
    return { studentNo: '', fullName: tokens[0] };
  }

  if (tokens.length >= 3 && isDigitsOnly(tokens[0]) && isDigitsOnly(tokens[1])) {
    return {
      studentNo: tokens[1],
      fullName: tokens.slice(2).join(' '),
    };
  }

  if (isLikelyStudentNo(tokens[0])) {
    return {
      studentNo: tokens[0],
      fullName: tokens.slice(1).join(' '),
    };
  }

  return {
    studentNo: '',
    fullName: trimmed,
  };
}

function extractFromColumns(cols: string[]): { studentNo: string; fullName: string } {
  const cleanCols = cols.slice();
  while (cleanCols.length > 1 && cleanCols[cleanCols.length - 1] === '') {
    cleanCols.pop();
  }

  if (cleanCols.length === 1) {
    return extractFromSingleString(cleanCols[0]);
  }

  if (cleanCols.length >= 3 && isDigitsOnly(cleanCols[0]) && isLikelyStudentNo(cleanCols[1])) {
    return {
      studentNo: cleanCols[1].trim(),
      fullName: normalizeSpace(cleanCols.slice(2).filter(Boolean).join(' ')),
    };
  }

  if (cleanCols.length >= 2) {
    const first = cleanCols[0].trim();
    const restName = normalizeSpace(cleanCols.slice(1).filter(Boolean).join(' '));
    if (first === '' || isLikelyStudentNo(first)) {
      return {
        studentNo: first,
        fullName: restName,
      };
    }
    return {
      studentNo: '',
      fullName: normalizeSpace(cleanCols.filter(Boolean).join(' ')),
    };
  }

  return { studentNo: '', fullName: '' };
}

function parseSingleLine(rawLine: string) {
  if (rawLine.includes('\t')) {
    const cols = splitDelimitedLine(rawLine, '\t');
    return { cols, parsed: extractFromColumns(cols) };
  }
  if (rawLine.includes(';')) {
    const cols = splitDelimitedLine(rawLine, ';');
    return { cols, parsed: extractFromColumns(cols) };
  }
  if (rawLine.includes(',')) {
    const cols = splitDelimitedLine(rawLine, ',');
    return { cols, parsed: extractFromColumns(cols) };
  }
  const spaceTokens = normalizeSpace(rawLine).split(' ');
  return {
    cols: spaceTokens,
    parsed: extractFromSingleString(rawLine),
  };
}

export function parseStudentLines(
  rawText: string,
  existingStudentNos: string[] = []
): ParseStudentsResult {
  const existingSet = new Set<string>();
  for (const existing of existingStudentNos) {
    const no = String(existing || '').trim();
    if (no) existingSet.add(no);
  }

  const lines = String(rawText || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  const rows: ParsedStudentRow[] = [];
  const seenInBatch = new Set<string>();
  let skippedHeader = false;
  let checkedFirstNonEmpty = false;

  let validCount = 0;
  let duplicateCount = 0;
  let errorCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    if (!rawLine || !rawLine.trim()) {
      continue;
    }

    const result = parseSingleLine(rawLine);

    if (!checkedFirstNonEmpty) {
      checkedFirstNonEmpty = true;
      if (isHeaderRow(result.cols)) {
        skippedHeader = true;
        continue;
      }
    }

    const studentNo = result.parsed.studentNo;
    const fullName = result.parsed.fullName;
    const messages: string[] = [];
    let status: ParsedStudentRow['status'] = 'valid';
    let dupBatch = false;
    let dupExisting = false;

    if (!fullName) {
      status = 'error';
      messages.push('Ad soyad boş olamaz');
      errorCount++;
    } else if (studentNo) {
      dupBatch = seenInBatch.has(studentNo);
      dupExisting = existingSet.has(studentNo);
      if (dupBatch) messages.push('Listede tekrar eden öğrenci no');
      if (dupExisting) messages.push('Sınıfta bu numara zaten var');
      if (dupBatch || dupExisting) {
        status = 'duplicate';
        duplicateCount++;
      } else {
        validCount++;
      }
      seenInBatch.add(studentNo);
    } else {
      validCount++;
    }

    rows.push({
      lineNumber: i + 1,
      studentNo,
      fullName,
      status,
      messages,
      dupBatch,
      dupExisting,
    });
  }

  return {
    rows,
    skippedHeader,
    summary: {
      total: rows.length,
      valid: validCount,
      duplicate: duplicateCount,
      error: errorCount,
    },
  };
}

export function decodeCsvBuffer(bufferOrUint8: ArrayBuffer | Uint8Array): string {
  const bytes =
    bufferOrUint8 instanceof Uint8Array ? bufferOrUint8 : new Uint8Array(bufferOrUint8);

  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return utf8.replace(/^\uFEFF/, '');
  } catch {
    try {
      return new TextDecoder('windows-1254').decode(bytes).replace(/^\uFEFF/, '');
    } catch {
      return new TextDecoder('iso-8859-9').decode(bytes).replace(/^\uFEFF/, '');
    }
  }
}

export function compareStudentNo(a: string, b: string): number {
  return String(a || '').localeCompare(String(b || ''), 'tr-TR', { numeric: true });
}
