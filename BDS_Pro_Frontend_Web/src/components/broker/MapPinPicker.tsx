import { useState, useEffect, useRef } from 'react';
import { RealMap } from '@/components/common/RealMap';
import { Search, MapPin, Loader2, CheckCircle2, AlertCircle, X, Sparkles, Navigation } from 'lucide-react';

interface MapPinPickerProps {
  latitude: number;
  longitude: number;
  streetAddress?: string;
  province?: string;
  district?: string;
  ward?: string;
  onChange: (lat: number, lng: number) => void;
  onStreetAddressChange?: (address: string) => void;
  onAutoMatchedLocation?: (matched: {
    province?: string;
    district?: string;
    ward?: string;
    street?: string;
    displayName?: string;
    rawAddress?: Record<string, any>;
  }) => void;
}

interface SearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export function MapPinPicker({
  latitude,
  longitude,
  streetAddress = '',
  province = '',
  district = '',
  ward = '',
  onChange,
  onStreetAddressChange,
  onAutoMatchedLocation,
}: MapPinPickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locatingGPS, setLocatingGPS] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [hasPinned, setHasPinned] = useState<boolean>(() => !!latitude && !!longitude);

  useEffect(() => {
    if (latitude && longitude) {
      setHasPinned(true);
    }
  }, [latitude, longitude]);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Reverse geocode when coordinates change -> Extract clean street & matching area!
  useEffect(() => {
    if (!latitude || !longitude) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
        { signal: controller.signal }
      )
        .then((res) => res.json())
        .then((data) => {
          if (data && data.address) {
            const addr = data.address;
            const house = addr.house_number || '';
            const road = addr.road || addr.street || addr.pedestrian || addr.footway || '';
            const cleanStreet = [house, road].filter(Boolean).join(' ') || data.name || data.display_name.split(',')[0];

            if (cleanStreet && onStreetAddressChange) {
              onStreetAddressChange(cleanStreet);
            }

            if (onAutoMatchedLocation) {
              onAutoMatchedLocation({
                province: addr.city || addr.province || addr.state || '',
                district: addr.city_district || addr.district || addr.suburb || addr.county || '',
                ward: addr.quarter || addr.suburb || addr.neighbourhood || addr.village || addr.subdistrict || '',
                street: cleanStreet,
                displayName: data.display_name || '',
                rawAddress: addr,
              });
            }
          }
        })
        .catch(() => {});
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [latitude, longitude]);

  // Live debounced search as user types
  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.trim().length < 2) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }

    const timer = setTimeout(() => {
      fetchSuggestionsOnly(searchQuery);
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery, province, district, ward]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Helper for live dropdown suggestion list with context awareness
  async function fetchSuggestionsOnly(query: string) {
    if (!query.trim()) return;
    try {
      const q = query.trim();
      // Ưu tiên tìm kiếm trong khu vực đã chọn (Phường, Quận, Tỉnh)
      const specificParts = [q, ward, district, province, 'Việt Nam'].filter(Boolean);
      let res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          specificParts.join(', ')
        )}&limit=5`
      );
      let data: SearchResult[] = await res.json();

      // Nếu không có, nới lỏng sang Quận, Tỉnh
      if ((!data || data.length === 0) && (district || province)) {
        const broaderParts = [q, district, province, 'Việt Nam'].filter(Boolean);
        res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
            broaderParts.join(', ')
          )}&limit=5`
        );
        data = await res.json();
      }

      // Cuối cùng tìm toàn quốc
      if (!data || data.length === 0) {
        res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
            q.includes('Việt Nam') ? q : `${q}, Việt Nam`
          )}&limit=5`
        );
        data = await res.json();
      }

      setSearchResults(data || []);
      setShowDropdown(data && data.length > 0);
    } catch {
      setSearchResults([]);
    }
  }

  // DIRECT SEARCH & PINNING ACTION (Triggered by Search button or Enter key)
  async function executeDirectSearch(customQuery?: string) {
    const q = (customQuery || searchQuery).trim();
    if (!q) return;

    setSearching(true);
    setShowDropdown(false);

    try {
      // 1. Thử tìm với ngữ cảnh chính xác cao nhất: Tên đường + Phường + Quận + Tỉnh
      const specificQuery = [q, ward, district, province, 'Việt Nam'].filter(Boolean).join(', ');
      let res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(specificQuery)}&limit=5`
      );
      let data: SearchResult[] = await res.json();

      // 2. Nếu không thấy, nới lỏng sang Quận + Tỉnh
      if ((!data || data.length === 0) && (district || province)) {
        const districtQuery = [q, district, province, 'Việt Nam'].filter(Boolean).join(', ');
        res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(districtQuery)}&limit=5`
        );
        data = await res.json();
      }

      // 3. Nếu vẫn không thấy và có số nhà ở đầu (VD: 185 Vườn Lài) -> thử bỏ số nhà để tìm tim đường
      if ((!data || data.length === 0) && /\d+/.test(q)) {
        const cleanedQuery = q.replace(/^\d+\s*/, '').trim();
        const fallbackQuery = [cleanedQuery, district, province, 'Việt Nam'].filter(Boolean).join(', ');
        res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(fallbackQuery)}&limit=5`
        );
        data = await res.json();
      }

      // 4. Fallback tìm rộng hơn trên toàn quốc
      if (!data || data.length === 0) {
        res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
            q.includes('Việt Nam') ? q : `${q}, Việt Nam`
          )}&limit=5`
        );
        data = await res.json();
      }

      setSearchResults(data);

      if (data && data.length > 0) {
        const topResult = data[0];
        const lat = parseFloat(topResult.lat);
        const lng = parseFloat(topResult.lon);

        onChange(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
        if (onStreetAddressChange) {
          const parts = topResult.display_name.split(',');
          onStreetAddressChange(parts[0].trim());
        }
        setHasPinned(true);
        setShowDropdown(data.length > 1);
      } else {
        alert(
          `Không tìm thấy vị trí trực tiếp cho "${q}". Bạn có thể nhấp chuột trực tiếp trên bản đồ để ghim vị trí chuẩn xác.`
        );
      }
    } catch {
      // Catch network failure gracefully
    } finally {
      setSearching(false);
    }
  }

  // Handle Using Current Device GPS
  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      alert('Trình duyệt của bạn không hỗ trợ định vị GPS.');
      return;
    }

    setLocatingGPS(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        onChange(lat, lng);
        setHasPinned(true);
        setLocatingGPS(false);
      },
      (err) => {
        setLocatingGPS(false);
        alert('Không thể lấy tọa độ GPS: ' + (err.message || 'Quyền vị trí bị từ chối.'));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  function handleSelectResult(result: SearchResult) {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    onChange(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
    if (onStreetAddressChange) {
      const firstPart = result.display_name.split(',')[0].trim();
      onStreetAddressChange(firstPart);
    }
    setSearchQuery(result.display_name.split(',')[0] || result.display_name);
    setSearchResults([]);
    setShowDropdown(false);
    setHasPinned(true);
  }

  function handleLocationSelect(lat: number, lng: number) {
    onChange(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
    setHasPinned(true);
  }

  const currentAreaText = [ward, district, province].filter(Boolean).join(', ');

  return (
    <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
      {/* Area Context Header */}
      {currentAreaText && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-2.5 px-3.5 border border-slate-200 text-xs shadow-xs">
          <div className="flex items-center gap-1.5 text-slate-700">
            <span className="font-semibold text-slate-500">Khu vực đã chọn:</span>
            <span className="font-bold text-brand-700">{currentAreaText}</span>
          </div>
          <button
            type="button"
            onClick={handleUseGPS}
            disabled={locatingGPS}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer"
            title="Định vị ngay tại tọa độ GPS của thiết bị"
          >
            {locatingGPS ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Navigation className="h-3.5 w-3.5 text-emerald-600" />
            )}
            <span>{locatingGPS ? 'Đang định vị...' : 'Vị trí GPS của tôi'}</span>
          </button>
        </div>
      )}

      {/* Pinning Status Notification Bar */}
      {hasPinned ? (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 shadow-sm">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <div className="flex-1">
            <span className="font-bold">Đã ghim vị trí thành công!</span>
            <span className="ml-1.5 text-slate-600">
              Tọa độ: <strong className="font-mono text-slate-900">{latitude.toFixed(6)}, {longitude.toFixed(6)}</strong>
            </span>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 shadow-sm">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
          <div className="flex-1">
            <span className="font-bold">Bản đồ chưa được ghim vị trí.</span>
            <span className="ml-1 text-amber-700">Vui lòng nhập địa chỉ tìm kiếm hoặc nhấp ghim trực tiếp trên bản đồ.</span>
          </div>
        </div>
      )}

      {/* Address Search Bar with Context Awareness */}
      <div className="relative" ref={dropdownRef}>
        <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-700">
          <span>Tìm kiếm địa chỉ / số nhà / tên đường</span>
          {searching && (
            <span className="flex items-center gap-1 text-[11px] text-emerald-600 font-normal">
              <Loader2 className="h-3 w-3 animate-spin" /> Đang tìm kiếm chính xác...
            </span>
          )}
        </label>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => {
                if (searchResults.length > 0) setShowDropdown(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  executeDirectSearch();
                }
              }}
              placeholder={
                currentAreaText
                  ? `Nhập tên đường, số nhà trong ${district || province}...`
                  : 'Nhập tên đường, số nhà hoặc tên tòa nhà (VD: 208 Nguyễn Hữu Cảnh)...'
              }
              className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 shadow-sm"
            />
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setShowDropdown(false);
                }}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => executeDirectSearch()}
            disabled={searching || !searchQuery.trim()}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition shadow-sm shrink-0 cursor-pointer"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>Tìm kiếm</span>
          </button>
        </div>

        {/* Live Search Results Dropdown */}
        {showDropdown && searchResults.length > 0 && (
          <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl max-h-64 overflow-y-auto">
            <p className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-amber-500" /> Gợi ý vị trí phù hợp nhất (Nhấp để ghim)
            </p>
            {searchResults.map((r) => (
              <button
                key={r.place_id}
                type="button"
                onClick={() => handleSelectResult(r)}
                className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs hover:bg-emerald-50 transition border-b border-slate-50 last:border-0"
              >
                <MapPin className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-800 line-clamp-1">
                    {r.display_name.split(',')[0]}
                  </p>
                  <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                    {r.display_name}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Real Interactive Map */}
      <div className="relative">
        <RealMap
          mode="picker"
          center={[latitude || 10.7769, longitude || 106.7009]}
          zoom={15}
          height="300px"
          hasPinned={hasPinned}
          onLocationSelect={({ lat, lng }) => {
            handleLocationSelect(lat, lng);
          }}
        />
        <div className="absolute bottom-3 left-3 z-10 rounded-lg bg-slate-900/80 backdrop-blur-sm px-3 py-1.5 text-[11px] font-semibold text-white shadow-md">
          📍 Mẹo: Bạn có thể <span className="text-emerald-400 font-bold">kéo giữ ghim</span> hoặc <span className="text-emerald-400 font-bold">nhấp trực tiếp vào bản đồ</span> để ghim vị trí chuẩn xác
        </div>
      </div>

      {/* Street Address Input BELOW the Map */}
      <div className="space-y-1.5 pt-2 border-t border-slate-200">
        <label className="text-xs font-bold text-slate-800">
          Số nhà, tên đường (Địa chỉ cụ thể) *
        </label>
        <input
          type="text"
          value={streetAddress}
          onChange={(e) => onStreetAddressChange && onStreetAddressChange(e.target.value)}
          placeholder="VD: 208 Nguyễn Hữu Cảnh..."
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 shadow-sm"
        />
        <p className="text-[11px] text-slate-500">
          Địa chỉ này sẽ kết hợp với Phường/Xã, Quận/Huyện, Tỉnh/Thành phố ở trên để tạo thành địa chỉ hoàn chỉnh của BĐS.
        </p>
      </div>
    </div>
  );
}
