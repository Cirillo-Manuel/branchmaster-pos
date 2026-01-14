import React from 'react';
import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import { ReceiptTemplateProps } from '../types';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';
import { numberToWords } from '@/lib/utils/number-to-words';

const styles = StyleSheet.create({
  page: {
    padding: 0,
    fontSize: 11,
    fontFamily: 'Helvetica',
    backgroundColor: '#ffffff',
  },
  headerBar: {
    backgroundColor: '#0D9488', // Teal/Green color
    padding: 18,
    marginBottom: 20,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#ffffff',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  header: {
    marginBottom: 25,
    padding: 20,
    backgroundColor: '#4F46E5',
    borderRadius: 10,
    color: '#ffffff',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
    textTransform: 'uppercase',
    color: '#ffffff',
  },
  companyName: {
    fontSize: 16,
    marginBottom: 4,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  branchInfo: {
    fontSize: 11,
    marginTop: 10,
    color: '#E0E7FF',
  },
  divider: {
    borderTop: '2px solid #E5E7EB',
    marginVertical: 20,
  },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#4F46E5',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    fontSize: 11,
    paddingVertical: 4,
  },
  label: {
    fontWeight: 'bold',
    color: '#374151',
  },
  table: {
    marginBottom: 20,
    borderRadius: 8,
    overflow: 'hidden',
    border: '1px solid #E5E7EB',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    padding: 12,
    borderBottom: '2px solid #4F46E5',
  },
  tableRow: {
    flexDirection: 'row',
    padding: 10,
    marginBottom: 0,
    borderBottom: '1px solid #E5E7EB',
    backgroundColor: '#ffffff',
  },
  tableCol1: {
    width: '45%',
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
    width: '20%',
    textAlign: 'right',
    fontWeight: 'bold',
    color: '#4F46E5',
  },
  itemName: {
    fontSize: 11,
    marginBottom: 3,
    fontWeight: 'bold',
    color: '#111827',
  },
  itemTax: {
    fontSize: 9,
    color: '#6B7280',
  },
  totals: {
    marginTop: 20,
    padding: 15,
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    border: '1px solid #E5E7EB',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
    fontSize: 11,
  },
  grandTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTop: '2px solid #4F46E5',
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4F46E5',
  },
  footer: {
    marginTop: 30,
    padding: 15,
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 10,
    color: '#6B7280',
  },
  paymentInfo: {
    marginTop: 20,
    padding: 15,
    backgroundColor: '#EEF2FF',
    borderRadius: 8,
    border: '1px solid #C7D2FE',
  },
  paymentTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#4F46E5',
  },
  notes: {
    marginTop: 20,
    fontSize: 10,
    fontStyle: 'italic',
    padding: 12,
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    border: '1px solid #FDE68A',
    color: '#92400E',
  },
});

export function ModernTemplate({ transaction, branch, company }: ReceiptTemplateProps) {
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

  const transactionDate = transaction.createdAt instanceof Timestamp
    ? transaction.createdAt.toDate()
    : new Date(transaction.createdAt);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header with gradient effect */}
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

        {/* Transaction Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Transaction Details</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Receipt Number:</Text>
            <Text>{transaction.transactionNumber}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Date & Time:</Text>
            <Text>{format(transactionDate, 'dd/MM/yyyy HH:mm')}</Text>
          </View>
          {transaction.cashierId && (
            <View style={styles.row}>
              <Text style={styles.label}>Cashier ID:</Text>
              <Text>{transaction.cashierId.substring(0, 8)}</Text>
            </View>
          )}
          {transaction.customerId && (
            <View style={styles.row}>
              <Text style={styles.label}>Customer ID:</Text>
              <Text>{transaction.customerId.substring(0, 8)}</Text>
            </View>
          )}
        </View>

        <View style={styles.divider} />

        {/* Items Table */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Items</Text>
          <View style={styles.table}>
            <View style={styles.tableHeader}>
              <Text style={[styles.tableCol1, { color: '#4F46E5', fontWeight: 'bold' }]}>Item</Text>
              <Text style={[styles.tableCol2, { color: '#4F46E5', fontWeight: 'bold' }]}>Qty</Text>
              <Text style={[styles.tableCol3, { color: '#4F46E5', fontWeight: 'bold' }]}>Price</Text>
              <Text style={[styles.tableCol4, { color: '#4F46E5' }]}>Total</Text>
            </View>
            {transaction.items.map((item, index) => (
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
        </View>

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
            <Text style={styles.paymentTitle}>Payment Information</Text>
            <View style={styles.row}>
              <Text style={styles.label}>Method:</Text>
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
                <Text style={{ fontFamily: 'Courier' }}>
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
          <View style={[styles.notes, { borderTop: '1px solid #0D9488', paddingTop: 8, marginTop: 10 }]}>
            <Text style={[styles.label, { color: '#0D9488', marginBottom: 4 }]}>eTIMS Fiscal Information</Text>
            {transaction.cuInvoiceNumber && (
              <View style={styles.row}>
                <Text style={styles.label}>CU Invoice #:</Text>
                <Text style={{ fontFamily: 'Courier', fontSize: 8 }}>{transaction.cuInvoiceNumber}</Text>
              </View>
            )}
            {transaction.fiscalSignature && (
              <View style={{ marginTop: 3 }}>
                <Text style={[styles.label, { fontSize: 8 }]}>Fiscal Signature:</Text>
                <Text style={{ fontSize: 6, fontFamily: 'Courier' }}>
                  {transaction.fiscalSignature}
                </Text>
              </View>
            )}
            {transaction.qrCode && (
              <View style={{ marginTop: 3, alignItems: 'center' }}>
                <Text style={{ fontSize: 8, marginBottom: 2 }}>Fiscal QR Code:</Text>
                {transaction.qrCode.startsWith('data:image') || transaction.qrCode.startsWith('http') ? (
                  <Image 
                    src={transaction.qrCode} 
                    style={{ width: 60, height: 60 }}
                  />
                ) : (
                  <Text style={{ fontSize: 6, fontStyle: 'italic' }}>
                    {transaction.qrCode}
                  </Text>
                )}
              </View>
            )}
            {transaction.fiscalizedAt && (
              <View style={[styles.row, { marginTop: 3 }]}>
                <Text style={{ fontSize: 7 }}>Fiscalized:</Text>
                <Text style={{ fontSize: 7 }}>
                  {format(
                    transaction.fiscalizedAt instanceof Timestamp
                      ? transaction.fiscalizedAt.toDate()
                      : new Date(transaction.fiscalizedAt),
                    'dd/MM/yyyy HH:mm'
                  )}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Footer */}
        <View style={styles.footer}>
          <Text>{receiptFooter}</Text>
          <Text style={{ marginTop: 8 }}>{format(new Date(), 'dd/MM/yyyy HH:mm:ss')}</Text>
        </View>
      </Page>
    </Document>
  );
}

