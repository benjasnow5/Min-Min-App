import { Haptics, ImpactStyle } from '@capacitor/haptics';

/**
 * Dispara respuesta háptica diferenciada por nivel de interacción.
 * En web sin Capacitor nativo usa `navigator.vibrate` como fallback silencioso.
 */
export async function triggerLevelHaptic(level) {
  try {
    if (level >= 4) {
      await Haptics.impact({ style: ImpactStyle.Heavy });
      setTimeout(() => Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}), 90);
      setTimeout(() => Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {}), 180);
      return;
    }

    if (level === 3) {
      await Haptics.impact({ style: ImpactStyle.Heavy });
      setTimeout(() => Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}), 100);
      return;
    }

    if (level === 2) {
      await Haptics.impact({ style: ImpactStyle.Medium });
      return;
    }

    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const patterns = {
        0: 10,
        1: 14,
        2: 26,
        3: [30, 50, 35],
        4: [40, 45, 40, 45, 65],
      };
      navigator.vibrate(patterns[level] ?? 12);
    }
  }
}

export async function triggerSelectionHaptic() {
  try {
    await Haptics.selectionStart();
    await Haptics.selectionChanged();
    await Haptics.selectionEnd();
  } catch {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
  }
}
