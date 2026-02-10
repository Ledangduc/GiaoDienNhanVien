'use client';

import { LayoutGrid, Wallet } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface Props {
  /** Trang đang active: 'map' cho sơ đồ, 'payment' cho thanh toán */
  active: 'map' | 'payment';
  /** Số yêu cầu thanh toán (hiển thị badge nếu > 0) */
  paymentCount?: number;
}

export default function WaiterBottomNav({ active, paymentCount = 0 }: Props) {
  const router = useRouter();

  const isMap = active === 'map';
  const isPayment = active === 'payment';

  return (
    <div className="fixed bottom-0 left-0 right-0 border-t bg-white flex">
      <button
        onClick={() => router.push('/dashboard')}
        className={`flex-1 py-3 flex flex-col items-center gap-0.5 ${
          isMap ? 'text-orange-500 font-medium' : 'text-gray-400'
        }`}
      >
        <LayoutGrid size={20} />
        Sơ đồ
      </button>
      <button
        onClick={() => router.push('/dashboard/payment')}
        className={`flex-1 py-3 flex flex-col items-center gap-0.5 relative ${
          isPayment ? 'text-orange-500 font-medium' : 'text-gray-400'
        }`}
      >
        <Wallet size={20} />
        Thanh toán
        {paymentCount > 0 && (
          <span className="absolute top-1.5 right-1/4 bg-red-500 text-white text-xs rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
            {paymentCount}
          </span>
        )}
      </button>
    </div>
  );
}

