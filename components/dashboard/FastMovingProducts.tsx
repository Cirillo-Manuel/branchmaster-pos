'use client';

interface FastMovingProduct {
  productId: string;
  productName: string;
  quantity: number;
  revenue: number;
}

interface FastMovingProductsProps {
  products: FastMovingProduct[];
}

export default function FastMovingProducts({ products }: FastMovingProductsProps) {
  if (products.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
        <h3 className="text-base font-semibold text-[#0F172A] mb-4">
          Fast Moving Products
        </h3>
        <p className="text-sm text-[#94A3B8]">No sales data available</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
      <h3 className="text-base font-semibold text-[#0F172A] mb-4">
        Fast Moving Products (Last 30 Days)
      </h3>
      <div className="space-y-2">
        {products.map((product, index) => (
          <div
            key={product.productId}
            className="flex items-center justify-between p-3 bg-[#F8FAFC] rounded-lg border border-[#E5E7EB] hover:border-[#2563EB] transition-colors"
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-8 h-8 rounded-md bg-[#2563EB] flex items-center justify-center text-white font-semibold text-xs flex-shrink-0">
                {index + 1}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[#0F172A] truncate">{product.productName}</p>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {product.quantity} units sold
                </p>
              </div>
            </div>
            <div className="text-right flex-shrink-0 ml-4">
              <p className="text-base font-bold text-[#0F172A]">
                KSh {product.revenue.toLocaleString()}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

