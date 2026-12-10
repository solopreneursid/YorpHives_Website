// Explicit first-party tool loader. Only the selected engine is opened by its worker.
export const loaders=Object.freeze({
 'shopify-payout-auditor':()=>import('./shopify-payout-auditor.mjs'),
 'feed-change-auditor':()=>import('./feed-change-auditor.mjs'),
 'chargeback-evidence-pack':()=>import('./chargeback-evidence-pack.mjs'),
 'shipping-bill-auditor':()=>import('./shipping-bill-auditor.mjs'),
 'stock-reorder-planner':()=>import('./stock-reorder-planner.mjs'),
 'flooring-plan-to-quote':()=>import('./flooring-plan-to-quote.mjs')
});
