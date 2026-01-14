/**
 * Enhanced local database for desktop app
 * Uses IndexedDB with additional capabilities for offline operation
 */

import { offlineSyncManager } from './offline-sync';

export interface LocalTransaction {
  id: string;
  transaction: any;
  synced: boolean;
  createdAt: Date;
  syncedAt?: Date;
}

export interface LocalInventory {
  productId: string;
  branchId: string;
  quantity: number;
  lastSynced: Date;
}

class LocalDatabase {
  private dbName = 'branchmaster-pos-local';
  private dbVersion = 2;
  private db: IDBDatabase | null = null;

  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Transactions store
        if (!db.objectStoreNames.contains('transactions')) {
          const store = db.createObjectStore('transactions', { keyPath: 'id' });
          store.createIndex('synced', 'synced', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }

        // Inventory cache
        if (!db.objectStoreNames.contains('inventory')) {
          const store = db.createObjectStore('inventory', { keyPath: 'id' });
          store.createIndex('branchId', 'branchId', { unique: false });
          store.createIndex('productId', 'productId', { unique: false });
        }

        // Products cache
        if (!db.objectStoreNames.contains('products')) {
          db.createObjectStore('products', { keyPath: 'id' });
        }

        // Customers cache
        if (!db.objectStoreNames.contains('customers')) {
          db.createObjectStore('customers', { keyPath: 'id' });
        }

        // Settings cache
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };
    });
  }

  // Transaction operations
  async saveTransaction(transaction: any): Promise<string> {
    if (!this.db) await this.init();

    const localTx: LocalTransaction = {
      id: transaction.id || `local-${Date.now()}`,
      transaction,
      synced: false,
      createdAt: new Date(),
    };

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(['transactions'], 'readwrite');
      const store = tx.objectStore('transactions');
      const request = store.put(localTx);

      request.onsuccess = () => {
        // Queue for sync
        offlineSyncManager.queueOperation({
          type: 'create',
          collection: 'transactions',
          data: transaction,
        });
        resolve(localTx.id);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getUnsyncedTransactions(): Promise<LocalTransaction[]> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(['transactions'], 'readonly');
      const store = tx.objectStore('transactions');
      const index = store.index('synced');
      const request = index.getAll(null as any);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async markTransactionSynced(id: string): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(['transactions'], 'readwrite');
      const store = tx.objectStore('transactions');
      const getRequest = store.get(id);

      getRequest.onsuccess = () => {
        const localTx = getRequest.result;
        if (localTx) {
          localTx.synced = true;
          localTx.syncedAt = new Date();
          const putRequest = store.put(localTx);
          putRequest.onsuccess = () => resolve();
          putRequest.onerror = () => reject(putRequest.error);
        } else {
          resolve();
        }
      };
      getRequest.onerror = () => reject(getRequest.error);
    });
  }

  // Inventory cache
  async cacheInventory(productId: string, branchId: string, quantity: number): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(['inventory'], 'readwrite');
      const store = tx.objectStore('inventory');
      const request = store.put({
        id: `${branchId}-${productId}`,
        productId,
        branchId,
        quantity,
        lastSynced: new Date(),
      });

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getCachedInventory(branchId: string): Promise<LocalInventory[]> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(['inventory'], 'readonly');
      const store = tx.objectStore('inventory');
      const index = store.index('branchId');
      const request = index.getAll(branchId);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // Generic cache operations
  async cacheData(storeName: string, key: string, data: any): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      const request = store.put({ id: key, ...data });

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getCachedData(storeName: string, key: string): Promise<any | null> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction([storeName], 'readonly');
      const store = tx.objectStore(storeName);
      const request = store.get(key);

      request.onsuccess = () => {
        const result = request.result;
        resolve(result ? { ...result, id: undefined } : null);
      };
      request.onerror = () => reject(request.error);
    });
  }

  // Check if we can work offline
  async canWorkOffline(): Promise<boolean> {
    // Check if we have cached data
    if (!this.db) await this.init();

    const hasTransactions = await new Promise<boolean>((resolve) => {
      const tx = this.db!.transaction(['transactions'], 'readonly');
      const store = tx.objectStore('transactions');
      const request = store.count();
      request.onsuccess = () => resolve(request.result > 0);
      request.onerror = () => resolve(false);
    });

    const hasProducts = await new Promise<boolean>((resolve) => {
      const tx = this.db!.transaction(['products'], 'readonly');
      const store = tx.objectStore('products');
      const request = store.count();
      request.onsuccess = () => resolve(request.result > 0);
      request.onerror = () => resolve(false);
    });

    return hasProducts; // At minimum, need products to work offline
  }
}

export const localDatabase = new LocalDatabase();

// Initialize on module load
if (typeof window !== 'undefined') {
  localDatabase.init().catch(console.error);
}

