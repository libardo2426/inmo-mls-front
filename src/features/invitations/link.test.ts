import { describe, expect, it } from 'vitest';
import { tokenFromLink } from './link';

describe('tokenFromLink', () => {
  it.each([
    ['https://app.test/invitaciones/aceptar#token=abc', 'abc'],
    ['  https://app.test/invitaciones/aceptar#token=abc  ', 'abc'],
    ['http://app.localtest.me:5173/invitaciones/aceptar#token=x-1', 'x-1'],
    ['', null],
    ['hola', null],
    ['https://app.test/otra#token=abc', null],
    ['https://app.test/invitaciones/aceptar', null],
    ['https://app.test/invitaciones/aceptar#token=', null],
  ])('%j → %j', (raw, expected) => {
    expect(tokenFromLink(raw)).toBe(expected);
  });
});
