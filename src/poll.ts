import type { NativeFeedbackSize } from './binding.js';

export interface PollOption {
  id: string;
  label: string;
  votes?: number | undefined;
  disabled?: boolean | undefined;
}
export interface PollLabels {
  results: string;
  selected: string;
  total: string;
  pending: string;
  empty: string;
}
export interface PollProps {
  question: string;
  options: readonly PollOption[];
  modelValue?: string | null | undefined;
  defaultValue?: string | null | undefined;
  showResults?: boolean | undefined;
  disabled?: boolean | undefined;
  pending?: boolean | undefined;
  animate?: boolean | undefined;
  locale?: string | undefined;
  tone?: 'accent' | 'neutral' | undefined;
  size?: NativeFeedbackSize | undefined;
  labels?: Partial<PollLabels> | undefined;
}
export interface PollOptionSlot { option: PollOption; result: boolean; selected: boolean }
export interface PollResultRow { option: PollOption; fraction: number; percentage: number; selected: boolean }
export const DEFAULT_POLL_LABELS: Readonly<PollLabels> = Object.freeze({
  results:'Результаты опроса', selected:'Ваш голос', total:'Всего голосов',
  pending:'Отправляем голос…', empty:'Вариантов пока нет',
});
/** Every vote target must have a unique ID, shared by both renderers. */
export function assertPollOptions(options: readonly PollOption[]): void {
  const ids = new Set<string>();
  for (const option of options) {
    if (!option || typeof option.id !== 'string' || ids.has(option.id)) throw new TypeError('Invalid or duplicate poll option ID');
    ids.add(option.id);
  }
}
/** Exact largest-remainder percentages with deterministic ties in encounter order. */
export function calculatePollResults(options: readonly PollOption[], selected: string | null = null) {
  assertPollOptions(options);
  const counts = options.map(({votes=0}) => Number.isSafeInteger(votes) && votes>0 ? BigInt(votes) : 0n);
  const totalExact = counts.reduce((sum,count)=>sum+count,0n);
  const allocations = counts.map((count,index) => {
    const scaled = count*100n;
    return {index,percentage:totalExact===0n?0:Number(scaled/totalExact),remainder:totalExact===0n?0n:scaled%totalExact};
  });
  if(totalExact!==0n){
    const missing=100-allocations.reduce((sum,row)=>sum+row.percentage,0);
    const rank=[...allocations].sort((a,b)=>a.remainder===b.remainder?a.index-b.index:a.remainder>b.remainder?-1:1);
    for(const row of rank.slice(0,missing))row.percentage++;
  }
  const total=Number(totalExact);
  const rows: PollResultRow[]=options.map((option,index)=>({
    option,fraction:total?Number(counts[index]!)/total:0,percentage:allocations[index]!.percentage,selected:option.id===selected,
  }));
  return {rows,total,totalExact};
}
export function canVoteInPoll(props: Pick<PollProps,'disabled'|'pending'|'showResults'>, selected: string | null, option: PollOption):boolean {
  return !props.disabled&&!props.pending&&!props.showResults&&selected===null&&!option.disabled;
}
