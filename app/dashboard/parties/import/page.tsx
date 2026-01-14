'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Sidebar from '@/components/layout/Sidebar';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import {
  importCustomers,
  importSuppliers,
  generateCustomerSampleFile,
  generateSupplierSampleFile,
  ImportResult,
  DuplicateHandling,
} from '@/lib/services/excel-import';
import { Upload, Download, ArrowLeft, CheckCircle, XCircle, AlertCircle, Users, Building2 } from 'lucide-react';
import Button from '@/components/ui/button';

type ImportType = 'customers' | 'suppliers';

export default function ImportPartiesPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [importType, setImportType] = useState<ImportType>('customers');
  const [file, setFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [duplicateHandling, setDuplicateHandling] = useState<DuplicateHandling>('skip');

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      // Validate file type
      const validExtensions = ['.xlsx', '.xls'];
      const fileExtension = selectedFile.name
        .substring(selectedFile.name.lastIndexOf('.'))
        .toLowerCase();
      
      if (!validExtensions.includes(fileExtension)) {
        alert('Please select a valid Excel file (.xlsx or .xls)');
        return;
      }
      
      setFile(selectedFile);
      setImportResult(null);
    }
  };

  const handleDownloadSample = () => {
    if (importType === 'customers') {
      generateCustomerSampleFile();
    } else {
      generateSupplierSampleFile();
    }
  };

  const handleImport = async () => {
    if (!file || !companyId) {
      alert('Please select a file and ensure you are logged in');
      return;
    }

    setIsImporting(true);
    setImportResult(null);

    try {
      let result: ImportResult;
      if (importType === 'customers') {
        result = await importCustomers(file, companyId, branchId || undefined, duplicateHandling);
      } else {
        result = await importSuppliers(file, companyId, duplicateHandling);
      }
      setImportResult(result);
      
      if (result.success > 0) {
        // Clear file input
        setFile(null);
        const fileInput = document.getElementById('file-input') as HTMLInputElement;
        if (fileInput) fileInput.value = '';
      }
    } catch (error: any) {
      alert(`Import failed: ${error.message}`);
    } finally {
      setIsImporting(false);
    }
  };

  const getInstructions = () => {
    if (importType === 'customers') {
      return {
        title: 'Customer Import Instructions',
        required: 'Name, Phone',
        optional: 'Email, Address, Tax ID (KRA PIN), Credit Limit, Tags (comma-separated), Notes',
        sampleFields: 'Name, Phone, Email, Address, Tax ID, Credit Limit, Tags, Notes',
      };
    } else {
      return {
        title: 'Supplier Import Instructions',
        required: 'Name, Phone',
        optional: 'Contact Person, Email, Address, Tax ID (KRA PIN), Payment Terms (days), Credit Limit, Notes',
        sampleFields: 'Name, Contact Person, Phone, Email, Address, Tax ID, Payment Terms, Credit Limit, Notes',
      };
    }
  };

  const instructions = getInstructions();

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.back()}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Button>
              <h1 className="text-2xl font-bold text-gray-900">Import Parties from Excel</h1>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto">
            {/* Import Type Selection */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Select Import Type</h2>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => {
                    setImportType('customers');
                    setFile(null);
                    setImportResult(null);
                  }}
                  className={`p-4 border-2 rounded-lg transition-colors ${
                    importType === 'customers'
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <Users className={`w-8 h-8 mx-auto mb-2 ${importType === 'customers' ? 'text-blue-600' : 'text-gray-400'}`} />
                  <p className={`font-semibold ${importType === 'customers' ? 'text-blue-900' : 'text-gray-700'}`}>
                    Customers
                  </p>
                </button>
                <button
                  onClick={() => {
                    setImportType('suppliers');
                    setFile(null);
                    setImportResult(null);
                  }}
                  className={`p-4 border-2 rounded-lg transition-colors ${
                    importType === 'suppliers'
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <Building2 className={`w-8 h-8 mx-auto mb-2 ${importType === 'suppliers' ? 'text-blue-600' : 'text-gray-400'}`} />
                  <p className={`font-semibold ${importType === 'suppliers' ? 'text-blue-900' : 'text-gray-700'}`}>
                    Suppliers
                  </p>
                </button>
              </div>
            </div>

            {/* Instructions */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
                <div className="flex-1">
                  <h3 className="font-semibold text-blue-900 mb-2">{instructions.title}</h3>
                  <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
                    <li>Download the sample Excel file to see the required format</li>
                    <li><strong>Required fields:</strong> {instructions.required}</li>
                    <li><strong>Optional fields:</strong> {instructions.optional}</li>
                    <li>KRA PIN format: P-XXXXX-XXXXX-X or A-XXXXX-XXXXX-X</li>
                    {importType === 'customers' && (
                      <li>Tags should be comma-separated (e.g., "VIP,Regular")</li>
                    )}
                    {importType === 'suppliers' && (
                      <li>Payment Terms should be a number (days), default is 30 if not provided</li>
                    )}
                  </ul>
                </div>
              </div>
            </div>

            {/* Download Sample */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Sample File</h2>
              <p className="text-sm text-gray-600 mb-4">
                Download a sample Excel file with example data to understand the required format.
              </p>
              <Button
                onClick={handleDownloadSample}
                variant="outline"
                className="w-full sm:w-auto"
              >
                <Download className="w-4 h-4 mr-2" />
                Download Sample File ({importType === 'customers' ? 'Customers' : 'Suppliers'})
              </Button>
            </div>

            {/* File Upload */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Upload Excel File</h2>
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
                    {duplicateHandling === 'skip' && `${importType === 'customers' ? 'Customers' : 'Suppliers'} with duplicate phone numbers will be skipped`}
                    {duplicateHandling === 'error' && `${importType === 'customers' ? 'Customers' : 'Suppliers'} with duplicate phone numbers will be reported as errors`}
                    {duplicateHandling === 'update' && `${importType === 'customers' ? 'Customers' : 'Suppliers'} with duplicate phone numbers will be updated (feature coming soon)`}
                  </p>
                </div>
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

                <Button
                  onClick={handleImport}
                  disabled={!file || isImporting}
                  className="w-full sm:w-auto"
                >
                  {isImporting ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Importing...
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4 mr-2" />
                      Import {importType === 'customers' ? 'Customers' : 'Suppliers'}
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Import Results */}
            {importResult && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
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
                                Phone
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
                        Successfully imported {importResult.success} {importType === 'customers' ? 'customer(s)' : 'supplier(s)'}. You can now view them in the {importType} list.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

