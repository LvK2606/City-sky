import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('Web/wwwroot/vendor',{recursive:true});
await copyFile('node_modules/babylonjs/babylon.js','Web/wwwroot/vendor/babylon.js');