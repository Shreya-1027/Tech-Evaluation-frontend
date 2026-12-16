import { MarketType } from '../types';

export type MarketScopeOption = MarketType | 'US/UK';

export const MARKET_SCOPE_OPTIONS: readonly MarketScopeOption[] = [
  'Domestic',
  'US/UK',
  'US',
  'UK',
];

export function marketScopesToOptions(markets: readonly MarketType[]): MarketScopeOption[] {
  const selected = new Set(markets);
  const options: MarketScopeOption[] = [];

  if (selected.has('Domestic')) options.push('Domestic');
  if (selected.has('US') && selected.has('UK')) {
    options.push('US/UK');
  } else {
    if (selected.has('US')) options.push('US');
    if (selected.has('UK')) options.push('UK');
  }

  return options;
}

export function marketScopeOptionsToMarkets(value: unknown): MarketType[] {
  const options = new Set(
    Array.isArray(value)
      ? value.filter((option): option is MarketScopeOption =>
          typeof option === 'string' && MARKET_SCOPE_OPTIONS.some((valid) => valid === option))
      : []
  );
  const markets: MarketType[] = [];

  if (options.has('Domestic')) markets.push('Domestic');
  if (options.has('US/UK')) {
    markets.push('US', 'UK');
  } else {
    if (options.has('US')) markets.push('US');
    if (options.has('UK')) markets.push('UK');
  }

  return markets;
}

export function formatMarketScopes(
  markets: readonly MarketType[],
  separator = ', '
): string {
  const selected = new Set(markets);
  const labels: string[] = [];

  if (selected.has('Domestic')) labels.push('Domestic');
  if (selected.has('US') && selected.has('UK')) {
    labels.push('US/UK');
  } else {
    if (selected.has('US')) labels.push('US');
    if (selected.has('UK')) labels.push('UK');
  }

  return labels.join(separator);
}
