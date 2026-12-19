import { useReducer, useState, type FormEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { es } from '@/lib/i18n/es';
import { ApiError } from '@/lib/http';
import { useMe } from '@/lib/permissions';
import { useTerritoryName } from '@/lib/territory/useTerritoryName';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { usePropertyFormDefinitions } from '../../hooks/usePropertyFormDefinitions';
import { usePropertyTypes } from '../../hooks/usePropertyTypes';
import { useUpdateProperty } from '../../hooks/useUpdateProperty';
import { propertyErrorText } from '../../messages';
import {
  fieldsFromApiError,
  fromDetail,
  propertyFormReducer,
  toUpdateBody,
  validateStep,
  type PropertyFormField,
  type ScalarField,
} from '../../property-form';
import { CharacteristicsStep } from '../form/CharacteristicsStep';
import { LocationStep } from '../form/LocationStep';

const t = es.properties.edit;
const form = es.properties.form;

/** Sección «Datos»: los mismos campos del alta (menos la matrícula) con `PATCH` de lo cambiado. */
export function DataSection({ property }: { property: PropertyDetail }) {
  const locale = useMe().config.locale;
  const [initial, setInitial] = useState(() => fromDetail(property, locale));
  const [values, rawDispatch] = useReducer(propertyFormReducer, initial);
  const [invalid, setInvalid] = useState<ReadonlySet<PropertyFormField>>(new Set());
  const [saved, setSaved] = useState(false);
  const [pickedLabel, setPickedLabel] = useState<string | null>(null);
  const update = useUpdateProperty(property.id);
  const types = usePropertyTypes();
  const territory = useTerritoryName(values.territorialUnitCode);
  const [formEl, setFormEl] = useState<HTMLFormElement | null>(null);

  const dispatch: typeof rawDispatch = (action) => {
    setSaved(false);
    rawDispatch(action);
  };
  // Solo se poda al cambiar de tipo: al abrir, lo guardado en el servidor se respeta tal cual.
  const definitions = usePropertyFormDefinitions(
    values.propertyType,
    values.propertyType !== initial.propertyType,
    rawDispatch,
  );

  // Con otro tipo, los atributos viejos no se pueden enviar hasta tener las definiciones del nuevo.
  const typeChanged = values.propertyType !== initial.propertyType;
  const waitingForDefinitions =
    typeChanged && definitions.data?.propertyType.code !== values.propertyType;

  const body = toUpdateBody(initial, values, locale);
  const changed = Object.keys(body).length > 0;

  const set = (field: ScalarField, value: string | boolean) => {
    dispatch({ type: 'set', field, value });
    if (invalid.has(field)) setInvalid((prev) => new Set([...prev].filter((f) => f !== field)));
  };

  const showErrors = (fields: ReadonlySet<PropertyFormField>) => {
    setInvalid(fields);
    // Tras pintar los errores, el foco va al primer campo inválido.
    setTimeout(() => formEl?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!changed || waitingForDefinitions) return;
    const fields = new Set<PropertyFormField>();
    for (const step of ['ubicacion', 'caracteristicas'] as const) {
      for (const field of validateStep(step, values, definitions.data, locale)) fields.add(field);
    }
    if (fields.size > 0) return showErrors(fields);
    setInvalid(new Set());
    const sent = values;
    update.mutate(body, {
      onSuccess: () => {
        setInitial(sent);
        setSaved(true);
      },
      onError: (error) => {
        if (error instanceof ApiError) {
          const fromServer = fieldsFromApiError(error);
          if (fromServer.size > 0) showErrors(fromServer);
        }
      },
    });
  };

  return (
    <form ref={setFormEl} onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {update.isError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{propertyErrorText(update.error, 0)}</AlertDescription>
        </Alert>
      ) : null}
      {saved ? (
        <Alert role="status">
          <AlertDescription>{t.saved}</AlertDescription>
        </Alert>
      ) : null}
      {values.lastDropped.length > 0 ? (
        <Alert role="status">
          <AlertDescription>{form.droppedNotice(values.lastDropped.join(', '))}</AlertDescription>
        </Alert>
      ) : null}
      <LocationStep
        values={values}
        invalid={invalid}
        set={set}
        types={{
          status: types.status,
          items: types.data,
          error: types.error,
          refetch: () => void types.refetch(),
        }}
        municipalityLabel={pickedLabel ?? territory.label}
        identifierReadOnly
        onType={(code) =>
          dispatch({
            type: 'changeType',
            propertyType: code,
            ...(code === initial.propertyType
              ? { restore: { attributes: initial.attributes, features: initial.features } }
              : {}),
          })
        }
        onMunicipality={(code, label) => {
          set('territorialUnitCode', code);
          setPickedLabel(label);
        }}
      />
      <CharacteristicsStep
        values={values}
        invalid={invalid}
        set={set}
        definitions={{
          status: definitions.status,
          data: definitions.data,
          error: definitions.error,
          refetch: () => void definitions.refetch(),
        }}
        onAttribute={(code, value) => dispatch({ type: 'setAttribute', code, value })}
        onToggleFeature={(code) => dispatch({ type: 'toggleFeature', code })}
      />
      <div className="flex justify-end">
        <Button type="submit" disabled={!changed || update.isPending || waitingForDefinitions}>
          {update.isPending ? <Spinner data-icon="inline-start" /> : null}
          {t.save}
        </Button>
      </div>
    </form>
  );
}
