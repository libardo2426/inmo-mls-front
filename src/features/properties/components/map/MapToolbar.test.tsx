import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import { MapToolbar } from './MapToolbar';

const m = es.properties.map;
const BOX = { minLon: -75.5, minLat: 6.1, maxLon: -75.4, maxLat: 6.3 };
const base = {
  moved: false,
  bounds: BOX,
  hasZone: false,
  hiddenCount: 0,
  onSearchArea: vi.fn(),
  onClearArea: vi.fn(),
};

describe('MapToolbar', () => {
  it('«Buscar en esta zona» solo aparece tras mover el mapa', () => {
    const { rerender } = render(<MapToolbar {...base} />);
    expect(screen.queryByRole('button', { name: m.searchArea })).not.toBeInTheDocument();
    rerender(<MapToolbar {...base} moved />);
    expect(screen.getByRole('button', { name: m.searchArea })).toBeVisible();
  });

  it('al pulsarlo llama con el bbox formateado a 5 decimales', async () => {
    const onSearchArea = vi.fn();
    render(
      <MapToolbar
        {...base}
        moved
        bounds={{ minLon: -75.123456789, minLat: 6.1, maxLon: -75.0, maxLat: 6.3 }}
        onSearchArea={onSearchArea}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: m.searchArea }));
    expect(onSearchArea).toHaveBeenCalledWith('-75.12346,6.1,-75,6.3');
  });

  it('un área diminuta que no da un bbox válido no ofrece buscar', () => {
    render(
      <MapToolbar
        {...base}
        moved
        bounds={{ minLon: 1.000001, minLat: 1, maxLon: 1.000002, maxLat: 2 }}
      />,
    );
    expect(screen.queryByRole('button', { name: m.searchArea })).not.toBeInTheDocument();
    expect(screen.getByText(m.areaTooSmall)).toBeVisible();
  });

  it('«Quitar zona» solo con una zona activa', async () => {
    const onClearArea = vi.fn();
    const { rerender } = render(<MapToolbar {...base} />);
    expect(screen.queryByRole('button', { name: m.clearArea })).not.toBeInTheDocument();
    rerender(<MapToolbar {...base} hasZone onClearArea={onClearArea} />);
    await userEvent.click(screen.getByRole('button', { name: m.clearArea }));
    expect(onClearArea).toHaveBeenCalledOnce();
  });

  it('avisa de los inmuebles sin ubicación pública', () => {
    render(<MapToolbar {...base} hiddenCount={3} />);
    expect(screen.getByText(m.hidden(3))).toBeVisible();
  });
});
