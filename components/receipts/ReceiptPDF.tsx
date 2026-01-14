'use client';

import React, { useState } from 'react';
import { PDFDownloadLink, BlobProvider } from '@react-pdf/renderer';
import { SaleTransaction, Branch, Company } from '@/types';
import { getTemplate } from './templates';
import { ReceiptTemplateName } from './types';
import { Download } from 'lucide-react';
import Button from '@/components/ui/button';

interface ReceiptPDFProps {
  transaction: SaleTransaction;
  branch?: Branch | null;
  company?: Company | null;
  templateName?: ReceiptTemplateName;
  fileName?: string;
  children?: React.ReactNode;
  onDownloadStart?: () => void;
  onDownloadComplete?: () => void;
}

export function ReceiptPDF({
  transaction,
  branch,
  company,
  templateName,
  fileName,
  children,
  onDownloadStart,
  onDownloadComplete,
}: ReceiptPDFProps) {
  // Validate required data
  if (!transaction) {
    console.error('ReceiptPDF: Transaction is required');
    return (
      <Button variant="danger" disabled>
        Missing transaction data
      </Button>
    );
  }

  if (!transaction.transactionNumber) {
    console.error('ReceiptPDF: Transaction number is missing', transaction);
    return (
      <Button variant="danger" disabled>
        Invalid transaction data
      </Button>
    );
  }

  // Get template from branch settings or use provided/default
  const selectedTemplate = templateName || 
    (branch?.settings?.receiptPrintingDetails?.pdfTemplate as ReceiptTemplateName) || 
    'thermal';

  const Template = getTemplate(selectedTemplate);
  const defaultFileName = fileName || `receipt-${transaction.transactionNumber || 'unknown'}.pdf`;

  const [isGenerating, setIsGenerating] = useState(false);

  try {
    return (
      <PDFDownloadLink
        document={<Template transaction={transaction} branch={branch || null} company={company || null} />}
        fileName={defaultFileName}
        onClick={() => {
          setIsGenerating(true);
          onDownloadStart?.();
        }}
        className="inline-block"
      >
      {({ loading, error }) => {
        if (error) {
          setIsGenerating(false);
          console.error('PDF Generation Error:', error);
          console.error('Transaction:', transaction);
          console.error('Branch:', branch);
          console.error('Company:', company);
          return (
            <Button variant="danger" disabled>
              Error generating PDF
            </Button>
          );
        }

        if (loading || isGenerating) {
          return (
            <Button variant="primary" disabled isLoading>
              Generating PDF...
            </Button>
          );
        }

        setIsGenerating(false);
        onDownloadComplete?.();
        return children || (
          <Button variant="primary" icon={<Download className="w-4 h-4" />}>
            Download PDF
          </Button>
        );
      }}
      </PDFDownloadLink>
    );
  } catch (error) {
    console.error('ReceiptPDF: Error creating PDF component:', error);
    return (
      <Button variant="danger" disabled>
        Error initializing PDF
      </Button>
    );
  }
}

// Hook for programmatic PDF generation
export function useReceiptPDF() {
  const generatePDF = async (
    transaction: SaleTransaction,
    branch?: Branch | null,
    company?: Company | null,
    templateName?: ReceiptTemplateName
  ): Promise<Blob> => {
    const selectedTemplate = templateName || 
      (branch?.settings?.receiptPrintingDetails?.pdfTemplate as ReceiptTemplateName) || 
      'thermal';

    const Template = getTemplate(selectedTemplate);
    
    // This would require server-side rendering or a different approach
    // For now, we'll use the download link approach
    throw new Error('Direct blob generation requires server-side implementation');
  };

  return { generatePDF };
}

