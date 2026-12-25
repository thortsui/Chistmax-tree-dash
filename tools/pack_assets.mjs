// 從素材庫「../3D Model」挑出這個遊戲要用的模型，簡化後打包成 assets/models.js
// 用法：node tools/pack_assets.mjs
// 打包成 .js（base64）是為了直接點兩下 index.html 也能載入，不需要架伺服器。
import fs from 'fs'; import path from 'path'; import {createRequire} from 'module'; import {pathToFileURL} from 'url';
const ROOT=path.resolve(import.meta.dirname,'..'),LIB=path.resolve(ROOT,'../3D Model'),req=createRequire(LIB+'/tools/package.json');
const imp=async n=>{try{return await import(pathToFileURL(req.resolve(n)))}catch(e){const d=LIB+'/tools/node_modules/'+n,p=JSON.parse(fs.readFileSync(d+'/package.json'));return import(pathToFileURL(path.join(d,p.module||p.exports?.default||p.exports?.['.']?.default||p.main)))}};
const {NodeIO}=await imp('@gltf-transform/core'),{ALL_EXTENSIONS}=await imp('@gltf-transform/extensions'),F=await imp('@gltf-transform/functions'),D=await imp('draco3dgltf');
const draco=D.default||D;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco.createDecoderModule()});
// meshoptimizer 不在素材庫裡，請另外 npm i meshoptimizer@0.22，並用環境變數 MESHOPT 指向它的資料夾
const M=createRequire(process.env.MESHOPT+'/package.json'),{MeshoptSimplifier,MeshoptEncoder}=M('meshoptimizer');
await MeshoptSimplifier.ready;await MeshoptEncoder.ready;
io.registerDependencies({'meshopt.encoder':MeshoptEncoder});
// 名稱: [來源, 是否合併成單一材質（角色數量多，減少繪製次數）]
const LIST={santa:['xmas/xm_santa',1],elf:['xmas/xm_elf',1],snowman:['xmas/xm_snowman',1],reindeer:['xmas/xm_reindeer',1],sleigh:['xmas/xm_sleigh',1],
  fireplace:['xmas/xm_fireplace',0],clock:['furniture/fu_grandfather_clock',0],bookcase:['furniture/fu_bookcase',0],sofa:['furniture/fu_sofa_three',0],armchair:['state_home/armchair_new',0],
  cedar:['nature/na_cedar_snow',1],wreath:['xmas/xm_wreath',0],poinsettia:['xmas/xm_poinsettia',0],train:['xmas/xm_train',0]};
const out={};let sum=0;
for(const [k,[src,one]] of Object.entries(LIST)){
  const d=await io.read(`${LIB}/glb/${src}.glb`);
  d.getRoot().listExtensionsUsed().filter(e=>/draco/.test(e.extensionName)).forEach(e=>e.dispose());
  for(const m of d.getRoot().listMeshes()){
    const ps=m.listPrimitives();
    if(one&&ps.length>1){
      const mats=ps.map(p=>p.getMaterial()),keep=mats.find(x=>x.getName()==='clay')||mats[0];
      for(const p of ps){ // 沒有頂點色的零件補上材質顏色
        const n=p.getAttribute('POSITION').getCount(),c=p.getMaterial().getBaseColorFactor();
        if(!p.getAttribute('COLOR_0')){const a=new Float32Array(n*4);for(let i=0;i<n;i++)a.set(c,i*4);p.setAttribute('COLOR_0',d.createAccessor().setType('VEC4').setArray(a).setBuffer(d.getRoot().listBuffers()[0]))}
        for(const s of p.listSemantics())if(!ps.every(q=>q.getAttribute(s)))console.log(k,'缺屬性',s);
        p.setMaterial(keep);
      }
      const types=new Set(ps.map(p=>p.listSemantics().map(s=>s+p.getAttribute(s).getType()+p.getAttribute(s).getComponentType()+p.getAttribute(s).getNormalized()).join()));
      if(types.size>1)console.log(k,[...types]);
      const j=F.joinPrimitives(ps);ps.forEach(p=>m.removePrimitive(p));m.addPrimitive(j);
    }
  }
  await d.transform(F.weld(),F.simplify({simplifier:MeshoptSimplifier,ratio:one?.42:.45,error:.006}),F.prune(),
    F.meshopt({encoder:MeshoptEncoder,level:'medium',quantizeTexcoord:12}));
  const b=Buffer.from(await io.writeBinary(d));out[k]=b.toString('base64');sum+=b.length;
  const tri=d.getRoot().listMeshes().flatMap(m=>m.listPrimitives()).reduce((s,p)=>s+(p.getIndices()?.getCount()||0)/3,0);
  console.log(k,(b.length/1024|0)+' KB',tri+' 面',d.getRoot().listMeshes()[0].listPrimitives().length+' 材質', d.getRoot().listExtensionsUsed().map(e=>e.extensionName).join(), d.getRoot().listNodes().filter(n=>n.getRotation().some((v,i)=>i<3&&Math.abs(v)>.01)).length+' 個節點有旋轉');
}
fs.writeFileSync(ROOT+'/assets/models.js','window.MODEL_DATA='+JSON.stringify(out)+';\n');console.log('合計',(sum/1048576).toFixed(2),'MB');
