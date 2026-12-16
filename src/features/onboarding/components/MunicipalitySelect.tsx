import { ChevronsUpDownIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { es } from '@/lib/i18n/es';
import { useMunicipalitySearch } from '../hooks/useMunicipalitySearch';

const t = es.onboarding.form;

type Props = {
  id: string;
  /** Texto del municipio elegido; vacío si no hay. */
  label: string;
  invalid: boolean;
  describedBy?: string | undefined;
  onSelect: (code: string, label: string) => void;
};

/** Selector de municipio con búsqueda en el catálogo territorial del país. */
export function MunicipalitySelect({ id, label, invalid, describedBy, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const search = useMunicipalitySearch(input);

  const status = search.tooShort
    ? t.municipalityMin
    : search.settling || search.isFetching
      ? t.municipalityLoading
      : search.isError
        ? t.municipalityError
        : search.data?.length === 0
          ? t.municipalityEmpty
          : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          className="w-full justify-between font-normal"
          aria-invalid={invalid}
          aria-describedby={describedBy}
        >
          <span className="truncate">{label || t.municipalityPlaceholder}</span>
          <ChevronsUpDownIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        {/* El filtro lo hace el servidor (sin acentos); cmdk no debe volver a filtrar. */}
        <Command shouldFilter={false} label={t.municipality}>
          <CommandInput placeholder={t.municipalitySearch} value={input} onValueChange={setInput} />
          <CommandList>
            {status ? (
              <p role="status" className="text-muted-foreground p-3 text-sm">
                {status}
              </p>
            ) : (
              search.data?.map((option) => (
                <CommandItem
                  key={option.code}
                  value={option.code}
                  onSelect={() => {
                    onSelect(option.code, option.label);
                    setOpen(false);
                  }}
                >
                  {option.label}
                </CommandItem>
              ))
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
