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
  increment,
  runTransaction,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  Inventory,
  Product,
  StockMovement,
  StockMovementType,
  Batch,
  SerialNumber,
} from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';

// Get inventory for a product in a branch
export const getInventory = async (
  companyId: string,
  branchId: string,
  productId: string
): Promise<Inventory | null> => {
  try {
    const inventoryId = `${companyId}_${branchId}_${productId}`;
    const inventoryDoc = await getDoc(doc(db, 'inventory', inventoryId));
    
    if (inventoryDoc.exists()) {
      return { id: inventoryDoc.id, ...inventoryDoc.data() } as Inventory;
    }
    return null;
  } catch (error) {
    console.error('Error getting inventory:', error);
    return null;
  }
};

// Get all inventory for a branch
export const getBranchInventory = async (
  companyId: string,
  branchId: string
): Promise<Inventory[]> => {
  try {
    const inventoryRef = collection(db, 'inventory');
    const q = query(
      inventoryRef,
      where('companyId', '==', companyId),
      where('branchId', '==', branchId),
      orderBy('lastUpdated', 'desc')
    );
    
    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Inventory[];
  } catch (error) {
    console.error('Error getting branch inventory:', error);
    return [];
  }
};

// Update inventory quantity
export const updateInventoryQuantity = async (
  companyId: string,
  branchId: string,
  productId: string,
  quantityChange: number,
  operation: 'add' | 'subtract'
): Promise<void> => {
  const inventoryId = `${companyId}_${branchId}_${productId}`;
  const inventoryRef = doc(db, 'inventory', inventoryId);

  try {
    const inventoryDoc = await getDoc(inventoryRef);

    if (inventoryDoc.exists()) {
      const currentQuantity = inventoryDoc.data().quantity;
      const newQuantity =
        operation === 'add'
          ? currentQuantity + quantityChange
          : currentQuantity - quantityChange;

      // Allow negative quantities - inventory can go negative for backorders/sales before purchases
      // Negative stock will be balanced by purchases or stocktake

      await updateDoc(inventoryRef, {
        quantity: newQuantity,
        lastUpdated: Timestamp.now(),
      });
    } else {
      // Create new inventory record - allow negative quantities
      await setDoc(inventoryRef, {
        companyId,
        branchId,
        productId,
        quantity: operation === 'add' ? quantityChange : -quantityChange, // Allow negative
        reservedQuantity: 0,
        reorderLevel: 10, // Default
        reorderQuantity: 20, // Default
        lastUpdated: Timestamp.now(),
      });
    }
  } catch (error) {
    console.error('Error updating inventory:', error);
    
    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'update',
        collection: 'inventory',
        docId: inventoryId,
        data: {
          quantityChange,
          operation,
        },
      });
    }
    
    throw error;
  }
};

// Create stock movement record
export const createStockMovement = async (
  movement: Omit<StockMovement, 'id' | 'timestamp'>
): Promise<string> => {
  try {
    const movementData: Omit<StockMovement, 'id'> = {
      ...movement,
      timestamp: Timestamp.now(),
    };

    const movementRef = doc(collection(db, 'stockMovements'));
    await setDoc(movementRef, movementData);

    // Update inventory
    await updateInventoryQuantity(
      movement.companyId,
      movement.branchId,
      movement.productId,
      movement.quantity,
      ['purchase', 'transfer_in', 'return', 'adjustment'].includes(movement.type)
        ? 'add'
        : 'subtract'
    );

    return movementRef.id;
  } catch (error) {
    console.error('Error creating stock movement:', error);
    
    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'create',
        collection: 'stockMovements',
        data: movement,
      });
    }
    
    throw error;
  }
};

// Get stock movements for a product
export const getProductStockMovements = async (
  companyId: string,
  branchId: string,
  productId: string,
  limitCount: number = 50
): Promise<StockMovement[]> => {
  try {
    const movementsRef = collection(db, 'stockMovements');
    const q = query(
      movementsRef,
      where('companyId', '==', companyId),
      where('branchId', '==', branchId),
      where('productId', '==', productId),
      orderBy('timestamp', 'desc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as StockMovement[];
  } catch (error) {
    console.error('Error getting stock movements:', error);
    return [];
  }
};

// Get low stock items
export const getLowStockItems = async (
  companyId: string,
  branchId: string
): Promise<Inventory[]> => {
  try {
    const inventoryRef = collection(db, 'inventory');
    const q = query(
      inventoryRef,
      where('companyId', '==', companyId),
      where('branchId', '==', branchId)
    );

    const snapshot = await getDocs(q);
    const allInventory = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Inventory[];

    return allInventory.filter((inv) => inv.quantity <= inv.reorderLevel);
  } catch (error) {
    console.error('Error getting low stock items:', error);
    return [];
  }
};

// Batch management
export const createBatch = async (batch: Omit<Batch, 'id'>): Promise<string> => {
  try {
    const batchRef = doc(collection(db, 'batches'));
    await setDoc(batchRef, batch);
    return batchRef.id;
  } catch (error) {
    console.error('Error creating batch:', error);
    throw error;
  }
};

export const getBatchesForProduct = async (
  companyId: string,
  branchId: string,
  productId: string,
  includeExpired: boolean = false
): Promise<Batch[]> => {
  try {
    const batchesRef = collection(db, 'batches');
    let q = query(
      batchesRef,
      where('companyId', '==', companyId),
      where('branchId', '==', branchId),
      where('productId', '==', productId),
      orderBy('expiryDate', 'asc')
    );

    const snapshot = await getDocs(q);
    let batches = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Batch[];

    if (!includeExpired) {
      batches = batches.filter((b) => !b.isExpired && b.quantity > 0);
    }

    return batches;
  } catch (error) {
    console.error('Error getting batches:', error);
    return [];
  }
};

// Serial number management
export const createSerialNumber = async (
  serial: Omit<SerialNumber, 'id'>
): Promise<string> => {
  try {
    const serialRef = doc(collection(db, 'serialNumbers'));
    await setDoc(serialRef, serial);
    return serialRef.id;
  } catch (error) {
    console.error('Error creating serial number:', error);
    throw error;
  }
};

export const getAvailableSerialNumbers = async (
  companyId: string,
  branchId: string,
  productId: string
): Promise<SerialNumber[]> => {
  try {
    const serialsRef = collection(db, 'serialNumbers');
    const q = query(
      serialsRef,
      where('companyId', '==', companyId),
      where('branchId', '==', branchId),
      where('productId', '==', productId),
      where('status', '==', 'available'),
      orderBy('purchaseDate', 'asc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SerialNumber[];
  } catch (error) {
    console.error('Error getting serial numbers:', error);
    return [];
  }
};

// Stock adjustment
export const adjustStock = async (
  companyId: string,
  branchId: string,
  productId: string,
  quantity: number,
  reason: string,
  userId: string
): Promise<void> => {
  const operation = quantity > 0 ? 'add' : 'subtract';
  const absQuantity = Math.abs(quantity);

  await updateInventoryQuantity(companyId, branchId, productId, absQuantity, operation);

  await createStockMovement({
    companyId,
    branchId,
    productId,
    type: StockMovementType.ADJUSTMENT,
    quantity: absQuantity,
    notes: reason,
    userId,
    reference: `ADJ-${Date.now()}`,
  });
};

