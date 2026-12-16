import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { BROKER_AGENCY_ID, brokerMeFixture, invitationFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

function mountInvitations() {
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(brokerMeFixture())),
    http.get(`*/v1/agencies/${BROKER_AGENCY_ID}/invitations`, () =>
      HttpResponse.json({ items: [invitationFixture()], nextCursor: null }),
    ),
  );
  mountApp('/equipo?tab=invitaciones');
}

function accessibleName(element: Element): string {
  return element.getAttribute('aria-label') || (element.textContent ?? '').trim();
}

describe('accesibilidad de invitaciones', () => {
  it('la sección es una región con filtro, tabla y botones con nombre', async () => {
    mountInvitations();
    const region = await screen.findByRole('region', { name: es.invitations.title });
    await within(region).findByText('nuevo@demo.test');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      within(region).getByRole('combobox', { name: es.invitations.filterLabel }),
    ).toBeVisible();
    const table = within(region).getByRole('table', { name: es.invitations.caption });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(6);
    for (const button of within(table).getAllByRole('button')) {
      expect(accessibleName(button), button.outerHTML).not.toBe('');
    }
  });

  it('invitar: título, campos con etiqueta y foco de vuelta al cerrar', async () => {
    mountInvitations();
    const opener = await screen.findByRole('button', { name: es.invitations.invite.action });
    await userEvent.click(opener);
    const dialog = await screen.findByRole('dialog', { name: es.invitations.invite.title });
    expect(
      within(dialog).getByRole('textbox', { name: es.invitations.invite.email }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole('textbox', { name: es.invitations.invite.fullName }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole('combobox', { name: es.invitations.invite.role }),
    ).toBeVisible();
    await userEvent.click(
      within(dialog).getByRole('button', { name: es.invitations.invite.cancel }),
    );
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('cancelar invitación: título y foco de vuelta al cerrar', async () => {
    mountInvitations();
    const opener = await screen.findByRole('button', {
      name: es.invitations.cancelFor('nuevo@demo.test'),
    });
    await userEvent.click(opener);
    const dialog = await screen.findByRole('dialog', { name: es.invitations.cancelConfirmTitle });
    await userEvent.click(within(dialog).getByRole('button', { name: es.invitations.keep }));
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
