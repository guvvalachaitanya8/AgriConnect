import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import { formatINR } from '../shared/units.ts';
import { ORDER_STATUSES } from '../shared/validation.ts';

interface OrderItem {
  id: string;
  orderNumber: string;
  cropName: string;
  varietyName: string;
  agreedQtyKg: number;
  agreedPricePerKg: number;
  totalAmount: number;
  pickupLocation: string;
  deliveryLocation: string;
  transportMode: string;
  scheduledPickupDate: string;
  status: string;
  farmerName: string;
  distributorName: string;
  confirmedAt: string;
  delivery: {
    vehicleNumber: string;
    driverName: string;
    driverPhone: string;
    trackingNote: string;
  } | null;
}

export function OrdersPanel() {
  const queryClient = useQueryClient();
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [statusVal, setStatusVal] = useState('PICKUP_SCHEDULED');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [busy, setBusy] = useState(false);

  const ordersQuery = useQuery({
    queryKey: ['my-orders'],
    queryFn: async () => {
      const res = await authFetch('/api/v1/orders');
      if (!res.ok) throw new Error('Failed to load orders.');
      return res.json() as Promise<{ orders: OrderItem[] }>;
    },
  });

  const handleUpdate = async (orderId: string) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/v1/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: statusVal,
          vehicleNumber: vehicleNumber || undefined,
          driverName: driverName || undefined,
          scheduledPickupDate: pickupDate || undefined,
        }),
      });
      if (res.ok) {
        setEditingOrderId(null);
        await queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      }
    } finally {
      setBusy(false);
    }
  };

  const orders = ordersQuery.data?.orders ?? [];

  if (ordersQuery.isLoading) {
    return <div className="h-56 rounded-xl bg-[#EAECE0] dark:bg-[#16241D] animate-pulse" />;
  }

  if (orders.length === 0) {
    return (
      <div className="rounded-xl border border-[#DCDFD2] dark:border-[#22342B] bg-white dark:bg-[#13201A] p-12 text-center">
        <h3 className="text-lg font-semibold text-[#123B2A] dark:text-white">No confirmed orders yet</h3>
        <p className="text-sm text-[#5B6E61] dark:text-[#98ABA0] mt-1">
          Once an offer is accepted, the immutable order agreement and pickup details will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orders.map((order) => (
        <div
          key={order.id}
          className="bg-white dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#22342B] p-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <div className="text-xs font-mono text-[#5B6E61] dark:text-[#90A498]">
                {order.orderNumber} · {order.status.replaceAll('_', ' ')}
              </div>
              <h3 className="mt-1 text-lg font-semibold text-[#123B2A] dark:text-white">
                {order.cropName} ({order.varietyName})
              </h3>
              <p className="text-xs text-[#4F6255] dark:text-[#98ABA0] mt-0.5">
                Farmer: {order.farmerName} · Buyer: {order.distributorName}
              </p>
            </div>
            <div className="sm:text-right font-mono tabular-nums">
              <div className="text-lg font-semibold text-[#123B2A] dark:text-[#A3E635]">
                {formatINR(order.totalAmount)}
              </div>
              <div className="text-xs text-[#5B6E61] dark:text-[#90A498]">
                {Math.round(order.agreedQtyKg).toLocaleString('en-IN')} kg @ {formatINR(order.agreedPricePerKg, 2)}/kg
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-[#ECEEE4] dark:border-[#22342B] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[#6B7E71] dark:text-[#8DA195]">Pickup</span>
              <div className="font-medium mt-0.5">{order.pickupLocation}</div>
            </div>
            <div>
              <span className="text-[#6B7E71] dark:text-[#8DA195]">Delivery</span>
              <div className="font-medium mt-0.5">{order.deliveryLocation}</div>
            </div>
            <div>
              <span className="text-[#6B7E71] dark:text-[#8DA195]">Transport</span>
              <div className="font-medium mt-0.5">
                {order.delivery?.vehicleNumber
                  ? `${order.delivery.vehicleNumber} (${order.delivery.driverName || 'Driver'})`
                  : order.transportMode}
              </div>
            </div>
          </div>

          {editingOrderId === order.id ? (
            <div className="mt-4 pt-4 border-t border-[#ECEEE4] dark:border-[#22342B] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <select
                value={statusVal}
                onChange={(e) => setStatusVal(e.target.value)}
                className="rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2 text-xs"
              >
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>{st.replaceAll('_', ' ')}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Vehicle # (e.g. TS09 UB 4412)"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                className="rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Driver name"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2 text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleUpdate(order.id)}
                  className="flex-1 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-medium cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingOrderId(null)}
                  className="px-3 py-2 rounded-lg border border-[#DCDFD2] text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  setEditingOrderId(order.id);
                  setStatusVal(order.status);
                  setVehicleNumber(order.delivery?.vehicleNumber ?? '');
                  setDriverName(order.delivery?.driverName ?? '');
                  setPickupDate(order.scheduledPickupDate ?? '');
                }}
                className="text-xs font-semibold text-[#123B2A] dark:text-[#84CC16] hover:underline cursor-pointer"
              >
                Update status / pickup details
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
