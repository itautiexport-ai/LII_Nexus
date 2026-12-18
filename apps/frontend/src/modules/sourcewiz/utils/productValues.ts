export function productPrice(product: any): {amount:number;currency:string}|null {
  const raw=product.fullDetails?.sellingPriceVal ?? product.sellingPrice ?? product.fobPriceUsd;
  if(raw===null||raw===undefined||String(raw).trim()==='')return null;
  const amount=Number(String(raw).replace(/,/g,''));if(!Number.isFinite(amount))return null;
  const source=product.fullDetails?.sellingPriceCurrency ?? product.sellingPriceCurrency;
  const currency=source==='$'?'USD':source==='€'?'EUR':source==='₹'?'INR':source==='£'?'GBP':source ?? (product.fobPriceUsd!=null?'USD':'');
  return {amount,currency};
}
export function formatProductPrice(product:any):string {
  const value=productPrice(product);return value?`${value.amount.toFixed(2)}${value.currency?' '+value.currency:''}`:'—';
}
export function formatProductNumber(value:any,decimals?:number):string {
  if(value===null||value===undefined||String(value).trim()==='')return '—';
  const number=Number(value);return Number.isFinite(number)?(decimals===undefined?String(number):number.toFixed(decimals)):'—';
}
