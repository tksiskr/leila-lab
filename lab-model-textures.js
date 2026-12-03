// Use ordered RGBA uploads for the two main GLBs on iOS/iPadOS WebKit.
// The ordinary GLTFLoader path is untouched on other platforms.
export function isIOSModelRenderer(nav=globalThis.navigator){
  return /iPhone|iPad|iPod/.test(nav?.userAgent??'')||
    (/Macintosh|MacIntel/.test((nav?.userAgent??'')+' '+(nav?.platform??''))&&(nav?.maxTouchPoints??0)>1);
}

export function texturePixels(image,cap,canvas=document.createElement('canvas')){
  const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
  if(!(w>0&&h>0))throw new Error('Model texture has no readable size');
  const ratio=Math.min(1,cap/Math.max(w,h));
  canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
  try{
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw new Error('Model texture 2D decoder unavailable');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const {data,width,height}=ctx.getImageData(0,0,canvas.width,canvas.height);
    // Reject a failed upload image (either transparent or opaque black). All
    // six known model maps contain nonzero detail well above this threshold.
    let detail=false;
    for(let y=0;y<height&&!detail;y+=Math.max(1,Math.floor(height/61))){
      for(let x=0;x<width;x+=Math.max(1,Math.floor(width/61))){
        const i=(y*width+x)*4;
        if(data[i+3]>127&&(data[i]>8||data[i+1]>8||data[i+2]>8)){detail=true;break;}
      }
    }
    if(!detail)throw new Error('Model texture decoded blank');
    return {pixels:new Uint8Array(data.buffer,data.byteOffset,data.byteLength),width,height};
  }finally{
    // Do not retain a second GPU/2D backing store on memory-limited iOS devices.
    canvas.width=canvas.height=1;
  }
}

export function makeModelLoader(T,GLTFLoader,compatible=isIOSModelRenderer()){
  const loader=new GLTFLoader();
  if(!compatible)return loader;
  loader.register(parser=>{
    const original=parser.loadImageSource.bind(parser), html=new T.ImageLoader(parser.options.manager);
    html.setCrossOrigin(parser.options.crossOrigin);
    const colorSources=new Set((parser.json.materials??[]).map(m=>
      parser.json.textures?.[m.pbrMetallicRoughness?.baseColorTexture?.index]?.source));
    // Resize and read one map at a time to avoid concurrent 4K canvas copies.
    let work=Promise.resolve();
    function byPixels(cap){
      return {load(url,onLoad,onProgress,onError){
        html.load(url,image=>{
          const decode=async ()=>{
            let rgba;
            try{rgba=texturePixels(image,cap);}
            catch(first){
              // A black or empty canvas can be transient after app resume.
              await new Promise(resolve=>setTimeout(resolve,32));
              rgba=texturePixels(image,Math.min(cap,1024));
            }
            const texture=new T.DataTexture(rgba.pixels,rgba.width,rgba.height,T.RGBAFormat,T.UnsignedByteType);
            texture.generateMipmaps=true;
            texture.needsUpdate=true;
            return texture;
          };
          const result=work.then(decode);
          work=result.catch(()=>{});
          result.then(onLoad,onError);
        },onProgress,onError);
      }};
    }
    const albedo=byPixels(2048), lighting=byPixels(1024);
    parser.loadImageSource=(index,fallback)=>original(index,
      ['image/jpeg','image/png'].includes(parser.json.images?.[index]?.mimeType)?
        (colorSources.has(index)?albedo:lighting):fallback);
    return {name:'LEILA_model_texture_compat',afterRoot({scene}){
      let hasColor=false;
      scene.traverse(o=>{
        if(!o.isMesh)return;
        for(const m of [].concat(o.material??[]))if(m.map)hasColor=true;
      });
      // A glTF material with a missing base map is not a successful character load.
      if(!hasColor&&colorSources.size>0&&[...colorSources].some(Number.isInteger))
        throw new Error('モデルの色を読み込めません。再読み込みしてください。');
    }};
  });
  return loader;
}
