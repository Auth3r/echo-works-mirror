export const PAGE_SIZE = 12;

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-CN',{granularity:'grapheme'}) : null;

export function maskName(value) {
  const normalized = String(value ?? '').normalize('NFC').trim();
  const characters = segmenter ? [...segmenter.segment(normalized)].map(item=>item.segment) : Array.from(normalized);
  const meaningful = characters.filter(character=>/[\p{L}\p{N}]/u.test(character));
  if (meaningful.length <= 1) return '匿名';
  if (meaningful.length === 2) return `${meaningful[0]}***`;
  return `${meaningful[0]}***${meaningful.at(-1)}`;
}

export function displayName(supporter, mode = 'masked') {
  if (mode === 'anonymous') return '匿名';
  if (mode === 'public') return supporter.name.trim() || '匿名';
  return maskName(supporter.name);
}

export function rankedSupporters(records = []) {
  return [...records].sort((a,b)=>b.totalCents-a.totalCents || a.id.localeCompare(b.id)).map((record,index)=>({...record,rank:index+1}));
}

export function visibleSupporters(query = '', modes = {}, records = []) {
  const needle = query.trim().normalize('NFC').toLocaleLowerCase();
  return rankedSupporters(records).map(record=>({...record,displayName:displayName(record,modes[record.id])})).filter(record=>!needle || `${record.displayName} ${record.id}`.toLocaleLowerCase().includes(needle));
}

export function pageOf(records, requestedPage = 1, size = PAGE_SIZE) {
  const pages = Math.max(1,Math.ceil(records.length / size));
  const page = Math.max(1,Math.min(pages,Math.trunc(requestedPage) || 1));
  return {page,pages,records:records.slice((page-1)*size,page*size)};
}

export const formatMoney = cents => new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY',minimumFractionDigits:2}).format(cents / 100);
