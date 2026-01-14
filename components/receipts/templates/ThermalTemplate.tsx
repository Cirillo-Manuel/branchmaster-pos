import React from 'react';
import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import { ReceiptTemplateProps } from '../types';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';

const styles = StyleSheet.create({
  page: {
    padding: 10,
    fontSize: 10,
    fontFamily: 'Helvetica',
    width: 226.77, // 80mm in points
  },
  header: {
    marginBottom: 8,
    textAlign: 'center',
  },
  title: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  companyName: {
    fontSize: 9,
    marginBottom: 2,
  },
  branchInfo: {
    fontSize: 8,
    marginBottom: 4,
    textAlign: 'center',
  },
  divider: {
    borderTop: '1px dashed #000',
    marginVertical: 6,
  },
  section: {
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 3,
    fontSize: 9,
  },
  label: {
    fontWeight: 'bold',
  },
  table: {
    marginBottom: 6,
  },
  tableRow: {
    flexDirection: 'row',
    marginBottom: 4,
    fontSize: 8,
  },
  tableCol1: {
    width: '40%',
  },
  tableCol2: {
    width: '15%',
    textAlign: 'center',
  },
  tableCol3: {
    width: '20%',
    textAlign: 'right',
  },
  tableCol4: {
    width: '25%',
    textAlign: 'right',
    fontWeight: 'bold',
  },
  itemName: {
    fontSize: 8,
    marginBottom: 1,
  },
  itemTax: {
    fontSize: 7,
    color: '#666',
  },
  totals: {
    marginTop: 6,
    paddingTop: 6,
    borderTop: '1px dashed #000',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
    fontSize: 9,
  },
  grandTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 4,
    borderTop: '2px solid #000',
    fontSize: 11,
    fontWeight: 'bold',
  },
  footer: {
    marginTop: 8,
    paddingTop: 6,
    borderTop: '1px dashed #000',
    textAlign: 'center',
    fontSize: 8,
  },
  paymentInfo: {
    marginTop: 6,
    paddingTop: 6,
    borderTop: '1px dashed #000',
    fontSize: 9,
  },
  notes: {
    marginTop: 6,
    fontSize: 8,
    fontStyle: 'italic',
  },
  etimsSection: {
    marginTop: 6,
    paddingTop: 6,
    borderTop: '1px dashed #000',
    fontSize: 8,
  },
  etimsTitle: {
    fontSize: 9,
    fontWeight: 'bold',
    marginBottom: 4,
    textAlign: 'center',
  },
  etimsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
    fontSize: 7,
  },
  etimsSignature: {
    fontSize: 6,
    fontFamily: 'Courier',
    marginTop: 2,
    wordBreak: 'break-all',
  },
  qrCodeContainer: {
    marginTop: 4,
    alignItems: 'center',
  },
  qrCodeImage: {
    width: 60,
    height: 60,
  },
});

