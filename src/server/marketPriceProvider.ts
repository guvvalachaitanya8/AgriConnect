import { db } from '../db/index.ts';
import { marketPrices } from '../db/schema.ts';

export interface SyncResult {
  source: string;
  isSample: boolean;
  insertedCount: number;
  message: string;
}

const DATA_GOV_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';

export async function syncMarketPricesFromProvider(): Promise<SyncResult> {
  const apiKey = process.env['DATA_GOV_IN_API_KEY']?.trim();
  if (!apiKey) {
    return {
      source: 'SAMPLE_DEV_DATASET',
      isSample: true,
      insertedCount: 0,
      message:
        'DATA_GOV_IN_API_KEY is not configured. Continuing with clearly labeled sample reference mandi prices.',
    };
  }

  const endpoint = new URL(
    `https://api.data.gov.in/resource/${DATA_GOV_RESOURCE_ID}`,
  );
  endpoint.searchParams.set('api-key', apiKey);
  endpoint.searchParams.set('format', 'json');
  endpoint.searchParams.set('limit', '100');
  endpoint.searchParams.set('filters[state]', 'Telangana');

  const response = await fetch(endpoint.toString(), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    return {
      source: 'SAMPLE_DEV_DATASET',
      isSample: true,
      insertedCount: 0,
      message: `data.gov.in endpoint returned HTTP ${response.status}. Retaining cached/sample records.`,
    };
  }

  const data = (await response.json()) as { records?: Array<Record<string, string>> };
  const records = Array.isArray(data?.records) ? data.records : [];
  if (records.length === 0) {
    return {
      source: 'DATA_GOV_IN_AGMARKNET',
      isSample: false,
      insertedCount: 0,
      message: 'Endpoint reachable, zero Telangana records returned for current query.',
    };
  }

  const toInsert: Array<typeof marketPrices.$inferInsert> = [];
  for (const r of records) {
    const minP = Number(r['min_price']);
    const maxP = Number(r['max_price']);
    const modalP = Number(r['modal_price']);
    if (!Number.isFinite(modalP) || modalP <= 0) continue;

    // data.gov.in arrival_date is typically DD/MM/YYYY
    const rawDate = (r['arrival_date'] || '').trim();
    const parts = rawDate.split('/');
    const isoDate =
      parts.length === 3
        ? `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`
        : new Date().toISOString().slice(0, 10);

    toInsert.push({
      source: 'DATA_GOV_IN_AGMARKNET',
      isSample: false,
      commodity: (r['commodity'] || 'Unknown').trim(),
      variety: (r['variety'] || 'General').trim(),
      state: (r['state'] || 'Telangana').trim(),
      district: (r['district'] || 'Telangana').trim(),
      market: (r['market'] || 'Mandi').trim(),
      arrivalDate: isoDate,
      minPricePerQuintal: (Number.isFinite(minP) && minP > 0 ? minP : modalP).toFixed(2),
      maxPricePerQuintal: (Number.isFinite(maxP) && maxP > 0 ? maxP : modalP).toFixed(2),
      modalPricePerQuintal: modalP.toFixed(2),
      originalPriceUnit: 'quintal',
    });
  }

  if (toInsert.length > 0) {
    await db.insert(marketPrices).values(toInsert);
  }

  return {
    source: 'DATA_GOV_IN_AGMARKNET',
    isSample: false,
    insertedCount: toInsert.length,
    message: `Imported ${toInsert.length} records from data.gov.in AGMARKNET.`,
  };
}
