import { ChevronsUpDownIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Field, FieldLabel } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { AgencySummary } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';

const t = es.properties.lifecycle.close;

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (id: string) => void;
  agencies: AgencySummary[];
  error: string | null;
};

/** Selector de inmobiliaria con búsqueda por nombre comercial sobre las agencias ya cargadas. */
export function AgencyCombobox({ id, label, value, onChange, agencies, error }: Props) {
  const [open, setOpen] = useState(false);
  const selected = agencies.find((agency) => agency.id === value);
  return (
    <Field data-invalid={error !== null}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className="w-full justify-between font-normal"
            aria-invalid={error !== null || undefined}
            aria-describedby={error ? `${id}-error` : undefined}
          >
            <span className="truncate">{selected?.tradeName ?? t.placeholder}</span>
            <ChevronsUpDownIcon aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
          <Command label={label}>
            <CommandInput placeholder={t.search} />
            <CommandList>
              {agencies.map((agency) => (
                <CommandItem
                  key={agency.id}
                  value={agency.id}
                  keywords={[agency.tradeName]}
                  onSelect={() => {
                    onChange(agency.id);
                    setOpen(false);
                  }}
                >
                  {agency.tradeName}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </Field>
  );
}
