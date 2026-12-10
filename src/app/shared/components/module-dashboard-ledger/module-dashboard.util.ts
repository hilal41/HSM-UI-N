import type {
  FinancialSummaryResponse,
  ModuleFinancialLedger,
} from '../../../core/models/api-contracts';

export interface ModuleDashboardLedgerMetrics {
  service: number;
  discount: number;
  net: number;
  received: number;
  outstanding: number;
}

export const EMPTY_LEDGER_METRICS: ModuleDashboardLedgerMetrics = {
  service: 0,
  discount: 0,
  net: 0,
  received: 0,
  outstanding: 0,
};

export function mapFinancialSummaryToLedger(
  summary: FinancialSummaryResponse,
): ModuleDashboardLedgerMetrics {
  return {
    service: summary.totalServiceAmount,
    discount: summary.totalDiscount,
    net: summary.netAmount,
    received: summary.totalReceived,
    outstanding: summary.outstandingAmount,
  };
}

export function mapApiLedgerToMetrics(ledger: ModuleFinancialLedger): ModuleDashboardLedgerMetrics {
  return mapLedgerFields({
    service: ledger.totalServiceAmount,
    discount: ledger.totalDiscount,
    net: ledger.netAmount,
    received: ledger.totalReceived,
    outstanding: ledger.outstandingAmount,
  });
}

export function mapLedgerFields(
  fields: Partial<ModuleDashboardLedgerMetrics>,
): ModuleDashboardLedgerMetrics {
  return {
    service: fields.service ?? 0,
    discount: fields.discount ?? 0,
    net: fields.net ?? 0,
    received: fields.received ?? 0,
    outstanding: fields.outstanding ?? 0,
  };
}
