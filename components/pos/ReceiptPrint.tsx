'use client';

import { useEffect, useRef, useState } from 'react';
import { formatCurrency } from '@/lib/utils/format';
import { SaleTransaction, Branch } from '@/types';
import { format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';
import { printReceipt } from '@/lib/utils/thermal-printer';

interface ReceiptPrintProps {
  transaction: SaleTransaction;
  branch?: Branch;
  onPrintComplete?: () => void;
  printMode?: 'standard' | 'thermal';
}

export default function ReceiptPrint({ transaction, branch, onPrintComplete, printMode }: ReceiptPrintProps) {
  const printRef = useRef<HTMLDivElement>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  
  // Get print mode from branch settings or prop, default to thermal
  const mode = printMode || branch?.settings?.receiptPrintingDetails?.printMode || 'thermal';
  const isThermal = mode === 'thermal';

  useEffect(() => {
    const handlePrint = async () => {
      setIsPrinting(true);
      
      try {
        // Web version: Always use browser print
        if (printRef.current) {
          window.print();
          setTimeout(() => {
            onPrintComplete?.();
          }, 500);
        }
      } catch (error) {
        console.error('Print error:', error);
        alert(error instanceof Error ? error.message : 'Failed to print.');
        onPrintComplete?.();
      } finally {
        setIsPrinting(false);
      }
    };

    // Trigger print after component mounts
    const timer = setTimeout(handlePrint, 100);
    return () => clearTimeout(timer);
  }, [transaction, branch, onPrintComplete, isThermal]);

  const receiptHeader = branch?.settings?.receiptPrintingDetails?.headerText || 
                        branch?.settings?.receiptHeader || 
                        branch?.name || 
                        'RECEIPT';

  const receiptFooter = branch?.settings?.receiptPrintingDetails?.footerText || 
                        branch?.settings?.receiptFooter || 
                        'Thank you for your business!';

  const companyName = branch?.companyId || 'Company Name';
  const branchAddress = branch?.address || '';
  const branchPhone = branch?.phone || '';
  const branchEmail = branch?.email || '';

  return (
    <>
      {/* Print Styles */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .receipt-print, .receipt-print * {
            visibility: visible;
          }
          .receipt-print {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0 auto;
            background: white;
            ${isThermal 
              ? `
                max-width: 80mm;
                padding: 10mm;
                font-size: 12px;
              `
              : `
                max-width: 210mm;
                padding: 20mm;
                font-size: 14px;
              `
            }
          }
          @page {
            ${isThermal 
              ? `size: 80mm auto;`
              : `size: A4;`
            }
            margin: 0;
          }
          ${isThermal ? `
            .receipt-print h1 { font-size: 18px; }
            .receipt-print h2 { font-size: 16px; }
            .receipt-print h3 { font-size: 14px; }
            .receipt-print p, .receipt-print span { font-size: 12px; }
            .receipt-print table { font-size: 11px; }
          ` : `
            .receipt-print h1 { font-size: 24px; }
            .receipt-print h2 { font-size: 20px; }
            .receipt-print h3 { font-size: 18px; }
            .receipt-print p, .receipt-print span { font-size: 14px; }
            .receipt-print table { font-size: 13px; }
          `}
        }
        @media screen {
          .receipt-print {
            display: none;
          }
        }
      `}</style>

      {/* Receipt Content */}
      <div ref={printRef} className="receipt-print">
        <div className="text-center mb-4">
          {/* Header */}
          <div className="mb-2">
            <h1 className="text-xl font-bold uppercase mb-1">{receiptHeader}</h1>
            {companyName && <p className="text-sm font-semibold">{companyName}</p>}
          </div>
          
          {/* Branch Info */}
          {(branchAddress || branchPhone || branchEmail) && (
            <div className="text-xs mb-3 space-y-0.5">
              {branchAddress && <p>{branchAddress}</p>}
              {branchPhone && <p>Tel: {branchPhone}</p>}
              {branchEmail && <p>{branchEmail}</p>}
            </div>
          )}

          {/* Divider */}
          <div className="border-t-2 border-dashed border-gray-400 my-3"></div>
        </div>

        {/* Transaction Info */}
        <div className="mb-4 text-sm">
          <div className="flex justify-between mb-1">
            <span className="font-semibold">Receipt #:</span>
            <span>{transaction.transactionNumber}</span>
          </div>
          <div className="flex justify-between mb-1">
            <span className="font-semibold">Date:</span>
            <span>{format(
              transaction.createdAt instanceof Timestamp 
                ? transaction.createdAt.toDate() 
                : new Date(transaction.createdAt),
              'dd/MM/yyyy HH:mm'
            )}</span>
          </div>
          {transaction.cashierId && (
            <div className="flex justify-between mb-1">
              <span className="font-semibold">Cashier:</span>
              <span>ID: {transaction.cashierId.substring(0, 8)}</span>
            </div>
          )}
          {transaction.customerId && (
            <div className="flex justify-between">
              <span className="font-semibold">Customer:</span>
              <span>ID: {transaction.customerId.substring(0, 8)}</span>
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="border-t border-dashed border-gray-300 my-3"></div>

        {/* Items */}
        <div className="mb-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-300">
                <th className="text-left py-1 font-semibold">Item</th>
                <th className="text-center py-1 font-semibold">Qty</th>
                <th className="text-right py-1 font-semibold">Price</th>
                <th className="text-right py-1 font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {transaction.items.map((item, index) => (
                <tr key={index} className="border-b border-gray-200">
                  <td className="py-2">
                    <div>
                      <p className="font-medium">{item.productName}</p>
                      {item.taxAmount > 0 && (
                        <p className="text-xs text-gray-600">Tax: {formatCurrency(item.taxAmount)}</p>
                      )}
                    </div>
                  </td>
                  <td className="text-center py-2">{item.quantity}</td>
                  <td className="text-right py-2">{formatCurrency(item.unitPrice)}</td>
                  <td className="text-right py-2 font-medium">{formatCurrency(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Divider */}
        <div className="border-t border-dashed border-gray-300 my-3"></div>

        {/* Totals */}
        <div className="mb-4 text-sm space-y-1">
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>{formatCurrency(transaction.subtotal)}</span>
          </div>
          {transaction.taxAmount > 0 && (
            <div className="flex justify-between">
              <span>Tax:</span>
              <span>{formatCurrency(transaction.taxAmount)}</span>
            </div>
          )}
          {transaction.discountAmount > 0 && (
            <div className="flex justify-between text-red-600">
              <span>Discount:</span>
              <span>-{formatCurrency(transaction.discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold border-t-2 border-gray-400 pt-2 mt-2">
            <span>TOTAL:</span>
            <span>{formatCurrency(transaction.total)}</span>
          </div>
        </div>

        {/* Payment Info */}
        {transaction.paymentDetails && (
          <>
            <div className="border-t border-dashed border-gray-300 my-3"></div>
            <div className="mb-4 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold">Payment Method:</span>
                <span>{transaction.paymentMethod}</span>
              </div>
              {transaction.paymentDetails.cashAmount && (
                <div className="flex justify-between">
                  <span>Cash Received:</span>
                  <span>{formatCurrency(transaction.paymentDetails.cashAmount)}</span>
                </div>
              )}
              {transaction.paymentDetails.change && transaction.paymentDetails.change > 0 && (
                <div className="flex justify-between">
                  <span>Change:</span>
                  <span>{formatCurrency(transaction.paymentDetails.change)}</span>
                </div>
              )}
              {transaction.paymentDetails.mpesaTransactionCode && (
                <div className="flex justify-between">
                  <span>M-Pesa Code:</span>
                  <span className="font-mono text-xs">{transaction.paymentDetails.mpesaTransactionCode}</span>
                </div>
              )}
            </div>
          </>
        )}

        {/* Notes */}
        {transaction.notes && (
          <>
            <div className="border-t border-dashed border-gray-300 my-3"></div>
            <div className="mb-4 text-sm">
              <p className="font-semibold mb-1">Notes:</p>
              <p className="text-xs">{transaction.notes}</p>
            </div>
          </>
        )}

        {/* eTIMS Fiscal Data */}
        {transaction.isFiscalized && (
          <>
            <div className="border-t-2 border-dashed border-gray-400 my-3"></div>
            <div className="mb-4 text-sm">
              <p className="font-semibold mb-2 text-center">eTIMS Fiscal Information</p>
              {transaction.cuInvoiceNumber && (
                <div className="flex justify-between mb-1">
                  <span className="font-semibold">CU Invoice #:</span>
                  <span className="font-mono text-xs">{transaction.cuInvoiceNumber}</span>
                </div>
              )}
              {transaction.fiscalSignature && (
                <div className="mb-2">
                  <p className="font-semibold mb-1">Fiscal Signature:</p>
                  <p className="text-xs font-mono break-all">{transaction.fiscalSignature}</p>
                </div>
              )}
              {transaction.qrCode && (
                <div className="mt-2 text-center">
                  <p className="font-semibold mb-1">Fiscal QR Code:</p>
                  <img 
                    src={transaction.qrCode} 
                    alt="Fiscal QR Code" 
                    className="mx-auto max-w-[120px] max-h-[120px]"
                    style={{ imageRendering: 'crisp-edges' }}
                  />
                </div>
              )}
              {transaction.fiscalizedAt && (
                <div className="flex justify-between mt-2 text-xs text-gray-600">
                  <span>Fiscalized:</span>
                  <span>{format(
                    transaction.fiscalizedAt instanceof Timestamp 
                      ? transaction.fiscalizedAt.toDate() 
                      : new Date(transaction.fiscalizedAt),
                    'dd/MM/yyyy HH:mm'
                  )}</span>
                </div>
              )}
            </div>
          </>
        )}

        {/* Footer */}
        <div className="border-t-2 border-dashed border-gray-400 mt-4 pt-4 text-center">
          <p className="text-xs mb-2">{receiptFooter}</p>
          <p className="text-xs text-gray-600">
            {format(new Date(), 'dd/MM/yyyy HH:mm:ss')}
          </p>
        </div>
      </div>
    </>
  );
}

