import { es } from '@/lib/i18n/es';
import { WIZARD_STEPS, type WizardStep } from '../../property-form';

const t = es.properties.form;

/** Indicador de pasos: lista ordenada con `aria-current="step"` en el paso actual. */
export function WizardSteps({ current }: { current: WizardStep }) {
  const index = WIZARD_STEPS.indexOf(current);
  return (
    <nav aria-label={t.stepsLabel}>
      <ol className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {WIZARD_STEPS.map((step, i) => (
          <li
            key={step}
            aria-current={step === current ? 'step' : undefined}
            className={
              step === current
                ? 'font-semibold'
                : i < index
                  ? 'text-foreground'
                  : 'text-muted-foreground'
            }
          >
            <span aria-hidden="true">{i + 1}. </span>
            {t.steps[step]}
          </li>
        ))}
      </ol>
    </nav>
  );
}
