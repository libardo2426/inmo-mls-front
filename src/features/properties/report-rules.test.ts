import { describe, expect, it } from 'vitest';
import { brokerMeFixture, propertyDetailFixture, readOnlyMeFixture } from '@/test/fixtures';
import type { PropertyDetail } from './api/property-detail-schema';
import { canReportProperty } from './report-rules';

const withReport = brokerMeFixture({
  permissions: { 'property.read': 'network', 'property_report.create': 'own' },
});
const base = propertyDetailFixture();
const detail = (mandates: { mine: boolean; active: boolean }[]) =>
  ({
    ...base,
    mandates: mandates.map((m) => ({ ...base.mandates[0], ...m })),
  }) as unknown as PropertyDetail;

describe('canReportProperty', () => {
  it.each([
    ['con permiso, ficha ajena', withReport, [{ mine: false, active: true }], true],
    ['con permiso, encargo propio vigente', withReport, [{ mine: true, active: true }], false],
    [
      'con permiso, uno propio vigente entre varios',
      withReport,
      [
        { mine: false, active: true },
        { mine: true, active: true },
      ],
      false,
    ],
    ['con permiso, encargo propio ya terminado', withReport, [{ mine: true, active: false }], true],
    ['sin permiso', readOnlyMeFixture(), [{ mine: false, active: true }], false],
  ])('%s', (_, me, mandates, expected) => {
    expect(canReportProperty(me, detail(mandates))).toBe(expected);
  });
});
