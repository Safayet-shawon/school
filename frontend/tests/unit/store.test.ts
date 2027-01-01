// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createDataset } from '@/mocks/data/seed';
import { changeDataset, readDataset, setStorage } from '@/mocks/data/store';
import { memoryStorage } from '@/mocks/data/storage';
import { testBrowser } from './mock-api';

describe('the records a request works with', () => {
  it('are a copy of its own, list by list', () => {
    setStorage(memoryStorage());
    const first = readDataset(testBrowser, 'rajarbag');
    expect(first.students).toBe(first.students);
    first.students[0]!.id = 'changed';
    first.invoices = [];
    const next = readDataset(testBrowser, 'rajarbag');
    expect(next.students[0]!.id).not.toBe('changed');
    expect(next.invoices.length).toBeGreaterThan(0);
    expect(first.invoices).toEqual([]);
  });

  it('are all there when they are saved, also the lists nobody read', () => {
    setStorage(memoryStorage());
    changeDataset(testBrowser, 'rajarbag', (data) => {
      data.students[0]!.id = 'changed';
    });
    const expected = createDataset('rajarbag');
    expected.students[0]!.id = 'changed';
    expect(readDataset(testBrowser, 'rajarbag')).toEqual(JSON.parse(JSON.stringify(expected)));
  });
});
