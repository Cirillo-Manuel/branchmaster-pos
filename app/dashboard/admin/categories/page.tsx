'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getCompanyCategories, deleteCategory } from '@/lib/services/categories';
import { Category } from '@/types';
import AdminGuard from '@/components/admin/AdminGuard';
import PageContainer from '@/components/layout/PageContainer';
import { useHeader } from '@/components/layout/HeaderContext';
import { Plus, Tag, Edit, Trash2, Search, X } from 'lucide-react';
import Button from '@/components/ui/button';

export default function CategoriesPage() {
  const { userProfile } = useAuthStore();
  const router = useRouter();
  const { setTitle, setActions } = useHeader();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setTitle('Categories');
    setActions(
      <Button
        onClick={() => {
          setEditingCategory(null);
          setFormName('');
          setFormDescription('');
          setShowForm(true);
        }}
      >
        <Plus className="w-4 h-4 mr-2" />
        Add Category
      </Button>
    );
    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions]);

  useEffect(() => {
    if (userProfile?.companyId) {
      loadCategories();
    }
  }, [userProfile]);

  const loadCategories = async () => {
    if (!userProfile?.companyId) return;
    
    try {
      setLoading(true);
      const data = await getCompanyCategories(userProfile.companyId, true);
      setCategories(data);
    } catch (error) {
      console.error('Error loading categories:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!userProfile?.companyId || !formName.trim()) {
      alert('Please enter a category name');
      return;
    }

    setIsSaving(true);
    try {
      if (editingCategory) {
        const { updateCategory } = await import('@/lib/services/categories');
        await updateCategory(editingCategory.id, {
          name: formName.trim(),
          description: formDescription.trim() || undefined,
        });
      } else {
        const { createCategory } = await import('@/lib/services/categories');
        await createCategory({
          companyId: userProfile.companyId,
          name: formName.trim(),
          description: formDescription.trim() || undefined,
          isActive: true,
        });
      }
      await loadCategories();
      setShowForm(false);
      setFormName('');
      setFormDescription('');
      setEditingCategory(null);
    } catch (error: any) {
      alert(error.message || 'Failed to save category');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (category: Category) => {
    setEditingCategory(category);
    setFormName(category.name);
    setFormDescription(category.description || '');
    setShowForm(true);
  };

  const handleDelete = async (categoryId: string) => {
    if (!confirm('Are you sure you want to delete this category? Products using this category will still show the category name, but you won\'t be able to select it for new products.')) return;

    try {
      await deleteCategory(categoryId);
      await loadCategories();
    } catch (error: any) {
      alert(error.message || 'Failed to delete category');
    }
  };

  const filteredCategories = categories.filter(
    (category) =>
      category.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (category.description && category.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <AdminGuard>
      <PageContainer>
        {/* Form Modal */}
        {showForm && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-md">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold">
                  {editingCategory ? 'Edit Category' : 'Add Category'}
                </h2>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setFormName('');
                    setFormDescription('');
                    setEditingCategory(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Category Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g., Electronics, Food, Clothing"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description (Optional)
                  </label>
                  <textarea
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Category description..."
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowForm(false);
                    setFormName('');
                    setFormDescription('');
                    setEditingCategory(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={isSaving || !formName.trim()}
                >
                  {isSaving ? 'Saving...' : editingCategory ? 'Update' : 'Create'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Search */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search categories..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Categories List */}
        {loading ? (
          <div className="text-center py-12 text-gray-500">Loading categories...</div>
        ) : filteredCategories.length === 0 ? (
          <div className="text-center py-12">
            <Tag className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 mb-4">
              {searchTerm ? 'No categories found matching your search' : 'No categories found'}
            </p>
            {!searchTerm && (
              <Button
                onClick={() => {
                  setEditingCategory(null);
                  setFormName('');
                  setFormDescription('');
                  setShowForm(true);
                }}
              >
                <Plus className="w-4 h-4 mr-2" />
                Create First Category
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCategories.map((category) => (
              <div
                key={category.id}
                className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow"
              >
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-900">{category.name}</h3>
                    {category.description && (
                      <p className="text-sm text-gray-600 mt-1">{category.description}</p>
                    )}
                  </div>
                  {!category.isActive && (
                    <span className="ml-2 px-2 py-1 text-xs bg-red-100 text-red-700 rounded">
                      Inactive
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleEdit(category)}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2 border border-blue-300 text-blue-600 rounded-lg hover:bg-blue-50"
                  >
                    <Edit className="w-4 h-4" />
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(category.id)}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2 border border-red-300 text-red-600 rounded-lg hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </PageContainer>
    </AdminGuard>
  );
}

