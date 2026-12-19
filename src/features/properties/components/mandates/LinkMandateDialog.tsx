import { useId, useState } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { linkMandateBodySchema } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { useMandateMutations } from '../../hooks/useMandateMutations';
import { isLaterDate } from '../../lifecycle-rules';
import { propertyErrorText } from '../../messages';
import { FormSelect } from '../form/FormSelect';
import { FormText } from '../form/FormText';

const t = es.properties.mandates;
const f = es.properties.form.fields;

type Errors = { type: string | null; startDate: string | null; endDate: string | null };
const NO_ERRORS: Errors = { type: null, startDate: null, endDate: null };
const orNull = (text: string) => (text.trim() === '' ? null : text.trim());

type Props = { propertyId: string; onOpenChange: (open: boolean) => void };

/** Vincular un encargo (sin condiciones privadas: se editan aparte). Se monta solo mientras está abierto. */
export function LinkMandateDialog({ propertyId, onOpenChange }: Props) {
  const id = useId();
  const { link } = useMandateMutations(propertyId);
  const [type, setType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [visitInstructions, setVisitInstructions] = useState('');
  const [memberNotes, setMemberNotes] = useState('');
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);

  const submit = () => {
    const parsed = linkMandateBodySchema.safeParse({
      operation: 'sale',
      type,
      startDate,
      endDate,
      visitInstructions: orNull(visitInstructions),
      memberNotes: orNull(memberNotes),
    });
    const next: Errors = {
      type: type === '' ? t.errors.type : null,
      startDate: startDate === '' ? t.errors.startDate : null,
      endDate:
        endDate === '' || (startDate !== '' && !isLaterDate(endDate, startDate))
          ? t.errors.endDate
          : null,
    };
    setErrors(next);
    if (next.type || next.startDate || next.endDate || !parsed.success) return;
    link.mutate(parsed.data, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={t.link.title}
      description={t.link.description}
      submitLabel={t.link.submit}
      cancelLabel={t.cancel}
      isPending={link.isPending}
      error={link.error}
      errorText={propertyErrorText}
      onSubmit={submit}
    >
      <FormSelect
        id={`${id}-type`}
        label={f.mandateType}
        value={type}
        onChange={setType}
        options={(['exclusive', 'non_exclusive'] as const).map((value) => ({
          value,
          label: f.mandateTypes[value],
        }))}
        placeholder={f.mandateTypePlaceholder}
        error={errors.type}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormText
          id={`${id}-start`}
          label={f.startDate}
          type="date"
          value={startDate}
          onChange={setStartDate}
          error={errors.startDate}
          required
        />
        <FormText
          id={`${id}-end`}
          label={f.endDate}
          type="date"
          value={endDate}
          onChange={setEndDate}
          error={errors.endDate}
          required
        />
      </div>
      <FormText
        id={`${id}-visit`}
        label={f.visitInstructions}
        value={visitInstructions}
        onChange={setVisitInstructions}
        error={null}
        multiline
        maxLength={2000}
      />
      <FormText
        id={`${id}-notes`}
        label={f.memberNotes}
        value={memberNotes}
        onChange={setMemberNotes}
        error={null}
        multiline
        maxLength={2000}
      />
    </ActionDialog>
  );
}
