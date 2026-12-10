import { readCsv, guessDelimiter } from '../engine-studio/csv-engine.mjs';
import { spreadsheet } from '../engine-studio/reconcile.mjs';
import { makeZip } from '../zip-write.mjs';

export const spec = {
  id: 'stock-reorder-planner',
  title: 'Stock Reorder Planner',
  category: 'Operations',
  description: 'Turn recent unit sales and stock counts into a purchase list that respects lead times, case packs, supplier minimums, and a cash budget.',
  keywords: 'inventory reorder stock purchasing sales demand safety stock case pack MOQ budget purchase order',
  instructions: [
    'Use a UTF-8 CSV or TSV with up to 5,000 records per file. Required stock columns: sku, on_hand, lead_days, unit_cost. Optional: name, on_order, case_pack, moq, safety_days, coverage_days, currency.',
    'Provide sold_units in the stock file, or add a separate sales file with sku and sold_units. Use one total per SKU for the same history period. In a separate file, include an explicit 0 for SKUs with no sales.',
    'Use whole units and plain decimal prices (for example, 12.50). Use one currency for the whole plan. Include only incoming units you expect to be available in time.',
    'Unclear or duplicate SKUs go to the review queue. The tool creates an estimate, never a purchase order or a guarantee of future demand.'
  ],
  files: [
    { id: 'stock', label: 'Current stock CSV or TSV', accept: '.csv,.tsv,text/csv,text/tab-separated-values', maxMiB: 2, help: 'Add stock quantities, supplier lead days, unit costs, and optional case-pack sizes.' },
    { id: 'sales', label: 'Sales totals CSV or TSV (optional)', accept: '.csv,.tsv,text/csv,text/tab-separated-values', maxMiB: 2, optional: true, help: 'Add one total per SKU when sold_units is not in your stock file. This file takes precedence.' }
  ],
  fields: [
    { id: 'history_days', label: 'Days in the sales period', type: 'number', min: 1, max: 730, step: 1, value: '30', required: true },
    { id: 'safety_days', label: 'Default safety buffer (days)', type: 'number', min: 0, max: 365, step: 1, value: '3', required: true },
    { id: 'coverage_days', label: 'Default extra coverage (days)', type: 'number', min: 1, max: 365, step: 1, value: '14', required: true, help: 'Stock to cover beyond supplier lead time and the safety buffer.' },
    { id: 'budget', label: 'Cash budget', type: 'text', value: '500', placeholder: '500.00', required: true, help: 'Enter one amount in the selected currency, without grouping or currency symbols. Zero is allowed.' },
    { id: 'currency', label: 'Currency', type: 'select', value: 'USD', options: [['USD', 'USD — US dollar'], ['INR', 'INR — Indian rupee'], ['EUR', 'EUR — Euro'], ['GBP', 'GBP — British pound'], ['CAD', 'CAD — Canadian dollar'], ['AUD', 'AUD — Australian dollar'], ['SGD', 'SGD — Singapore dollar'], ['AED', 'AED — UAE dirham'], ['JPY', 'JPY — Japanese yen']], required: true }
  ],
  action: 'Build purchase plan'
};

const CURRENCY_DIGITS = Object.freeze({USD: 2, INR: 2, EUR: 2, GBP: 2, CAD: 2, AUD: 2, SGD: 2, AED: 2, JPY: 0});
const MAX_ROWS = 5000;
const MAX_BYTES = 2*1024*1024;
const MAIN_COLUMNS = ['sku', 'name', 'status', 'stock_record', 'sales_record', 'sales_units', 'sales_units_per_day', 'on_hand', 'on_order', 'inventory_position', 'lead_days', 'safety_days', 'extra_coverage_days', 'reorder_point', 'target_units', 'case_pack', 'supplier_minimum_units', 'recommended_units', 'planned_units', 'unfunded_units', 'unit_cost', 'planned_cost', 'remaining_need_value', 'currency', 'explanation'];
const REVIEW_COLUMNS = ['file', 'record', 'sku', 'status', 'reason'];
const MODEL = [
  'Average demand = units sold / days of sales history. No seasonal, trend, or stockout correction is applied.',
  'Inventory position = on-hand + on-order. Include only incoming units you expect to be available in time. Delivery dates are not modeled.',
  'Reorder point = ceil(average demand × (lead days + safety days)). Review a reorder only when the inventory position is at or below the reorder point.',
  'Target = ceil(average demand × (lead days + safety days + extra coverage days)). Recommended quantities are rounded up to whole case packs and honor the supplier minimum.',
  'Order priority is ascending (estimated days of stock remaining minus supplier lead days). Exact ties are handled in SKU order. This is a transparent greedy plan, not a globally optimal purchasing forecast.',
  'The budget is allocated in that priority order. A partial row can be funded only if it still meets the supplier minimum and fits whole case packs. The remaining need is not funded.',
  'This is a one-time planning estimate. Taxes, shipping, and discounts are not added automatically; include known cost components in unit_cost. No currency conversion or supplier order is made.'
];

