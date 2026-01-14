import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { PriceReview, SupplierProductPrice } from '@/types';
import { getProduct } from './products';

/**
 * Check if price has changed significantly (more than 1% difference)
 */
const hasPriceChanged = (oldPrice: number, newPrice: number): boolean => {
  if (oldPrice === 0) return newPrice > 0;
  const percentChange = Math.abs((newPrice - oldPrice) / oldPrice);
  return percentChange > 0.01; // 1% threshold
};

/**
 * Create a price review entry when price changes
 */
export const createPriceReview = async (
  companyId: string,
  productId: string,
  supplierId: string,
  purchaseBillId: string,
  newCostPrice: number,
  previousCostPrice: number
): Promise<string | null> => {
  try {
    // Only create review if price has changed significantly
    if (!hasPriceChanged(previousCostPrice, newCostPrice)) {
      return null;
    }

    const product = await getProduct(productId);
    if (!product) {
      throw new Error('Product not found');
    }

    // Calculate suggested prices (you can customize this logic)
    const marginPercent = product.sellingPrice / product.costPrice - 1;
    const suggestedSellingPrice = newCostPrice * (1 + marginPercent);
    const suggestedWholesalePrice = product.wholesalePrice
      ? newCostPrice * (product.wholesalePrice / product.costPrice)
      : undefined;

    const review: Omit<PriceReview, 'id'> = {
      companyId,
      productId,
      supplierId,
      purchaseBillId,
      previousCostPrice,
      newCostPrice,
      currentSellingPrice: product.sellingPrice,
      currentWholesalePrice: product.wholesalePrice,
      suggestedSellingPrice,
      suggestedWholesalePrice,
      status: 'pending',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const reviewRef = doc(collection(db, 'priceReviews'));
    await setDoc(reviewRef, review);

    return reviewRef.id;
  } catch (error) {
    console.error('Error creating price review:', error);
    throw error;
  }
};

/**
 * Get all pending price reviews
 */
export const getPendingPriceReviews = async (
  companyId: string,
  limitCount: number = 100
): Promise<PriceReview[]> => {
  try {
    const reviewsRef = collection(db, 'priceReviews');
    const q = query(
      reviewsRef,
      where('companyId', '==', companyId),
      where('status', '==', 'pending'),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as PriceReview[];
  } catch (error) {
    console.error('Error getting pending price reviews:', error);
    return [];
  }
};

/**
 * Get all price reviews
 */
export const getPriceReviews = async (
  companyId: string,
  status?: 'pending' | 'approved' | 'rejected' | 'maintained',
  limitCount: number = 100
): Promise<PriceReview[]> => {
  try {
    const reviewsRef = collection(db, 'priceReviews');
    let q = query(
      reviewsRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (status) {
      q = query(
        reviewsRef,
        where('companyId', '==', companyId),
        where('status', '==', status),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as PriceReview[];
  } catch (error) {
    console.error('Error getting price reviews:', error);
    return [];
  }
};

/**
 * Get price review by ID
 */
export const getPriceReview = async (reviewId: string): Promise<PriceReview | null> => {
  try {
    const reviewDoc = await getDoc(doc(db, 'priceReviews', reviewId));
    if (reviewDoc.exists()) {
      return { id: reviewDoc.id, ...reviewDoc.data() } as PriceReview;
    }
    return null;
  } catch (error) {
    console.error('Error getting price review:', error);
    return null;
  }
};

/**
 * Update price review status and apply price changes
 */
export const reviewPrice = async (
  reviewId: string,
  status: 'approved' | 'rejected' | 'maintained',
  newSellingPrice?: number,
  newWholesalePrice?: number,
  notes?: string,
  reviewedBy?: string
): Promise<void> => {
  try {
    const review = await getPriceReview(reviewId);
    if (!review) {
      throw new Error('Price review not found');
    }

    const updates: Partial<PriceReview> = {
      status,
      reviewedBy,
      reviewedAt: Timestamp.now(),
      notes,
      updatedAt: Timestamp.now(),
    };

    // If approved, update product prices
    if (status === 'approved') {
      const { updateProduct } = await import('./products');
      const productUpdates: any = {
        costPrice: review.newCostPrice,
      };

      if (newSellingPrice !== undefined) {
        productUpdates.sellingPrice = newSellingPrice;
      } else if (review.suggestedSellingPrice) {
        productUpdates.sellingPrice = review.suggestedSellingPrice;
      }

      if (newWholesalePrice !== undefined) {
        productUpdates.wholesalePrice = newWholesalePrice;
      } else if (review.suggestedWholesalePrice) {
        productUpdates.wholesalePrice = review.suggestedWholesalePrice;
      }

      await updateProduct(review.productId, productUpdates);
    }

    await updateDoc(doc(db, 'priceReviews', reviewId), updates);
  } catch (error) {
    console.error('Error reviewing price:', error);
    throw error;
  }
};
