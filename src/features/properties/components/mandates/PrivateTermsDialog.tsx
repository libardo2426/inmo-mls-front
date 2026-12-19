import { useId, useState } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { useMandateMutations } from '../../hooks/useMandateMutations';
import type { Mandate } from '../../lifecycle-rules';
import { propertyErrorText } from '../../messages';
import { bodyFromDraft, draftFromTerms, type PrivateTermsDraft } from '../../private-terms-form';
import { FormSelect } from '../form/FormSelect';
import { FormText } from '../form/FormText';

const t = es.properties.mandates;
const f = es.properties.form.fields;

type Props = { propertyId: string; mandate: Mandate; onOpenChange: (open: boolean) => void };

/** Alta o edición de las condiciones privadas de un encargo. Se monta solo mientras está abierto. */
export function PrivateTermsDialog({ propertyId, mandate, onOpenChange }: Props) {
  const id = useId();
  const { locale } = useMe().config;
  const { updatePrivateTerms } = useMandateMutations(propertyId);
  const [draft, setDraft] = useState(() => draftFromTerms(mandate.privateTerms, locale));
  const [errors, setErrors] = useState<Partial<Record<keyof PrivateTermsDraft, string>>>({});
  const set = (field: keyof PrivateTermsDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const submit = () => {
    const result = bodyFromDraft(draft, locale);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    updatePrivateTerms.mutate(
      { mandateId: mandate.id, body: result.body },
      { onSuccess: () => onOpenChange(false) },
    );
  };
  const text = (
    field: keyof PrivateTermsDraft,
    label: string,
    props: Partial<Parameters<typeof FormText>[0]> = {},
  ) => (
    <FormText
      id={`${id}-${field}`}
      label={label}
      value={draft[field]}
      onChange={set(field)}
      error={errors[field] ?? null}
      {...props}
    />
  );

  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={t.privateTerms.title}
      description={t.privateTerms.description}
      submitLabel={t.privateTerms.submit}
      cancelLabel={t.cancel}
      isPending={updatePrivateTerms.isPending}
      error={updatePrivateTerms.error}
      errorText={propertyErrorText}
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {text('netPrice', f.netPrice, { inputMode: 'decimal' })}
        {text('minPrice', f.minPrice, { inputMode: 'decimal' })}
        <FormSelect
          id={`${id}-commissionKind`}
          label={f.commissionKind}
          value={draft.commissionKind}
          onChange={set('commissionKind')}
          options={(['percent', 'amount'] as const).map((value) => ({
            value,
            label: f.commissionKinds[value],
          }))}
          error={null}
        />
        {text('commissionValue', f.commissionValue, { inputMode: 'decimal' })}
        {text('ownerName', f.ownerName, { autoComplete: 'off' })}
        {text('ownerPhone', f.ownerPhone, { type: 'tel', inputMode: 'tel' })}
        {text('ownerEmail', f.ownerEmail, { type: 'email', inputMode: 'email' })}
      </div>
    </ActionDialog>
  );
}
