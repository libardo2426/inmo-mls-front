import { Link, useBlocker, useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useReducer, useRef, useState, type FormEvent } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { PageHeader } from '@/components/shared/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { CharacteristicsStep } from '../components/form/CharacteristicsStep';
import { LocationStep } from '../components/form/LocationStep';
import { MandateStep } from '../components/form/MandateStep';
import { WizardSteps } from '../components/form/WizardSteps';
import { toEditSearchInput } from '../edit-model';
import { usePropertyFormDefinitions } from '../hooks/usePropertyFormDefinitions';
import { usePropertyTypes } from '../hooks/usePropertyTypes';
import { useRegisterProperty } from '../hooks/useRegisterProperty';
import { propertyErrorText } from '../messages';
import {
  emptyPropertyForm,
  fieldsFromApiError,
  firstStepWithError,
  propertyFormReducer,
  toRegisterBody,
  validateStep,
  WIZARD_STEPS,
  type PropertyFormField,
  type ScalarField,
  type WizardStep,
} from '../property-form';

const t = es.properties.form;

/** Asistente de alta en 3 pasos; al registrar lleva a la edición para completar fotos y documentos. */
export function NewPropertyScreen({ paso }: { paso: WizardStep }) {
  const locale = useMe().config.locale;
  const navigate = useNavigate();
  const [values, dispatch] = useReducer(propertyFormReducer, undefined, emptyPropertyForm);
  const [invalid, setInvalid] = useState<ReadonlySet<PropertyFormField>>(new Set());
  const [municipalityLabel, setMunicipalityLabel] = useState('');
  const types = usePropertyTypes();
  const definitions = usePropertyFormDefinitions(values.propertyType, true, dispatch);
  const register = useRegisterProperty();
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [focusTick, setFocusTick] = useState(0);
  const submitted = useRef(false);
  const isDirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(emptyPropertyForm()),
    [values],
  );
  const dirty = useRef(false);
  useEffect(() => {
    dirty.current = isDirty;
  }, [isDirty]);

  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      !submitted.current && dirty.current && current.pathname !== next.pathname,
    enableBeforeUnload: () => !submitted.current && dirty.current,
    withResolver: true,
  });

  const stepIndex = WIZARD_STEPS.indexOf(paso);
  const isLast = stepIndex === WIZARD_STEPS.length - 1;
  const go = (step: WizardStep, replace = false) =>
    void navigate({ to: '/inmuebles/nuevo', search: { paso: step }, replace });

  const definitionsData = definitions.data;

  // Un paso posterior no se abre por URL si los anteriores no están completos.
  useEffect(() => {
    for (const step of WIZARD_STEPS) {
      if (step === paso) return;
      if (validateStep(step, values, definitionsData, locale).size > 0) {
        go(step, true);
        return;
      }
    }
    // Solo al cambiar de paso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paso]);

  const mounted = useRef(false);
  useEffect(() => {
    if (mounted.current) headingRef.current?.focus();
    mounted.current = true;
  }, [paso]);

  useEffect(() => {
    if (focusTick > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [focusTick]);

  const showErrors = (fields: ReadonlySet<PropertyFormField>) => {
    setInvalid(fields);
    setFocusTick((tick) => tick + 1);
  };

  const set = (field: ScalarField, value: string | boolean) => {
    dispatch({ type: 'set', field, value });
    if (invalid.has(field)) {
      setInvalid((prev) => new Set([...prev].filter((f) => f !== field)));
    }
  };

  const onNext = () => {
    const fields = validateStep(paso, values, definitionsData, locale);
    if (fields.size > 0) return showErrors(fields);
    setInvalid(new Set());
    const target = WIZARD_STEPS[stepIndex + 1];
    if (target) go(target);
  };

  const onSubmitAll = () => {
    if (waitingForDefinitions) return;
    const all = new Set<PropertyFormField>();
    for (const step of WIZARD_STEPS) {
      for (const field of validateStep(step, values, definitionsData, locale)) all.add(field);
    }
    const body = all.size === 0 ? toRegisterBody(values, locale) : null;
    if (!body) {
      if (all.size === 0) all.add('listPrice');
      const step = firstStepWithError(all);
      if (step && step !== paso) go(step);
      return showErrors(all);
    }
    setInvalid(new Set());
    register.mutate(body, {
      onSuccess: (result) => {
        submitted.current = true;
        void navigate({
          to: '/inmuebles/$propertyId/editar',
          params: { propertyId: result.propertyId },
          search: toEditSearchInput({ seccion: 'fotos', duplicados: result.possibleDuplicates }),
        });
      },
      onError: (error) => {
        if (!(error instanceof ApiError)) return;
        const fields = fieldsFromApiError(error);
        if (fields.size === 0) return;
        const step = firstStepWithError(fields);
        if (step && step !== paso) go(step);
        showErrors(fields);
      },
    });
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isLast) onSubmitAll();
    else onNext();
  };

  const existingId =
    register.error instanceof ApiError &&
    register.error.code === 'property_already_registered' &&
    typeof register.error.details?.propertyId === 'string'
      ? register.error.details.propertyId
      : null;
  // Sin las definiciones del tipo elegido no se avanza ni se envía: los atributos del tipo anterior darían 422.
  const definitionsReady = definitions.data?.propertyType.code === values.propertyType;
  const waitingForDefinitions = paso !== 'ubicacion' && !definitionsReady;

  return (
    <div className="flex max-w-4xl flex-col gap-4 p-4 md:p-6">
      <PageHeader title={t.title} description={t.description} />
      <WizardSteps current={paso} />
      <h2 ref={headingRef} tabIndex={-1} className="type-section-title outline-none">
        {t.stepOf(stepIndex + 1, WIZARD_STEPS.length, t.steps[paso])}
      </h2>
      {values.lastDropped.length > 0 ? (
        <Alert role="status">
          <AlertDescription>{t.droppedNotice(values.lastDropped.join(', '))}</AlertDescription>
        </Alert>
      ) : null}
      {register.isError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            {propertyErrorText(register.error, 0)}
            {existingId ? (
              <>
                {' '}
                <Link
                  to="/inmuebles/$propertyId"
                  params={{ propertyId: existingId }}
                  className="underline"
                >
                  {t.existingProperty}
                </Link>
              </>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        {paso === 'ubicacion' ? (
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
            municipalityLabel={municipalityLabel}
            onType={(code) => dispatch({ type: 'changeType', propertyType: code })}
            onMunicipality={(code, label) => {
              set('territorialUnitCode', code);
              setMunicipalityLabel(label);
            }}
          />
        ) : null}
        {paso === 'caracteristicas' ? (
          <CharacteristicsStep
            values={values}
            invalid={invalid}
            set={set}
            definitions={{
              status: definitions.status,
              data: definitionsData,
              error: definitions.error,
              refetch: () => void definitions.refetch(),
            }}
            onAttribute={(code, value) => dispatch({ type: 'setAttribute', code, value })}
            onToggleFeature={(code) => dispatch({ type: 'toggleFeature', code })}
          />
        ) : null}
        {paso === 'encargo' ? <MandateStep values={values} invalid={invalid} set={set} /> : null}
        <div className="flex flex-wrap justify-between gap-2">
          {stepIndex > 0 ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => go(WIZARD_STEPS[stepIndex - 1] ?? 'ubicacion')}
            >
              {t.back}
            </Button>
          ) : (
            <span />
          )}
          {waitingForDefinitions && paso !== 'caracteristicas' ? (
            <p role="status" className="text-muted-foreground text-sm">
              {t.waitingDefinitions}
            </p>
          ) : null}
          <Button type="submit" disabled={register.isPending || waitingForDefinitions}>
            {register.isPending ? <Spinner data-icon="inline-start" /> : null}
            {isLast ? t.submit : t.next}
          </Button>
        </div>
      </form>
      <ActionDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(open) => {
          if (!open && blocker.status === 'blocked') blocker.reset();
        }}
        title={t.leave.title}
        description={t.leave.description}
        submitLabel={t.leave.leave}
        cancelLabel={t.leave.stay}
        destructive
        isPending={false}
        error={null}
        errorText={() => null}
        onSubmit={() => {
          if (blocker.status === 'blocked') blocker.proceed();
        }}
      />
    </div>
  );
}
