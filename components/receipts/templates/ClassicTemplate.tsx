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
    fontFamily: 'Courier',
    width: 226.77, // 80mm in points
  },
  header: {
    marginBottom: 8,
    textAlign: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  companyName: {
    fontSize: 10,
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
  doubleDivider: {
    borderTop: '2px dashed #000',
    marginVertical: 8,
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
  centeredRow: {
    flexDirection: 'row',
    justifyContent: 'center',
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
    marginBottom: 3,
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
    width: '22%',
    textAlign: 'right',
  },
  tableCol4: {
    width: '23%',
    textAlign: 'right',
    fontWeight: 'bold',
  },
  itemName: {
    fontSize: 8,
    marginBottom: 1,
  },
  itemTax: {
    fontSize: 7,
  },
  totals: {
    marginTop: 6,
    paddingTop: 6,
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
    borderTop: '2px dashed #000',
    fontSize: 12,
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
    borderTop: '1px dashed #000',
    paddingTop: 6,
  },
  separator: {
    textAlign: 'center',
    marginVertical: 4,
    fontSize: 8,
  },
});

export function ClassicTemplate({ transaction, branch, company }: ReceiptTemplateProps) {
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
      <Page size={[226.77, 'auto']} style={styles.page}>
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

        <View style={styles.doubleDivider} />

        {/* Transaction Info */}
        <View style={styles.section}>
          <View style={styles.centeredRow}>
            <Text>--------------------------------</Text>
          </View>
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
              <Text>{transaction.cashierId.substring(0, 8)}</Text>
            </View>
          )}
          {transaction.customerId && (
            <View style={styles.row}>
              <Text style={styles.label}>Customer:</Text>
              <Text>{transaction.customerId.substring(0, 8)}</Text>
            </View>
          )}
          <View style={styles.centeredRow}>
            <Text>--------------------------------</Text>
          </View>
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

        <View style={styles.doubleDivider} />

        {/* Payment Info */}
        {transaction.paymentDetails && (
          <View style={styles.paymentInfo}>
            <View style={styles.row}>
              <Text style={styles.label}>Payment:</Text>
              <Text>{transaction.paymentMethod}</Text>
            </View>
            {transaction.paymentDetails.cashAmount && (
              <View style={styles.row}>
                <Text>Cash:</Text>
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
                <Text>M-Pesa:</Text>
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
          <View style={[styles.notes, { borderTop: '1px dashed #000', paddingTop: 6, marginTop: 8 }]}>
            <Text style={[styles.label, { marginBottom: 3 }]}>eTIMS Fiscal Information</Text>
            {transaction.cuInvoiceNumber && (
              <View style={styles.row}>
                <Text style={styles.label}>CU Invoice #:</Text>
                <Text style={{ fontFamily: 'Courier', fontSize: 7 }}>{transaction.cuInvoiceNumber}</Text>
              </View>
            )}
            {transaction.fiscalSignature && (
              <View style={{ marginTop: 2 }}>
                <Text style={[styles.label, { fontSize: 7 }]}>Fiscal Signature:</Text>
                <Text style={{ fontSize: 6, fontFamily: 'Courier' }}>
                  {transaction.fiscalSignature}
                </Text>
              </View>
            )}
            {transaction.qrCode && (
              <View style={{ marginTop: 2, alignItems: 'center' }}>
                <Text style={{ fontSize: 7, marginBottom: 1 }}>Fiscal QR Code:</Text>
                {transaction.qrCode.startsWith('data:image') || transaction.qrCode.startsWith('http') ? (
                  <Image 
                    src={transaction.qrCode} 
                    style={{ width: 50, height: 50 }}
                  />
                ) : (
                  <Text style={{ fontSize: 6, fontStyle: 'italic' }}>
                    {transaction.qrCode}
                  </Text>
                )}
              </View>
            )}
            {transaction.fiscalizedAt && (
              <View style={[styles.row, { marginTop: 2 }]}>
                <Text style={{ fontSize: 6 }}>Fiscalized:</Text>
                <Text style={{ fontSize: 6 }}>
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
          <View style={styles.centeredRow}>
            <Text>================================</Text>
          </View>
          <Text>{receiptFooter}</Text>
          <Text style={{ marginTop: 4 }}>{format(new Date(), 'dd/MM/yyyy HH:mm:ss')}</Text>
          <View style={styles.centeredRow}>
            <Text>================================</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

