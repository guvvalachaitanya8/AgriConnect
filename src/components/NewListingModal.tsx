import { useQuery } from '@tanstack/react-query';
import { ImagePlus, X } from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { TELANGANA_DISTRICTS } from '../shared/locations.ts';
import { formatINR, priceToPerKg, quantityToKg, type WeightUnit } from '../shared/units.ts';

interface CropOption {
  id: string;
  name: string;
  nameTe: string;
  defaultUnit: WeightUnit;
  varieties: Array<{ id: string; name: string; nameTe: string }>;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const maxWidth = 960;
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing failed.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function NewListingModal({
  onClose,
  onCreated,
  defaultDistrict = 'Rangareddy',
}: {
  onClose: () => void;
  onCreated: () => void;
  defaultDistrict?: string;
}) {
  const { language } = useLanguage();
  const today = new Date().toISOString().slice(0, 10);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [cropId, setCropId] = useState('');
  const [varietyName, setVarietyName] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('1000');
  const [quantityUnit, setQuantityUnit] = useState<WeightUnit>('kg');
  const [qualityGrade, setQualityGrade] = useState<'A+' | 'A' | 'B' | 'C'>('A');
  const [expectedPrice, setExpectedPrice] = useState('25');
  const [priceUnit, setPriceUnit] = useState<WeightUnit>('kg');
  const [harvestDate, setHarvestDate] = useState(today);
  const [availableFrom, setAvailableFrom] = useState(today);
  const [district, setDistrict] = useState(defaultDistrict || 'Rangareddy');
  const [mandal, setMandal] = useState('');
  const [village, setVillage] = useState('');
  const [images, setImages] = useState<Array<{ imageUrl: string; caption: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cropsQuery = useQuery({
    queryKey: ['crops'],
    queryFn: async () => {
      const res = await fetch('/api/v1/crops');
      return res.json() as Promise<{ crops: CropOption[] }>;
    },
  });

  const crops = cropsQuery.data?.crops ?? [];
  const selectedCrop = crops.find((c) => c.id === cropId) ?? crops[0];
  const resolvedCropId = cropId || selectedCrop?.id || '';
  const selectedDistrict = TELANGANA_DISTRICTS.find((d) => d.name === district);

  const qtyKgPreview = quantityToKg(Number(quantity) || 0, quantityUnit);
  const priceKgPreview = priceToPerKg(Number(expectedPrice) || 0, priceUnit);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []).slice(0, 4 - images.length);
    setError(null);
    for (const file of fileList) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setError('Please upload JPEG, PNG, or WebP images.');
        continue;
      }
      try {
        const dataUrl = await compressImageToDataUrl(file);
        setImages((prev) => [...prev, { imageUrl: dataUrl, caption: file.name.slice(0, 60) }]);
      } catch {
        setError('Could not process one of the selected photos.');
      }
    }
    e.target.value = '';
  };

  const submitListing = async (status: 'active' | 'draft') => {
    if (!resolvedCropId) {
      setError('Please choose a crop.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch('/api/v1/listings', {
        method: 'POST',
        body: JSON.stringify({
          cropId: resolvedCropId,
          varietyName: varietyName.trim() || selectedCrop?.varieties[0]?.name || 'Local',
          title: title.trim() || `${selectedCrop?.name || 'Harvest'} — ${district}`,
          description: description.trim(),
          quantity: Number(quantity),
          quantityUnit,
          qualityGrade,
          harvestDate,
          availableFrom,
          expectedPrice: Number(expectedPrice),
          priceUnit,
          state: 'Telangana',
          district,
          mandal,
          village,
          status,
          images,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || 'Could not save listing.');
        return;
      }
      onCreated();
      onClose();
    } catch {
      setError('Network error while publishing.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-[#FFFFFF] dark:bg-[#13201A] rounded-2xl border border-[#DCDFD2] dark:border-[#24372D] shadow-xl my-8 overflow-hidden">
        <div className="px-6 py-4 border-b border-[#ECEEE4] dark:border-[#22342B] flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#123B2A] dark:text-white">
              Sell Your Crop
            </h2>
            <p className="text-xs text-[#6B7E71] dark:text-[#8DA195]">
              Step {step} of 3 · {step === 1 ? 'Crop & Quantity' : step === 2 ? 'Location & Photos' : 'Preview & Publish'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#5B6E61] hover:text-[#123B2A] dark:hover:text-white cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="rounded-lg bg-[#FEF2F2] text-[#991B1B] dark:bg-[#2F1616] dark:text-[#FCA5A5] p-3 text-xs">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Crop</label>
                  <select
                    value={resolvedCropId}
                    onChange={(e) => {
                      setCropId(e.target.value);
                      const found = crops.find((c) => c.id === e.target.value);
                      setVarietyName(found?.varieties[0]?.name ?? '');
                    }}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                  >
                    {crops.map((c) => (
                      <option key={c.id} value={c.id}>
                        {language === 'te' ? c.nameTe : c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Variety</label>
                  <input
                    type="text"
                    value={varietyName}
                    onChange={(e) => setVarietyName(e.target.value)}
                    placeholder={selectedCrop?.varieties[0]?.name || 'e.g. Desi Local'}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Listing Headline</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Fresh Desi Tomatoes — Morning Harvest"
                  className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Available Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Qty Unit</label>
                  <select
                    value={quantityUnit}
                    onChange={(e) => setQuantityUnit(e.target.value as WeightUnit)}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                  >
                    <option value="kg">Kilograms (kg)</option>
                    <option value="quintal">Quintals (100 kg)</option>
                    <option value="tonne">Tonnes (1,000 kg)</option>
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium mb-1">Quality Grade</label>
                  <select
                    value={qualityGrade}
                    onChange={(e) => setQualityGrade(e.target.value as 'A+' | 'A' | 'B' | 'C')}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                  >
                    <option value="A+">Grade A+ (Export)</option>
                    <option value="A">Grade A (Prime)</option>
                    <option value="B">Grade B (Standard)</option>
                    <option value="C">Grade C (Processing)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="col-span-1">
                  <label className="block text-xs font-medium mb-1">Expected Price (₹)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    value={expectedPrice}
                    onChange={(e) => setExpectedPrice(e.target.value)}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium mb-1">Price Unit</label>
                  <select
                    value={priceUnit}
                    onChange={(e) => setPriceUnit(e.target.value as WeightUnit)}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                  >
                    <option value="kg">per kg</option>
                    <option value="quintal">per quintal</option>
                    <option value="tonne">per tonne</option>
                  </select>
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium mb-1">Harvest Date</label>
                  <input
                    type="date"
                    value={harvestDate}
                    onChange={(e) => setHarvestDate(e.target.value)}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-2 py-2.5 text-xs"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium mb-1">Available From</label>
                  <input
                    type="date"
                    value={availableFrom}
                    onChange={(e) => setAvailableFrom(e.target.value)}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-2 py-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-[#F5F5E9] dark:bg-[#192821] px-4 py-2.5 text-xs font-mono tabular-nums text-[#3C4F42] dark:text-[#B5C6BC] flex flex-wrap justify-between gap-2">
                <span>Normalized Weight: {qtyKgPreview.toLocaleString('en-IN')} kg</span>
                <span>Normalized Rate: {formatINR(priceKgPreview, 2)}/kg ({formatINR(priceKgPreview * 100)}/qtl)</span>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">District</label>
                  <select
                    value={district}
                    onChange={(e) => {
                      setDistrict(e.target.value);
                      setMandal('');
                    }}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                  >
                    {TELANGANA_DISTRICTS.map((d) => (
                      <option key={d.name} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Mandal</label>
                  <select
                    value={mandal}
                    onChange={(e) => setMandal(e.target.value)}
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                  >
                    <option value="">Select mandal</option>
                    {(selectedDistrict?.mandals ?? []).map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Village</label>
                  <input
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder="Village name"
                    className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Harvest Notes</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Moisture level, sorting/packing details, highway access..."
                  className="w-full rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] bg-[#FBFBF6] dark:bg-[#0D1612] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-2">Crop Photographs (up to 4)</label>
                <div className="flex flex-wrap gap-3">
                  {images.map((img, i) => (
                    <div key={i} className="relative w-24 h-20 rounded-lg overflow-hidden border border-[#DCDFD2]">
                      <img src={img.imageUrl} alt="Upload preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {images.length < 4 && (
                    <label className="w-24 h-20 rounded-lg border-2 border-dashed border-[#C7CFC2] dark:border-[#2A3F34] flex flex-col items-center justify-center text-xs text-[#5B6E61] cursor-pointer hover:border-[#123B2A]">
                      <ImagePlus className="w-5 h-5 mb-1" />
                      <span>Add photo</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        className="hidden"
                        onChange={handleFiles}
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#DCDFD2] dark:border-[#24372D] bg-[#FBFBF6] dark:bg-[#0D1612] p-5 space-y-2 text-sm">
                <div className="text-xs text-[#6B7E71]">
                  {selectedCrop?.name} · {varietyName || selectedCrop?.varieties[0]?.name || 'Local'} · Grade {qualityGrade}
                </div>
                <h3 className="text-xl font-semibold text-[#123B2A] dark:text-white">
                  {title.trim() || `${selectedCrop?.name || 'Harvest'} — ${district}`}
                </h3>
                <div className="font-mono tabular-nums text-base font-semibold text-[#123B2A] dark:text-[#A3E635]">
                  {formatINR(priceKgPreview, 2)}/kg · {qtyKgPreview.toLocaleString('en-IN')} kg available
                </div>
                <div className="text-xs text-[#4F6255] dark:text-[#98ABA0]">
                  Location: {[village, mandal, district, 'Telangana'].filter(Boolean).join(', ')} · Harvested {harvestDate}
                </div>
                {images.length > 0 && (
                  <div className="flex gap-2 pt-2">
                    {images.map((img, i) => (
                      <img key={i} src={img.imageUrl} alt="Preview" className="w-16 h-14 object-cover rounded-md" />
                    ))}
                  </div>
                )}
              </div>
              <p className="text-xs text-[#5B6E61] dark:text-[#98ABA0]">
                Publishing makes this lot visible to distributors across Telangana while keeping your private contact details hidden until an offer is accepted.
              </p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#ECEEE4] dark:border-[#22342B] flex flex-wrap items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="px-4 py-2 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] text-sm font-medium cursor-pointer"
            >
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-[#5B6E61] cursor-pointer"
            >
              Cancel
            </button>
          )}

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="px-5 py-2 rounded-lg bg-[#123B2A] text-white text-sm font-medium hover:bg-[#0E2F21] cursor-pointer"
              >
                Continue
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => submitListing('draft')}
                  className="px-4 py-2 rounded-lg border border-[#DCDFD2] dark:border-[#2A3F34] text-sm font-medium cursor-pointer"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => submitListing('active')}
                  className="px-5 py-2 rounded-lg bg-[#123B2A] text-white text-sm font-semibold hover:bg-[#0E2F21] disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Publishing...' : 'Publish Listing'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
