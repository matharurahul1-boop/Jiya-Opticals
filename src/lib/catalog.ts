import type { Product } from '../types';

/** Lenses typed in at billing time are not in Inventory, so they never touch stock. */
export const isCustomItem = (productId: string) => productId.startsWith('custom:');

/** The stock rows of a material that belong in a view: every shop's row, or only the chosen shop's. */
export const materialRows = (products: Product[], product: Product, shopFilter: string): Product[] =>
  products.filter((p) => catalogKey(p) === catalogKey(product) && (shopFilter === 'all' || p.shopId === shopFilter));

/** Of a material that was found by a scan or search, the row of the chosen shop (so its stock is that shop's), else the row found. */
export const rowInShop = (products: Product[], found: Product, shopFilter: string): Product =>
  shopFilter === 'all' ? found : materialRows(products, found, shopFilter)[0] ?? found;

/** Saved bills / purchases that have a line for any of these materials. */
export const recordsUsing = <T extends { items: { productId: string }[] }>(docs: T[], ids: Iterable<string>): T[] => {
  const used = new Set(ids);
  return docs.filter((doc) => doc.items.some((i) => used.has(i.productId)));
};

/**
 * Lets a material be deleted although bills and purchases name it: those lines stop pointing at the material
 * and become plain lines (the same name, quantity, rate, GST and total), so every saved amount stays as it was.
 */
export function detachFromRecords<T extends { items: { productId: string }[] }>(docs: T[], ids: Iterable<string>): T[] {
  const gone = new Set(ids);
  return docs.map((doc) => (doc.items.some((i) => gone.has(i.productId))
    ? { ...doc, items: doc.items.map((i) => (gone.has(i.productId) ? { ...i, productId: `custom:removed-${i.productId}` } : i)) }
    : doc));
}
export const catalogKey = (p: Product) => p.catalogId || `catalog-${p.id}`;
const identity = (p: Product) => p.barcode ? JSON.stringify([p.barcode,p.name,p.category,p.brand,p.modelNo,p.color,p.size || '']) : p.id;

/** Preserve historical stock-row IDs and quantities; add zero-stock rows for other shops. */
export function expandCatalog(products: Product[], shopIds: string[]): Product[] {
  const groups = new Map<string, Product[]>();
  for (const p of products) {
    const key=p.catalogId ? `linked:${p.catalogId}` : `legacy:${identity(p)}`;
    groups.set(key,[...(groups.get(key)||[]),p]);
  }
  const result: Product[]=[];
  for (const group of groups.values()) {
    // Ambiguous duplicate codes within a branch are not merged automatically.
    const duplicate=group.some((p,i)=>group.slice(0,i).some(q=>q.shopId===p.shopId));
    if(duplicate && group[0].catalogId){result.push(...group);continue;}
    for (const batch of duplicate ? group.map(p=>[p]) : [group]) {
      const id=batch[0].catalogId || `catalog-${batch[0].id}`;
      const linked=batch.map(p=>({...p,catalogId:id}));
      result.push(...linked);
      const source=linked.find(p=>shopIds.includes(p.shopId || ''));
      if (!source) continue; // Unallocated legacy stock needs explicit allocation.
      for (const shopId of shopIds) if (!linked.some(p=>p.shopId===shopId)) {
        const {drishtiSourceId,drishtiItemId,drishtiHash,drishtiStockQty,drishtiSyncedAt,...common}=source;
        result.push({...common,id:`stock:${id}:${shopId}`,shopId,stockQty:0,location:''});
      }
    }
  }
  return result;
}

export function updateCatalogProduct(products:Product[], changed:Product):Product[] {
  const previous=products.find(p=>p.id===changed.id);
  if(!previous) throw Error('Material no longer exists. Reload inventory.');
  if(previous.shopId && previous.shopId!=='all' && changed.shopId!==previous.shopId) throw Error('Use stock transfer to move material between shops.');
  const shared={barcode:changed.barcode,qrCode:changed.qrCode,name:changed.name,category:changed.category,brand:changed.brand,modelNo:changed.modelNo,color:changed.color,frameType:changed.frameType,size:changed.size,hsnCode:changed.hsnCode,gstRate:changed.gstRate,mrp:changed.mrp,salePrice:changed.salePrice,power:changed.power};
  return products.map(p=>catalogKey(p)!==catalogKey(previous)?p:p.id===changed.id?{...changed,catalogId:catalogKey(previous)}:{...p,...shared});
}

export function transferCatalogStock(products:Product[], sourceId:string, targetShopId:string, qty:number):Product[] {
  const source=products.find(p=>p.id===sourceId);
  const target=source && products.find(p=>catalogKey(p)===catalogKey(source)&&p.shopId===targetShopId);
  if(!source||!target||source.id===target.id)throw Error('Choose a different accessible shop for this material.');
  if(!Number.isInteger(qty)||qty<=0||qty>source.stockQty)throw Error('Enter a positive whole quantity within available stock.');
  return products.map(p=>p.id===source.id?{...p,stockQty:p.stockQty-qty}:p.id===target.id?{...p,stockQty:p.stockQty+qty}:p);
}

export function applyStockMovement(products:Product[], shopId:string, items:{productId:string;qty:number}[], direction:1|-1):Product[] {
  const quantities=new Map<string,number>();
  for(const item of items.filter(i=>!isCustomItem(i.productId))){
    if(!Number.isInteger(item.qty)||item.qty<=0)throw Error('Quantity must be a positive whole number.');
    const product=products.find(p=>p.id===item.productId);
    if(!product||product.shopId!==shopId)throw Error('Choose material from the transaction shop.');
    quantities.set(item.productId,(quantities.get(item.productId)||0)+item.qty);
  }
  return products.map(p=>{
    const qty=quantities.get(p.id)||0;
    if(p.stockQty+direction*qty<0)throw Error(`Insufficient stock for ${p.name} in this shop.`);
    return qty?{...p,stockQty:p.stockQty+direction*qty}:p;
  });
}
