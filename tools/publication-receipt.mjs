// Shared by the publisher and the independent Worker; no Node dependencies.
export function matchingReceipt(entry, receipt, date) {
  return Boolean(entry && receipt && entry.status === 'published' &&
    receipt.schemaVersion === 1 && receipt.status === 'published' &&
    entry.date === date && receipt.date === date &&
    Number.isSafeInteger(entry.post) && entry.post === receipt.post &&
    /^\d+$/.test(entry.mediaId || '') && entry.mediaId === receipt.mediaId &&
    /^https:\/\/www\.instagram\.com\/p\/[\w-]+\/?$/.test(entry.permalink || '') &&
    entry.permalink === receipt.permalink &&
    /^[a-f0-9]{64}$/.test(entry.manifestSha256 || '') &&
    entry.manifestSha256 === receipt.manifestSha256);
}
export function chicagoClock(now, timeZone = 'America/Chicago') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day, minute:Number(p.hour)*60+Number(p.minute)};
}
