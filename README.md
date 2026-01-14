# BranchMaster POS System

A comprehensive Point of Sale (POS) system designed for multi-branch businesses in Kenya, with features including inventory management, sales processing, financial reporting, and KRA eTIMS integration.

## Features

### Core Features
- **Multi-Tenant Architecture**: Company/branch hierarchy with data isolation
- **POS & Sales Management**: Flexible checkout, multiple payment methods, receipt generation
- **Inventory Management**: Centralized catalog, batch/FIFO tracking, multi-location inventory
- **Financial Management**: Accounting integration, expense tracking, profit calculations
- **eTIMS Integration**: KRA tax compliance with offline queueing
- **Multi-Branch Management**: Centralized control with branch-level operations
- **Reports & Analytics**: Comprehensive reporting and dashboard
- **Subscription Management**: Multi-tier billing with usage tracking

### Payment Methods
- Cash
- M-Pesa (Lipa Na M-Pesa)
- Card payments
- Bank transfers
- Mixed payments

### Tax Compliance
- Kenya VAT (16%, zero-rated, exempt)
- Tax-inclusive/exclusive pricing
- eTIMS API integration
- Offline queueing for poor connectivity

## Tech Stack

- **Frontend**: Next.js 14+ (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS
- **Backend**: Firebase (Firestore, Auth, Storage, Cloud Functions)
- **State Management**: Zustand
- **Form Handling**: React Hook Form + Zod
- **Charts**: Recharts
- **Icons**: Lucide React
- **Payments**: Stripe + M-Pesa Daraja API
- **Offline Support**: IndexedDB for local persistence

## Getting Started

### Prerequisites
- Node.js 18+ and npm
- Firebase project set up
- Stripe account (for subscriptions)
- M-Pesa Daraja API credentials (for M-Pesa payments)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd branchmaster-pos
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.local.example .env.local
# Edit .env.local with your credentials
```

4. Run the development server:
```bash
npm run dev
```

5. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Project Structure

```
branchmaster-pos/
├── app/                    # Next.js app router pages
│   ├── (auth)/            # Authentication routes
│   ├── (dashboard)/       # Main application routes
│   └── api/               # API routes
├── components/            # React components
│   ├── ui/               # Reusable UI components
│   ├── pos/              # POS-specific components
│   ├── inventory/        # Inventory components
│   └── reports/          # Report components
├── lib/                   # Utility libraries
│   ├── firebase/         # Firebase configuration
│   ├── services/         # Business logic services
│   └── utils/            # Helper functions
├── types/                 # TypeScript type definitions
├── hooks/                 # Custom React hooks
└── store/                # Zustand state stores
```

## Firebase Setup

1. Create a Firebase project at [Firebase Console](https://console.firebase.google.com)
2. Enable Authentication (Email/Password)
3. Create Firestore database
4. Enable Cloud Storage
5. Set up Cloud Functions for backend operations
6. Add your Firebase config to `.env.local`

## User Roles

- **Super Admin**: System-wide access, company creation, billing
- **Company Admin**: All company features, branch management
- **Branch Manager**: Sales reports, inventory management, staff supervision
- **Cashier**: Process sales, returns, view product info
- **Stock Clerk**: Stock receiving, transfers, adjustments
- **Accountant**: Reports, financial data, tax filings

## Subscription Plans

- **Free**: 1 branch, 1 user
- **Basic**: KSh 2,499/month - 1 branch, 3 users
- **Professional**: KSh 5,999/month - 5 branches, 10 users
- **Enterprise**: KSh 12,999+/month - Unlimited

## Development

### Code Style
- TypeScript strict mode
- ESLint for code linting
- Prettier for code formatting (recommended)

### Database Schema
See `types/index.ts` for complete data models and Firestore structure.

## License

[Your License Here]

## Support

For support, email support@branchmaster.com or open an issue in the repository.
