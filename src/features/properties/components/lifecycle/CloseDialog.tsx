import { useId, useState } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { closePropertyBodySchema } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { useCan, useMe } from '@/lib/permissions';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { useAgencyDirectory } from '../../hooks/useAgencyDirectory';
import { useLifecycleActions } from '../../hooks/useLifecycleActions';
import { propertyErrorText } from '../../messages';
import { parseAmountInput } from '../../money-input';
import { FormText } from '../form/FormText';
import { AgencyCombobox } from './AgencyCombobox';

const t = es.properties.lifecycle;

type Errors = { price: string | null; closedOn: string | null; collaborator: string | null };
const NO_ERRORS: Errors = { price: null, closedOn: null, collaborator: null };

type Props = { property: PropertyDetail; onOpenChange: (open: boolean) => void };

/** Cierre del inmueble: precio, fecha y colaboradora. Se monta solo mientras está abierto. */
export function CloseDialog({ property, onOpenChange }: Props) {
  const id = useId();
  const { locale } = useMe().config;
  const canList = useCan()('agency.list');
  const directory = useAgencyDirectory({ enabled: canList });
  const { close } = useLifecycleActions(property.id);
  const [price, setPrice] = useState('');
  const [closedOn, setClosedOn] = useState('');
  const [collaborator, setCollaborator] = useState('');
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);

  const notice = !canList
    ? t.close.noDirectory
    : directory.isError
      ? t.close.directoryError
      : !directory.isPending && directory.activeAgencies.length === 0
        ? t.close.noAgencies
        : undefined;

  const submit = () => {
    const priceMinor = parseAmountInput(price, locale);
    const next: Errors = {
      price: priceMinor === null ? t.close.errors.price : null,
      closedOn: closedOn === '' ? t.close.errors.closedOn : null,
      collaborator: collaborator === '' ? t.close.errors.collaborator : null,
    };
    setErrors(next);
    if (next.price || next.closedOn || next.collaborator) return;
    const parsed = closePropertyBodySchema.safeParse({
      operation: 'sale',
      priceMinor,
      closedOn,
      collaboratorAgencyId: collaborator,
    });
    if (!parsed.success) {
      setErrors({ ...NO_ERRORS, closedOn: t.close.errors.closedOn });
      return;
    }
    close.mutate(parsed.data, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={t.titles.close}
      description={t.descriptions.close}
      submitLabel={es.properties.detail.actions.close}
      cancelLabel={t.cancel}
      destructive
      notice={notice}
      submitDisabled={Boolean(notice) || directory.isPending}
      isPending={close.isPending}
      error={close.error}
      errorText={propertyErrorText}
      onSubmit={submit}
    >
      <FormText
        id={`${id}-price`}
        label={t.close.price}
        value={price}
        onChange={setPrice}
        error={errors.price}
        inputMode="decimal"
        required
      />
      <FormText
        id={`${id}-date`}
        label={t.close.closedOn}
        type="date"
        value={closedOn}
        onChange={setClosedOn}
        error={errors.closedOn}
        required
      />
      <AgencyCombobox
        id={`${id}-agency`}
        label={t.close.collaborator}
        value={collaborator}
        onChange={setCollaborator}
        agencies={directory.activeAgencies}
        error={errors.collaborator}
      />
    </ActionDialog>
  );
}
