import { useEffect, type Dispatch } from 'react';
import { usePropertyDefinitions } from './usePropertyDefinitions';
import type { FormAction } from '../property-form';

/**
 * Definiciones del tipo elegido. Al llegar, si `prune` es verdadero, se descartan del formulario
 * los datos que ese tipo no tiene (el reductor deja la lista para avisar a la persona).
 */
export function usePropertyFormDefinitions(
  propertyType: string,
  prune: boolean,
  dispatch: Dispatch<FormAction>,
) {
  const query = usePropertyDefinitions(propertyType);
  const data = query.data;
  useEffect(() => {
    if (prune && data?.propertyType.code === propertyType) {
      dispatch({ type: 'applyDefinitions', definitions: data });
    }
  }, [data, propertyType, prune, dispatch]);
  return query;
}
