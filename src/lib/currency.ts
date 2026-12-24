import type { DisplayCurrencyEntry, RestaurantSettingsDTO } from '../types.ts';
import { formatMoney } from './format.ts';

export function getEffectiveDisplayCurrencies(settings: RestaurantSettingsDTO): DisplayCurrencyEntry[] {
  const baseEntry: DisplayCurrencyEntry = {
    code: settings.currencyCode || 'USD',
    symbol: settings.currencySymbol || '$',
    label: settings.currencyCode || 'USD',
    rateFromBase: 1,
  };
  const list = Array.isArray(settings.supportedDisplayCurrencies)
    ? settings.supportedDisplayCurrencies.filter((c) => c && c.code && c.rateFromBase > 0)
    : [];
  if (list.length === 0) return [baseEntry];
  if (!list.some((c) => c.code === baseEntry.code)) {
    return [baseEntry, ...list];
  }
  return list;
}

export function formatDisplayMoney(
  baseAmount: number,
  settings: RestaurantSettingsDTO,
  displayCode?: string
): { primary: string; isEstimate: boolean; baseFormatted: string; code: string } {
  const baseFormatted = formatMoney(baseAmount, settings.currencySymbol || '$');
  if (!settings.currencyDisplayEnabled || !displayCode || displayCode === settings.currencyCode) {
    return {
      primary: baseFormatted,
      isEstimate: false,
      baseFormatted,
      code: settings.currencyCode || 'USD',
    };
  }
  const list = getEffectiveDisplayCurrencies(settings);
  const found = list.find((c) => c.code === displayCode);
  if (!found || found.code === settings.currencyCode) {
    return {
      primary: baseFormatted,
      isEstimate: false,
      baseFormatted,
      code: settings.currencyCode || 'USD',
    };
  }
  const converted = baseAmount * found.rateFromBase;
  return {
    primary: `≈ ${formatMoney(converted, found.symbol)}`,
    isEstimate: true,
    baseFormatted,
    code: found.code,
  };
}
