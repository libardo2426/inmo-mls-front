import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/http';
import { ActionDialog, type ActionDialogProps } from './ActionDialog';

function setup(overrides: Partial<ActionDialogProps> = {}) {
  const onSubmit = vi.fn();
  const onOpenChange = vi.fn();
  const props: ActionDialogProps = {
    open: true,
    onOpenChange,
    title: 'Título',
    description: 'Descripción',
    submitLabel: 'Enviar',
    cancelLabel: 'Cancelar',
    text: { label: 'Motivo', help: 'Hasta 10', max: 10 },
    isPending: false,
    error: null,
    errorText: () => null,
    onSubmit,
    ...overrides,
  };
  const view = render(<ActionDialog {...props} />);
  return { onSubmit, onOpenChange, props, ...view };
}
const submit = () => screen.getByRole('button', { name: 'Enviar' });
const field = () => screen.getByRole('textbox', { name: 'Motivo' });

describe('ActionDialog', () => {
  it.each(['', '     '])('no envía con texto %j', async (value) => {
    setup();
    if (value) await userEvent.type(field(), value);
    expect(submit()).toBeDisabled();
  });

  it('no envía con más de max caracteres', async () => {
    setup();
    await userEvent.type(field(), 'x'.repeat(10));
    expect(submit()).toBeEnabled();
    await userEvent.type(field(), 'x');
    expect(submit()).toBeDisabled();
  });

  it('con confirmName deshabilita hasta escribir el nombre sin importar mayúsculas ni acentos', async () => {
    setup({ text: undefined, confirmName: { label: 'Nombre', expected: 'Medellín Hogar' } });
    expect(submit()).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: 'Nombre' }), 'otro');
    expect(submit()).toBeDisabled();
    await userEvent.clear(screen.getByRole('textbox', { name: 'Nombre' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Nombre' }), ' MEDELLIN hogar ');
    expect(submit()).toBeEnabled();
  });

  it('sin campo de texto el botón queda habilitado y envía cadena vacía', async () => {
    const { onSubmit } = setup({ text: undefined });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(submit());
    expect(onSubmit).toHaveBeenCalledWith('');
  });

  it('onSubmit recibe el texto recortado', async () => {
    const { onSubmit } = setup();
    await userEvent.type(field(), '  hola  ');
    await userEvent.click(submit());
    expect(onSubmit).toHaveBeenCalledWith('hola');
  });

  it('con error 429 muestra la cuenta atrás y deshabilita el envío', async () => {
    setup({
      text: undefined,
      error: new ApiError({ status: 429, code: 'rate_limited', title: 'x', retryAfterSeconds: 5 }),
      errorText: (_error, waiting) => `espera ${waiting}`,
    });
    expect(await screen.findByText('espera 5')).toBeInTheDocument();
    expect(submit()).toBeDisabled();
  });

  it('al terminar la espera del 429 se habilita el envío y desaparece el aviso de espera', async () => {
    setup({
      text: undefined,
      error: new ApiError({ status: 429, code: 'rate_limited', title: 'x', retryAfterSeconds: 1 }),
      errorText: (_error, waiting) => `espere ${waiting || 1} s`,
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('espere 1 s');
    await waitFor(() => expect(submit()).toBeEnabled(), { timeout: 3000 });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('con isPending no se cierra con Escape ni con Cancelar', async () => {
    const { onOpenChange } = setup({ isPending: true });
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('sin isPending, Escape pide cerrar', async () => {
    const { onOpenChange } = setup();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('al cerrar devuelve el foco al elemento que lo abrió', async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>abrir</button>
          {open ? (
            <ActionDialog
              open
              onOpenChange={setOpen}
              title="T"
              description="D"
              submitLabel="Enviar"
              cancelLabel="Cancelar"
              isPending={false}
              error={null}
              errorText={() => null}
              onSubmit={() => undefined}
            />
          ) : null}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'abrir' });
    await userEvent.click(opener);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('muestra errorText cuando devuelve texto', () => {
    setup({ error: new Error('x'), errorText: () => 'algo falló' });
    expect(screen.getByRole('alert')).toHaveTextContent('algo falló');
  });

  it('no muestra alerta cuando errorText devuelve null', () => {
    setup({ error: new Error('x') });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
