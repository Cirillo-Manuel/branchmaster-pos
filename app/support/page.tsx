'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Logo from '@/components/layout/Logo';
import { getWebsiteContent } from '@/lib/services/website-content';
import { getDefaultContent } from '@/lib/services/website-content';
import { ArrowLeft, Mail, Phone, ChevronDown, ChevronUp } from 'lucide-react';

export default function SupportPage() {
  const [content, setContent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  useEffect(() => {
    loadContent();
  }, []);

  const loadContent = async () => {
    try {
      const websiteContent = await getWebsiteContent();
      if (websiteContent?.support) {
        setContent(websiteContent.support);
      } else {
        setContent(getDefaultContent('support'));
      }
    } catch (error) {
      console.error('Error loading content:', error);
      setContent(getDefaultContent('support'));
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
            {content?.title || 'Support'}
          </h1>

          <div
            className="prose prose-lg max-w-none mb-8"
            dangerouslySetInnerHTML={{ __html: content?.content || '' }}
          />

          {/* Contact Information */}
          <div className="grid md:grid-cols-2 gap-6 mb-12">
            {content?.email && (
              <div className="p-6 bg-blue-50 rounded-lg">
                <div className="flex items-center mb-2">
                  <Mail className="w-6 h-6 text-blue-600 mr-3" />
                  <h3 className="font-semibold text-gray-900">Email Support</h3>
                </div>
                <a href={`mailto:${content.email}`} className="text-blue-600 hover:underline">
                  {content.email}
                </a>
              </div>
            )}

            {content?.phone && (
              <div className="p-6 bg-green-50 rounded-lg">
                <div className="flex items-center mb-2">
                  <Phone className="w-6 h-6 text-green-600 mr-3" />
                  <h3 className="font-semibold text-gray-900">Phone Support</h3>
                </div>
                <a href={`tel:${content.phone}`} className="text-green-600 hover:underline">
                  {content.phone}
                </a>
              </div>
            )}
          </div>

          {/* FAQ Section */}
          {content?.faq && content.faq.length > 0 && (
            <div>
              <h2 className="text-2xl font-semibold text-gray-900 mb-6">Frequently Asked Questions</h2>
              <div className="space-y-4">
                {content.faq.map((item: any, index: number) => (
                  <div key={index} className="border border-gray-200 rounded-lg">
                    <button
                      onClick={() => setOpenFaqIndex(openFaqIndex === index ? null : index)}
                      className="w-full px-6 py-4 flex justify-between items-center text-left hover:bg-gray-50 transition-colors"
                    >
                      <span className="font-semibold text-gray-900">{item.question}</span>
                      {openFaqIndex === index ? (
                        <ChevronUp className="w-5 h-5 text-gray-500" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-gray-500" />
                      )}
                    </button>
                    {openFaqIndex === index && (
                      <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
                        <p className="text-gray-700">{item.answer}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-12">
            <Link
              href="/contact"
              className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              Contact Support
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