export function ThermalTemplate({ transaction, branch, company }: ReceiptTemplateProps) {
  const receiptHeader = branch?.settings?.receiptPrintingDetails?.headerText || 
                        branch?.settings?.receiptHeader || 
                        branch?.name || 
                        'RECEIPT';

  const receiptFooter = branch?.settings?.receiptPrintingDetails?.footerText || 
                        branch?.settings?.receiptFooter || 
                        'Thank you for your business!';

  const companyName = company?.name || branch?.companyId || 'Company Name';
  const branchAddress = branch?.address || '';
  const branchPhone = branch?.phone || '';
  const branchEmail = branch?.email || '';

  // Handle transaction date safely
  let transactionDate: Date;
  if (!transaction.createdAt) {
    transactionDate = new Date();
  } else if (transaction.createdAt && typeof transaction.createdAt === 'object' && 'toDate' in transaction.createdAt) {
    transactionDate = (transaction.createdAt as Timestamp).toDate();
  } else if (transaction.createdAt && Object.prototype.toString.call(transaction.createdAt) === '[object Date]') {
    transactionDate = transaction.createdAt as Date;
  } else {
    try {
      transactionDate = new Date(transaction.createdAt);
      // Check if date is valid
      if (isNaN(transactionDate.getTime())) {
        transactionDate = new Date();
      }
    } catch (e) {
      console.error('Error parsing transaction date:', e);
      transactionDate = new Date();
    }
  }

  // Helper function to safely parse fiscalized date
  const getFiscalizedDate = (): Date | null => {
    if (!transaction.fiscalizedAt) return null;
    try {
      if (transaction.fiscalizedAt && typeof transaction.fiscalizedAt === 'object' && 'toDate' in transaction.fiscalizedAt) {
        return (transaction.fiscalizedAt as Timestamp).toDate();
      } else if (transaction.fiscalizedAt && Object.prototype.toString.call(transaction.fiscalizedAt) === '[object Date]') {
        return transaction.fiscalizedAt as Date;
      } else {
        const date = new Date(transaction.fiscalizedAt);
        return isNaN(date.getTime()) ? null : date;
      }
    } catch (e) {
      console.error('Error parsing fiscalized date:', e);
      return null;
    }
  };

  const fiscalizedDate = getFiscalizedDate();

  return (
    <Document>
      <Page size={[226.77, 'auto']} style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>{receiptHeader}</Text>
          {companyName && <Text style={styles.companyName}>{companyName}</Text>}
          {(branchAddress || branchPhone || branchEmail) && (
            <View style={styles.branchInfo}>
              {branchAddress && <Text>{branchAddress}</Text>}
              {branchPhone && <Text>Tel: {branchPhone}</Text>}
              {branchEmail && <Text>{branchEmail}</Text>}
            </View>
          )}
        </View>

        <View style={styles.divider} />

        {/* Transaction Info */}
        <View style={styles.section}>
          <View style={styles.row}>
            <Text style={styles.label}>Receipt #:</Text>
            <Text>{transaction.transactionNumber}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Date:</Text>
            <Text>{format(transactionDate, 'dd/MM/yyyy HH:mm')}</Text>
          </View>
          {transaction.cashierId && (
            <View style={styles.row}>
              <Text style={styles.label}>Cashier:</Text>
              <Text>ID: {transaction.cashierId.substring(0, 8)}</Text>
            </View>
          )}
          {transaction.customerId && (
            <View style={styles.row}>
              <Text style={styles.label}>Customer:</Text>
              <Text>ID: {transaction.customerId.substring(0, 8)}</Text>
            </View>
          )}
        </View>

        <View style={styles.divider} />

        {/* Items */}
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <Text style={[styles.tableCol1, styles.label]}>Item</Text>
            <Text style={[styles.tableCol2, styles.label]}>Qty</Text>
            <Text style={[styles.tableCol3, styles.label]}>Price</Text>
            <Text style={[styles.tableCol4, styles.label]}>Total</Text>
          </View>
          {(transaction.items || []).map((item, index) => (
            <View key={index} style={styles.tableRow}>
              <View style={styles.tableCol1}>
                <Text style={styles.itemName}>{item.productName}</Text>
                {item.taxAmount > 0 && (
                  <Text style={styles.itemTax}>Tax: {formatCurrency(item.taxAmount)}</Text>
                )}
              </View>
              <Text style={styles.tableCol2}>{item.quantity}</Text>
              <Text style={styles.tableCol3}>{formatCurrency(item.unitPrice)}</Text>
              <Text style={styles.tableCol4}>{formatCurrency(item.total)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.divider} />

        {/* Totals */}
        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text>Subtotal:</Text>
            <Text>{formatCurrency(transaction.subtotal)}</Text>
          </View>
          {transaction.taxAmount > 0 && (
            <View style={styles.totalRow}>
              <Text>Tax:</Text>
              <Text>{formatCurrency(transaction.taxAmount)}</Text>
            </View>
          )}
          {transaction.discountAmount > 0 && (
            <View style={styles.totalRow}>
              <Text>Discount:</Text>
              <Text>-{formatCurrency(transaction.discountAmount)}</Text>
            </View>
          )}
          <View style={styles.grandTotal}>
            <Text>TOTAL:</Text>
            <Text>{formatCurrency(transaction.total)}</Text>
          </View>
        </View>

        {/* Payment Info */}
        {transaction.paymentDetails && (
          <View style={styles.paymentInfo}>
            <View style={styles.row}>
              <Text style={styles.label}>Payment Method:</Text>
              <Text>{transaction.paymentMethod}</Text>
            </View>
            {transaction.paymentDetails.cashAmount && (
              <View style={styles.row}>
                <Text>Cash Received:</Text>
                <Text>{formatCurrency(transaction.paymentDetails.cashAmount)}</Text>
              </View>
            )}
            {transaction.paymentDetails.change && transaction.paymentDetails.change > 0 && (
              <View style={styles.row}>
                <Text>Change:</Text>
                <Text>{formatCurrency(transaction.paymentDetails.change)}</Text>
              </View>
            )}
            {transaction.paymentDetails.mpesaTransactionCode && (
              <View style={styles.row}>
                <Text>M-Pesa Code:</Text>
                <Text style={{ fontFamily: 'Courier', fontSize: 8 }}>
                  {transaction.paymentDetails.mpesaTransactionCode}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Notes */}
        {transaction.notes && (
          <View style={styles.notes}>
            <Text style={styles.label}>Notes:</Text>
            <Text>{transaction.notes}</Text>
          </View>
        )}

        {/* eTIMS Fiscal Data */}
        {transaction.isFiscalized && (
          <View style={styles.etimsSection}>
            <Text style={styles.etimsTitle}>eTIMS Fiscal Information</Text>
            {transaction.cuInvoiceNumber && (
              <View style={styles.etimsRow}>
                <Text style={styles.label}>CU Invoice #:</Text>
                <Text style={{ fontFamily: 'Courier', fontSize: 7 }}>
                  {transaction.cuInvoiceNumber}
                </Text>
              </View>
            )}
            {transaction.fiscalSignature && (
              <View style={{ marginTop: 2 }}>
                <Text style={styles.label}>Fiscal Signature:</Text>
                <Text style={styles.etimsSignature}>{transaction.fiscalSignature}</Text>
              </View>
            )}
            {transaction.qrCode && typeof transaction.qrCode === 'string' && (
              <View style={styles.qrCodeContainer}>
                <Text style={{ fontSize: 7, marginBottom: 2 }}>Fiscal QR Code:</Text>
                {/* Render QR code image if it's a base64 data URL or URL */}
                {transaction.qrCode.startsWith('data:image') || transaction.qrCode.startsWith('http') ? (
                  <Image 
                    src={transaction.qrCode} 
                    style={styles.qrCodeImage}
                  />
                ) : (
                  <Text style={{ fontSize: 6, fontStyle: 'italic' }}>
                    {transaction.qrCode}
                  </Text>
                )}
              </View>
            )}
            {fiscalizedDate && (
              <View style={[styles.etimsRow, { marginTop: 4 }]}>
                <Text style={{ fontSize: 6 }}>Fiscalized:</Text>
                <Text style={{ fontSize: 6 }}>
                  {format(fiscalizedDate, 'dd/MM/yyyy HH:mm')}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Footer */}
        <View style={styles.footer}>
          <Text>{receiptFooter}</Text>
          <Text style={{ marginTop: 4 }}>{format(new Date(), 'dd/MM/yyyy HH:mm:ss')}</Text>
        </View>
      </Page>
    </Document>
  );
}

