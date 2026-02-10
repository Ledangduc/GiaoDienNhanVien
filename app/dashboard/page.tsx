"use client";

import { Bell, LogOut, Wifi } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import TableCard from '@/components/TableCard';
import FloorTabs from '@/components/FloorTabs';
import LogoutConfirmModal from '@/components/LogoutConfirmModal';
import WaiterBottomNav from '@/components/WaiterBottomNav';
import { fetchApi, API_BASE_URL } from '@/lib/api';
import { getAccessToken, redirectToLoginIfNeeded, clearSession } from '@/lib/auth';

// Chuẩn hoá tên bàn về dạng "B01", "B02", ...
const normalizeTableName = (value: string | number | null | undefined): string => {
  if (value == null) return '';
  const raw = String(value).trim();
  if (!raw) return '';

  // Nếu đã là Bxx
  if (/^B\d+$/i.test(raw)) {
    const num = raw.slice(1);
    const padded = num.padStart(2, '0');
    return `B${padded}`;
  }

  // Nếu chỉ là số
  if (/^\d+$/.test(raw)) {
    const padded = raw.padStart(2, '0');
    return `B${padded}`;
  }

  return raw;
};

export default function DashboardPage() {
  const router = useRouter();
  const [floor, setFloor] = useState(1);
  const [orders, setOrders] = useState<any[] | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [selectedOrders, setSelectedOrders] = useState<any[] | null>(null);
  const [newOrders, setNewOrders] = useState<any[]>([]);
  const [helpTables, setHelpTables] = useState<Record<string, boolean>>({});

  // If we have orders from the API, derive tables from that data
  const tables =
    orders && Array.isArray(orders)
      ? orders
          .filter((t) => t.floorId === floor)
          .map((t) => {
            const tableOrders = Array.isArray(t.orders) ? t.orders : [];
            let status: any = 'empty';
            if (tableOrders.some((o: any) => o.status === 'HELP')) status = 'help';
            else if (tableOrders.length > 0) status = 'serving';

            const guests = tableOrders.reduce((acc: number, o: any) => {
              if (!Array.isArray(o.items)) return acc;
              return acc + o.items.reduce((s: number, it: any) => s + (it.quantity || 0), 0);
            }, 0);

            const name = normalizeTableName(t.number || `B${t.id}`);
            const isHelpFromSocket = helpTables[name];
            const effectiveStatus = isHelpFromSocket ? 'help' : status;

            return {
              id: t.id,
              floorId: t.floorId,
              number: t.number,
              name,
              status: effectiveStatus,
              guests: guests || undefined,
              orders: tableOrders,
            };
          })
      : [];

  useEffect(() => {
    let socket: any;
    (async () => {
      setFetchError('');
      setLoadingOrders(true);
      try {
        if (redirectToLoginIfNeeded()) return;
        const token = getAccessToken();

        // Connect with socket.io-client if available and emit join_waiter_room
        try {
          const mod = await import('socket.io-client');
          const { io } = mod;
          socket = io(API_BASE_URL, { auth: { token } });
          socket.emit('join_waiter_room');

          // Load any stored new orders from localStorage
          try {
            const stored = localStorage.getItem('newWaiterOrders');
            if (stored) {
              const parsed = JSON.parse(stored);
              // Ensure each stored order has a unique notificationId
              const withIds = parsed.map((o: any) => ({
                ...o,
                notificationId: o.notificationId || Date.now() + Math.random(),
              }));
              setNewOrders(withIds);
            }
          } catch (e) {
            console.warn('Failed to load stored orders');
          }

          // Listen for new order events
          socket.on('waiter_new_order', (order: any) => {
            setNewOrders((prev) => {
              // Check if this order already exists by ID
              if (prev.some((o) => o.id === order.id)) {
                return prev;
              }
              const updated = [
                { ...order, receivedAt: new Date().toISOString(), notificationId: Date.now() + Math.random() },
                ...prev,
              ];
              try {
                localStorage.setItem('newWaiterOrders', JSON.stringify(updated));
              } catch (e) {}
              return updated;
            });
          });

          // Khi khách gọi phục vụ (kể cả "thanh toán"), đánh dấu bàn đó là "Cần hỗ trợ"
          socket.on(
            'waiter_notification',
            (data: { tableNumber?: string | number; message?: string }) => {
              if (data?.tableNumber == null) return;
              const name = normalizeTableName(data.tableNumber);
              if (!name) return;
              setHelpTables((prev) => ({ ...prev, [name]: true }));
            },
          );
        } catch (e) {
          // socket.io-client not available or connect failed — ignore but continue
          console.warn('socket.io not available or failed to connect', e);
        }

        // Fetch tables/orders
        const res = await fetchApi('/tables/orders');

        if (!res.ok) {
          const body = await res.text();
          setFetchError(body || 'Failed to fetch orders');
          setLoadingOrders(false);
          return;
        }

        const data = await res.json();
        console.log(data);
        // Expecting an array of table objects
        if (Array.isArray(data)) setOrders(data);
        else setOrders(data?.tables || null);
      } catch (err) {
        console.error(err);
        setFetchError('Lỗi khi tải danh sách bàn');
      } finally {
        setLoadingOrders(false);
      }
    })();

    return () => {
      try {
        if (socket && socket.disconnect) socket.disconnect();
      } catch (e) {}
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-white pb-20">
      {/* Header */}
      <div className="px-4 pt-4">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Sơ đồ bàn</h1>
            <p className="text-sm text-gray-500 font-medium">Nguyễn Văn A</p>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-green-600 text-sm">
              <Wifi size={14} />
              Trực tuyến
            </span>
            <button 
              onClick={() => router.push('/notifications')}
              className="relative text-gray-600 hover:text-gray-800"
            >
              <Bell size={18} />
              {newOrders.length > 0 && (
                <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                  {newOrders.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setShowLogoutModal(true)}
              className="text-gray-600 hover:text-gray-800"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>

        <FloorTabs floor={floor} setFloor={setFloor} />

        {/* Legend */}
        <div className="mt-4 bg-gray-50 rounded-xl p-3 text-sm flex gap-4">
          <span className="flex items-center gap-1">
            ⬜ Trống
          </span>
          <span className="flex items-center gap-1 text-orange-600">
            🟧 Đang phục vụ
          </span>
          <span className="flex items-center gap-1 text-red-600">
            🟥 Cần hỗ trợ
          </span>
        </div>
      </div>

      {/* Tables */}
      <div className="px-4 mt-4 grid grid-cols-2 gap-4">
        {tables.map((t: any) => (
            <TableCard
              key={t.name}
              name={t.name}
              status={t.status as any}
              guests={t.guests}
              onView={() => {
                // If table has orders, navigate directly to the first order's detail page.
                const id = t.id ?? t.name;
                if (t.orders && t.orders.length > 0) {
                  const oid = t.orders[0].id;
                  if (id && oid) router.push(`/dashboard/table/${id}/order/${oid}`);
                  return;
                }

                // Otherwise, go to the table page
                if (id) router.push(`/dashboard/table/${id}`);
              }}
            />
          ))}
      </div>

      {/* Bottom nav */}
      <WaiterBottomNav active="map" />

      {/* Orders Modal */}
      {modalOpen && selectedOrders && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setModalOpen(false)} />
          <div className="relative w-full max-w-md mx-4 bg-white rounded-xl p-4 z-10">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-lg font-bold">Thông tin đơn</h2>
              <button className="text-gray-500" onClick={() => setModalOpen(false)}>Đóng</button>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto">
              {selectedOrders.map((o: any) => (
                <div key={o.id} className="p-3 border rounded-lg">
                  <div className="flex justify-between items-center">
                    <div className="font-medium">Đơn #{o.id}</div>
                    <div className="text-sm text-gray-500">{o.status}</div>
                  </div>
                  <div className="text-sm text-gray-500">Tổng: {o.totalAmount}</div>
                  <div className="mt-2 space-y-1">
                    {Array.isArray(o.items) && o.items.map((it: any) => (
                      <div key={it.id} className="text-sm">
                        {it.quantity} × {it.product?.name || 'Sản phẩm'} {it.note ? `— ${it.note}` : ''}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <LogoutConfirmModal
        open={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={clearSession}
      />
    </div>
  );
}