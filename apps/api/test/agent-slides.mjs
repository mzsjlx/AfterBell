import { strToU8, zipSync } from 'fflate';

const rels='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const p='http://schemas.openxmlformats.org/presentationml/2006/main';
const a='http://schemas.openxmlformats.org/drawingml/2006/main';

export function deck(first='电阻与电流',extra={}) {
  const slide=(text,attr='')=>'<p:sld xmlns:p="'+p+'" xmlns:a="'+a+'" '+attr+'>'+
    '<p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>'+text+'</a:t></a:r></a:p>'+
    '</p:txBody></p:sp></p:spTree></p:cSld></p:sld>';
  const parts={
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/></Types>',
    'ppt/presentation.xml':'<p:presentation xmlns:p="'+p+'" xmlns:r="'+rels+'"><p:sldIdLst>'+
      [2,3,1].map(i=>'<p:sldId id="'+(500+i)+'" r:id="rId'+i+'"/>').join('')+'</p:sldIdLst></p:presentation>',
    'ppt/_rels/presentation.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
      [1,2,3,4].map(i=>'<Relationship Id="rId'+i+'" Type="'+rels+'/slide" Target="slides/slide'+i+'.xml"/>').join('')+
      '</Relationships>',
    'ppt/slides/slide1.xml':slide('R &amp; I'),
    'ppt/slides/slide2.xml':slide(first),
    'ppt/slides/slide3.xml':slide('隐藏答案','show="0"'),
    'ppt/slides/slide4.xml':slide('已删除页面'),
    'ppt/notesSlides/notesSlide2.xml':slide('私人备注'),
    ...extra,
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,strToU8(v)]))));
}
