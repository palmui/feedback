import type { TimelineEvent, TimelineGroupingOptions, TimelineDayGroup } from './types.js';

export function parseTimelineDate(value:TimelineEvent['date']):Date|null{
  if(value===undefined)return null;
  const date=new Date(value);return Number.isFinite(date.getTime())?date:null;
}
/** Group by calendar date in the requested time zone, preserving event and group encounter order. */
export function groupTimelineEvents(items:readonly TimelineEvent[],options:TimelineGroupingOptions={}):Map<number|null,TimelineDayGroup>{
  const {groupByDay=false,locale='ru',timeZone}=options;
  const dayFormat=new Intl.DateTimeFormat(locale,{dateStyle:'long',timeZone});
  const timeFormat=new Intl.DateTimeFormat(locale,{timeStyle:'short',timeZone});
  const calendar=new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn',{year:'numeric',month:'numeric',day:'numeric',era:'short',timeZone});
  const relative=new Intl.RelativeTimeFormat(locale,{numeric:'auto'});
  function dayNumber(date:Date){
    const parts=calendar.formatToParts(date);
    const part=(type:Intl.DateTimeFormatPartTypes)=>parts.find(piece=>piece.type===type)?.value;
    const year=Number(part('year')),day=new Date(0);
    day.setUTCFullYear(part('era')==='BC'?1-year:year,Number(part('month'))-1,Number(part('day')));
    return Math.round(day.getTime()/86400000);
  }
  const result=new Map<number|null,TimelineDayGroup>(),today=dayNumber(parseTimelineDate(options.now)??new Date());
  for(const item of items){
    const date=parseTimelineDate(item.date),key=groupByDay&&date?dayNumber(date):null;
    const time=date?(groupByDay?timeFormat.format(date):dayFormat.format(date)+' · '+timeFormat.format(date)):'';
    const group=result.get(key);if(group){group.entries.push({item,date,time});continue;}
    const offset=key===null?null:key-today;
    const label=date&&offset!==null?(offset===0||offset===-1?relative.format(offset,'day'):dayFormat.format(date)):'';
    result.set(key,{label,entries:[{item,date,time}]});
  }
  return result;
}
