'use client';

import { useState } from 'react';
import Button from '@/components/ui/button';
import { CreditCard, Phone, Loader2 } from 'lucide-react';
import { formatCurrency } from '@/lib/utils/format';

interface PaymentButtonProps {
  companyId: string;
  amount: number;
  onPaymentInitiated?: () => void;
  onPaymentError?: (error: string) => void;
}

export default function PaymentButton({ 
  companyId, 
  amount, 
  onPaymentInitiated,
  onPaymentError 
}: PaymentButtonProps) {
  const [loading, setLoading] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [showPhoneInput, setShowPhoneInput] = useState(false);

  const handlePayment = async () => {
    if (!phoneNumber.trim()) {
      setShowPhoneInput(true);
      return;
    }

    if (!/^(\+254|0)?[17]\d{8}$/.test(phoneNumber.replace(/\s/g, ''))) {
      onPaymentError?.('Please enter a valid Kenyan phone number');
      return;
    }

    try {
      setLoading(true);

      const response = await fetch('/api/lipana/subscription-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          companyId,
          phoneNumber,
          amount,
        }),
      });

      const result = await response.json();

      if (result.success) {
        onPaymentInitiated?.();
        setShowPhoneInput(false);
        setPhoneNumber('');
      } else {
        onPaymentError?.(result.error || result.errorMessage || 'Failed to initiate payment');
      }
    } catch (error: any) {
      onPaymentError?.(error.message || 'Failed to initiate payment');
    } finally {
      setLoading(false);
    }
  };

  if (showPhoneInput) {
    return (
      <div className="flex items-center gap-3">
        <input
          type="tel"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          placeholder="254712345678"
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          disabled={loading}
        />
        <Button
          onClick={handlePayment}
          disabled={loading || !phoneNumber.trim()}
          className="flex items-center gap-2"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Sending...
            </>
          ) : (
            <>
              <Phone className="w-4 h-4" />
              Pay {formatCurrency(amount)}
            </>
          )}
        </Button>
        <Button
          onClick={() => {
            setShowPhoneInput(false);
            setPhoneNumber('');
          }}
          variant="outline"
          disabled={loading}
        >
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <Button
      onClick={() => setShowPhoneInput(true)}
      disabled={loading}
      className="flex items-center gap-2"
    >
      <CreditCard className="w-4 h-4" />
      Pay {formatCurrency(amount)} via Lipana M-Pesa
    </Button>
  );
}

