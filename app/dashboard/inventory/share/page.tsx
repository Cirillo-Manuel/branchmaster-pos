'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { getInventoryItemsForShare } from '@/lib/services/share';
import { getCustomers } from '@/lib/services/customers';
import { getBranch } from '@/lib/services/branches';
import { getCompany } from '@/lib/services/companies';
import {
  generateTextContent,
  generateHTMLContent,
  shareViaWhatsApp,
  shareViaSMS,
  shareViaEmail,
  downloadAsText,
  ShareableItem,
} from '@/lib/utils/share';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import {
  Search,
  ArrowLeft,
  Share2,
  Mail,
  MessageSquare,
  Phone,
  Download,
  CheckSquare,
  Square,
  FileText,
  File,
} from 'lucide-react';
import Button from '@/components/ui/button';
import { Product, Inventory, Customer } from '@/types';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface SelectedItem {
  productId: string;
  product: Product;
  inventory: Inventory;
}

export default function SharePage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [inventoryItems, setInventoryItems] = useState<Array<{ product: Product; inventory: Inventory }>>([]);
  const [filteredItems, setFilteredItems] = useState<Array<{ product: Product; inventory: Inventory }>>([]);
  const [selectedItems, setSelectedItems] = useState<Map<string, SelectedItem>>(new Map());
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSharing, setIsSharing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Share options
  const [includeQuantity, setIncludeQuantity] = useState(true);
  const [includeRetailPrice, setIncludeRetailPrice] = useState(true);
  const [includeWholesalePrice, setIncludeWholesalePrice] = useState(false);
  const [shareFormat, setShareFormat] = useState<'pdf' | 'txt'>('txt');
  const [companyName, setCompanyName] = useState('');
  const [branchName, setBranchName] = useState('');

  // Load inventory items
  useEffect(() => {
    const loadData = async () => {
      if (!companyId || !branchId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const items = await getInventoryItemsForShare(companyId, branchId);
        setInventoryItems(items);
        setFilteredItems(items);

        // Load company and branch names
        if (companyId) {
          const company = await getCompany(companyId);
          if (company) setCompanyName(company.name);
        }
        if (branchId) {
          const branch = await getBranch(branchId);
          if (branch) setBranchName(branch.name);
        }

        // Load customers
        const customerList = await getCustomers(companyId, branchId, 200);
        setCustomers(customerList);
      } catch (error) {
        console.error('Error loading data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [companyId, branchId]);

  // Filter items based on search
  useEffect(() => {
    if (!debouncedSearch) {
      setFilteredItems(inventoryItems);
      return;
    }

    const query = debouncedSearch.toLowerCase();
    setFilteredItems(
      inventoryItems.filter(
        (item) =>
          item.product.name.toLowerCase().includes(query) ||
          item.product.sku.toLowerCase().includes(query) ||
          item.product.barcode?.toLowerCase().includes(query)
      )
    );
  }, [debouncedSearch, inventoryItems]);

  // Toggle item selection
  const toggleItemSelection = (item: { product: Product; inventory: Inventory }) => {
    const newSelected = new Map(selectedItems);
    if (newSelected.has(item.product.id)) {
      newSelected.delete(item.product.id);
    } else {
      newSelected.set(item.product.id, {
        productId: item.product.id,
        product: item.product,
        inventory: item.inventory,
      });
    }
    setSelectedItems(newSelected);
  };

  // Select all items
  const selectAllItems = () => {
    const newSelected = new Map<string, SelectedItem>();
    filteredItems.forEach((item) => {
      newSelected.set(item.product.id, {
        productId: item.product.id,
        product: item.product,
        inventory: item.inventory,
      });
    });
    setSelectedItems(newSelected);
  };

  // Deselect all items
  const deselectAllItems = () => {
    setSelectedItems(new Map());
  };

  // Prepare shareable items
  const prepareShareableItems = (): ShareableItem[] => {
    return Array.from(selectedItems.values()).map((item) => ({
      product: item.product,
      inventory: item.inventory,
      quantity: includeQuantity,
      retailPrice: includeRetailPrice,
      wholesalePrice: includeWholesalePrice,
    }));
  };

  // Handle share
  const handleShare = async (method: 'email' | 'whatsapp' | 'sms') => {
    if (selectedItems.size === 0) {
      alert('Please select at least one item to share');
      return;
    }

    if (method === 'email' && !selectedCustomer?.email) {
      alert('Please select a customer with an email address');
      return;
    }

    if ((method === 'whatsapp' || method === 'sms') && !selectedCustomer?.phone) {
      alert('Please select a customer with a phone number');
      return;
    }

    setIsSharing(true);
    try {
      const shareableItems = prepareShareableItems();
      const textContent = generateTextContent(shareableItems, companyName, branchName);

      if (method === 'email' && selectedCustomer?.email) {
        const htmlContent = generateHTMLContent(shareableItems, companyName, branchName);
        shareViaEmail('Stock Availability', htmlContent, selectedCustomer.email);
      } else if (method === 'whatsapp' && selectedCustomer?.phone) {
        await shareViaWhatsApp(textContent, selectedCustomer.phone, companyId, userProfile?.id);
      } else if (method === 'sms' && selectedCustomer?.phone) {
        shareViaSMS(textContent, selectedCustomer.phone);
      }
    } catch (error) {
      console.error('Error sharing:', error);
      alert('Failed to share. Please try again.');
    } finally {
      setIsSharing(false);
    }
  };

  // Handle download
  const handleDownload = () => {
    if (selectedItems.size === 0) {
      alert('Please select at least one item to download');
      return;
    }

    const shareableItems = prepareShareableItems();
    const content = generateTextContent(shareableItems, companyName, branchName);
    const filename = `stock-list-${new Date().toISOString().split('T')[0]}.txt`;
    downloadAsText(content, filename);
  };

  // Set header title and actions
  useEffect(() => {
    setTitle('Share Items');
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
    <PageContainer maxWidth="xl" padding="md">
      {/* Share Options */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Share Options</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Include Options */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Include in Share:
                  </label>
                  <div className="space-y-2">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={includeQuantity}
                        onChange={(e) => setIncludeQuantity(e.target.checked)}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">Quantity in Stock</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={includeRetailPrice}
                        onChange={(e) => setIncludeRetailPrice(e.target.checked)}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">Retail Price</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={includeWholesalePrice}
                        onChange={(e) => setIncludeWholesalePrice(e.target.checked)}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">Wholesale Price</span>
                    </label>
                  </div>
                </div>

                {/* Format Options */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-3">
                    Format:
                  </label>
                  <div className="space-y-2">
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="format"
                        value="txt"
                        checked={shareFormat === 'txt'}
                        onChange={(e) => setShareFormat(e.target.value as 'txt' | 'pdf')}
                        className="w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                      />
                      <FileText className="w-4 h-4 ml-2 mr-2 text-gray-500" />
                      <span className="text-sm text-gray-700">Text (TXT)</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="format"
                        value="pdf"
                        checked={shareFormat === 'pdf'}
                        onChange={(e) => setShareFormat(e.target.value as 'txt' | 'pdf')}
                        className="w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                      />
                      <File className="w-4 h-4 ml-2 mr-2 text-gray-500" />
                      <span className="text-sm text-gray-700">PDF</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Customer Selection */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Select Customer</h2>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search customers..."
                  onChange={(e) => {
                    const query = e.target.value.toLowerCase();
                    // Simple client-side filtering
                    const filtered = customers.filter(
                      (c) =>
                        c.name.toLowerCase().includes(query) ||
                        c.phone.includes(query) ||
                        c.email?.toLowerCase().includes(query)
                    );
                    // For now, just select the first match or allow manual selection
                  }}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="mt-4 max-h-40 overflow-y-auto">
                {customers.map((customer) => (
                  <div
                    key={customer.id}
                    onClick={() => setSelectedCustomer(customer)}
                    className={`p-3 cursor-pointer rounded-lg border ${
                      selectedCustomer?.id === customer.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:bg-gray-50'
                    } mb-2`}
                  >
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="font-medium text-gray-900">{customer.name}</p>
                        <p className="text-sm text-gray-500">
                          {customer.phone}
                          {customer.email && ` • ${customer.email}`}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Items Selection */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold text-gray-900">
                  Select Items ({selectedItems.size} selected)
                </h2>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={selectAllItems}
                  >
                    Select All
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={deselectAllItems}
                  >
                    Deselect All
                  </Button>
                </div>
              </div>

              {/* Search */}
              <div className="mb-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search items..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Items List */}
              {isLoading ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : filteredItems.length === 0 ? (
                <p className="text-center text-gray-500 py-8">No items found</p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {filteredItems.map((item) => {
                    const isSelected = selectedItems.has(item.product.id);
                    return (
                      <div
                        key={item.product.id}
                        onClick={() => toggleItemSelection(item)}
                        className={`p-4 cursor-pointer rounded-lg border ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5 text-blue-600 mt-0.5" />
                          ) : (
                            <Square className="w-5 h-5 text-gray-400 mt-0.5" />
                          )}
                          <div className="flex-1">
                            <h3 className="font-medium text-gray-900">{item.product.name}</h3>
                            <p className="text-sm text-gray-500 mt-1">
                              SKU: {item.product.sku} • Stock: {item.inventory.quantity} {item.product.unit}
                            </p>
                            <div className="flex gap-4 mt-2">
                              <span className="text-sm font-medium text-gray-900">
                                Retail: {formatCurrency(item.product.sellingPrice)}
                              </span>
                              {item.product.wholesalePrice && (
                                <span className="text-sm text-gray-600">
                                  Wholesale: {formatCurrency(item.product.wholesalePrice)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Share Actions */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Share Actions</h2>
              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={() => handleShare('email')}
                  disabled={isSharing || selectedItems.size === 0 || !selectedCustomer?.email}
                >
                  <Mail className="w-4 h-4 mr-2" />
                  Share via Email
                </Button>
                <Button
                  onClick={() => handleShare('whatsapp')}
                  disabled={isSharing || selectedItems.size === 0 || !selectedCustomer?.phone}
                >
                  <MessageSquare className="w-4 h-4 mr-2" />
                  Share via WhatsApp
                </Button>
                <Button
                  onClick={() => handleShare('sms')}
                  disabled={isSharing || selectedItems.size === 0 || !selectedCustomer?.phone}
                >
                  <Phone className="w-4 h-4 mr-2" />
                  Share via SMS
                </Button>
                <Button
                  variant="outline"
                  onClick={handleDownload}
                  disabled={selectedItems.size === 0}
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download as {shareFormat.toUpperCase()}
                </Button>
              </div>
            </div>
    </PageContainer>
  );
}
