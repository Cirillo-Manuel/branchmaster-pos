import React from 'react';
import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import { ReceiptTemplateProps } from '../types';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';

const styles = StyleSheet.create({
  page: {
    padding: 50,
    fontSize: 13,
    fontFamily: 'Helvetica',
    backgroundColor: '#ffffff',
  },
  header: {
    marginBottom: 40,
    textAlign: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 10,
    letterSpacing: 2,
    color: '#000000',
  },
  companyName: {
    fontSize: 14,
    marginBottom: 6,
    color: '#666666',
    fontWeight: 'normal',
  },
  branchInfo: {
    fontSize: 11,
    marginTop: 15,
    textAlign: 'center',
    color: '#999999',
    lineHeight: 1.6,
  },
  divider: {
    marginVertical: 30,
  },
  section: {
    marginBottom: 30,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    fontSize: 12,
    paddingBottom: 8,
  },
  label: {
    fontWeight: 'normal',
    color: '#666666',
  },
  value: {
    color: '#000000',
  },
  table: {
    marginBottom: 30,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    marginBottom: 8,
    fontSize: 11,
    borderBottom: '0.5px solid #E5E5E5',
  },
  tableCol1: {
    width: '50%',
  },
  tableCol2: {
    width: '15%',
    textAlign: 'center',
    color: '#666666',
  },
  tableCol3: {
    width: '17.5%',
    textAlign: 'right',
    color: '#666666',
  },
  tableCol4: {
    width: '17.5%',
    textAlign: 'right',
    fontWeight: 'bold',
  },
  itemName: {
    fontSize: 12,
    marginBottom: 4,
    color: '#000000',
  },
  itemTax: {
    fontSize: 10,
    color: '#999999',
  },
  totals: {
    marginTop: 40,
    paddingTop: 30,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    fontSize: 12,
    paddingBottom: 6,
  },
  grandTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingTop: 20,
    fontSize: 20,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  footer: {
    marginTop: 50,
    paddingTop: 30,
    textAlign: 'center',
    fontSize: 11,
    color: '#999999',
  },
  paymentInfo: {
    marginTop: 30,
    paddingTop: 20,
    fontSize: 12,
  },
  notes: {
    marginTop: 30,
    fontSize: 11,
    color: '#666666',
    lineHeight: 1.8,
  },
});

