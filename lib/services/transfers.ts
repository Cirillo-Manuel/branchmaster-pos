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
  Transfer,
  TransferItem,
  StockMovement,
  StockMovementType,
  Batch,
  SerialNumber,
} from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';
import { updateInventoryQuantity } from './inventory';

// Generate transfer number
const generateTransferNumber = async (
  companyId: string,
  fromBranchId: string
): Promise<string> => {
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
  const counterRef = doc(db, 'counters', `transfer_${companyId}_${fromBranchId}_${dateStr}`);

  try {
    return await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);

      if (!counterDoc.exists()) {
        transaction.set(counterRef, { count: 1 });
        return `TRF-${dateStr}-0001`;
      }

      const currentCount = counterDoc.data().count;
      transaction.update(counterRef, { count: increment(1) });

      return `TRF-${dateStr}-${String(currentCount + 1).padStart(4, '0')}`;
    });
  } catch (error) {
    console.error('Error generating transfer number:', error);
    return `TRF-${Date.now()}`;
  }
};

// Helper function to remove undefined values from an object
const removeUndefined = (obj: any): any => {
  const cleaned: any = {};
  for (const key in obj) {
    if (obj[key] !== undefined) {
      cleaned[key] = obj[key];
    }
  }
  return cleaned;
};

// Create a transfer request (requires approval)
export const createTransfer = async (
  transferData: Omit<Transfer, 'id' | 'transferNumber' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  const transferNumber = await generateTransferNumber(
    transferData.companyId,
    transferData.fromBranchId
  );

  // Validate stock availability
  await validateTransferStock(transferData);

  const transfer: Omit<Transfer, 'id'> = {
    ...transferData,
    transferNumber,
    status: 'pending',
    priority: transferData.priority || 'normal',
    reason: transferData.reason || 'restocking',
    requiresApproval: transferData.requiresApproval !== undefined ? transferData.requiresApproval : true,
    stockReserved: transferData.stockReserved || false,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };

  // Remove undefined values before sending to Firestore
  const cleanedTransfer = removeUndefined(transfer);

  try {
    const transferRef = doc(collection(db, 'transfers'));
    await setDoc(transferRef, cleanedTransfer);
    return transferRef.id;
  } catch (error) {
    console.error('Error creating transfer:', error);

    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'create',
        collection: 'transfers',
        data: transferData,
      });
    }

    throw error;
  }
};

