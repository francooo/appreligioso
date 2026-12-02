import { Slot } from 'expo-router';
import { TempleFiltersProvider } from '../../../components/temples';

// Mapa e Lista compartilham os mesmos filtros (estado, cidade, religião, busca).
export default function TemplesLayout() {
  return (
    <TempleFiltersProvider>
      <Slot />
    </TempleFiltersProvider>
  );
}
