import { getPlatformConfig, updatePlatformConfig } from './platform';
import { Timestamp } from 'firebase/firestore';

export interface WebsiteContent {
  product?: {
    title: string;
    content: string;
    features?: string[];
  };
  pricing?: {
    title: string;
    subtitle?: string;
    content: string;
  };
  about?: {
    title: string;
    content: string;
    mission?: string;
    vision?: string;
    values?: string[];
  };
  contact?: {
    title: string;
    content: string;
    email?: string;
    phone?: string;
    address?: string;
    officeHours?: string;
  };
  support?: {
    title: string;
    content: string;
    email?: string;
    phone?: string;
    faq?: Array<{ question: string; answer: string }>;
  };
}

// Get website content
export const getWebsiteContent = async (): Promise<WebsiteContent | null> => {
  try {
    const config = await getPlatformConfig();
    return config?.websiteContent || null;
  } catch (error) {
    console.error('Error getting website content:', error);
    return null;
  }
};

// Update website content
export const updateWebsiteContent = async (
  content: WebsiteContent
): Promise<void> => {
  try {
    await updatePlatformConfig({
      websiteContent: content,
    });
  } catch (error) {
    console.error('Error updating website content:', error);
    throw error;
  }
};

// Get default content for a page (if no custom content is set)
export const getDefaultContent = (page: 'product' | 'pricing' | 'about' | 'contact' | 'support') => {
  const defaults: Record<string, any> = {
    product: {
      title: 'BranchMaster POS - Complete Point of Sale Solution',
      content: `
        <p>BranchMaster POS is a comprehensive Point of Sale system designed for modern retail businesses in Kenya.</p>
        <p>Our platform provides everything you need to manage sales, inventory, customers, and reports all in one powerful system.</p>
      `,
      features: [
        'Point of Sale with multiple payment methods',
        'Inventory management with multi-branch support',
        'Customer management and loyalty programs',
        'Comprehensive reporting and analytics',
        'eTIMS integration for KRA compliance',
        'Mobile and desktop access',
      ],
    },
    pricing: {
      title: 'Simple, Transparent Pricing',
      subtitle: 'Choose the plan that fits your business',
      content: `
        <p>We offer flexible pricing plans to suit businesses of all sizes.</p>
        <p>Start with our free tier and upgrade as your business grows.</p>
      `,
    },
    about: {
      title: 'About BranchMaster POS',
      content: `
        <p>BranchMaster POS was built to help Kenyan retailers streamline their operations and grow their business.</p>
        <p>We understand the unique challenges of retail in Kenya and have designed our system to address them.</p>
      `,
      mission: 'To empower Kenyan retailers with powerful, affordable, and easy-to-use POS technology.',
      vision: 'To be the leading POS solution for retailers across Kenya.',
      values: [
        'Customer-first approach',
        'Affordable pricing',
        'Easy to use',
        'Reliable and secure',
        'Kenya-focused',
      ],
    },
    contact: {
      title: 'Get in Touch',
      content: `
        <p>Have questions? We'd love to hear from you. Send us a message and we'll respond as soon as possible.</p>
      `,
      email: 'contact@branchmaster-pos.com',
      phone: '+254 700 000 000',
      address: 'Nairobi, Kenya',
      officeHours: 'Monday - Friday: 9:00 AM - 5:00 PM EAT',
    },
    support: {
      title: 'Support & Help Center',
      content: `
        <p>Need help? Our support team is here to assist you.</p>
      `,
      email: 'support@branchmaster-pos.com',
      phone: '+254 700 000 000',
      faq: [
        {
          question: 'How do I get started?',
          answer: 'Sign up for a free account and start using BranchMaster POS immediately. No credit card required.',
        },
        {
          question: 'What payment methods are supported?',
          answer: 'We support cash, M-Pesa, card payments, and bank transfers.',
        },
        {
          question: 'Is there a mobile app?',
          answer: 'Yes, you can access BranchMaster POS from any device with a web browser. No installation required.',
        },
      ],
    },
  };

  return defaults[page] || null;
};