// Create a direct transfer (immediately completes without approval)
export const createDirectTransfer = async (
  transferData: Omit<Transfer, 'id' | 'transferNumber' | 'status' | 'createdAt' | 'updatedAt'>,
  completedBy: string
): Promise<string> => {
  const transferNumber = await generateTransferNumber(
    transferData.companyId,
    transferData.fromBranchId
  );

  // Validate stock availability
  await validateTransferStock(transferData);

  const transfer: Omit<Transfer, 'id'> = {
    ...transferData,
    transferNumber,
    status: 'pending', // Will be immediately updated
    priority: transferData.priority || 'normal',
    reason: transferData.reason || 'restocking',
    requiresApproval: transferData.requiresApproval !== undefined ? transferData.requiresApproval : false,
    stockReserved: transferData.stockReserved || false,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };

  // Remove undefined values before sending to Firestore
  const cleanedTransfer = removeUndefined(transfer);

  try {
    // Use transaction to ensure atomicity
    const transferId = await runTransaction(db, async (tx) => {
      // STEP 1: Read all inventory documents FIRST (all reads must happen before writes)
      const inventoryData: Array<{
        sourceRef: any;
        destRef: any;
        item: any;
        sourceDoc: any;
        destDoc: any;
      }> = [];

      for (const item of transferData.items) {
        // Deduct from source branch
        const sourceInventoryId = `${transferData.companyId}_${transferData.fromBranchId}_${item.productId}`;
        const sourceInventoryRef = doc(db, 'inventory', sourceInventoryId);
        const sourceInventoryDoc = await tx.get(sourceInventoryRef);

        if (!sourceInventoryDoc.exists()) {
          throw new Error(`Product ${item.productId} not found in source branch`);
        }

        const sourceCurrentQty = sourceInventoryDoc.data().quantity;
        if (sourceCurrentQty < item.quantity) {
          throw new Error(`Insufficient stock for product ${item.productId}`);
        }

        // Add to destination branch
        const destInventoryId = `${transferData.companyId}_${transferData.toBranchId}_${item.productId}`;
        const destInventoryRef = doc(db, 'inventory', destInventoryId);
        const destInventoryDoc = await tx.get(destInventoryRef);

        inventoryData.push({
          sourceRef: sourceInventoryRef,
          destRef: destInventoryRef,
          item,
          sourceDoc: sourceInventoryDoc,
          destDoc: destInventoryDoc,
        });
      }

      // STEP 2: Now do all writes (transfer document, inventory updates, stock movements)
      const transferRef = doc(collection(db, 'transfers'));
      tx.set(transferRef, cleanedTransfer);

      for (const { sourceRef, destRef, item, destDoc } of inventoryData) {
        // Update source inventory (deduct)
        tx.update(sourceRef, {
          quantity: increment(-item.quantity),
        });

        // Update or create destination inventory (add)
        if (destDoc.exists()) {
          tx.update(destRef, {
            quantity: increment(item.quantity),
          });
        } else {
          tx.set(destRef, {
            companyId: transferData.companyId,
            branchId: transferData.toBranchId,
            productId: item.productId,
            quantity: item.quantity,
            reservedQuantity: 0,
            reorderLevel: 10,
            reorderQuantity: 20,
            lastUpdated: Timestamp.now(),
          });
        }

        // Create stock movements
        const sourceMovementRef = doc(collection(db, 'stockMovements'));
        const sourceMovement: Omit<StockMovement, 'id'> = {
          companyId: transferData.companyId,
          branchId: transferData.fromBranchId,
          productId: item.productId,
          type: StockMovementType.TRANSFER_OUT,
          quantity: item.quantity,
          batchId: item.batchIds?.[0],
          serialNumbers: item.serialNumbers,
          reference: transferNumber,
          notes: `Direct transfer to ${transferData.toBranchId}`,
          userId: completedBy,
          timestamp: Timestamp.now(),
        };
        tx.set(sourceMovementRef, sourceMovement);

        const destMovementRef = doc(collection(db, 'stockMovements'));
        const destMovement: Omit<StockMovement, 'id'> = {
          companyId: transferData.companyId,
          branchId: transferData.toBranchId,
          productId: item.productId,
          type: StockMovementType.TRANSFER_IN,
          quantity: item.quantity,
          batchId: item.batchIds?.[0],
          serialNumbers: item.serialNumbers,
          reference: transferNumber,
          notes: `Direct transfer from ${transferData.fromBranchId}`,
          userId: completedBy,
          timestamp: Timestamp.now(),
        };
        tx.set(destMovementRef, destMovement);
      }

      // Update transfer status to completed
      tx.update(transferRef, {
        status: 'received' as const,
        approvedBy: completedBy,
        receivedBy: completedBy,
        updatedAt: Timestamp.now(),
      });

      return transferRef.id;
    });

    return transferId;
  } catch (error) {
    console.error('Error creating direct transfer:', error);
    throw error;
  }
};

