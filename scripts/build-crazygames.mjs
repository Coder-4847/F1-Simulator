// Builds dist/crazygames/ and dist/apex-formula-crazygames.zip. Uses only Node.
import {cp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {crc32,deflateRawSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const root=fileURLToPath(new URL('..',import.meta.url)),out=join(root,'dist','crazygames');
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const name of ['src','vendor','fonts','style.css'])await cp(join(root,name),join(out,name),{recursive:true});
const page=await readFile(join(root,'index.html'),'utf8'),tag='  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n</head>';
if(!page.includes('</head>'))throw Error('index.html has no </head>');await writeFile(join(out,'index.html'),page.replace('</head>',tag));
const files=(await readdir(out,{recursive:true,withFileTypes:true})).filter(f=>f.isFile()).map(f=>join(f.parentPath||f.path,f.name)).sort();
// Remote files would break the offline build and the portal's rules.
for(const f of files.filter(f=>/\.(css|html|js)$/.test(f)&&!f.includes('/vendor/'))){const text=(await readFile(f,'utf8')).replace(tag,'');if(/@import|fonts\.googleapis|(?:src|href)="(?:https?:)?\//.test(text))throw Error('Absolute or remote file reference in '+f);}
const u16=n=>{const b=Buffer.alloc(2);b.writeUInt16LE(n);return b;},u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n>>>0);return b;},body=[],directory=[];let offset=0,total=0;
for(const f of files){
  const data=await readFile(f),packed=deflateRawSync(data,{level:9}),name=Buffer.from(f.slice(out.length+1).replaceAll('\\','/'));total+=data.length;
  // Fixed date (1 January 2026) so the same source always gives the same archive.
  const head=Buffer.concat([u16(20),u16(0x800),u16(8),u16(0),u16((46<<9)|(1<<5)|1),u32(crc32(data)),u32(packed.length),u32(data.length),u16(name.length),u16(0)]);
  body.push(u32(0x04034b50),head,name,packed);directory.push(u32(0x02014b50),u16(20),head,u16(0),u16(0),u16(0),u32(0),u32(offset),name);offset+=30+name.length+packed.length;
}
const index=Buffer.concat(directory),zip=Buffer.concat([...body,index,u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(index.length),u32(offset),u16(0)]);
await writeFile(join(root,'dist','apex-formula-crazygames.zip'),zip);
if(total>20e6)throw Error('The build is over 20 MB');
console.log(`dist/apex-formula-crazygames.zip: ${files.length} files, ${(total/1e6).toFixed(2)} MB unpacked, ${(zip.length/1e6).toFixed(2)} MB zipped`);
