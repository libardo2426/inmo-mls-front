import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import { NearPointControl } from './NearPointControl';

const n = es.properties.map.near;

const base = {
  active: false,
  point: null,
  onActiveChange: vi.fn(),
  onSearchNear: vi.fn(),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('NearPointControl', () => {
  it('«Buscar cerca de un punto» activa el modo y «Cancelar» lo sale', async () => {
    const onActiveChange = vi.fn();
    const { rerender } = render(<NearPointControl {...base} onActiveChange={onActiveChange} />);
    await userEvent.click(screen.getByRole('button', { name: n.start }));
    expect(onActiveChange).toHaveBeenLastCalledWith(true);
    rerender(<NearPointControl {...base} active onActiveChange={onActiveChange} />);
    expect(screen.getByText(n.hint)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: n.cancel }));
    expect(onActiveChange).toHaveBeenLastCalledWith(false);
  });

  it('con un punto elegido, el radio por defecto es 1 km y busca con lat,lon', async () => {
    const onSearchNear = vi.fn();
    render(
      <NearPointControl
        {...base}
        active
        point={{ lat: 6.2442031, lon: -75.5812119 }}
        onSearchNear={onSearchNear}
      />,
    );
    const radius = screen.getByRole('combobox', { name: n.radius });
    expect(radius).toHaveValue('1000');
    expect(Array.from((radius as HTMLSelectElement).options).map((o) => o.text)).toEqual([
      '500 m',
      '1 km',
      '2 km',
      '5 km',
      '10 km',
    ]);
    await userEvent.click(screen.getByRole('button', { name: n.search }));
    expect(onSearchNear).toHaveBeenCalledWith('6.2442,-75.58121', 1000);
    await userEvent.selectOptions(radius, '5000');
    await userEvent.click(screen.getByRole('button', { name: n.search }));
    expect(onSearchNear).toHaveBeenLastCalledWith('6.2442,-75.58121', 5000);
  });

  it('sin punto elegido no se puede buscar aquí', () => {
    render(<NearPointControl {...base} active />);
    expect(screen.getByRole('button', { name: n.search })).toBeDisabled();
  });

  it('«Usar mi ubicación» busca con la posición del navegador y el radio elegido', async () => {
    const onSearchNear = vi.fn();
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (ok: (p: unknown) => void) =>
          ok({ coords: { latitude: 6.25, longitude: -75.56 } }),
      },
    });
    render(<NearPointControl {...base} active onSearchNear={onSearchNear} />);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: n.radius }), '2000');
    await userEvent.click(screen.getByRole('button', { name: n.useLocation }));
    expect(onSearchNear).toHaveBeenCalledWith('6.25,-75.56', 2000);
  });

  it('con el permiso denegado muestra el mensaje y no busca', async () => {
    const onSearchNear = vi.fn();
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (_ok: unknown, fail: (e: unknown) => void) => fail({ code: 1 }),
      },
    });
    render(<NearPointControl {...base} active onSearchNear={onSearchNear} />);
    await userEvent.click(screen.getByRole('button', { name: n.useLocation }));
    expect(await screen.findByRole('alert')).toHaveTextContent(n.denied);
    expect(onSearchNear).not.toHaveBeenCalled();
    // El modo punto sigue disponible: se puede elegir con un clic.
    expect(screen.getByText(n.hint)).toBeVisible();
  });

  it('sin geolocalización en el navegador lo dice', async () => {
    vi.stubGlobal('navigator', {});
    render(<NearPointControl {...base} active />);
    await userEvent.click(screen.getByRole('button', { name: n.useLocation }));
    expect(await screen.findByRole('alert')).toHaveTextContent(n.unavailable);
  });
});
