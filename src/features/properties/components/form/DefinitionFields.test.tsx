import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PropertyDefinitions } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { PermissionsProvider } from '@/lib/permissions';
import { meFixture } from '@/test/fixtures';
import type { PropertyFormField } from '../../property-form';
import { DefinitionFields } from './DefinitionFields';

const t = es.properties.form.definitions;

const defs: PropertyDefinitions = {
  propertyType: { code: 'apartment', label: 'Apartamento' },
  groups: [
    {
      code: 'general',
      label: 'General',
      help: 'Datos básicos del inmueble',
      fields: [
        {
          code: 'bedrooms',
          label: 'Habitaciones',
          type: 'integer',
          required: true,
          min: 0,
          max: 50,
        },
        { code: 'note', label: 'Nota', type: 'text', required: false, maxLength: 20 },
        { code: 'ratio', label: 'Relación', type: 'number', required: false },
        { code: 'parking', label: 'Parqueadero', type: 'boolean', required: false },
        {
          code: 'view',
          label: 'Vista',
          type: 'enum',
          required: false,
          options: [
            { code: 'city', label: 'A la ciudad' },
            { code: 'park', label: 'Al parque' },
          ],
        },
        { code: 'built', label: 'Fecha de construcción', type: 'date', required: false },
      ],
      features: [
        { code: 'balcony', label: 'Balcón' },
        { code: 'elevator', label: 'Ascensor' },
      ],
    },
  ],
};

function setup(
  props: {
    values?: Record<string, string | number | boolean>;
    features?: string[];
    invalid?: PropertyFormField[];
  } = {},
) {
  const onAttribute = vi.fn();
  const onToggleFeature = vi.fn();
  render(
    <PermissionsProvider me={meFixture()}>
      <DefinitionFields
        definitions={defs}
        values={props.values ?? {}}
        features={props.features ?? []}
        invalid={new Set(props.invalid ?? [])}
        onAttribute={onAttribute}
        onToggleFeature={onToggleFeature}
      />
    </PermissionsProvider>,
  );
  return { onAttribute, onToggleFeature, user: userEvent.setup() };
}

describe('DefinitionFields', () => {
  it('renderiza un control por tipo de campo con su etiqueta y el grupo con su ayuda', () => {
    setup();
    const group = screen.getByRole('group', { name: 'General' });
    expect(within(group).getByText('Datos básicos del inmueble')).toBeInTheDocument();
    expect(screen.getByLabelText(/Habitaciones/)).toHaveAttribute('inputmode', 'numeric');
    expect(screen.getByLabelText('Nota')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Relación')).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByRole('checkbox', { name: 'Parqueadero' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Vista' })).toBeInTheDocument();
    expect(screen.getByLabelText('Fecha de construcción')).toHaveAttribute('type', 'date');
    expect(screen.getByRole('checkbox', { name: 'Balcón' })).toBeInTheDocument();
  });

  it('marca los campos requeridos', () => {
    setup();
    expect(screen.getByLabelText(/Habitaciones/)).toBeRequired();
    expect(screen.getByLabelText('Nota')).not.toBeRequired();
  });

  it('marca aria-invalid en los campos inválidos y muestra el mensaje', () => {
    setup({ invalid: ['attributes.bedrooms'] });
    const input = screen.getByLabelText(/Habitaciones/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(t.required)).toBeInTheDocument();
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByText(t.required).id);
    expect(screen.getByLabelText('Nota')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('con un número fuera de rango muestra el rango permitido', () => {
    setup({ values: { bedrooms: 99 }, invalid: ['attributes.bedrooms'] });
    expect(screen.getByText(t.range(0, 50))).toBeInTheDocument();
  });

  it('enum ofrece solo las opciones de definitions y una opción vacía', () => {
    setup();
    const options = within(screen.getByRole('combobox', { name: 'Vista' })).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([t.noChoice, 'A la ciudad', 'Al parque']);
  });

  it('al escribir un entero llama onAttribute con el número y al vaciar con undefined', async () => {
    const { onAttribute, user } = setup();
    await user.type(screen.getByLabelText(/Habitaciones/), '3');
    expect(onAttribute).toHaveBeenLastCalledWith('bedrooms', 3);
    await user.clear(screen.getByLabelText(/Habitaciones/));
    expect(onAttribute).toHaveBeenLastCalledWith('bedrooms', undefined);
  });

  it('un texto que no es número se envía crudo para que la validación lo marque', async () => {
    const { onAttribute, user } = setup();
    await user.type(screen.getByLabelText(/Habitaciones/), 'x');
    expect(onAttribute).toHaveBeenLastCalledWith('bedrooms', 'x');
  });

  it('boolean, enum y características llaman a sus callbacks', async () => {
    const { onAttribute, onToggleFeature, user } = setup();
    await user.click(screen.getByRole('checkbox', { name: 'Parqueadero' }));
    expect(onAttribute).toHaveBeenLastCalledWith('parking', true);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Vista' }), 'park');
    expect(onAttribute).toHaveBeenLastCalledWith('view', 'park');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Vista' }), t.noChoice);
    expect(onAttribute).toHaveBeenLastCalledWith('view', undefined);
    await user.click(screen.getByRole('checkbox', { name: 'Ascensor' }));
    expect(onToggleFeature).toHaveBeenCalledWith('elevator');
  });

  it('muestra los valores actuales', () => {
    setup({ values: { bedrooms: 3, view: 'city', parking: true }, features: ['balcony'] });
    expect(screen.getByLabelText(/Habitaciones/)).toHaveValue('3');
    expect(screen.getByRole('combobox', { name: 'Vista' })).toHaveValue('city');
    expect(screen.getByRole('checkbox', { name: 'Parqueadero' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Balcón' })).toBeChecked();
  });
});