function createFile(name, content) {
  return new File([content], name, { type: 'text/csv' });
}

export function sample() {
  return {
    files: {
      stock: [createFile('sample-current-stock.csv',
        'sku,name,on_hand,on_order,lead_days,unit_cost,case_pack,moq,currency\nA-100,Rain labels,4,0,8,1.25,6,6,USD\nB-200,Bamboo trays,0,10,7,6.00,4,4,USD\nC-300,Tea tins,3,0,3,0.75,2,2,USD\nD-400,Ceramic coasters,100,0,5,2.00,1,1,USD\nE-500,Canvas sleeves,8,0,5,0.40,1,1,USD\nF-600,Check stock count,-1,0,6,3.10,1,1,USD\n')],
      sales: [createFile('sample-sales-totals.csv',
        'sku,sold_units\nA-100,90\nB-200,60\nC-300,30\nD-400,15\nE-500,0\nF-600,15\n')]
    },
    values: { history_days: '30', safety_days: '3', coverage_days: '14', budget: '100.00', currency: 'USD' }
  };
}

const ceilDiv = (x, y) => (x+y-1n)/y;
const min = (a, b) => a < b ? a : b;
const max = (a, b) => a > b ? a : b;
const cmpText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const clean = (v) => String(v ?? '').trim();

function whole(raw, label, {lowest = 0, highest = 1000000000, fallback} = {}) {
  const v = clean(raw);
  if (!v && fallback !== undefined) return BigInt(fallback);
  if (!/^\d{1,10}$/.test(v)) throw Error(label+' must be a whole number from '+lowest+' to '+highest+'.');
  const scaled = BigInt(v);
  if (scaled < BigInt(lowest) || scaled > BigInt(highest)) {
    throw Error(label+' must be from '+lowest+' to '+highest+'.');
  }
  return scaled;
}

function money(raw, digits, label) {
  const v = clean(raw);
  const pattern = digits ? /^\d{1,9}(?:\.\d{1,2})?$/ : /^\d{1,9}$/;
  if (!pattern.test(v)) throw Error(label+' needs a plain, nonnegative number with '+(digits ? 'up to two decimal places' : 'no decimal places')+'.');
  const [units, dec = ''] = v.split('.');
  return BigInt(units)*10n**BigInt(digits)+BigInt(dec.padEnd(digits,'0')||'0');
}

function formatMoney(value, digits) {
  if (!digits) return String(value);
  const s = String(value).padStart(digits+1, '0');
  return s.slice(0,-digits)+'.'+s.slice(-digits);
}

function dailyDisplay(sold, period) {
  const scaled = (sold*1000n+period/2n)/period;
  const s = String(scaled).padStart(4,'0');
  return (s.slice(0,-3)+'.'+s.slice(-3)).replace(/\.?0+$/g, '') || '0';
}

function settings(values={}) {
  const currency = clean(values.currency ?? 'USD').toUpperCase();
  if (!Object.hasOwn(CURRENCY_DIGITS,currency)) throw Error('Choose one of the listed currencies.');
  const digits = CURRENCY_DIGITS[currency];
  return {
    currency, digits,
    history: whole(values.history_days ?? '30', 'Days in the sales period', {lowest:1, highest:730}),
    safety: whole(values.safety_days ?? '3', 'Safety buffer', {highest:365}),
    coverage: whole(values.coverage_days ?? '14', 'Extra coverage', {lowest:1, highest:365}),
    budget: money(values.budget ?? '500',digits,'Cash budget'),
  };
}

