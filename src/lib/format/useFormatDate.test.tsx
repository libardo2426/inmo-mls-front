import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { MeContext } from '@/lib/permissions/context';
import { meFixture } from '@/test/fixtures';
import { useFormatDate } from './useFormatDate';

const iso = '2026-03-04T03:00:00Z';

describe('useFormatDate', () => {
  it('con sesión usa el locale y la zona de me.config', () => {
    const me = meFixture({ config: { ...meFixture().config, locale: 'en-US', timezone: 'UTC' } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MeContext.Provider value={me}>{children}</MeContext.Provider>
    );
    const { result } = renderHook(() => useFormatDate(), { wrapper });
    expect(result.current(iso)).toBe('03/04/2026');
  });

  it('sin sesión (p. ej. aceptar una invitación) no lanza y formatea con el navegador', () => {
    const { result } = renderHook(() => useFormatDate());
    expect(result.current(iso)).toMatch(/2026/);
  });
});