// Validate that source branch has enough stock
const validateTransferStock = async (
  transferData: Omit<Transfer, 'id' | 'transferNumber' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<void> => {
  for (const item of transferData.items) {
    const inventoryId = `${transferData.companyId}_${transferData.fromBranchId}_${item.productId}`;
    const inventoryDoc = await getDoc(doc(db, 'inventory', inventoryId));

    if (!inventoryDoc.exists()) {
      throw new Error(`Product ${item.productId} not found in source branch inventory`);
    }

    const currentQuantity = inventoryDoc.data().quantity;
    if (currentQuantity < item.quantity) {
      throw new Error(`Insufficient stock for product ${item.productId}. Available: ${currentQuantity}, Required: ${item.quantity}`);
    }

    // Validate batch availability if specified
    if (item.batchIds && item.batchIds.length > 0) {
      for (const batchId of item.batchIds) {
        const batchDoc = await getDoc(doc(db, 'batches', batchId));
        if (!batchDoc.exists()) {
          throw new Error(`Batch ${batchId} not found`);
        }
        const batch = batchDoc.data() as Batch;
        if (batch.quantity < item.quantity / item.batchIds.length) {
          throw new Error(`Insufficient quantity in batch ${batchId}`);
        }
      }
    }

    // Validate serial numbers if specified
    if (item.serialNumbers && item.serialNumbers.length > 0) {
      for (const serialNumber of item.serialNumbers) {
        const serialQuery = query(
          collection(db, 'serialNumbers'),
          where('serialNumber', '==', serialNumber),
          where('companyId', '==', transferData.companyId),
          where('branchId', '==', transferData.fromBranchId),
          where('status', '==', 'available')
        );
        const serialSnapshot = await getDocs(serialQuery);
        if (serialSnapshot.empty) {
          throw new Error(`Serial number ${serialNumber} not available`);
        }
      }
    }
  }
};

// Get transfer by ID
export const getTransfer = async (transferId: string): Promise<Transfer | null> => {
  try {
    const transferDoc = await getDoc(doc(db, 'transfers', transferId));
    if (transferDoc.exists()) {
      return { id: transferDoc.id, ...transferDoc.data() } as Transfer;
    }
    return null;
  } catch (error) {
    console.error('Error getting transfer:', error);
    return null;
  }
};

// Get transfers for a company
export const getCompanyTransfers = async (
  companyId: string,
  branchId?: string,
  status?: Transfer['status'],
  limitCount: number = 50
): Promise<Transfer[]> => {
  try {
    const transfersRef = collection(db, 'transfers');
    let q = query(
      transfersRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        transfersRef,
        where('companyId', '==', companyId),
        where('fromBranchId', '==', branchId),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    if (status) {
      const baseQuery = branchId
        ? query(
            transfersRef,
            where('companyId', '==', companyId),
            where('fromBranchId', '==', branchId)
          )
        : query(transfersRef, where('companyId', '==', companyId));

      q = query(baseQuery, where('status', '==', status), orderBy('createdAt', 'desc'), limit(limitCount));
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Transfer[];
  } catch (error) {
    console.error('Error getting transfers:', error);
    return [];
  }
};

// Get pending transfers for a branch (incoming)
export const getPendingIncomingTransfers = async (
  companyId: string,
  branchId: string
): Promise<Transfer[]> => {
  try {
    const transfersRef = collection(db, 'transfers');
    const q = query(
      transfersRef,
      where('companyId', '==', companyId),
      where('toBranchId', '==', branchId),
      where('status', 'in', ['pending', 'in_transit']),
      orderBy('createdAt', 'desc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Transfer[];
  } catch (error) {
    console.error('Error getting pending incoming transfers:', error);
    return [];
  }
};

// Approve a transfer (moves status from pending to in_transit and deducts stock from source)
// Update transfer items (quantities) before approval
export const updateTransferItems = async (
  transferId: string,
  items: TransferItem[],
  updatedBy: string
): Promise<void> => {
  const transfer = await getTransfer(transferId);

  if (!transfer) {
    throw new Error('Transfer not found');
  }

  if (transfer.status !== 'pending') {
    throw new Error(`Cannot update items for transfer with status: ${transfer.status}. Only pending transfers can be updated.`);
  }

  if (!items || items.length === 0) {
    throw new Error('Transfer must have at least one item');
  }

  // Validate items
  for (const item of items) {
    if (!item.productId || item.quantity <= 0) {
      throw new Error('All items must have a valid product ID and quantity greater than 0');
    }
  }

  try {
    const transferRef = doc(db, 'transfers', transferId);
    await updateDoc(transferRef, {
      items,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating transfer items:', error);
    throw error;
  }
};

export const approveTransfer = async (
  transferId: string,
  approvedBy: string
): Promise<void> => {
  const transfer = await getTransfer(transferId);

  if (!transfer) {
    throw new Error('Transfer not found');
  }

  if (transfer.status !== 'pending') {
    throw new Error(`Cannot approve transfer with status: ${transfer.status}`);
  }

  try {
    await runTransaction(db, async (transaction) => {
      const transferRef = doc(db, 'transfers', transferId);

      // Update transfer status
      transaction.update(transferRef, {
        status: 'in_transit',
        approvedBy,
        updatedAt: Timestamp.now(),
      });

      // Deduct stock from source branch
      const batch = writeBatch(db);

      for (const item of transfer.items) {
        // Update inventory
        await updateInventoryQuantity(
          transfer.companyId,
          transfer.fromBranchId,
          item.productId,
          item.quantity,
          'subtract'
        );

        // Create stock movement for source branch (transfer_out)
        const movementRef = doc(collection(db, 'stockMovements'));
        const movement: Omit<StockMovement, 'id'> = {
          companyId: transfer.companyId,
          branchId: transfer.fromBranchId,
          productId: item.productId,
          type: StockMovementType.TRANSFER_OUT,
          quantity: item.quantity,
          batchId: item.batchIds?.[0],
          serialNumbers: item.serialNumbers,
          reference: transfer.transferNumber,
          notes: `Transfer to ${transfer.toBranchId}`,
          userId: approvedBy,
          timestamp: Timestamp.now(),
        };
        batch.set(movementRef, movement);

        // Update batches if specified
        if (item.batchIds && item.batchIds.length > 0) {
          const quantityPerBatch = item.quantity / item.batchIds.length;
          for (const batchId of item.batchIds) {
            const batchRef = doc(db, 'batches', batchId);
            transaction.update(batchRef, {
              quantity: increment(-quantityPerBatch),
            });
          }
        }

        // Update serial numbers if specified
        if (item.serialNumbers && item.serialNumbers.length > 0) {
          for (const serialNumber of item.serialNumbers) {
            const serialQuery = query(
              collection(db, 'serialNumbers'),
              where('serialNumber', '==', serialNumber),
              where('companyId', '==', transfer.companyId),
              where('branchId', '==', transfer.fromBranchId)
            );
            const serialSnapshot = await getDocs(serialQuery);
            if (!serialSnapshot.empty) {
              const serialRef = serialSnapshot.docs[0].ref;
              transaction.update(serialRef, {
                branchId: transfer.toBranchId,
                // Status remains available, just moving location
              });
            }
          }
        }
      }

      await batch.commit();
    });
  } catch (error) {
    console.error('Error approving transfer:', error);
    throw error;
  }
};

// Receive a transfer (adds stock to destination branch)
export const receiveTransfer = async (
  transferId: string,
  receivedBy: string,
  notes?: string
): Promise<void> => {
  const transfer = await getTransfer(transferId);

  if (!transfer) {
    throw new Error('Transfer not found');
  }

  if (transfer.status !== 'in_transit') {
    throw new Error(`Cannot receive transfer with status: ${transfer.status}`);
  }

  try {
    await runTransaction(db, async (transaction) => {
      const transferRef = doc(db, 'transfers', transferId);

      // Update transfer status
      transaction.update(transferRef, {
        status: 'completed',
        receivedBy,
        notes: notes || transfer.notes,
        completedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      // Add stock to destination branch
      const batch = writeBatch(db);

      for (const item of transfer.items) {
        // Update inventory
        await updateInventoryQuantity(
          transfer.companyId,
          transfer.toBranchId,
          item.productId,
          item.quantity,
          'add'
        );

        // Create stock movement for destination branch (transfer_in)
        const movementRef = doc(collection(db, 'stockMovements'));
        const movement: Omit<StockMovement, 'id'> = {
          companyId: transfer.companyId,
          branchId: transfer.toBranchId,
          productId: item.productId,
          type: StockMovementType.TRANSFER_IN,
          quantity: item.quantity,
          batchId: item.batchIds?.[0],
          serialNumbers: item.serialNumbers,
          reference: transfer.transferNumber,
          notes: `Transfer from ${transfer.fromBranchId}`,
          userId: receivedBy,
          timestamp: Timestamp.now(),
        };
        batch.set(movementRef, movement);

        // Create new batches in destination branch if batch tracking
        if (item.batchIds && item.batchIds.length > 0) {
          // Get source batch details
          const sourceBatchDoc = await transaction.get(doc(db, 'batches', item.batchIds[0]));
          if (sourceBatchDoc.exists()) {
            const sourceBatch = sourceBatchDoc.data() as Batch;
            const quantityPerBatch = item.quantity / item.batchIds.length;

            for (let i = 0; i < item.batchIds.length; i++) {
              const newBatchRef = doc(collection(db, 'batches'));
              const newBatch: Omit<Batch, 'id'> = {
                companyId: transfer.companyId,
                branchId: transfer.toBranchId,
                productId: item.productId,
                batchNumber: `${sourceBatch.batchNumber}-TRF-${transfer.transferNumber}`,
                quantity: quantityPerBatch,
                costPrice: sourceBatch.costPrice,
                expiryDate: sourceBatch.expiryDate,
                manufactureDate: sourceBatch.manufactureDate,
                purchaseDate: sourceBatch.purchaseDate,
                isExpired: sourceBatch.isExpired,
              };
              batch.set(newBatchRef, newBatch);
            }
          }
        }
      }

      await batch.commit();
    });
  } catch (error) {
    console.error('Error receiving transfer:', error);
    throw error;
  }
};

// Cancel a transfer
export const cancelTransfer = async (
  transferId: string,
  cancelledBy: string,
  reason?: string
): Promise<void> => {
  const transfer = await getTransfer(transferId);

  if (!transfer) {
    throw new Error('Transfer not found');
  }

  if (transfer.status === 'completed' || transfer.status === 'cancelled') {
    throw new Error(`Cannot cancel transfer with status: ${transfer.status}`);
  }

  // If approved and in transit, restore stock to source branch
  if (transfer.status === 'in_transit') {
    await runTransaction(db, async (transaction) => {
      const transferRef = doc(db, 'transfers', transferId);
      transaction.update(transferRef, {
        status: 'cancelled',
        notes: reason || transfer.notes,
        updatedAt: Timestamp.now(),
      });

      // Restore stock to source branch
      for (const item of transfer.items) {
        await updateInventoryQuantity(
          transfer.companyId,
          transfer.fromBranchId,
          item.productId,
          item.quantity,
          'add'
        );
      }
    });
  } else {
    // Just update status for pending transfers
    await updateDoc(doc(db, 'transfers', transferId), {
      status: 'cancelled',
      notes: reason || transfer.notes,
      updatedAt: Timestamp.now(),
    });
  }
};

// Get transfer history for a product
export const getProductTransferHistory = async (
  companyId: string,
  productId: string,
  limitCount: number = 50
): Promise<Transfer[]> => {
  try {
    // Note: This query requires a composite index in Firestore
    // Firestore doesn't support array-contains queries efficiently
    // For production, consider denormalizing or using a different approach
    const transfers = await getCompanyTransfers(companyId, undefined, undefined, 200);
    
    return transfers
      .filter((transfer) =>
        transfer.items.some((item) => item.productId === productId)
      )
      .slice(0, limitCount);
  } catch (error) {
    console.error('Error getting product transfer history:', error);
    return [];
  }
};

