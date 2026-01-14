// Offline synchronization manager
// Uses IndexedDB for local storage and syncs when online

interface PendingOperation {
  id: string;
  type: 'create' | 'update' | 'delete';
  collection: string;
  docId?: string;
  data: any;
  timestamp: number;
  retries: number;
}

class OfflineSyncManager {
  private dbName = 'branchmaster-pos-offline';
  private dbVersion = 1;
  private db: IDBDatabase | null = null;
  private syncInProgress = false;
  private syncListeners: Array<() => void> = [];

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
        
        // Create object store for pending operations
        if (!db.objectStoreNames.contains('pendingOperations')) {
          const store = db.createObjectStore('pendingOperations', {
            keyPath: 'id',
            autoIncrement: false,
          });
          store.createIndex('timestamp', 'timestamp', { unique: false });
          store.createIndex('collection', 'collection', { unique: false });
        }

        // Create object store for cached data
        if (!db.objectStoreNames.contains('cache')) {
          const store = db.createObjectStore('cache', { keyPath: 'key' });
        }
      };
    });
  }

  async queueOperation(operation: Omit<PendingOperation, 'id' | 'timestamp' | 'retries'>): Promise<string> {
    if (!this.db) await this.init();

    const fullOperation: PendingOperation = {
      ...operation,
      id: `${Date.now()}-${Math.random()}`,
      timestamp: Date.now(),
      retries: 0,
    };

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['pendingOperations'], 'readwrite');
      const store = transaction.objectStore('pendingOperations');
      const request = store.add(fullOperation);

      request.onsuccess = () => {
        resolve(fullOperation.id);
        this.trySync();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getPendingOperations(): Promise<PendingOperation[]> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['pendingOperations'], 'readonly');
      const store = transaction.objectStore('pendingOperations');
      const index = store.index('timestamp');
      const request = index.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async removeOperation(operationId: string): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['pendingOperations'], 'readwrite');
      const store = transaction.objectStore('pendingOperations');
      const request = store.delete(operationId);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async cacheData(key: string, data: any): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['cache'], 'readwrite');
      const store = transaction.objectStore('cache');
      const request = store.put({ key, data, timestamp: Date.now() });

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getCachedData(key: string): Promise<any | null> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['cache'], 'readonly');
      const store = transaction.objectStore('cache');
      const request = store.get(key);

      request.onsuccess = () => {
        const result = request.result;
        resolve(result ? result.data : null);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async trySync(): Promise<void> {
    if (this.syncInProgress || !navigator.onLine) {
      return;
    }

    this.syncInProgress = true;
    const operations = await this.getPendingOperations();

    for (const operation of operations) {
      try {
        // This would integrate with your actual Firestore operations
        // For now, it's a placeholder
        await this.executeOperation(operation);
        await this.removeOperation(operation.id);
      } catch (error) {
        console.error('Sync operation failed:', error);
        // Increment retries and potentially remove if max retries reached
        if (operation.retries >= 5) {
          await this.removeOperation(operation.id);
        }
      }
    }

    this.syncInProgress = false;
    this.notifySyncListeners();
  }

  private async executeOperation(operation: PendingOperation): Promise<void> {
    // This would be implemented based on your Firestore service layer
    // Example:
    // if (operation.type === 'create') {
    //   await createDocument(operation.collection, operation.data);
    // } else if (operation.type === 'update') {
    //   await updateDocument(operation.collection, operation.docId!, operation.data);
    // }
  }

  onSyncComplete(callback: () => void): () => void {
    this.syncListeners.push(callback);
    return () => {
      this.syncListeners = this.syncListeners.filter((cb) => cb !== callback);
    };
  }

  private notifySyncListeners(): void {
    this.syncListeners.forEach((callback) => callback());
  }

  // Listen to online/offline events
  setupNetworkListener(): void {
    window.addEventListener('online', () => {
      this.trySync();
    });
    
    window.addEventListener('offline', () => {
      console.log('Offline mode activated');
    });
  }
}

export const offlineSyncManager = new OfflineSyncManager();

// Initialize on module load
if (typeof window !== 'undefined') {
  offlineSyncManager.init().then(() => {
    offlineSyncManager.setupNetworkListener();
  });
}