export function MinimalTemplate({ transaction, branch, company }: ReceiptTemplateProps) {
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
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>{receiptHeader}</Text>
          {companyName && <Text style={styles.companyName}>{companyName}</Text>}
          {(branchAddress || branchPhone || branchEmail) && (
            <View style={styles.branchInfo}>
              {branchAddress && <Text>{branchAddress}</Text>}
              {branchPhone && <Text>{branchPhone}</Text>}
              {branchEmail && <Text>{branchEmail}</Text>}
            </View>
          )}
        </View>

        <View style={styles.divider} />

        {/* Transaction Info */}
        <View style={styles.section}>
          <View style={styles.row}>
            <Text style={styles.label}>Receipt Number</Text>
            <Text style={styles.value}>{transaction.transactionNumber}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Date</Text>
            <Text style={styles.value}>{format(transactionDate, 'dd MMM yyyy, HH:mm')}</Text>
          </View>
          {transaction.cashierId && (
            <View style={styles.row}>
              <Text style={styles.label}>Cashier</Text>
              <Text style={styles.value}>{transaction.cashierId.substring(0, 8)}</Text>
            </View>
          )}
          {transaction.customerId && (
            <View style={styles.row}>
              <Text style={styles.label}>Customer</Text>
              <Text style={styles.value}>{transaction.customerId.substring(0, 8)}</Text>
            </View>
          )}
        </View>

        {/* Items */}
        <View style={styles.table}>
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

        {/* Totals */}
        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text style={styles.label}>Subtotal</Text>
            <Text style={styles.value}>{formatCurrency(transaction.subtotal)}</Text>
          </View>
          {transaction.taxAmount > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.label}>Tax</Text>
              <Text style={styles.value}>{formatCurrency(transaction.taxAmount)}</Text>
            </View>
          )}
          {transaction.discountAmount > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.label}>Discount</Text>
              <Text style={styles.value}>-{formatCurrency(transaction.discountAmount)}</Text>
            </View>
          )}
          <View style={styles.grandTotal}>
            <Text>Total</Text>
            <Text>{formatCurrency(transaction.total)}</Text>
          </View>
        </View>

        {/* Payment Info */}
        {transaction.paymentDetails && (
          <View style={styles.paymentInfo}>
            <View style={styles.row}>
              <Text style={styles.label}>Payment Method</Text>
              <Text style={styles.value}>{transaction.paymentMethod}</Text>
            </View>
            {transaction.paymentDetails.cashAmount && (
              <View style={styles.row}>
                <Text style={styles.label}>Cash Received</Text>
                <Text style={styles.value}>{formatCurrency(transaction.paymentDetails.cashAmount)}</Text>
              </View>
            )}
            {transaction.paymentDetails.change && transaction.paymentDetails.change > 0 && (
              <View style={styles.row}>
                <Text style={styles.label}>Change</Text>
                <Text style={styles.value}>{formatCurrency(transaction.paymentDetails.change)}</Text>
              </View>
            )}
            {transaction.paymentDetails.mpesaTransactionCode && (
              <View style={styles.row}>
                <Text style={styles.label}>M-Pesa Code</Text>
                <Text style={[styles.value, { fontFamily: 'Courier' }]}>
                  {transaction.paymentDetails.mpesaTransactionCode}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Notes */}
        {transaction.notes && (
          <View style={styles.notes}>
            <Text>{transaction.notes}</Text>
          </View>
        )}

        {/* eTIMS Fiscal Data */}
        {transaction.isFiscalized && (
          <View style={[styles.notes, { borderTop: '1px solid #ddd', paddingTop: 15, marginTop: 20 }]}>
            <Text style={{ fontSize: 11, fontWeight: 'bold', marginBottom: 8 }}>eTIMS Fiscal Information</Text>
            {transaction.cuInvoiceNumber && (
              <View style={styles.row}>
                <Text style={styles.label}>CU Invoice #:</Text>
                <Text style={{ fontFamily: 'Courier', fontSize: 10 }}>{transaction.cuInvoiceNumber}</Text>
              </View>
            )}
            {transaction.fiscalSignature && (
              <View style={{ marginTop: 8 }}>
                <Text style={[styles.label, { fontSize: 10 }]}>Fiscal Signature:</Text>
                <Text style={{ fontSize: 8, fontFamily: 'Courier', marginTop: 4 }}>
                  {transaction.fiscalSignature}
                </Text>
              </View>
            )}
            {transaction.qrCode && (
              <View style={{ marginTop: 8, alignItems: 'center' }}>
                <Text style={{ fontSize: 10, marginBottom: 4 }}>Fiscal QR Code:</Text>
                {transaction.qrCode.startsWith('data:image') || transaction.qrCode.startsWith('http') ? (
                  <Image 
                    src={transaction.qrCode} 
                    style={{ width: 100, height: 100 }}
                  />
                ) : (
                  <Text style={{ fontSize: 8, fontStyle: 'italic' }}>
                    {transaction.qrCode}
                  </Text>
                )}
              </View>
            )}
            {transaction.fiscalizedAt && (
              <View style={[styles.row, { marginTop: 8 }]}>
                <Text style={{ fontSize: 9 }}>Fiscalized:</Text>
                <Text style={{ fontSize: 9 }}>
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
          <Text style={{ marginTop: 15 }}>{format(new Date(), 'dd MMM yyyy, HH:mm')}</Text>
        </View>
      </Page>
    </Document>
  );
}

