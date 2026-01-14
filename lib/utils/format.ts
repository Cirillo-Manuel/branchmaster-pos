import { Timestamp } from 'firebase/firestore';

// Format currency
export const formatCurrency = (amount: number, currency: string = 'KES'): string => {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

// Format number with commas
export const formatNumber = (num: number): string => {
  return new Intl.NumberFormat('en-KE').format(num);
};

// Format date
export const formatDate = (date: Date | Timestamp, format: string = 'dd/MM/yyyy'): string => {
  const dateObj = date instanceof Date ? date : date.toDate();
  // Simple date formatting - for production, use date-fns
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  return `${day}/${month}/${year}`;
};

