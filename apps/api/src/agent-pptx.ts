import { crc32 } from 'node:zlib';
import { SaxesParser, type SaxesTagNS } from 'saxes';
import { fromBufferPromise, type Entry, type ZipFile } from 'yauzl';

const maxPart = 2 * 1024 * 1024;

// Read only referenced slide XML in memory. Neither speaker notes, embedded
// documents nor external relationships are opened. A bad deck must not block
// class closure, file downloads or the use of other sources.
async function parse(zip:ZipFile, part:Entry, open:(tag:SaxesTagNS)=>void,
    close?:(tag:SaxesTagNS)=>void, text?:(value:string)=>void) {
  const input=await zip.openReadStreamPromise(part);
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const parser=new SaxesParser({xmlns:true});
  let depth=0;
  parser.on('doctype',()=>{throw Error('No document types');});
  parser.on('opentag',tag=>{
    if (++depth>96) throw Error('XML too deeply nested');
    open(tag);
  });
  parser.on('closetag',tag=>{depth--;close?.(tag);});
  if (text) {parser.on('text',text);parser.on('cdata',text);}
  let sum=0;
  for await (const chunk of input) {
    sum=crc32(chunk,sum);
    parser.write(decoder.decode(chunk,{stream:true}));
  }
  parser.write(decoder.decode()).close();
  if (sum!==part.crc32) throw Error('Damaged file');
}

async function extract(zip:ZipFile,maxLength:number) {
  if (zip.entryCount>4096) return '';
  const parts=new Map<string,Entry>();
  for await (const entry of zip.eachEntry()) {
    if (!/^ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml)$/.test(entry.fileName)) continue;
    if (entry.uncompressedSize>maxPart || entry.compressedSize>maxPart || parts.has(entry.fileName)) return '';
    parts.set(entry.fileName,entry);
  }
  const presentation=parts.get('ppt/presentation.xml'),rels=parts.get('ppt/_rels/presentation.xml.rels');
  if (!presentation || !rels) return '';
  const targets=new Map<string,Entry>(),slides=new Set<Entry>();
  await parse(zip,rels,({local,attributes:a})=>{
    if (local!=='Relationship' || a.TargetMode?.value==='External' || !a.Type?.value.endsWith('/slide')) return;
    const target=a.Target?.value;
    if (!target || !a.Id) return;
    const part=parts.get(target.startsWith('/')?target.slice(1):'ppt/'+target);
    if (part?.fileName.startsWith('ppt/slides/')) targets.set(a.Id.value,part);
  });
  await parse(zip,presentation,({local,attributes})=>{
    if (local!=='sldId') return;
    const ref=Object.values(attributes).find(a=>a.local==='id' && a.uri.endsWith('/relationships'));
    const part=ref && targets.get(ref.value);
    if (part) slides.add(part);
  });
  let length=0,budget=8*1024*1024,count=0;
  const result:string[]=[];
  for (const part of slides) {
    if (++count>128 || (budget-=part.uncompressedSize)<0 || length>=maxLength) break;
    let visible=true,inside=false;
    const words:string[]=[];
    await parse(zip,part,tag=>{
      if (tag.local==='sld' && ['0','false','off'].includes(tag.attributes.show?.value)) visible=false;
      inside=visible && tag.local==='t' && (tag.uri==='http://schemas.openxmlformats.org/drawingml/2006/main' ||
        tag.uri==='http://purl.oclc.org/ooxml/drawingml/main');
    },tag=>{
      inside=false;
      if (tag.local==='p') words.push(' ');
    },value=>{if(inside)words.push(value);});
    const line=words.join('').replace(/\s+/g,' ').trim();
    if (line && visible) {result.push(line);length+=line.length+1;}
  }
  return result.join('\n').slice(0,maxLength);
}

export async function slideText(content:Buffer,maxLength=5000):Promise<string> {
  try {
    const zip=await fromBufferPromise(content,{strictFileNames:true,validateEntrySizes:true});
    try {return await extract(zip,maxLength);} finally {zip.close();}
  } catch {return '';}
}
