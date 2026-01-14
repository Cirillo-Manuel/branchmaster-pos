/**
 * Convert a number to words (for amount in words on receipts)
 * Supports up to millions
 */

export function numberToWords(num: number): string {
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];

  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
  ];

  if (num === 0) return 'Zero';

  function convertHundreds(n: number): string {
    let result = '';
    
    if (n >= 100) {
      result += ones[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    
    if (n >= 20) {
      result += tens[Math.floor(n / 10)] + ' ';
      n %= 10;
    }
    
    if (n > 0) {
      result += ones[n] + ' ';
    }
    
    return result.trim();
  }

  let words = '';
  const wholePart = Math.floor(num);
  const decimalPart = Math.round((num % 1) * 100);
  
  // Handle millions
  if (wholePart >= 1000000) {
    const millions = Math.floor(wholePart / 1000000);
    words += convertHundreds(millions) + ' Million ';
    const remainder = wholePart % 1000000;
    if (remainder > 0) {
      words += convertHundreds(remainder);
    }
  } else if (wholePart >= 1000) {
    // Handle thousands
    const thousands = Math.floor(wholePart / 1000);
    words += convertHundreds(thousands) + ' Thousand ';
    const remainder = wholePart % 1000;
    if (remainder > 0) {
      words += convertHundreds(remainder);
    }
  } else if (wholePart > 0) {
    // Handle hundreds and below
    words += convertHundreds(wholePart);
  } else {
    words = 'Zero';
  }
  
  // Handle cents/decimals (for Kenyan Shillings)
  if (decimalPart > 0) {
    words += ' and ' + convertHundreds(decimalPart) + ' Cents';
  }
  
  return words.trim() + ' Kenyan Shillings Only';
}

