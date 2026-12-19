import { useId, useState } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { extendMandateBodySchema } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { useMandateMutations } from '../../hooks/useMandateMutations';
import { isLaterDate, type Mandate } from '../../lifecycle-rules';
import { propertyErrorText } from '../../messages';
import { FormText } from '../form/FormText';

const t = es.properties.mandates;

type Props = { propertyId: string; mandate: Mandate; onOpenChange: (open: boolean) => void };

/** Prórroga de un encargo vigente y propio. Se monta solo mientras está abierto. */
export function ExtendMandateDialog({ propertyId, mandate, onOpenChange }: Props) {
  const id = useId();
  const { extend } = useMandateMutations(propertyId);
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const parsed = extendMandateBodySchema.safeParse({ endDate });
    if (!parsed.success || !isLaterDate(endDate, mandate.endDate)) {
      setError(t.errors.extendDate);
      return;
    }
    setError(null);
    extend.mutate(
      { mandateId: mandate.id, endDate: parsed.data.endDate },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={t.extend.title}
      description={t.extend.description}
      submitLabel={t.extend.submit}
      cancelLabel={t.cancel}
      isPending={extend.isPending}
      error={extend.error}
      errorText={propertyErrorText}
      onSubmit={submit}
    >
      <FormText
        id={`${id}-end`}
        label={t.extend.endDate}
        type="date"
        value={endDate}
        onChange={setEndDate}
        error={error}
        required
      />
    </ActionDialog>
  );
}
