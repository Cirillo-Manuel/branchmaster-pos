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
  },
  headerBar: {
    backgroundColor: '#FFD700',
    padding: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerLeft: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
  },
  headerRight: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
  },
  billingSection: {
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  billingColumn: {
    width: '30%',
  },
  billingTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#000',
  },
  billingRow: {
    marginBottom: 6,
    fontSize: 10,
  },
  billingLabel: {
    fontWeight: 'bold',
    marginBottom: 2,
  },
  billingValue: {
    borderBottom: '1px solid #ccc',
    paddingBottom: 2,
    minHeight: 15,
  },
  receiptDetails: {
    width: '30%',
  },
  header: {
    marginBottom: 20,
    textAlign: 'center',
    borderBottom: '2px solid #000',
    paddingBottom: 15,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  companyName: {
    fontSize: 14,
    marginBottom: 4,
    fontWeight: 'bold',
  },
  branchInfo: {
    fontSize: 10,
    marginTop: 8,
    textAlign: 'center',
    color: '#666',
  },
  divider: {
    borderTop: '1px solid #ccc',
    marginVertical: 15,
  },
  section: {
    marginBottom: 15,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
    fontSize: 11,
  },
  label: {
    fontWeight: 'bold',
  },
  table: {
    marginBottom: 15,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#FFD700',
    padding: 10,
    marginBottom: 5,
    borderBottom: '2px solid #000',
  },
  tableHeaderText: {
    fontWeight: 'bold',
    color: '#000',
  },
  tableRow: {
    flexDirection: 'row',
    padding: 8,
    marginBottom: 3,
    borderBottom: '1px solid #eee',
    fontSize: 10,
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
  },
  itemName: {
    fontSize: 10,
    marginBottom: 2,
    fontWeight: 'bold',
  },
  itemTax: {
    fontSize: 9,
    color: '#666',
  },
  totals: {
    marginTop: 15,
    paddingTop: 15,
    borderTop: '2px solid #000',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
    fontSize: 11,
  },
  grandTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTop: '3px solid #000',
    fontSize: 16,
    fontWeight: 'bold',
  },
  footer: {
    marginTop: 30,
    paddingTop: 15,
    borderTop: '1px solid #ccc',
    textAlign: 'center',
    fontSize: 10,
    color: '#666',
  },
  paymentInfo: {
    marginTop: 15,
    paddingTop: 15,
    borderTop: '1px solid #ccc',
    fontSize: 11,
    backgroundColor: '#f9f9f9',
    padding: 10,
    borderRadius: 5,
  },
  notes: {
    marginTop: 15,
    fontSize: 10,
    fontStyle: 'italic',
    padding: 10,
    backgroundColor: '#fff9e6',
    borderRadius: 5,
  },
});

