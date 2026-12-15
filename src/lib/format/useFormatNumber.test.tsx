import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { MeContext } from '@/lib/permissions/context';
import { meFixture } from '@/test/fixtures';
import { useFormatNumber } from './useFormatNumber';

describe('useFormatNumber', () => {
  it.each([
    ['es-CO', '12.345'],
    ['en-US', '12,345'],
  ])('con locale %s formatea 12345 como %s', (locale, expected) => {
    const me = meFixture({ config: { ...meFixture().config, locale } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MeContext.Provider value={me}>{children}</MeContext.Provider>
    );
    const { result } = renderHook(() => useFormatNumber(), { wrapper });
    expect(result.current(12345)).toBe(expected);
  });
});
