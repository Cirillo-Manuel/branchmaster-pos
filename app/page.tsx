'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Link from 'next/link';
import { 
  Monitor, 
  Smartphone, 
  ShoppingCart,
  BarChart3, 
  Users, 
  Package, 
  TrendingUp,
  CheckCircle,
  ArrowRight,
  Globe
} from 'lucide-react';
import Logo from '@/components/layout/Logo';

export default function Home() {
  const router = useRouter();
  const { userProfile, loading, initialized } = useAuthStore();

  const handleGoToDashboard = () => {
    // Wait for auth to initialize if needed
    if (!initialized || loading) {
      // Wait a moment for auth to initialize
      setTimeout(() => {
        const { userProfile: currentProfile } = useAuthStore.getState();
        if (currentProfile && currentProfile.companyId) {
          router.push('/dashboard');
        } else {
          router.push('/sign-in?redirect_url=/dashboard');
        }
      }, 300);
      return;
    }

    // Double-check authentication before navigating
    if (userProfile && userProfile.companyId) {
      router.push('/dashboard');
    } else {
      router.push('/sign-in?redirect_url=/dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      {/* Navigation */}
      <nav className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Logo href="/" size="md" />
            <div className="flex items-center gap-4">
              {initialized && !loading && userProfile && userProfile.companyId ? (
                <button
                  onClick={handleGoToDashboard}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                >
                  Go to Dashboard
                </button>
              ) : (
                <>
                  <Link
                    href="/sign-in"
                    className="px-4 py-2 text-gray-700 hover:text-gray-900 font-medium transition-colors"
                  >
                    Login
                  </Link>
                  <Link
                    href="/sign-up"
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="text-center">
          <h1 className="text-5xl md:text-6xl font-bold text-gray-900 mb-6">
            Complete POS System for
            <span className="text-blue-600"> Modern Retail</span>
          </h1>
          <p className="text-xl text-gray-600 mb-8 max-w-3xl mx-auto">
            Manage sales, inventory, customers, and reports all in one powerful web-based platform. 
            Access your business from anywhere, anytime.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Link
              href="/sign-up"
              className="px-8 py-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold text-lg flex items-center gap-2 shadow-lg"
            >
              Get Started Free
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="/sign-in"
              className="px-8 py-4 bg-white text-blue-600 border-2 border-blue-600 rounded-lg hover:bg-blue-50 transition-colors font-semibold text-lg flex items-center gap-2"
            >
              <Globe className="w-5 h-5" />
              Login
            </Link>
          </div>
          <p className="text-sm text-gray-500 mt-4">
            Free to start • No credit card required
          </p>
        </div>
      </section>

      {/* Features Section */}
      <section className="bg-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-center text-gray-900 mb-12">
            Everything You Need to Run Your Business
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            <FeatureCard
              icon={ShoppingCart}
              title="Point of Sale"
              description="Fast and intuitive POS interface with support for multiple payment methods including M-Pesa, cards, and cash."
            />
            <FeatureCard
              icon={Package}
              title="Inventory Management"
              description="Track stock levels, manage multiple branches, handle transfers, and get low stock alerts."
            />
            <FeatureCard
              icon={Users}
              title="Customer Management"
              description="Manage customer data, track purchase history, handle credits, and send promotional SMS."
            />
            <FeatureCard
              icon={BarChart3}
              title="Reports & Analytics"
              description="Comprehensive sales reports, profit & loss statements, inventory reports, and real-time dashboards."
            />
            <FeatureCard
              icon={TrendingUp}
              title="Multi-Branch Support"
              description="Manage multiple branches from a central dashboard with branch-specific inventory and reports."
            />
            <FeatureCard
              icon={Globe}
              title="Cloud-Based"
              description="Access your POS system from anywhere with our web-based platform. No installation required."
            />
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="bg-gradient-to-r from-blue-600 to-purple-600 py-20 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-center mb-12">Why BranchMaster POS?</h2>
          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center">
              <CheckCircle className="w-12 h-12 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">Kenya-Focused</h3>
              <p className="text-blue-100">Built for Kenyan businesses with M-Pesa integration, eTIMS support, and KRA compliance.</p>
            </div>
            <div className="text-center">
              <CheckCircle className="w-12 h-12 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">Affordable Pricing</h3>
              <p className="text-blue-100">Flexible plans starting from free tier. Pay only for what you need.</p>
            </div>
            <div className="text-center">
              <CheckCircle className="w-12 h-12 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">Easy to Use</h3>
              <p className="text-blue-100">Intuitive interface designed for retailers. Get started in minutes, not days.</p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-4xl font-bold text-gray-900 mb-6">
            Ready to Transform Your Retail Business?
          </h2>
          <p className="text-xl text-gray-600 mb-8">
            Join thousands of retailers using BranchMaster POS to streamline their operations.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/sign-up"
              className="px-8 py-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold text-lg flex items-center justify-center gap-2"
            >
              Start Free Trial
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="/sign-in"
              className="px-8 py-4 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors font-semibold text-lg flex items-center justify-center gap-2"
            >
              Login to Dashboard
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-4 gap-8">
            <div>
              <Logo size="sm" className="mb-4" />
              <p className="text-gray-400">
                Complete POS solution for modern retailers in Kenya.
              </p>
            </div>
            <div>
              <h3 className="font-semibold mb-4">Product</h3>
              <ul className="space-y-2 text-gray-400">
                <li><Link href="/product" className="hover:text-white">Features</Link></li>
                <li><Link href="/pricing" className="hover:text-white">Pricing</Link></li>
                <li><Link href="/support" className="hover:text-white">Support</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-4">Company</h3>
              <ul className="space-y-2 text-gray-400">
                <li><Link href="/about" className="hover:text-white">About</Link></li>
                <li><Link href="/contact" className="hover:text-white">Contact</Link></li>
                <li><Link href="/support" className="hover:text-white">Support</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold mb-4">Get Started</h3>
              <ul className="space-y-2 text-gray-400">
                <li><Link href="/sign-up" className="hover:text-white">Sign Up</Link></li>
                <li><Link href="/sign-in" className="hover:text-white">Login</Link></li>
                <li><Link href="/contact" className="hover:text-white">Contact Us</Link></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-800 mt-8 pt-8 text-center text-gray-400">
            <p>&copy; {new Date().getFullYear()} BranchMaster POS. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({ icon: Icon, title, description }: { icon: any; title: string; description: string }) {
  return (
    <div className="bg-gray-50 rounded-lg p-6 hover:shadow-lg transition-shadow">
      <Icon className="w-10 h-10 text-blue-600 mb-4" />
      <h3 className="text-xl font-semibold text-gray-900 mb-2">{title}</h3>
      <p className="text-gray-600">{description}</p>
    </div>
  );
}
