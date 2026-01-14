'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { getPriceReviews, getPriceReview, reviewPrice } from '@/lib/services/price-review';
import { getProduct } from '@/lib/services/products';
import { getSupplier } from '@/lib/services/suppliers';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import {
  Search,
  ArrowLeft,
  AlertCircle,
  CheckCircle,
  XCircle,
  Save,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';
import Button from '@/components/ui/button';
import { PriceReview, Product, Supplier } from '@/types';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface PriceReviewWithDetails extends PriceReview {
  product?: Product;
  supplier?: Supplier;
}

export default function PriceReviewPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [reviews, setReviews] = useState<PriceReviewWithDetails[]>([]);
  const [filteredReviews, setFilteredReviews] = useState<PriceReviewWithDetails[]>([]);
  const [selectedReview, setSelectedReview] = useState<PriceReviewWithDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isReviewing, setIsReviewing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'maintained'>('pending');
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Review form state
  const [newSellingPrice, setNewSellingPrice] = useState('');
  const [newWholesalePrice, setNewWholesalePrice] = useState('');
  const [notes, setNotes] = useState('');

  // Load reviews
  useEffect(() => {
    const loadReviews = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const status = statusFilter === 'all' ? undefined : statusFilter;
        const reviewsList = await getPriceReviews(companyId, status, 200);
        
        // Load product and supplier details
        const reviewsWithDetails: PriceReviewWithDetails[] = await Promise.all(
          reviewsList.map(async (review) => {
            const [product, supplier] = await Promise.all([
              getProduct(review.productId),
              getSupplier(review.supplierId),
            ]);
            return {
              ...review,
              product: product || undefined,
              supplier: supplier || undefined,
            };
          })
        );

        setReviews(reviewsWithDetails);
        setFilteredReviews(reviewsWithDetails);
      } catch (error) {
        console.error('Error loading price reviews:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadReviews();
  }, [companyId, statusFilter]);

  // Filter reviews based on search
  useEffect(() => {
    if (!debouncedSearch) {
      setFilteredReviews(reviews);
      return;
    }

    const query = debouncedSearch.toLowerCase();
    setFilteredReviews(
      reviews.filter(
        (review) =>
          review.product?.name.toLowerCase().includes(query) ||
          review.product?.sku.toLowerCase().includes(query) ||
          review.supplier?.name.toLowerCase().includes(query)
      )
    );
  }, [debouncedSearch, reviews]);

  // Set form values when review is selected
  useEffect(() => {
    if (selectedReview) {
      setNewSellingPrice(selectedReview.suggestedSellingPrice?.toString() || selectedReview.currentSellingPrice.toString());
      setNewWholesalePrice(selectedReview.suggestedWholesalePrice?.toString() || selectedReview.currentWholesalePrice?.toString() || '');
      setNotes(selectedReview.notes || '');
    }
  }, [selectedReview]);

  const handleReview = async (action: 'approved' | 'rejected' | 'maintained') => {
    if (!selectedReview) return;

    setIsReviewing(true);
    try {
      await reviewPrice(
        selectedReview.id,
        action,
        newSellingPrice ? parseFloat(newSellingPrice) : undefined,
        newWholesalePrice ? parseFloat(newWholesalePrice) : undefined,
        notes,
        userProfile?.id
      );

      // Reload reviews
      const status = statusFilter === 'all' ? undefined : statusFilter;
      const reviewsList = await getPriceReviews(companyId || '', status, 200);
      const reviewsWithDetails: PriceReviewWithDetails[] = await Promise.all(
        reviewsList.map(async (review) => {
          const [product, supplier] = await Promise.all([
            getProduct(review.productId),
            getSupplier(review.supplierId),
          ]);
          return {
            ...review,
            product: product || undefined,
            supplier: supplier || undefined,
          };
        })
      );

      setReviews(reviewsWithDetails);
      setFilteredReviews(reviewsWithDetails);
      setSelectedReview(null);
      alert(`Price review ${action} successfully`);
    } catch (error) {
      console.error('Error reviewing price:', error);
      alert('Failed to review price. Please try again.');
    } finally {
      setIsReviewing(false);
    }
  };

  const priceChangePercent = (oldPrice: number, newPrice: number): number => {
    if (oldPrice === 0) return 0;
    return ((newPrice - oldPrice) / oldPrice) * 100;
  };

  // Set header title and actions
  useEffect(() => {
    setTitle('Price Review');
    setActions(
      <Button
        variant="outline"
        size="sm"
        onClick={() => router.push('/dashboard/inventory/items')}
      >
        <ArrowLeft className="w-4 h-4 mr-2" />
        Back
      </Button>
    );

    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, router]);

  return (
    <PageContainer maxWidth="full" padding="md">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Side - Reviews List */}
              <div className="lg:col-span-2 space-y-4">
                {/* Filters */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="flex-1 relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Search by product or supplier..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as any)}
                      className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="all">All Status</option>
                      <option value="pending">Pending</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                      <option value="maintained">Maintained</option>
                    </select>
                  </div>
                </div>

                {/* Reviews List */}
                {isLoading ? (
                  <div className="flex justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  </div>
                ) : filteredReviews.length === 0 ? (
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                    <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">No price reviews found</h3>
                    <p className="text-gray-500">
                      {statusFilter === 'pending'
                        ? 'All price reviews have been processed'
                        : 'No reviews match your criteria'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredReviews.map((review) => {
                      const changePercent = priceChangePercent(review.previousCostPrice, review.newCostPrice);
                      const isSelected = selectedReview?.id === review.id;
                      
                      return (
                        <div
                          key={review.id}
                          onClick={() => setSelectedReview(review)}
                          className={`bg-white rounded-lg shadow-sm border-2 cursor-pointer transition-all ${
                            isSelected
                              ? 'border-blue-500 shadow-md'
                              : 'border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          <div className="p-4">
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex-1">
                                <h3 className="font-semibold text-gray-900 text-lg">
                                  {review.product?.name || 'Unknown Product'}
                                </h3>
                                <p className="text-sm text-gray-500 mt-1">
                                  SKU: {review.product?.sku || 'N/A'} • Supplier: {review.supplier?.name || 'Unknown'}
                                </p>
                              </div>
                              <span
                                className={`px-2 py-1 rounded-full text-xs font-medium ${
                                  review.status === 'pending'
                                    ? 'bg-yellow-100 text-yellow-800'
                                    : review.status === 'approved'
                                    ? 'bg-green-100 text-green-800'
                                    : review.status === 'rejected'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-gray-100 text-gray-800'
                                }`}
                              >
                                {review.status.toUpperCase()}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                              <div>
                                <label className="text-xs font-medium text-gray-500 uppercase">Previous Cost</label>
                                <p className="text-sm font-semibold text-gray-900 mt-1">
                                  {formatCurrency(review.previousCostPrice)}
                                </p>
                              </div>
                              <div>
                                <label className="text-xs font-medium text-gray-500 uppercase">New Cost</label>
                                <div className="flex items-center gap-1 mt-1">
                                  <p className="text-sm font-semibold text-gray-900">
                                    {formatCurrency(review.newCostPrice)}
                                  </p>
                                  {changePercent > 0 ? (
                                    <TrendingUp className="w-4 h-4 text-red-600" />
                                  ) : changePercent < 0 ? (
                                    <TrendingDown className="w-4 h-4 text-green-600" />
                                  ) : (
                                    <Minus className="w-4 h-4 text-gray-400" />
                                  )}
                                  <span
                                    className={`text-xs font-medium ${
                                      changePercent > 0 ? 'text-red-600' : changePercent < 0 ? 'text-green-600' : 'text-gray-600'
                                    }`}
                                  >
                                    {changePercent > 0 ? '+' : ''}{changePercent.toFixed(1)}%
                                  </span>
                                </div>
                              </div>
                              <div>
                                <label className="text-xs font-medium text-gray-500 uppercase">Current Selling</label>
                                <p className="text-sm font-semibold text-gray-900 mt-1">
                                  {formatCurrency(review.currentSellingPrice)}
                                </p>
                              </div>
                              <div>
                                <label className="text-xs font-medium text-gray-500 uppercase">Suggested Selling</label>
                                <p className="text-sm font-semibold text-blue-600 mt-1">
                                  {review.suggestedSellingPrice
                                    ? formatCurrency(review.suggestedSellingPrice)
                                    : 'N/A'}
                                </p>
                              </div>
                            </div>

                            <div className="mt-3 pt-3 border-t border-gray-200 text-xs text-gray-500">
                              Created: {format(review.createdAt.toDate(), 'MMM dd, yyyy HH:mm')}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Side - Review Details */}
              {selectedReview && (
                <div className="lg:col-span-1">
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 sticky top-6">
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Review Price</h2>

                    {/* Price Comparison */}
                    <div className="space-y-4 mb-6">
                      <div className="p-4 bg-gray-50 rounded-lg">
                        <label className="text-xs font-medium text-gray-500 uppercase">Cost Price Change</label>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-sm text-gray-600">
                            {formatCurrency(selectedReview.previousCostPrice)}
                          </span>
                          <span className="text-gray-400">→</span>
                          <span className="text-sm font-semibold text-gray-900">
                            {formatCurrency(selectedReview.newCostPrice)}
                          </span>
                        </div>
                      </div>

                      {/* Selling Price */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          New Selling Price <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={newSellingPrice}
                          onChange={(e) => setNewSellingPrice(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                        <p className="mt-1 text-xs text-gray-500">
                          Current: {formatCurrency(selectedReview.currentSellingPrice)} • Suggested:{' '}
                          {selectedReview.suggestedSellingPrice
                            ? formatCurrency(selectedReview.suggestedSellingPrice)
                            : 'N/A'}
                        </p>
                      </div>

                      {/* Wholesale Price */}
                      {selectedReview.currentWholesalePrice !== undefined && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            New Wholesale Price
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={newWholesalePrice}
                            onChange={(e) => setNewWholesalePrice(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                          <p className="mt-1 text-xs text-gray-500">
                            Current: {formatCurrency(selectedReview.currentWholesalePrice)} • Suggested:{' '}
                            {selectedReview.suggestedWholesalePrice
                              ? formatCurrency(selectedReview.suggestedWholesalePrice)
                              : 'N/A'}
                          </p>
                        </div>
                      )}

                      {/* Notes */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
                        <textarea
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          rows={3}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="Add notes about this price review..."
                        />
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="space-y-2">
                      <Button
                        onClick={() => handleReview('approved')}
                        disabled={isReviewing || !newSellingPrice}
                        className="w-full"
                      >
                        <CheckCircle className="w-4 h-4 mr-2" />
                        Approve & Update Prices
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => handleReview('maintained')}
                        disabled={isReviewing}
                        className="w-full"
                      >
                        <Minus className="w-4 h-4 mr-2" />
                        Maintain Current Prices
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => handleReview('rejected')}
                        disabled={isReviewing}
                        className="w-full text-red-600 border-red-300 hover:bg-red-50"
                      >
                        <XCircle className="w-4 h-4 mr-2" />
                        Reject Price Change
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          
    </PageContainer>
  );
}