import { SaleTransaction, Branch, Company } from '@/types';

export interface ReceiptTemplateProps {
  transaction: SaleTransaction;
  branch?: Branch | null;
  company?: Company | null;
}

export type ReceiptTemplateName = 'thermal' | 'standard' | 'modern' | 'minimal' | 'classic';

