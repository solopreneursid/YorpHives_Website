// Stable IDs for source-level navigation tests. The release emits the full engine specs.
export const commercial=Object.freeze([
 ['shopify-payout-auditor','Shopify Payout Auditor','Accounting'],
 ['feed-change-auditor','Google Shopping Feed Change Auditor','Marketing'],
 ['chargeback-evidence-pack','Chargeback Evidence Pack','Merchant'],
 ['shipping-bill-auditor','Shipping Bill Auditor','Operations'],
 ['stock-reorder-planner','Stock Reorder Planner','Operations'],
 ['flooring-plan-to-quote','Flooring Plan-to-Quote','Estimating']
].map(([id,title,category])=>({id,title,category,path:'/commercial/'+id+'/',newStudio:true,commerce:true})));
