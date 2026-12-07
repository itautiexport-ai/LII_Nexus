// Read-only projection: saved sheets plus requests that do not yet have a sheet.
export function buildCostingListRecords(sheets: any[], pendingRequests: any[]): any[] {
  const parse = (value: any, fallback: any) => {
    if (!value) return fallback;
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return fallback; }
  };
  const folder = (merchant: any) => {
    const name = typeof merchant === 'string' ? merchant.trim() : '';
    return {
      merchant_name: name || 'Unassigned merchant',
      merchant_folder_key: name ? `name:${name.toLowerCase().replace(/\s+/g, ' ')}` : 'unassigned',
    };
  };
  const records: any[] = sheets.map(sheet => {
    const data = parse(sheet.form_data, {});
    const fd = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    const urls = Array.isArray(fd.imageUrls) ? fd.imageUrls.filter((u: any) => typeof u === 'string' && u) : [];
    const requestUrls = parse(sheet.request_image_urls, []);
    const photos = urls.length ? urls : fd.imageUrl ? [fd.imageUrl]
      : Array.isArray(requestUrls) && requestUrls.length ? requestUrls : sheet.request_image_url ? [sheet.request_image_url] : [];
    const rate = Number(fd.usdExchangeRate) > 0 ? Number(fd.usdExchangeRate) : 86.5;
    const merchant = typeof fd.merchantName === 'string' ? fd.merchantName.trim() : '';
    return {
      id: `sheet:${sheet.id}`, record_source: 'sheet',
      request_item_id: sheet.request_item_id || null,
      sheet_status: sheet.status,
      estimation_id: sheet.id, estimation_number: sheet.estimation_number,
      bunch_id: sheet.request_bunch_id || '', bunch_code: sheet.bunch_code || '',
      product_name: sheet.product_name || sheet.title,
      product_code: sheet.product_code || sheet.request_costing_code || '',
      costing_code: sheet.product_code || sheet.request_costing_code || '',
      buyer_code: fd.buyerCode ?? sheet.request_buyer_code ?? '',
      product_type: sheet.product_type, collection_name: sheet.collection_name,
      overall_size: sheet.overall_size, wood_type: sheet.wood_type,
      client_name: sheet.client_name,
      target_price: fd.targetPrice ?? sheet.request_target_price ?? null,
      target_currency: fd.targetCurrency || sheet.request_target_currency || 'USD',
      image_url: photos[0] || '', image_urls: photos,
      priority: sheet.request_priority || 'Normal',
      sample_availability: sheet.request_sample_availability,
      stage: sheet.status === 'Draft' ? 'In Progress' : sheet.status,
      final_price: Number(sheet.final_price || 0),
      final_price_usd: Number(sheet.final_price || 0) / rate,
      ...folder((sheet.merchant_name || "").trim() || merchant),
      created_by: sheet.request_created_by || sheet.created_by,
      created_at: sheet.created_at, updated_at: sheet.updated_at,
    };
  });
  for (const request of pendingRequests) records.push({
    ...request, ...folder(request.merchant_name),
    id: `request:${request.id}`, request_item_id: request.id, record_source: 'request',
    estimation_id: undefined, estimation_number: undefined,
  });
  return records.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || a.id.localeCompare(b.id));
}
