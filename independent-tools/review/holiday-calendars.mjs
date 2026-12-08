// Official observed-date snapshots, checked 2026-12-08. No runtime network.
const datasets={
 'us-federal':{label:'US federal holidays (standard Monday–Friday schedule)',source:'https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/',dates:['2026-01-01','2026-01-19','2026-02-16','2026-05-25','2026-06-19','2026-07-03','2026-09-07','2026-10-12','2026-11-11','2026-11-26','2026-12-25','2027-01-01','2027-01-18','2027-02-15','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-10-11','2027-11-11','2027-11-25','2027-12-24','2027-12-31']},
 'england-wales':{label:'England and Wales bank holidays',source:'https://www.gov.uk/bank-holidays',dates:['2026-01-01','2026-04-03','2026-04-06','2026-05-04','2026-05-25','2026-08-31','2026-12-25','2026-12-28','2027-01-01','2027-03-26','2027-03-29','2027-05-03','2027-05-31','2027-08-30','2027-12-27','2027-12-28']}
};
export const calendarOptions=Object.freeze(Object.entries(datasets).map(([id,x])=>Object.freeze({id,label:x.label,source:x.source,coverage:'2026-01-01 through 2027-12-31',checked:'2026-12-08'})));
export function calendarDates(id,start,end,weekend='sat-sun'){
 if(id===undefined||id==='manual')return [];
 if(!Object.hasOwn(datasets,id))throw Error('Unknown holiday calendar.');
 if(weekend!=='sat-sun')throw Error('Built-in observed calendars require Saturday–Sunday weekends. Use manual holidays for other schedules.');
 if(start<'2026-01-01'||end>'2027-12-31')throw Error('Built-in calendar covers 2026–2027 only. Choose manual holidays for other years.');
 return datasets[id].dates.filter(d=>d>=start&&d<=end);
}
