'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { formatExcelFile, formatExcelFileToData, previewColumnMapping, FormatType } from '@/lib/services/excel-formatter';
import { importProducts, importCustomers, importSuppliers, ImportResult, DuplicateHandling } from '@/lib/services/excel-import';
import * as XLSX from 'xlsx';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import {
  Upload,
  Download,
  ArrowLeft,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileSpreadsheet,
  RefreshCw,
  Eye,
} from 'lucide-react';
import Button from '@/components/ui/button';

export default function ExcelFormatterPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [formatType, setFormatType] = useState<FormatType>('products');
  const [file, setFile] = useState<File | null>(null);
  const [isFormatting, setIsFormatting] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isFormattingData, setIsFormattingData] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [formattedBlob, setFormattedBlob] = useState<Blob | null>(null);
  const [formattedData, setFormattedData] = useState<Record<string, any>[] | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [duplicateHandling, setDuplicateHandling] = useState<DuplicateHandling>('skip');
  const [previewData, setPreviewData] = useState<{
    mappings: Array<{ original: string; mapped: string | null }>;
    unmapped: string[];
  } | null>(null);
  const [manualMappings, setManualMappings] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      const validExtensions = ['.xlsx', '.xls'];
      const fileExtension = selectedFile.name
        .substring(selectedFile.name.lastIndexOf('.'))
        .toLowerCase();

      if (!validExtensions.includes(fileExtension)) {
        setError('Please select a valid Excel file (.xlsx or .xls)');
        return;
      }

      setFile(selectedFile);
      setFormattedBlob(null);
      setFormattedData(null);
      setPreviewData(null);
      setManualMappings({});
      setImportResult(null);
      setError(null);
    }
  };

  const handlePreview = async () => {
    if (!file) {
      setError('Please select a file first');
      return;
    }

    setIsPreviewing(true);
    setError(null);

    try {
      const preview = await previewColumnMapping(file, formatType);
      setPreviewData(preview);
      // Initialize manual mappings with auto-detected mappings
      const initialMappings: Record<string, string> = {};
      preview.mappings.forEach((m) => {
        if (m.mapped) {
          initialMappings[m.original] = m.mapped;
        }
      });
      setManualMappings(initialMappings);
    } catch (err: any) {
      setError(err.message || 'Failed to preview column mapping');
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleFormat = async () => {
    if (!file) {
      setError('Please select a file first');
      return;
    }

    setIsFormatting(true);
    setError(null);

    try {
      // Use manual mappings if any exist, otherwise use auto-detection
      const mappingToUse = Object.keys(manualMappings).length > 0 ? manualMappings : undefined;
      const blob = await formatExcelFile(file, formatType, mappingToUse);
      setFormattedBlob(blob);
    } catch (err: any) {
      setError(err.message || 'Failed to format Excel file');
    } finally {
      setIsFormatting(false);
    }
  };

  const handlePreviewFormattedData = async () => {
    if (!file) {
      setError('Please select a file first');
      return;
    }

    setIsFormattingData(true);
    setError(null);
    setFormattedData(null);

    try {
      // Use manual mappings if any exist, otherwise use auto-detection
      const mappingToUse = Object.keys(manualMappings).length > 0 ? manualMappings : undefined;
      const data = await formatExcelFileToData(file, formatType, mappingToUse);
      setFormattedData(data);
    } catch (err: any) {
      setError(err.message || 'Failed to format Excel file');
    } finally {
      setIsFormattingData(false);
    }
  };

  const handleImport = async () => {
    if (!file || !companyId) {
      setError('Please select a file and ensure you are logged in');
      return;
    }

    setIsImporting(true);
    setError(null);
    setImportResult(null);

    try {
      // Format the data first
      const mappingToUse = Object.keys(manualMappings).length > 0 ? manualMappings : undefined;
      const formattedRows = await formatExcelFileToData(file, formatType, mappingToUse);
      
      // Create a blob from formatted data
      const worksheet = XLSX.utils.json_to_sheet(formattedRows);
      const workbook = XLSX.utils.book_new();
      const sheetName = formatType.charAt(0).toUpperCase() + formatType.slice(1);
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
      
      // Convert workbook to blob
      const excelBuffer = XLSX.write(workbook, {
        type: 'array',
        bookType: 'xlsx',
      });
      const blob = new Blob([excelBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      
      // Create a File object from blob
      const formattedFile = new File([blob], file.name, { type: blob.type });

      // Import based on format type
      let result: ImportResult;
      if (formatType === 'products') {
        result = await importProducts(formattedFile, companyId, duplicateHandling);
      } else if (formatType === 'customers') {
        result = await importCustomers(formattedFile, companyId, branchId || undefined, duplicateHandling);
      } else {
        result = await importSuppliers(formattedFile, companyId, duplicateHandling);
      }

      setImportResult(result);
      
      if (result.success > 0) {
        // Clear file input
        setFile(null);
        setFormattedData(null);
        setPreviewData(null);
        setManualMappings({});
        const fileInput = document.getElementById('file-input') as HTMLInputElement;
        if (fileInput) fileInput.value = '';
      }
    } catch (err: any) {
      setError(err.message || 'Failed to import items');
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownload = () => {
    if (!formattedBlob) return;

    const url = URL.createObjectURL(formattedBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `formatted-${formatType}-${Date.now()}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getExpectedColumns = () => {
    const columns = {
      products: [
        'name',
        'sku',
        'barcode',
        'description',
        'category',
        'brand',
        'unit',
        'taxType',
        'pricingType',
        'costPrice',
        'sellingPrice',
        'wholesalePrice',
        'minSellingPrice',
        'trackBatch',
        'trackSerial',
        'reorderLevel',
        'reorderQuantity',
      ],
      customers: ['name', 'phone', 'email', 'address', 'taxId', 'creditLimit', 'tags', 'notes'],
      suppliers: [
        'name',
        'contactPerson',
        'phone',
        'email',
        'address',
        'taxId',
        'paymentTerms',
        'creditLimit',
        'notes',
      ],
    };
    return columns[formatType];
  };

  const getRequiredColumns = () => {
    const required = {
      products: ['name', 'sku', 'category', 'costPrice', 'sellingPrice'],
      customers: ['name', 'phone'],
      suppliers: ['name', 'phone'],
    };
    return required[formatType];
  };

  const { setTitle, setActions } = useHeader();

  useEffect(() => {
    setTitle('Excel Column Formatter');
    setActions(
      <Button variant="outline" size="sm" onClick={() => router.back()}>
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
    <PageContainer maxWidth="2xl" padding="md">
            {/* Instructions */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="font-semibold text-blue-900 mb-2">How It Works</h3>
                  <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
                    <li>
                      Upload your Excel file with any column names (the tool will recognize common
                      variations)
                    </li>
                    <li>Preview the column mapping and manually adjust mappings if needed</li>
                    <li>Preview the formatted data to verify everything looks correct</li>
                    <li>Import directly or download the formatted file for later use</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Format Type Selection */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Select Format Type</h2>
              <div className="grid grid-cols-3 gap-4">
                {(['products', 'customers', 'suppliers'] as FormatType[]).map((type) => (
                  <button
                    key={type}
                    onClick={() => {
                      setFormatType(type);
                      setFile(null);
                      setPreviewData(null);
                      setManualMappings({});
                      setFormattedBlob(null);
                      setFormattedData(null);
                      setImportResult(null);
                      setError(null);
                    }}
                    className={`p-4 border-2 rounded-lg transition-colors ${
                      formatType === type
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <p
                      className={`font-semibold capitalize ${
                        formatType === type ? 'text-blue-900' : 'text-gray-700'
                      }`}
                    >
                      {type}
                    </p>
                  </button>
                ))}
              </div>

              {/* Expected Columns Info */}
              <div className="mt-4 pt-4 border-t border-gray-200">
                <p className="text-sm font-medium text-gray-700 mb-2">
                  Expected Columns ({formatType}):
                </p>
                <div className="flex flex-wrap gap-2">
                  {getExpectedColumns().map((col) => {
                    const isRequired = getRequiredColumns().includes(col);
                    return (
                      <span
                        key={col}
                        className={`px-2 py-1 text-xs rounded ${
                          isRequired
                            ? 'bg-red-100 text-red-800 border border-red-200'
                            : 'bg-gray-100 text-gray-700 border border-gray-200'
                        }`}
                      >
                        {col}
                        {isRequired && ' *'}
                      </span>
                    );
                  })}
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  * Required columns
                </p>
              </div>
            </div>

            {/* File Upload */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Upload Excel File</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Select Excel File (.xlsx or .xls)
                  </label>
                  <input
                    id="file-input"
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleFileSelect}
                    className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                  {file && (
                    <p className="mt-2 text-sm text-gray-600">
                      Selected: <span className="font-medium">{file.name}</span>
                    </p>
                  )}
                </div>

                <div className="flex gap-3 flex-wrap">
                  <Button onClick={handlePreview} disabled={!file || isPreviewing} variant="outline">
                    {isPreviewing ? (
                      <>
                        <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                        Previewing...
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4 mr-2" />
                        Preview Mapping
                      </>
                    )}
                  </Button>

                  <Button 
                    onClick={handlePreviewFormattedData} 
                    disabled={!file || isFormattingData}
                    variant="outline"
                  >
                    {isFormattingData ? (
                      <>
                        <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                        Formatting...
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4 mr-2" />
                        Preview Data
                      </>
                    )}
                  </Button>

                  <Button onClick={handleFormat} disabled={!file || isFormatting} variant="outline">
                    {isFormatting ? (
                      <>
                        <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                        Formatting...
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4 mr-2" />
                        Download Formatted File
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

            {/* Error Display */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
                <div className="flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <h3 className="font-semibold text-red-900 mb-1">Error</h3>
                    <p className="text-sm text-red-800">{error}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Preview Mapping */}
            {previewData && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Column Mapping Preview</h2>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                          Your Column Name
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                          Map To (Select)
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {previewData.mappings.map((mapping, index) => {
                        const currentMapping = manualMappings[mapping.original] || '';
                        const isRequired = getRequiredColumns().includes(currentMapping);
                        return (
                          <tr key={index}>
                            <td className="px-4 py-3 text-sm text-gray-900 font-medium">
                              {mapping.original}
                            </td>
                            <td className="px-4 py-3 text-sm">
                              <select
                                value={currentMapping}
                                onChange={(e) => {
                                  const newMappings = { ...manualMappings };
                                  if (e.target.value) {
                                    newMappings[mapping.original] = e.target.value;
                                  } else {
                                    delete newMappings[mapping.original];
                                  }
                                  setManualMappings(newMappings);
                                  // Reset formatted data when mappings change
                                  setFormattedData(null);
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                              >
                                <option value="">-- Select column --</option>
                                {getExpectedColumns().map((col) => (
                                  <option key={col} value={col}>
                                    {col} {getRequiredColumns().includes(col) && '*'}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3 text-sm">
                              {currentMapping ? (
                                <span className={`inline-flex items-center gap-1 ${isRequired ? 'text-green-700' : 'text-blue-700'}`}>
                                  <CheckCircle className="w-4 h-4" />
                                  {isRequired ? 'Required' : 'Mapped'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-gray-400">
                                  <AlertCircle className="w-4 h-4" />
                                  Not mapped
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Check for duplicate mappings */}
                {(() => {
                  const mappedValues = Object.values(manualMappings);
                  const duplicates = mappedValues.filter((val, idx) => mappedValues.indexOf(val) !== idx && val !== '');
                  const duplicateTargets = [...new Set(duplicates)];
                  
                  if (duplicateTargets.length > 0) {
                    return (
                      <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                        <p className="text-sm text-orange-800">
                          <strong>Note:</strong> Multiple columns are mapped to: {duplicateTargets.join(', ')}. 
                          The first non-empty value will be used for each row.
                        </p>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Check for missing required columns */}
                <div className="mt-4">
                  {(() => {
                    const mappedColumns = Object.values(manualMappings);
                    const requiredColumns = getRequiredColumns();
                    const missingRequired = requiredColumns.filter(
                      (col) => !mappedColumns.includes(col)
                    );

                    if (missingRequired.length > 0) {
                      return (
                        <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                          <p className="text-sm font-semibold text-yellow-900 mb-1">
                            Missing Required Columns:
                          </p>
                          <p className="text-sm text-yellow-800">
                            {missingRequired.join(', ')} - Please map these columns using the dropdowns above
                          </p>
                        </div>
                      );
                    }
                    return (
                      <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                        <p className="text-sm text-green-800">
                          ✓ All required columns are mapped correctly
                        </p>
                      </div>
                    );
                  })()}
                </div>
                
                <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-sm text-blue-800">
                    <strong>Tip:</strong> Use the dropdown menus above to manually map your columns to the expected format. 
                    Required columns are marked with an asterisk (*).
                  </p>
                </div>
              </div>
            )}

            {/* Preview Formatted Data */}
            {formattedData && formattedData.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Formatted Data Preview</h2>
                <p className="text-sm text-gray-600 mb-4">
                  Preview of {formattedData.length} row(s) that will be imported. Scroll to see all data.
                </p>
                <div className="overflow-x-auto max-h-96 border border-gray-200 rounded-lg">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        {Object.keys(formattedData[0] || {}).map((col) => (
                          <th
                            key={col}
                            className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap"
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {formattedData.slice(0, 100).map((row, index) => (
                        <tr key={index} className="hover:bg-gray-50">
                          {Object.values(row).map((cell, cellIndex) => (
                            <td key={cellIndex} className="px-4 py-2 text-sm text-gray-900 whitespace-nowrap">
                              {cell !== null && cell !== undefined ? String(cell) : ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {formattedData.length > 100 && (
                    <div className="p-3 bg-gray-50 border-t border-gray-200 text-sm text-gray-600">
                      Showing first 100 rows of {formattedData.length} total rows
                    </div>
                  )}
                </div>

                {/* Import Section */}
                <div className="mt-6 pt-6 border-t border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Import Options</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Duplicate Handling
                      </label>
                      <select
                        value={duplicateHandling}
                        onChange={(e) => setDuplicateHandling(e.target.value as DuplicateHandling)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="skip">Skip Duplicates (Default)</option>
                        <option value="error">Report as Errors</option>
                        <option value="update">Update Existing (Not Implemented)</option>
                      </select>
                      <p className="mt-1 text-xs text-gray-500">
                        {duplicateHandling === 'skip' && 'Items with duplicate SKUs/phones will be skipped'}
                        {duplicateHandling === 'error' && 'Items with duplicate SKUs/phones will be reported as errors'}
                        {duplicateHandling === 'update' && 'Items with duplicate SKUs/phones will be updated (feature coming soon)'}
                      </p>
                    </div>
                    <Button onClick={handleImport} disabled={isImporting || !companyId} className="w-full sm:w-auto">
                      {isImporting ? (
                        <>
                          <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                          Importing...
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 mr-2" />
                          Import {formattedData.length} {formatType}
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Import Results */}
            {importResult && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Import Results</h2>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <CheckCircle className="w-5 h-5 text-green-600" />
                        <span className="font-semibold text-green-900">Successful</span>
                      </div>
                      <p className="text-2xl font-bold text-green-700">{importResult.success}</p>
                    </div>
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <XCircle className="w-5 h-5 text-red-600" />
                        <span className="font-semibold text-red-900">Failed</span>
                      </div>
                      <p className="text-2xl font-bold text-red-700">{importResult.failed}</p>
                    </div>
                  </div>

                  {importResult.duplicateRows.length > 0 && (
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-2">Duplicates Skipped</h3>
                      <div className="max-h-64 overflow-y-auto border border-gray-200 rounded-lg">
                        <table className="min-w-full divide-y divide-gray-200">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                Row
                              </th>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                {formatType === 'products' ? 'SKU' : 'Phone'}
                              </th>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                Message
                              </th>
                            </tr>
                          </thead>
                          <tbody className="bg-white divide-y divide-gray-200">
                            {importResult.duplicateRows.map((duplicate, index) => (
                              <tr key={index}>
                                <td className="px-4 py-2 text-sm text-gray-900">{duplicate.row}</td>
                                <td className="px-4 py-2 text-sm text-gray-700 font-medium">{duplicate.identifier}</td>
                                <td className="px-4 py-2 text-sm text-yellow-600">{duplicate.message}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {importResult.errors.length > 0 && (
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-2">Errors</h3>
                      <div className="max-h-64 overflow-y-auto border border-gray-200 rounded-lg">
                        <table className="min-w-full divide-y divide-gray-200">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                Row
                              </th>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                                Error Message
                              </th>
                            </tr>
                          </thead>
                          <tbody className="bg-white divide-y divide-gray-200">
                            {importResult.errors.map((error, index) => (
                              <tr key={index}>
                                <td className="px-4 py-2 text-sm text-gray-900">{error.row}</td>
                                <td className="px-4 py-2 text-sm text-red-600">{error.message}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {importResult.success > 0 && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                      <p className="text-sm text-green-800">
                        Successfully imported {importResult.success} item(s). You can now view them in the {formatType} list.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Download Formatted File */}
            {formattedBlob && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 mb-2">
                      File Formatted Successfully
                    </h2>
                    <p className="text-sm text-gray-600">
                      Your Excel file has been formatted with standardized column names. You can download it for later use or import it directly.
                    </p>
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    <Button onClick={handleDownload} variant="outline">
                      <Download className="w-4 h-4 mr-2" />
                      Download Formatted File
                    </Button>
                    <Button 
                      onClick={async () => {
                        if (!companyId) {
                          setError('Please ensure you are logged in');
                          return;
                        }
                        
                        setIsImporting(true);
                        setError(null);
                        setImportResult(null);
                        
                        try {
                          // Create a File object from the formatted blob
                          const formattedFile = new File([formattedBlob], `formatted-${formatType}-${Date.now()}.xlsx`, {
                            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                          });
                          
                          // Import based on format type
                          let result: ImportResult;
                          if (formatType === 'products') {
                            result = await importProducts(formattedFile, companyId, duplicateHandling);
                          } else if (formatType === 'customers') {
                            result = await importCustomers(formattedFile, companyId, branchId || undefined, duplicateHandling);
                          } else {
                            result = await importSuppliers(formattedFile, companyId, duplicateHandling);
                          }

                          setImportResult(result);
                          
                          if (result.success > 0) {
                            // Clear formatted blob and data
                            setFormattedBlob(null);
                            setFormattedData(null);
                            setPreviewData(null);
                            setManualMappings({});
                            setFile(null);
                            const fileInput = document.getElementById('file-input') as HTMLInputElement;
                            if (fileInput) fileInput.value = '';
                          }
                        } catch (err: any) {
                          setError(err.message || 'Failed to import formatted file');
                        } finally {
                          setIsImporting(false);
                        }
                      }}
                      disabled={isImporting || !companyId}
                    >
                      {isImporting ? (
                        <>
                          <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                          Importing...
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 mr-2" />
                          Import Formatted File
                        </>
                      )}
                    </Button>
                  </div>
                  <div className="pt-4 border-t border-gray-200">
                    <p className="text-sm font-medium text-gray-700 mb-2">
                      Or upload a previously formatted file:
                    </p>
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      onChange={async (e) => {
                        const selectedFile = e.target.files?.[0];
                        if (selectedFile) {
                          const validExtensions = ['.xlsx', '.xls'];
                          const fileExtension = selectedFile.name
                            .substring(selectedFile.name.lastIndexOf('.'))
                            .toLowerCase();

                          if (!validExtensions.includes(fileExtension)) {
                            setError('Please select a valid Excel file (.xlsx or .xls)');
                            return;
                          }

                          setFile(selectedFile);
                          setFormattedBlob(null);
                          setFormattedData(null);
                          setPreviewData(null);
                          setManualMappings({});
                          setImportResult(null);
                          setError(null);
                          
                          // Auto-format the uploaded file
                          try {
                            const mappingToUse = Object.keys(manualMappings).length > 0 ? manualMappings : undefined;
                            const data = await formatExcelFileToData(selectedFile, formatType, mappingToUse);
                            setFormattedData(data);
                          } catch (err: any) {
                            setError(err.message || 'Failed to format uploaded file');
                          }
                        }
                      }}
                      className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                    />
                  </div>
                </div>
              </div>
            )}
    </PageContainer>
  );
}

