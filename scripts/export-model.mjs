import {mkdir,writeFile} from 'node:fs/promises';
import {carMesh,carFiles} from '../src/car-model.js';
import {defaultState} from '../src/core.js';
const faces=carMesh(defaultState().car),{obj,mtl}=carFiles(faces);
await mkdir(new URL('../assets/',import.meta.url),{recursive:true});
await writeFile(new URL('../assets/apex-v26.obj',import.meta.url),obj);
await writeFile(new URL('../assets/apex-v26.mtl',import.meta.url),mtl);
console.log(`Exported ${faces.length} triangles to assets/apex-v26.obj and apex-v26.mtl`);
