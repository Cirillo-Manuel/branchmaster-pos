'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Package } from 'lucide-react';

interface LogoProps {
  className?: string;
  href?: string;
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export default function Logo({ 
  className = '', 
  href, 
  showText = true,
  size = 'md'
}: LogoProps) {
  const [imageError, setImageError] = useState(false);
  const [imageExists, setImageExists] = useState<boolean | null>(null);

  // Check if logo exists on mount
  useEffect(() => {
    const checkImage = async () => {
      try {
        const response = await fetch('/logo.png', { method: 'HEAD' });
        setImageExists(response.ok);
        if (!response.ok) {
          setImageError(true);
        }
      } catch {
        setImageExists(false);
        setImageError(true);
      }
    };
    checkImage();
  }, []);

  const sizeClasses = {
    sm: 'h-8 w-auto',
    md: 'h-12 w-auto',
    lg: 'h-16 w-auto',
  };

  const iconSizes = {
    sm: 'h-6 w-6',
    md: 'h-8 w-8',
    lg: 'h-10 w-10',
  };

  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  const logoContent = (
    <div className={`flex items-center ${className}`}>
      {imageExists === true && !imageError ? (
        <img
          src="/logo.png"
          alt="BranchMaster POS Logo"
          className={sizeClasses[size]}
          style={{ objectFit: 'contain' }}
          onError={() => setImageError(true)}
        />
      ) : (
        <div className={`${iconSizes[size]} flex items-center justify-center bg-blue-600 rounded-lg text-white mr-2`}>
          <Package className={iconSizes[size]} />
        </div>
      )}
      {showText && (
        <div className={`${textSizes[size]} font-bold text-gray-900`}>
          BranchMaster POS
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="flex items-center">
        {logoContent}
      </Link>
    );
  }

  return logoContent;
}

