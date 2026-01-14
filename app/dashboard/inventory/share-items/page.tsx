'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getInventoryItemsForShare } from '@/lib/services/share';
import PageContainer from '@/components/layout/PageContainer';
import { useHeader } from '@/components/layout/HeaderContext';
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
  ArrowLeft,
  Mail,
  MessageSquare,
  Phone,
  Download,
  CheckSquare,
  Square,
  FileText,
  File,
  Search,
  ChevronDown,
  ChevronUp,
  Settings,
} from 'lucide-react';
import Button from '@/components/ui/button';
import { Product, Inventory } from '@/types';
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
  const { setTitle } = useHeader();
  const [inventoryItems, setInventoryItems] = useState<Array<{ product: Product; inventory: Inventory }>>([]);
  const [filteredItems, setFilteredItems] = useState<Array<{ product: Product; inventory: Inventory }>>([]);
  const [selectedItems, setSelectedItems] = useState<Map<string, SelectedItem>>(new Map());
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
  const [isOptionsExpanded, setIsOptionsExpanded] = useState(false);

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

    setIsSharing(true);
    try {
      const shareableItems = prepareShareableItems();
      const textContent = generateTextContent(shareableItems, companyName, branchName);

      if (method === 'email') {
        const htmlContent = generateHTMLContent(shareableItems, companyName, branchName);
        // Open email client without pre-filling recipient
        const mailtoUrl = `mailto:?subject=${encodeURIComponent('Stock Availability')}&body=${encodeURIComponent(htmlContent)}`;
        window.location.href = mailtoUrl;
      } else if (method === 'whatsapp') {
        // Open WhatsApp Web without pre-filling phone number
        const whatsappUrl = `https://web.whatsapp.com/send?text=${encodeURIComponent(textContent)}`;
        window.open(whatsappUrl, '_blank');
      } else if (method === 'sms') {
        // Share via SMS without phone number (copies to clipboard)
        shareViaSMS(textContent);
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

  // Set header title
  useEffect(() => {
    setTitle('Share Items');
    return () => {
      setTitle(null);
    };
  }, [setTitle]);

  return (
    <PageContainer maxWidth="xl" padding="md">
      <div className="space-y-6">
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
                              SKU: {item.product.sku} • Stock: <span className={item.inventory.quantity > 0 ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>{item.inventory.quantity}</span> {item.product.unit}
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

            {/* Share Actions - Micro Version */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-gray-700">Share Actions</h3>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleShare('email')}
                    disabled={isSharing || selectedItems.size === 0}
                    className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    title="Share via Email"
                  >
                    <Mail className="w-4 h-4 text-gray-600" />
                  </button>
                  <button
                    onClick={() => handleShare('whatsapp')}
                    disabled={isSharing || selectedItems.size === 0}
                    className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    title="Share via WhatsApp"
                  >
                    <MessageSquare className="w-4 h-4 text-gray-600" />
                  </button>
                  <button
                    onClick={() => handleShare('sms')}
                    disabled={isSharing || selectedItems.size === 0}
                    className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    title="Share via SMS"
                  >
                    <Phone className="w-4 h-4 text-gray-600" />
                  </button>
                  <button
                    onClick={handleDownload}
                    disabled={selectedItems.size === 0}
                    className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors border border-gray-300"
                    title={`Download as ${shareFormat.toUpperCase()}`}
                  >
                    <Download className="w-4 h-4 text-gray-600" />
                  </button>
                </div>
              </div>
            </div>
          </div>

        {/* Fixed Bottom Right Expandable Options Button */}
        <div className="fixed bottom-6 right-6 z-50">
          <div className="relative">
            {/* Expandable Options Panel */}
            {isOptionsExpanded && (
              <div className="absolute bottom-16 right-0 bg-white rounded-lg shadow-xl border border-gray-200 p-4 min-w-[280px] mb-2">
                {/* Include Options */}
                <div className="mb-4">
                  <label className="block text-xs font-medium text-gray-700 mb-2">Include:</label>
                  <div className="space-y-2">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={includeQuantity}
                        onChange={(e) => setIncludeQuantity(e.target.checked)}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <span className="ml-2 text-sm text-gray-700">Quantity</span>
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
                  <label className="block text-xs font-medium text-gray-700 mb-2">Format:</label>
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
                      <FileText className="w-4 h-4 ml-2 mr-1 text-gray-500" />
                      <span className="text-sm text-gray-700">TXT</span>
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
                      <File className="w-4 h-4 ml-2 mr-1 text-gray-500" />
                      <span className="text-sm text-gray-700">PDF</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Toggle Button */}
            <Button
              size="md"
              variant="outline"
              onClick={() => setIsOptionsExpanded(!isOptionsExpanded)}
              className="shadow-lg"
            >
              <Settings className="w-4 h-4 mr-2" />
              Options
              {isOptionsExpanded ? (
                <ChevronUp className="w-4 h-4 ml-2" />
              ) : (
                <ChevronDown className="w-4 h-4 ml-2" />
              )}
            </Button>
          </div>
        </div>
    </PageContainer>
  );
}

