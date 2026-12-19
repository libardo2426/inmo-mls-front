import { describe, expect, it } from 'vitest';
import { moveTo, moveToEnd, moveToStart } from './media-order';

const ids = ['a', 'b', 'c', 'd'];

describe('media-order', () => {
  it('moveTo coloca el id en la posición pedida sin tocar el original', () => {
    expect(moveTo(ids, 'a', 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveTo(ids, 'd', 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(ids).toEqual(['a', 'b', 'c', 'd']);
  });

  it('moveTo limita el índice al rango y devuelve igual si el id no existe', () => {
    expect(moveTo(ids, 'b', 99)).toEqual(['a', 'c', 'd', 'b']);
    expect(moveTo(ids, 'c', -5)).toEqual(['c', 'a', 'b', 'd']);
    expect(moveTo(ids, 'zz', 1)).toEqual(ids);
  });

  it('moveToStart y moveToEnd', () => {
    expect(moveToStart(ids, 'c')).toEqual(['c', 'a', 'b', 'd']);
    expect(moveToEnd(ids, 'b')).toEqual(['a', 'c', 'd', 'b']);
    expect(moveToStart(ids, 'a')).toEqual(ids);
    expect(moveToEnd(ids, 'd')).toEqual(ids);
  });
});