function headerKey(v) { return clean(v).normalize('NFKC').toLowerCase().replace(/[\s-]+/g, '_'); }
function csvFile(files, slot, isRequired) {
  const list = files?.[slot];
  if (!list?.length && !isRequired) return null;
  if (!Array.isArray(list) || list.length !== 1 || !(list[0] instanceof Blob)) {
    throw Error(slot === 'stock' ? 'Choose one current stock file.' : 'Choose at most one optional sales totals file.');
  }
  const f = list[0];
  if (!f.size || f.size > MAX_BYTES) throw Error('Choose a nonempty '+slot+' CSV or TSV up to 2 MiB.');
  return f;
}

async function dataset(file, label, requiredFields, review) {
  const bytes = await file.arrayBuffer();
  let source;
  try { source = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { throw Error(label+' file is not UTF-8. Export it as UTF-8 CSV or TSV and try again.'); }
  let raw;
  try {
    const delimiter=[',',';','\t','|'].find(d=>{
      try { const keys=readCsv(source,d,1)[0]?.map(headerKey); return keys&&requiredFields.every(k=>keys.includes(k)); }
      catch { return false; }
    }) ?? guessDelimiter(source);
    raw = readCsv(source, delimiter, MAX_ROWS+2);
  }
  catch (e) { throw Error(label+' file: '+e.message); }
  if (raw.length > MAX_ROWS+1) throw Error(label+' file exceeds '+MAX_ROWS+' SKU records.');
  if (!raw.length) throw Error(label+' file needs a header row.');
  const keys = raw[0].map(headerKey);
  if (keys.some(k=>!k) || new Set(keys).size !== keys.length) {
    throw Error(label+' file has empty or repeated column names.');
  }
  const absent = requiredFields.filter(k=>!keys.includes(k));
  if (absent.length) throw Error(label+' file needs these columns: '+absent.join(', ')+'.');
  const skuIdx = keys.indexOf('sku');
  const cohorts = new Map();
  for (let i=1;i<raw.length;i++) {
    const cells = raw[i];
    if (cells.every(v=>!clean(v))) continue;
    const sku = clean(cells[skuIdx]), record = i+1;
    if (!sku || sku.length>100 || /[\u0000-\u001f\u007f]/.test(sku)) {
      review.push([label,record,sku.slice(0,100),'Invalid SKU','Add a nonblank SKU up to 100 characters with no control characters.']);
      continue;
    }
    const entry = { record, cells, sku };
    const group = cohorts.get(sku);
    if (group) group.push(entry);
    else cohorts.set(sku,[entry]);
  }
  const rows=new Map();
  const blocked=new Set();
  for (const [sku, group] of cohorts) {
    if (group.length>1) {
      for (const x of group) review.push([label,x.record,sku,'Duplicate SKU','No records for this SKU were used from this file.']);
      blocked.add(sku);
    } else {
      const {record,cells}=group[0];
      if (cells.length!==keys.length) {
        review.push([label,record,sku,'Malformed record','The record has a different number of fields than the header.']);
        blocked.add(sku);
      } else rows.set(sku,{record, values:Object.fromEntries(keys.map((k,i)=>[k,cells[i]]))});
    }
  }
  return { rows, blocked };
}

function stockFields(v, cfg) {
  if (clean(v.currency) && clean(v.currency).toUpperCase() !== cfg.currency) {
    throw Error('The row currency differs from '+cfg.currency+'. No FX conversion was attempted.');
  }
  const price=money(v.unit_cost,cfg.digits,'unit_cost');
  if (price===0n) throw Error('unit_cost must be greater than zero.');
  const name=clean(v.name);
  if (name.length>250) throw Error('name must be at most 250 characters.');
  return {
    name, price,
    onHand:whole(v.on_hand,'on_hand'),
    onOrder:whole(v.on_order,'on_order',{fallback:0}),
    lead:whole(v.lead_days,'lead_days',{highest:730}),
    safety:whole(v.safety_days,'safety_days',{highest:365,fallback:cfg.safety}),
    coverage:whole(v.coverage_days,'coverage_days',{lowest:1,highest:365,fallback:cfg.coverage}),
    pack:whole(v.case_pack,'case_pack',{lowest:1,highest:1000000,fallback:1}),
    moq:whole(v.moq,'moq',{highest:100000000,fallback:0})
  };
}

async function compile(files, cfg) {
  const source=csvFile(files,'stock',true), optional=csvFile(files,'sales',false);
  const review=[];
  const stock=await dataset(source,'Stock',['sku','on_hand','lead_days','unit_cost',...(optional?[]:['sold_units'])],review);
  const sales=optional?await dataset(optional,'Sales',['sku','sold_units'],review):null;
  const soldBy=new Map(), stockRows=[];
  if (sales) {
    for (const [sku,sale] of sales.rows) {
      try { soldBy.set(sku,{record:sale.record,sold:whole(sale.values.sold_units,'sold_units')}); }
      catch (e) {
        review.push(['Sales',sale.record,sku,'Invalid sales quantity',e.message]);
        sales.blocked.add(sku);
        continue;
      }
      if (!stock.rows.has(sku) && !stock.blocked.has(sku)) {
        review.push(['Sales',sale.record,sku,'No stock record','No matching SKU in the stock file.']);
      }
    }
  }
  for (const [sku,{record,values}] of stock.rows) {
    try {
      const item=stockFields(values,cfg);
      if (sales && !soldBy.has(sku)) {
        const detail=sales.blocked.has(sku)?'Sales records for this SKU were excluded; fix them before planning.':'There is no sales row for this SKU. Enter 0 explicitly if no units sold.';
        review.push(['Stock',record,sku,'No usable sales total',detail]); continue;
      }
      const sold=sales?soldBy.get(sku).sold:whole(values.sold_units,'sold_units');
      const soldRecord=sales?soldBy.get(sku).record:record, position=item.onHand+item.onOrder;
      const trigger=ceilDiv(sold*(item.lead+item.safety),cfg.history);
      const target=ceilDiv(sold*(item.lead+item.safety+item.coverage),cfg.history);
      const due=sold>0n && position<=trigger && target>position;
      const minimum=ceilDiv(max(item.pack,item.moq),item.pack)*item.pack;
      const desired=due?ceilDiv(max(target-position,minimum),item.pack)*item.pack:0n;
      stockRows.push({ sku,record,sold,soldRecord,position,trigger,target,minimum,desired,due,planned:0n,slack:position*cfg.history-sold*item.lead,...item });
    } catch (e) { review.push(['Stock',record,sku,'Invalid stock data',e.message]); }
  }
  const ranked=stockRows.filter(row=>row.due).sort((a,b)=>{
    const delta=a.slack*b.sold-b.slack*a.sold;
    return delta<0n?-1:delta>0n?1:cmpText(a.sku,b.sku);
  });
  let remaining=cfg.budget;
  for (const row of ranked) {
    const packCost=row.pack*row.price;
    const funded=min(row.desired,(remaining/packCost)*row.pack);
    row.planned=funded>=row.minimum?funded:0n;
    remaining-=row.planned*row.price;
    if (row.planned!==row.desired) review.push(['Stock',row.record,row.sku,row.planned?'Partially funded':'Unfunded',
      row.planned?'Budget covers only '+row.planned+' of '+row.desired+' recommended units.':'Remaining cash cannot cover the smallest order that meets case-pack and minimum rules.']);
  }
  return { ranked,stockRows,review,remaining };
}

function status(row) {
  if (!row.sold) return 'No recorded demand';
  if (!row.due) return 'No reorder now';
  if (!row.planned) return 'Unfunded';
  return row.planned===row.desired?'Funded':'Partially funded';
}
function explain(row) {
  if (!row.sold) return 'Zero units sold in the supplied history. No automatic order estimated.';
  if (!row.due) return 'Inventory covers the target, or is above the reorder point.';
  if (!row.planned) return 'Cash remaining cannot cover a qualifying order.';
  if (row.planned<row.desired) return 'Budget covers some whole packs but not the full recommendation.';
  return 'Within the budget and supplier pack/minimum requirements.';
}
function exportRow(row, cfg) {
  const f=(v)=>formatMoney(v,cfg.digits);
  return [row.sku,row.name,status(row),row.record,row.soldRecord,row.sold,dailyDisplay(row.sold,cfg.history),row.onHand,row.onOrder,row.position,row.lead,row.safety,row.coverage,row.trigger,row.target,row.pack,row.moq,row.desired,row.planned,row.desired-row.planned,f(row.price),f(row.price*row.planned),f(row.price*(row.desired-row.planned)),cfg.currency,explain(row)];
}

export async function run({files={},values={}}={}) {
  const cfg=settings(values);
  const {ranked,stockRows,review,remaining}=await compile(files,cfg);
  const funded=ranked.filter(x=>x.planned>0n);
  const partial=funded.filter(x=>x.planned<x.desired).length;
  const noFunding=ranked.length-funded.length;
  const shortfall=ranked.reduce((sum,x)=>sum+(x.desired-x.planned)*x.price,0n);
  const spent=cfg.budget-remaining;
  const noDemand=stockRows.filter(x=>x.sold===0n).length;
  const f=(v)=>formatMoney(v,cfg.digits);
  const show=(v)=>cfg.currency+' '+f(v);
  const summary=funded.length?
    'Plan funds '+funded.length+' SKU'+(funded.length===1?'':'s')+' for '+show(spent)+'. '+show(remaining)+' remains.':
    'No purchase was funded. Review the full plan and exceptions. '+show(remaining)+' remains.';
  const assumptions=[
    'Stock Reorder Planner — review before ordering', '',
    'History days: '+cfg.history, 'Default safety buffer: '+cfg.safety+' days', 'Default extra coverage: '+cfg.coverage+' days',
    'Currency: '+cfg.currency, 'Budget: '+show(cfg.budget), 'Planned spend: '+show(spent), 'Remaining: '+show(remaining),
    'Value of remaining recommended units: '+show(shortfall), 'Funded SKUs (including partial): '+funded.length,
    'Partially funded SKUs: '+partial, 'Unfunded SKUs: '+noFunding, 'Review rows: '+review.length,
    'Sales source: '+(files.sales?.length?'separate sales totals file':'sold_units in stock file'), '',
    ...MODEL.map((line,i)=>(i+1)+'. '+line),
    '', 'CSV notes: Stock/Sales record numbers count logical records, starting at the header. SKUs are matched exactly after trimming surrounding whitespace. Import SKU columns as text in a spreadsheet if they contain leading zeros.', ''
  ].join('\n');
  const enc=new TextEncoder();
  const purchase=spreadsheet(MAIN_COLUMNS,funded.map(x=>exportRow(x,cfg)));
  const allPlan=spreadsheet(MAIN_COLUMNS,[...ranked,...stockRows.filter(x=>!x.due)].map(x=>exportRow(x,cfg)));
  const exceptions=spreadsheet(REVIEW_COLUMNS,review);
  const archive=await makeZip(new Map([
    ['purchase-list.csv',enc.encode(purchase)],['all-skus.csv',enc.encode(allPlan)],['review-queue.csv',enc.encode(exceptions)],['plan-assumptions.txt',enc.encode(assumptions)]
  ]));
  const mainTable=[...ranked.slice(0,30),...stockRows.filter(x=>!x.due).slice(0,Math.max(0,30-ranked.length))];
  let table={headers:['SKU','Status','Reorder point','Recommended','Planned','Planned cost'],rows:mainTable.map(x=>[x.sku,status(x),''+x.trigger,''+x.desired,''+x.planned,show(x.price*x.planned)])};
  if (!mainTable.length && review.length) table={headers:REVIEW_COLUMNS,rows:review.slice(0,30)};
  return {
    summary,
    metrics:[['Planned spend',show(spent)],['Budget remaining',show(remaining)],['SKUs with funded units',String(funded.length)],['Unfunded / partial',noFunding+' / '+partial],['Review rows',String(review.length)]],
    table,
    downloads:[{name:'stock-reorder-plan.zip',blob:new Blob([archive],{type:'application/zip'})},{name:'purchase-list.csv',blob:new Blob([purchase],{type:'text/csv;charset=utf-8'})}],
    warnings:[
      'Uses your average past sales and entered costs. It does not predict seasonal changes, verify inbound delivery dates, or submit orders.',
      'Priority: closest estimated stockout relative to supplier lead time first. SKUs never exceed the total budget.',
      ...(noDemand?[noDemand+' SKU'+(noDemand===1?' has':'s have')+' zero recorded sales and was not planned automatically.']:[]),
      ...(review.length?['Review queue: '+review.length+' row'+(review.length===1?' needs':'s need')+' attention; see the ZIP. Unfunded recommendation value: '+show(shortfall)+'.']:[])
    ]
  };
}
