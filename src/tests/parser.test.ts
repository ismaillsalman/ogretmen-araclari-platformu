import { describe, expect, it } from 'vitest';
import { decodeCsvBuffer, parseStudentLines } from '../core/utils/studentParser';

describe('Student Parser', () => {
  it('supports tab, space, comma, semicolon, name-only and 3-column e-Okul lines', () => {
    const raw = [
      'Öğrenci No\tÖğrencinin Adı Soyadı',
      '101\tAhmet Yılmaz',
      '102 Ayşe Demir',
      '103, Mehmet Kaya',
      '104; Zeynep Şahin',
      '1\t105\tFatma Çelik',
      '2 106 İbrahim Öztürk',
      'Yağmur Güneş',
      '',
    ].join('\n');

    const res = parseStudentLines(raw, []);
    expect(res.skippedHeader).toBe(true);
    expect(res.summary).toEqual({
      total: 7,
      valid: 7,
      duplicate: 0,
      error: 0,
    });
    expect(res.rows.map((r) => [r.studentNo, r.fullName, r.status])).toEqual([
      ['101', 'Ahmet Yılmaz', 'valid'],
      ['102', 'Ayşe Demir', 'valid'],
      ['103', 'Mehmet Kaya', 'valid'],
      ['104', 'Zeynep Şahin', 'valid'],
      ['105', 'Fatma Çelik', 'valid'],
      ['106', 'İbrahim Öztürk', 'valid'],
      ['', 'Yağmur Güneş', 'valid'],
    ]);
  });

  it('flags empty names and duplicate student numbers (in-batch and existing)', () => {
    const raw = [
      '101\tAli Veli',
      '101\tTekrar Liste',
      '200\tMevcut Sınıf Öğrencisi',
      '305\t',
      '404',
    ].join('\n');

    const res = parseStudentLines(raw, ['200', '201']);
    expect(res.skippedHeader).toBe(false);
    expect(res.summary).toEqual({
      total: 5,
      valid: 1,
      duplicate: 2,
      error: 2,
    });

    expect(res.rows[0].status).toBe('valid');
    expect(res.rows[1].status).toBe('duplicate');
    expect(res.rows[1].dupBatch).toBe(true);
    expect(res.rows[2].status).toBe('duplicate');
    expect(res.rows[2].dupExisting).toBe(true);
    expect(res.rows[3].status).toBe('error');
    expect(res.rows[4].status).toBe('error');
  });

  it('decodes UTF-8 with BOM and Windows-1254 Turkish CSV bytes', () => {
    const utf8Str = '\uFEFF101;Çağrı Şimşek İğde\n102;Ümit Özgür';
    const utf8Bytes = new TextEncoder().encode(utf8Str);
    expect(decodeCsvBuffer(utf8Bytes)).toBe('101;Çağrı Şimşek İğde\n102;Ümit Özgür');

    const win1254Bytes = new Uint8Array([
      0x31, 0x30, 0x35, 0x3b, // "105;"
      0xdd, 0x73, 0x6d, 0x61, 0x69, 0x6c, 0x20, // "İsmail "
      0xc7, 0x61, 0xf0, 0x72, 0xfd, // "Çağrı"
      0x20, 0xde, 0xfc, 0x6b, 0x72, 0xfc, 0xf6, // " Şükrüö"
    ]);
    expect(decodeCsvBuffer(win1254Bytes)).toBe('105;İsmail Çağrı Şükrüö');
  });
});
