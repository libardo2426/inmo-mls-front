import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agencyDetailFixture, brokerMeFixture, meFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.onboarding;

function backend(agencyStatus: string | null) {
  server.use(
    http.get('*/v1/me', () => {
      if (agencyStatus === null) return HttpResponse.json(meFixture({ membership: null }));
      const me = brokerMeFixture({
        permissions: {
          'agency.read': 'agency',
          'agency.update': 'agency',
          'agency.resubmit': 'agency',
        },
      });
      return HttpResponse.json({ ...me, membership: { ...me.membership, agencyStatus } });
    }),
    http.get('*/v1/agencies/:id', () =>
      HttpResponse.json(
        agencyDetailFixture({ status: agencyStatus, reviewReason: 'Falta el RUT' }),
      ),
    ),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
}

describe('accesibilidad de onboarding', () => {
  it.each([
    ['/registrar-inmobiliaria', null, t.register.title, t.form.tradeName],
    ['/inmobiliaria-inactiva/corregir', 'changes_requested', t.edit.title, t.form.tradeName],
  ])('%s: un único h1 y campos con etiqueta', async (path, status, title, firstField) => {
    backend(status);
    const { container } = mountApp(path);
    await screen.findByLabelText(firstField);
    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent(title);
    for (const input of container.querySelectorAll('input')) {
      expect(input.labels?.[0]?.textContent ?? '').not.toBe('');
    }
    expect(screen.getByRole('button', { name: t.form.municipality })).toBeInTheDocument();
  });

  it('estado devuelto: un único h1 y acciones con nombre', async () => {
    backend('changes_requested');
    mountApp('/inmobiliaria-inactiva');
    expect(await screen.findByText('Falta el RUT')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: t.application.edit })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.application.resubmit })).toBeInTheDocument();
  });

  it('un envío incompleto lleva el foco al primer campo inválido, con su mensaje asociado', async () => {
    backend(null);
    mountApp('/registrar-inmobiliaria');
    await screen.findByLabelText(t.form.tradeName);
    await userEvent.click(screen.getByRole('button', { name: t.register.submit }));
    const field = screen.getByLabelText(t.form.tradeName);
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAccessibleDescription(t.form.invalid.required);
  });
});
