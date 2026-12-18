import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Heart,
  Loader2,
  MapPin,
  Plus,
  Scale,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { propertyService } from '@/services/property.service';
import { useAuth } from '@/context/AuthContext';
import {
  formatPrice,
  isVerifiedLegal,
  legalLabels,
  propertyTypeLabels,
  transactionLabels,
} from '@/utils/format';
import { CLIENT_ROUTES } from '@/config/routes';
import type { Property } from '@/types';

const MAX_COMPARE = 3;
const STORAGE_KEY = 'bdspro_compare_ids';

function formatUnitPrice(p: Property): string {
  if (!p.area || p.area <= 0 || !p.price) return '—';
  const unit = p.price / p.area;
  if (p.transactionType === 'rent') {
    if (unit >= 1_000_000) return `${(unit / 1_000_000).toFixed(2)} tr/m²/tháng`;
    return `${Math.round(unit / 1_000).toLocaleString('vi-VN')} nghìn/m²/tháng`;
  }
  if (unit >= 1_000_000) return `${(unit / 1_000_000).toFixed(1)} tr/m²`;
  return `${Math.round(unit).toLocaleString('vi-VN')} đ/m²`;
}

export function BuyerCompare({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth();
  const [allProperties, setAllProperties] = useState<Property[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.slice(0, MAX_COMPARE);
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [loading, setLoading] = useState(true);

  // Picker Modal state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<'all' | 'favorites'>('all');
  const [pickerSearch, setPickerSearch] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);

    const loadAll = propertyService.getProperties({ limit: 100 });
    const loadFavs = user ? propertyService.getFavorites() : Promise.resolve({ data: [], meta: { page: 1, limit: 12, total: 0, totalPages: 0 } });

    Promise.all([loadAll, loadFavs])
      .then(([allRes, favRes]) => {
        if (!active) return;
        const props = allRes?.data || [];
        const favs = favRes?.data || [];
        const favSet = new Set(favs.map((f) => f.id));

        setAllProperties(props);
        setFavoriteIds(favSet);

        setSelectedIds((prev) => {
          const validPrev = prev.filter((id) => props.some((p) => p.id === id)).slice(0, MAX_COMPARE);
          if (validPrev.length > 0) return validPrev;

          // Mặc định chọn sẵn 2 tin thật (ưu tiên tin yêu thích, sau đó là 2 tin mua bán đầu tiên)
          if (favs.length >= 2) {
            return favs.slice(0, 2).map((f) => f.id);
          }
          const saleProps = props.filter((p) => p.transactionType === 'sale');
          const initial = (saleProps.length >= 2 ? saleProps : props).slice(0, 2).map((p) => p.id);
          return initial;
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedIds));
    } catch {
      // ignore
    }
  }, [selectedIds]);

  const compareList = useMemo(
    () =>
      selectedIds
        .map((id) => allProperties.find((p) => p.id === id))
        .filter(Boolean) as Property[],
    [selectedIds, allProperties],
  );

  // Chỉ tô nổi bật giá/đơn giá tốt nhất khi các căn so sánh có cùng loại giao dịch (mua bán / cho thuê)
  const sameTransactionType = useMemo(() => {
    if (compareList.length < 2) return false;
    const first = compareList[0].transactionType;
    return compareList.every((p) => p.transactionType === first);
  }, [compareList]);

  const bestMetrics = useMemo(() => {
    if (compareList.length < 2) {
      return { minPrice: null, minUnitPrice: null, maxArea: null, maxAiScore: null };
    }
    const prices = compareList.map((p) => Number(p.price)).filter((v) => v > 0);
    const unitPrices = compareList
      .filter((p) => p.area > 0 && p.price > 0)
      .map((p) => Number(p.price) / Number(p.area));
    const areas = compareList.map((p) => Number(p.area)).filter((v) => v > 0);
    const aiScores = compareList.map((p) => Number(p.aiScore || 0)).filter((v) => v > 0);

    return {
      minPrice: sameTransactionType && prices.length ? Math.min(...prices) : null,
      minUnitPrice: sameTransactionType && unitPrices.length ? Math.min(...unitPrices) : null,
      maxArea: areas.length ? Math.max(...areas) : null,
      maxAiScore: aiScores.length ? Math.max(...aiScores) : null,
    };
  }, [compareList, sameTransactionType]);

  const pickerCandidates = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return allProperties.filter((p) => {
      if (selectedIds.includes(p.id)) return false;
      if (pickerTab === 'favorites' && !favoriteIds.has(p.id)) return false;
      if (q) {
        const hay = `${p.title} ${p.district} ${p.city} ${p.address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allProperties, selectedIds, pickerTab, favoriteIds, pickerSearch]);

  const handleAddProperty = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id) || prev.length >= MAX_COMPARE) return prev;
      return [...prev, id];
    });
    setPickerOpen(false);
    setPickerSearch('');
  };

  const handleRemoveProperty = (id: string) => {
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const handleClearAll = () => {
    setSelectedIds([]);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600 mb-2" />
        Đang tải dữ liệu bất động sản để so sánh...
      </div>
    );
  }

  return (
    <div className={embedded ? 'space-y-4' : 'space-y-6'}>
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {!embedded && <h1 className="text-2xl font-bold text-slate-900">So sánh bất động sản</h1>}
          <p className="text-sm text-slate-500">
            Chọn từ <strong>2 đến 3 bất động sản</strong> để đối chiếu trực tiếp giá bán, đơn giá/m², pháp lý và tiện ích (đang chọn{' '}
            <strong className="text-emerald-700">{compareList.length}/{MAX_COMPARE}</strong>).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {compareList.length < MAX_COMPARE && (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm BĐS so sánh</span>
            </button>
          )}
          {compareList.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            >
              <Trash2 className="h-4 w-4 text-slate-400" />
              <span>Chọn lại</span>
            </button>
          )}
        </div>
      </div>

      {/* Warning if < 2 items */}
      {compareList.length < 2 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs sm:text-sm text-amber-900">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              Vui lòng chọn ít nhất <strong>2 bất động sản</strong> (tối đa 3) để hệ thống đối chiếu và gợi ý chỉ số tốt nhất.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 transition cursor-pointer"
          >
            + Chọn BĐS ngay
          </button>
        </div>
      )}

      {/* Comparison Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full min-w-[680px] table-fixed text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 align-top">
              <th className="w-40 sm:w-44 p-4 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
                Tiêu chí so sánh
              </th>
              {compareList.map((p) => (
                <th key={p.id} className="p-4 text-left font-normal">
                  <div className="relative group">
                    <button
                      type="button"
                      onClick={() => handleRemoveProperty(p.id)}
                      title="Gỡ khỏi bảng so sánh"
                      className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/70 text-white hover:bg-red-600 transition cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    <Link to={CLIENT_ROUTES.property(p.id)} className="block">
                      <img
                        src={p.images?.[0] || 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800'}
                        alt={p.title}
                        className="mb-2.5 h-32 w-full rounded-xl object-cover border border-slate-100"
                      />
                      <p className="font-bold text-slate-900 line-clamp-2 hover:text-emerald-700 transition">
                        {p.title}
                      </p>
                    </Link>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="truncate">
                        {p.district}, {p.city}
                      </span>
                    </p>
                  </div>
                </th>
              ))}

              {/* Empty Slot to Add up to 3 */}
              {compareList.length < MAX_COMPARE && (
                <th className="p-4 text-left font-normal align-middle">
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="flex h-44 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-white/80 p-4 text-slate-500 hover:border-emerald-400 hover:bg-emerald-50/40 hover:text-emerald-700 transition cursor-pointer"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                      <Plus className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-bold">Thêm BĐS thứ {compareList.length + 1}</span>
                    <span className="text-[11px] text-slate-400 text-center">
                      Tối đa {MAX_COMPARE} bất động sản
                    </span>
                  </button>
                </th>
              )}
            </tr>
          </thead>

          {compareList.length > 0 && (
            <tbody className="divide-y divide-slate-100">
              {/* 1. Mức giá */}
              <tr>
                <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">Mức giá</td>
                {compareList.map((p) => {
                  const isBest = bestMetrics.minPrice !== null && Number(p.price) === bestMetrics.minPrice;
                  return (
                    <td key={p.id} className="p-4">
                      <span className="text-base font-extrabold text-emerald-700">
                        {formatPrice(p.price, p.transactionType)}
                      </span>
                      {isBest && (
                        <span className="ml-2 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Giá tốt nhất
                        </span>
                      )}
                    </td>
                  );
                })}
                {compareList.length < MAX_COMPARE && <td className="p-4 text-slate-300">—</td>}
              </tr>

              {/* 2. Đơn giá / m² */}
              <tr>
                <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">Đơn giá / m²</td>
                {compareList.map((p) => {
                  const unit = p.area > 0 ? Number(p.price) / Number(p.area) : 0;
                  const isBest =
                    bestMetrics.minUnitPrice !== null &&
                    unit > 0 &&
                    Math.abs(unit - bestMetrics.minUnitPrice) < 0.01;
                  return (
                    <td key={p.id} className="p-4 font-semibold text-slate-800">
                      <span>{formatUnitPrice(p)}</span>
                      {isBest && (
                        <span className="ml-2 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Tối ưu nhất
                        </span>
                      )}
                    </td>
                  );
                })}
                {compareList.length < MAX_COMPARE && <td className="p-4 text-slate-300">—</td>}
              </tr>

              {/* 3. Diện tích */}
              <tr>
                <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">Diện tích</td>
                {compareList.map((p) => {
                  const isBest = bestMetrics.maxArea !== null && Number(p.area) === bestMetrics.maxArea;
                  return (
                    <td key={p.id} className="p-4 font-semibold text-slate-900">
                      <span>{p.area} m²</span>
                      {isBest && (
                        <span className="ml-2 inline-block rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                          Rộng nhất
                        </span>
                      )}
                    </td>
                  );
                })}
                {compareList.length < MAX_COMPARE && <td className="p-4 text-slate-300">—</td>}
              </tr>

              {/* 4. Hình thức & Loại hình */}
              <tr>
                <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">Loại hình</td>
                {compareList.map((p) => (
                  <td key={p.id} className="p-4 text-slate-800">
                    <span className="font-medium">{propertyTypeLabels[p.type] || p.type}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {transactionLabels[p.transactionType] || p.transactionType}
                    </span>
                  </td>
                ))}
                {compareList.length < MAX_COMPARE && <td className="p-4 text-slate-300">—</td>}
              </tr>

              {/* 5. Pháp lý */}
              <tr>
                <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">Pháp lý</td>
                {compareList.map((p) => {
                  const verified = isVerifiedLegal(p.legalStatus);
                  return (
                    <td key={p.id} className="p-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          verified
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {verified && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {legalLabels[p.legalStatus] || p.legalStatus}
                      </span>
                    </td>
                  );
                })}
                {compareList.length < MAX_COMPARE && <td className="p-4 text-slate-300">—</td>}
              </tr>

              {/* 6. Phòng ngủ / Phòng tắm */}
              <tr>
                <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">Phòng ngủ / WC</td>
                {compareList.map((p) => (
                  <td key={p.id} className="p-4 text-slate-800">
                    {p.bedrooms ? `${p.bedrooms} phòng ngủ` : '—'}
                    {p.bathrooms ? ` · ${p.bathrooms} WC` : ''}
                  </td>
                ))}
                {compareList.length < MAX_COMPARE && <td className="p-4 text-slate-300">—</td>}
              </tr>

              {/* 7. Địa chỉ */}
              <tr>
                <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">Địa chỉ</td>
                {compareList.map((p) => (
                  <td key={p.id} className="p-4 text-xs leading-relaxed text-slate-600">
                    {p.address}, {p.district}, {p.city}
                  </td>
                ))}
                {compareList.length < MAX_COMPARE && <td className="p-4 text-slate-300">—</td>}
              </tr>

              {/* 8. Điểm chất lượng tin (Rule-based Listing Quality Score) */}
              <tr>
                <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">Điểm chất lượng tin</td>
                {compareList.map((p) => {
                  const score = p.aiScore ?? 0;
                  const isBest = bestMetrics.maxAiScore !== null && score === bestMetrics.maxAiScore;
                  return (
                    <td key={p.id} className="p-4">
                      {score > 0 ? (
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                            <Sparkles className="h-3 w-3" />
                            {score}/100
                          </span>
                          {isBest && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Cao nhất
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  );
                })}
                {compareList.length < MAX_COMPARE && <td className="p-4 text-slate-300">—</td>}
              </tr>

              {/* 9. Tiện ích nội khu */}
              <tr>
                <td className="p-4 font-semibold text-slate-600 bg-slate-50/40 align-top">Tiện ích nổi bật</td>
                {compareList.map((p) => (
                  <td key={p.id} className="p-4 align-top">
                    {p.amenities && p.amenities.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {p.amenities.slice(0, 5).map((a) => (
                          <span
                            key={a}
                            className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700"
                          >
                            {a}
                          </span>
                        ))}
                        {p.amenities.length > 5 && (
                          <span className="text-[11px] font-semibold text-slate-400">
                            +{p.amenities.length - 5} tiện ích
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Đang cập nhật</span>
                    )}
                  </td>
                ))}
                {compareList.length < MAX_COMPARE && <td className="p-4 text-slate-300">—</td>}
              </tr>

              {/* 10. Hành động */}
              <tr className="bg-slate-50/40">
                <td className="p-4 font-semibold text-slate-600">Chi tiết</td>
                {compareList.map((p) => (
                  <td key={p.id} className="p-4">
                    <Link
                      to={CLIENT_ROUTES.property(p.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition"
                    >
                      <span>Xem chi tiết &amp; Đặt cọc</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                ))}
                {compareList.length < MAX_COMPARE && <td className="p-4" />}
              </tr>
            </tbody>
          )}
        </table>
      </div>

      {/* ── MODAL CHỌN BĐS THẬT ĐỂ THÊM VÀO SO SÁNH ── */}
      {pickerOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-100">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Chọn bất động sản để so sánh</h3>
                <p className="text-xs text-slate-500">
                  Đã chọn {compareList.length}/{MAX_COMPARE} bất động sản từ dữ liệu hệ thống
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Filter & Search */}
            <div className="border-b border-slate-100 bg-slate-50/60 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPickerTab('all')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    pickerTab === 'all'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Tất cả BĐS ({allProperties.length})
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={() => setPickerTab('favorites')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      pickerTab === 'favorites'
                        ? 'bg-rose-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Heart className="h-3.5 w-3.5" />
                    Đã yêu thích ({favoriteIds.size})
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Tìm theo tên dự án, quận/huyện, thành phố..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-xs sm:text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2">
              {pickerCandidates.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Không tìm thấy bất động sản phù hợp để thêm.
                </div>
              ) : (
                pickerCandidates.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleAddProperty(p.id)}
                    className="flex w-full items-center gap-3 rounded-2xl p-2.5 text-left hover:bg-emerald-50/60 transition cursor-pointer"
                  >
                    <img
                      src={p.images?.[0] || 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800'}
                      alt={p.title}
                      className="h-16 w-20 rounded-xl object-cover shrink-0 border border-slate-100"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-xs sm:text-sm text-slate-900 line-clamp-1">{p.title}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {p.district}, {p.city} · {p.area} m²
                        {p.bedrooms ? ` · ${p.bedrooms} PN` : ''}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-xs font-extrabold text-emerald-700">
                          {formatPrice(p.price, p.transactionType)}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {transactionLabels[p.transactionType]}
                        </span>
                        {favoriteIds.has(p.id) && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600">
                            <Heart className="h-3 w-3 fill-rose-500" /> Đã lưu
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700">
                      + Chọn
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
