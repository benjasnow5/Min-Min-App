import './styles/tokens.css';
import './styles/base.css';
import { getWidgetSnapshot } from './core/store.js';

async function bootstrap() {
  const app = document.querySelector('#app');
  if (!app) return;

  // Arranque Local-First: hidratar estado desde @capacitor/preferences
  await getWidgetSnapshot();
}

bootstrap();
