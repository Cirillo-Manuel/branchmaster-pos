'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Logo from '@/components/layout/Logo';
import { getWebsiteContent } from '@/lib/services/website-content';
import { getDefaultContent } from '@/lib/services/website-content';
import { ArrowLeft } from 'lucide-react';

export default function AboutPage() {
  const [content, setContent] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadContent();
  }, []);

  const loadContent = async () => {
    try {
      const websiteContent = await getWebsiteContent();
      if (websiteContent?.about) {
        setContent(websiteContent.about);
      } else {
        setContent(getDefaultContent('about'));
      }
    } catch (error) {
      console.error('Error loading content:', error);
      setContent(getDefaultContent('about'));
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      {/* Navigation */}
      <nav className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link href="/">
              <Logo size="md" />
            </Link>
            <div className="flex items-center gap-4">
              <Link
                href="/"
                className="px-4 py-2 text-gray-700 hover:text-gray-900 font-medium transition-colors"
              >
                Home
              </Link>
              <Link
                href="/signup"
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
              >
                Get Started
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <Link
          href="/"
          className="inline-flex items-center text-blue-600 hover:text-blue-700 mb-8"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Home
        </Link>

        <div className="bg-white rounded-lg shadow-lg p-8 md:p-12">
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">
            {content?.title || 'About Us'}
          </h1>

          <div
            className="prose prose-lg max-w-none mb-8"
            dangerouslySetInnerHTML={{ __html: content?.content || '' }}
          />

          {content?.mission && (
            <div className="mt-8 p-6 bg-blue-50 rounded-lg">
              <h2 className="text-2xl font-semibold text-gray-900 mb-3">Our Mission</h2>
              <p className="text-gray-700">{content.mission}</p>
            </div>
          )}

          {content?.vision && (
            <div className="mt-6 p-6 bg-purple-50 rounded-lg">
              <h2 className="text-2xl font-semibold text-gray-900 mb-3">Our Vision</h2>
              <p className="text-gray-700">{content.vision}</p>
            </div>
          )}

          {content?.values && content.values.length > 0 && (
            <div className="mt-8">
              <h2 className="text-2xl font-semibold text-gray-900 mb-4">Our Values</h2>
              <ul className="list-disc list-inside space-y-2 text-gray-700">
                {content.values.map((value: string, index: number) => (
                  <li key={index}>{value}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-12">
            <Link
              href="/contact"
              className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              Contact Us
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