export function StandardTemplate({ transaction, branch, company }: ReceiptTemplateProps) {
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

  const amountInWords = numberToWords(transaction.total);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header Bar */}
        <View style={styles.headerBar}>
          <Text style={styles.headerLeft}>{companyName || 'Company Name'}</Text>
          <Text style={styles.headerRight}>Bill Receipt</Text>
        </View>

        {/* Billing Information Section */}
        <View style={styles.billingSection}>
          {/* Bill From */}
          <View style={styles.billingColumn}>
            <Text style={styles.billingTitle}>Bill From:</Text>
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>Company Name:</Text>
              <Text style={styles.billingValue}>{companyName || branch?.name || ''}</Text>
            </View>
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>Address:</Text>
              <Text style={styles.billingValue}>{branchAddress || ''}</Text>
            </View>
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>City:</Text>
              <Text style={styles.billingValue}>{branch?.city || ''}</Text>
            </View>
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>Email Address:</Text>
              <Text style={styles.billingValue}>{branchEmail || ''}</Text>
            </View>
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>Phone:</Text>
              <Text style={styles.billingValue}>{branchPhone || ''}</Text>
            </View>
          </View>

          {/* Bill To */}
          <View style={styles.billingColumn}>
            <Text style={styles.billingTitle}>Bill To:</Text>
            {transaction.customerId ? (
              <>
                <View style={styles.billingRow}>
                  <Text style={styles.billingLabel}>Customer ID:</Text>
                  <Text style={styles.billingValue}>{transaction.customerId.substring(0, 12)}</Text>
                </View>
              </>
            ) : (
              <View style={styles.billingRow}>
                <Text style={styles.billingLabel}>Customer:</Text>
                <Text style={styles.billingValue}>Walk-in Customer</Text>
              </View>
            )}
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>Date:</Text>
              <Text style={styles.billingValue}>{format(transactionDate, 'dd/MM/yyyy')}</Text>
            </View>
          </View>

          {/* Receipt Details */}
          <View style={styles.receiptDetails}>
            <Text style={styles.billingTitle}>Receipt Details:</Text>
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>Receipt No:</Text>
              <Text style={styles.billingValue}>{transaction.transactionNumber}</Text>
            </View>
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>Date of Receipt:</Text>
              <Text style={styles.billingValue}>{format(transactionDate, 'dd/MM/yyyy')}</Text>
            </View>
            <View style={styles.billingRow}>
              <Text style={styles.billingLabel}>Payment Due:</Text>
              <Text style={styles.billingValue}>Immediate</Text>
            </View>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Items Table */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableCol1, styles.tableHeaderText]}>Description</Text>
            <Text style={[styles.tableCol2, styles.tableHeaderText]}>Quantity</Text>
            <Text style={[styles.tableCol3, styles.tableHeaderText]}>Unit Price</Text>
            <Text style={[styles.tableCol4, styles.tableHeaderText]}>Amount</Text>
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

        <View style={styles.divider} />

        {/* Summary Section */}
        <View style={styles.totals}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 }}>
            <View style={{ width: '45%' }}>
              <View style={styles.totalRow}>
                <Text style={styles.label}>Tax Rate:</Text>
                <Text>{transaction.taxAmount > 0 ? '16%' : '0%'}</Text>
              </View>
              <View style={styles.totalRow}>
                <Text style={styles.label}>Shipping:</Text>
                <Text>Ksh 0.00</Text>
              </View>
            </View>
            <View style={{ width: '45%' }}>
              <View style={styles.totalRow}>
                <Text style={styles.label}>Subtotal:</Text>
                <Text>{formatCurrency(transaction.subtotal)}</Text>
              </View>
              {transaction.taxAmount > 0 && (
                <View style={styles.totalRow}>
                  <Text style={styles.label}>Sales Tax:</Text>
                  <Text>{formatCurrency(transaction.taxAmount)}</Text>
                </View>
              )}
              {transaction.discountAmount > 0 && (
                <View style={styles.totalRow}>
                  <Text style={styles.label}>Miscellaneous:</Text>
                  <Text>-{formatCurrency(transaction.discountAmount)}</Text>
                </View>
              )}
            </View>
          </View>
          
          {/* Invoice Total Bar */}
          <View style={[styles.tableHeader, { marginTop: 10 }]}>
            <Text style={[styles.tableHeaderText, { fontSize: 14 }]}>Invoice Total:</Text>
            <Text style={[styles.tableHeaderText, { fontSize: 14 }]}>{formatCurrency(transaction.total)}</Text>
          </View>
        </View>

        {/* Amount in Words */}
        <View style={styles.notes}>
          <Text style={[styles.label, { marginBottom: 5 }]}>Amount in Words:</Text>
          <Text style={{ fontSize: 10, fontStyle: 'italic' }}>{amountInWords}</Text>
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
                <Text>M-Pesa Transaction Code:</Text>
                <Text style={{ fontFamily: 'Courier' }}>
                  {transaction.paymentDetails.mpesaTransactionCode}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Comments Section */}
        {transaction.notes && (
          <View style={[styles.notes, { marginTop: 15 }]}>
            <Text style={[styles.label, { marginBottom: 5 }]}>Comments or Special Instructions:</Text>
            <Text style={{ fontSize: 10 }}>{transaction.notes}</Text>
          </View>
        )}

        {/* eTIMS Fiscal Data */}
        {transaction.isFiscalized && (
          <View style={[styles.notes, { marginTop: 15, borderTop: '1px solid #ddd', paddingTop: 10 }]}>
            <Text style={[styles.label, { marginBottom: 5, fontSize: 11 }]}>eTIMS Fiscal Information</Text>
            {transaction.cuInvoiceNumber && (
              <View style={styles.row}>
                <Text style={styles.label}>CU Invoice #:</Text>
                <Text style={{ fontFamily: 'Courier', fontSize: 9 }}>{transaction.cuInvoiceNumber}</Text>
              </View>
            )}
            {transaction.fiscalSignature && (
              <View style={{ marginTop: 5 }}>
                <Text style={[styles.label, { fontSize: 9 }]}>Fiscal Signature:</Text>
                <Text style={{ fontSize: 7, fontFamily: 'Courier' }}>
                  {transaction.fiscalSignature}
                </Text>
              </View>
            )}
            {transaction.qrCode && (
              <View style={{ marginTop: 5, alignItems: 'center' }}>
                <Text style={{ fontSize: 9, marginBottom: 2 }}>Fiscal QR Code:</Text>
                {transaction.qrCode.startsWith('data:image') || transaction.qrCode.startsWith('http') ? (
                  <Image 
                    src={transaction.qrCode} 
                    style={{ width: 80, height: 80 }}
                  />
                ) : (
                  <Text style={{ fontSize: 7, fontStyle: 'italic' }}>
                    {transaction.qrCode}
                  </Text>
                )}
              </View>
            )}
            {transaction.fiscalizedAt && (
              <View style={[styles.row, { marginTop: 5 }]}>
                <Text style={{ fontSize: 8 }}>Fiscalized:</Text>
                <Text style={{ fontSize: 8 }}>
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
          <Text style={{ marginBottom: 5 }}>
            If you have any concerns regarding this bill receipt, please contact
          </Text>
          <Text style={{ marginBottom: 3 }}>
            {branchPhone && `Phone: ${branchPhone}`} {branchEmail && `Email: ${branchEmail}`}
          </Text>
          <Text style={{ marginTop: 10, fontSize: 9, color: '#999' }}>
            {format(new Date(), 'dd/MM/yyyy HH:mm:ss')}
          </Text>
        </View>
      </Page>
    </Document>
  );
}

