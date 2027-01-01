// Link allowlist only. An official hostname does not verify article existence,
// an AI summary, its date, or whether a rule applies to a particular provider.
const HOSTS=['ndis.gov.au','ndiscommission.gov.au','agedcarequality.gov.au','health.gov.au'];
export function officialRegulatorUrl(value){
  if(typeof value!=='string'||value.length>2048||!/^https:\/\//i.test(value)||value.includes('\\')||/[\u0000-\u0020\u007f]/.test(value))return null;
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.port||
      !HOSTS.some(host=>url.hostname===host||url.hostname.endsWith('.'+host)))return null;
    return url.href;
  }catch{return null;}
}
