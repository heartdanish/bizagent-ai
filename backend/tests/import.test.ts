import { describe, it, expect } from 'vitest';
import { parseFile, previewRows, coerceRow } from '../src/services/import';
import { suggestMapping } from '../src/services/importSchemas';

describe('import preview / mapping / validation', () => {
  const csv = 'Product Code,Product Name,Selling Price,Cost Price,Stock\nSKU-1,Widget,500,300,20\nSKU-2,Gadget,900,600,\nSKU-1,Widget,500,300,20\n';
  it('parses CSV and suggests alias mapping', () => {
    const rows = parseFile(Buffer.from(csv), 'products.csv');
    expect(rows).toHaveLength(3);
    const mapping = suggestMapping('products', Object.keys(rows[0]));
    expect(mapping).toMatchObject({ sku: 'Product Code', name: 'Product Name', price: 'Selling Price', cost: 'Cost Price', stock: 'Stock' });
  });
  it('preview reports missing cells, duplicates and an explained quality score', () => {
    const rows = parseFile(Buffer.from(csv), 'products.csv');
    const preview = previewRows('products', rows);
    expect(preview.rowCount).toBe(3);
    expect(preview.duplicateRows).toBe(1);
    expect(preview.missingByColumn['Stock']).toBe(1);
    expect(preview.quality.score).toBeGreaterThan(0);
    expect(preview.quality.score).toBeLessThanOrEqual(100);
    expect(preview.quality.explanation.length).toBeGreaterThanOrEqual(3);
  });
  it('coerceRow validates required fields, numbers and sanitizes strings', () => {
    const mapping = { sku: 'sku', name: 'name', price: 'price', cost: 'cost' };
    const bad = coerceRow('products', { sku: '', name: '=HYPERLINK("x")', price: 'abc', cost: -5 }, mapping);
    expect(bad.errors.length).toBeGreaterThanOrEqual(3);
    const good = coerceRow('products', { sku: 'SKU-9', name: '=cmd', price: '1,200', cost: 700 }, mapping);
    expect(good.errors).toEqual([]);
    expect(good.values.price).toBe(1200);
    expect(good.values.name.startsWith("'")).toBe(true); // formula-injection guard
  });
  it('parses JSON and rejects unsupported types', () => {
    expect(parseFile(Buffer.from('[{"a":1}]'), 'x.json')).toEqual([{ a: 1 }]);
    expect(() => parseFile(Buffer.from('x'), 'x.exe')).toThrow(/Unsupported/);
  });
});
