import { describe, expect, it } from 'vitest';
import { propertyDetailFixture } from '@/test/fixtures';
import { editableSections, parseEditSearch } from './edit-model';

const base = propertyDetailFixture().allowedActions as Parameters<typeof editableSections>[0];
const none = {
  ...base,
  update: false,
  manageMedia: false,
  manageDocuments: false,
  setListPrice: { sale: false, lease: false },
  setOfferedCommission: { sale: false, lease: false },
};

describe('editableSections', () => {
  it('con todo en false devuelve []', () => {
    expect(editableSections(none)).toEqual([]);
  });

  it('cada acción abre su sección, en el orden de la pantalla', () => {
    expect(
      editableSections({
        ...none,
        update: true,
        manageMedia: true,
        manageDocuments: true,
        setListPrice: { sale: true, lease: false },
      }),
    ).toEqual(['datos', 'precios', 'fotos', 'documentos']);
    expect(editableSections({ ...none, manageDocuments: true })).toEqual(['documentos']);
  });

  it('precios solo cuenta las operaciones habilitadas', () => {
    expect(editableSections({ ...none, setListPrice: { sale: false, lease: true } })).toEqual([]);
    expect(
      editableSections({ ...none, setOfferedCommission: { sale: true, lease: false } }),
    ).toEqual(['precios']);
  });
});

describe('parseEditSearch', () => {
  const ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a62';

  it('usa datos por defecto y descarta lo desconocido', () => {
    expect(parseEditSearch({})).toEqual({ seccion: 'datos', duplicados: [] });
    expect(parseEditSearch({ seccion: 'otra', duplicados: 'x' })).toEqual({
      seccion: 'datos',
      duplicados: [],
    });
  });

  it('descarta ids inválidos y limita a 20', () => {
    expect(parseEditSearch({ seccion: 'fotos', duplicados: [ID, 'no-uuid', 7] })).toEqual({
      seccion: 'fotos',
      duplicados: [ID],
    });
    const many = Array.from({ length: 30 }, () => ID);
    expect(parseEditSearch({ duplicados: many }).duplicados).toHaveLength(20);
  });
});
