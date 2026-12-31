// Fixed-time native captures. No changes to the game API or to a player's save.
// node scripts/capture-4b.mjs dist coverage/realism/after
// VIEWS=sleep,cat WIDTH=1100 HEIGHT=715 JPEG=1 node scripts/capture-4b.mjs
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const views = {
  room: [[-.695,1.52,.607],.487,-.055],
  sleep: [[-.112,.748,-2.323],-.11,-.19],
  cat: [[-.16,.91,-2.28],.048,-.37,3.65],
  overhead: [[-.196,1.05,-2.451],-.14,-.9],
  portrait: [[.21,.78,-2.442],-.88,-.19,16.2],
  profile: [[-.423,.907,-2.389],.73,-.43,3.65],
  awake: [[-.155,.81,-2.215],.09,-.22,15.1],
  track: [[-.2,.843,-2.291],.2,-.31,18],
  curl: [[-.277,.917,-2.077],.084,-.39],
  sill: [[-.555,1.23,-1.47],.335,-.397,3.65],
  night: [[-.253,.912,-2.113],.035,-.357,16.1,{light:0,lamp:0}],
  desk: [[.777,1.58,-.859],.70,-.26],
  keys: [[1.14,1.132,-1.263],.5,-.4],
  seat: [[1.438,1.235,-1.139],.51,-.135],
  crt: [[.777,1.58,-.859],.70,-.26,9.6,{light:0,lamp:0,blinds:1}],
  window: [[-.25,1.5,-2.16],.14,-.08],
  rain: [[-.983,1.123,-1.838],.244,-.385,4.4,{time:6.42}],
  train: [[-.18,1.51,-2.36],.37,-.26,3.65],
  blinds: [[-.72,1.59,.48],.23,.1,9.6,{blinds:1}],
  half: [[-1.6,1.39,1.52],.5,-.05,3.4,{blinds:.5}],
  flash: [[-1.54,1.39,1.52],.5,-.05,9.6,{seed:308,time:14.084}],
  floor: [[-.53,.61,.29],.81,-.45],
  back: [[.16,1.39,-1.57],-2.91,-.25],
  kitchen: [[-2.65,1.49,.38],-1.6,-.42],
  pour: [[-2.65,1.49,.38],-1.6,-.42,9.6,{pour:true}],
  dawn: [[-.695,1.52,.607],.487,-.055,9.6,{dawn:.85}],
  watch: [[-.17,.824,-2.228],0,-.295,3.8],
  watchRight: [[.13343,.824,-2.34569],-.74,-.295,16.2],
  watchAsleep: [[-.17,.824,-2.228],0,-.295,9.6],
  eyes: [[.062,.8,-2.544],-.755,-.16,16.22],
  face: [[.058,.69,-2.505],-.61,-.125,9.6],
  ...JSON.parse(process.env.POSES || '{}'),
};
const width = Number(process.env.WIDTH || 2560), height = Number(process.env.HEIGHT || 1664);
const dpr = Number(process.env.DPR || 1);
const [dir='dist', output='coverage/realism/shots'] = process.argv.slice(2);
const names = process.env.VIEWS ? process.env.VIEWS.split(',') : Object.keys(views);
const result = { width,height,dpr,build:dir,views:{},issues:[] };
await mkdir(output, {recursive:true});
const server = await preview({
  configFile:false, build:{outDir:resolve(dir)}, preview:{host:'127.0.0.1',open:false},
});
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.BROWSER_PATH ? {executablePath:process.env.BROWSER_PATH} : {channel:'msedge'}),
    args:['--enable-webgl','--enable-gpu','--disable-background-networking'],
  });
  const page = await browser.newPage({viewport:{width:width/dpr,height:height/dpr},deviceScaleFactor:dpr});
  page.on('pageerror', err => {console.error(err.message); result.issues.push(err.message);});
  page.on('console', msg => {
    if(msg.type()==='error'|| /INVALID_|GL_INVALID/.test(msg.text())) {
      console.error(msg.text()); result.issues.push(msg.text());
    }
  });
  await page.route('**/assets/index-*.js',async route=>{
    const response=await route.fetch(), code=await response.text(), key='window.__DAEMON_ZERO__={';
    if(!code.includes(key)) throw Error('Missing production handle');
    await route.fulfill({response,body:code.replace(key,'window.qa4b=this,'+key)});
  });
  await page.goto(server.resolvedUrls.local[0]+'?touch=0',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.qa4b?.world.gpu?.terminal.w,null,{timeout:45000});
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.body.dataset.scene==='room');
  result.info = await page.evaluate(async () => {
    const app=window.qa4b, world=app.world, gpu=world.gpu, gl=gpu.g;
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    for (const image of [gpu.programs.coat,gpu.programs.groom,gpu.programs.walnut]) if(image) await image.decode();
    for(let i=0;i<30;i++) await new Promise(requestAnimationFrame);
    window.requestAnimationFrame=()=>0;
    gpu.runoff.dispose();
    const n=world.g.night, s=world.s, f=world.f;
    app.cursorVisible=true;
    app.tubeDamage.invalidate();
    app.renderMonitor(app.renderer.gridGL,2400,true);
    const hud={changed:true,pixels:document.createElement('canvas')};
    window.capture4b=({pose,rail,opt,format,warm})=>{
      const {time=3.5,seed=1830,blinds=0,light=1,lamp=1,dawn=0,pour=false,scale=1,aa='fxaa'}=opt;
      // Reconstruct the same unladen pose the movement code supplies.
      // In particular a direct cut from spawn must not leave the pouring
      // sleeve stretched all the way across the apartment.
      const sin=Math.sin(pose.yaw),cos=Math.cos(pose.yaw);
      const elbow=[pose.eye[0]+.337*cos-.04*sin,pose.eye[1]-.44,pose.eye[2]+.04*cos+.337*sin];
      // Plant both feet at the new camera and start the fan at the
      // requested world time. Shots must agree in any capture order.
      f.body?.advance(pose,.25,0,0,1,false);
      if(f.fan) {
        f.fan.on=opt.fan??true;
        f.fan.speed=f.fan.button=Number(f.fan.on);
        f.fan.travel=f.fan.angle=0;
        f.fan.advance(Math.max(0,time-warm/60),true);
      }
      if(f.projector) {
        const lens=f.projector.lens;
        if(lens){
          lens.reset();
          if(opt.framing){
            lens.move(opt.framing[0],opt.framing[1]);
            lens.setting[2]=opt.framing[2];
          }
          lens.update(time,true);
        }
        f.projector.advance(time,false,false);
        if(opt.project)f.projector.toggle(time-(opt.lanternAge??3));
      }
      for(let i=1-warm;i<=0;i++) {
        Object.assign(s,{seed,time:time+i/60,rail:rail+i/60,antialias:aa,blinds,
          lamp:!!lamp,cup:'counter',spill:opt.spill??null,poured:pour?time-(opt.pourAge??.9):-300,
          brew:pour?time-7-(opt.pourAge??.9):opt.brewed?time-8:-1,sips:pour?4:0});
        f.storm.advance(seed,s.time,false);
        if(opt.project) f.projector.advance(s.time,true,false);
        f.fan?.advance(1/60,true);
        f.body?.advance(pose,1/60,0,0,1,false);
        f.beamHand?.advance(pose,s.time,1/60,gl.drawingBufferWidth/gl.drawingBufferHeight,
          true,!!opt.hand,!!opt.project,!!opt.hand,opt.hand==='ears');
        Object.assign(f,{pose,scale,slats:blinds,peek:0,visitor:opt.visitor||0,elbow,since:4,slide:0,swivel:0,focus:0,
          roomLight:light,lamp,dawn,wipe:opt.wipe||0,patch:opt.patch||[0,0,0]});
        gpu.draw(n,s,f,hud);
        hud.changed=false;
      }
      const error=gl.getError();
      if(error) throw Error('WebGL '+error);
      if(aa==='fxaa' && scale===1 && (gpu.scene.w!==gl.drawingBufferWidth || gpu.scene.h!==gl.drawingBufferHeight))
        throw Error('Native resolution mismatch');
      return gl.canvas.toDataURL(format,.94);
    };
    return {prepared:gpu.prepared,renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      w:gl.drawingBufferWidth,h:gl.drawingBufferHeight};
  });
  console.log(result.info);
  if(result.info.w!==width || result.info.h!==height || /swiftshader|llvmpipe/i.test(result.info.renderer))
    throw Error('Unexpected framebuffer or renderer');
  for(const name of names) {
    if(!Object.hasOwn(views,name) || !/^[a-z0-9_-]+$/i.test(name)) throw Error('Invalid capture name '+name);
    const [eye,yaw,pitch,rail=9.6,opt={}] = views[name];
    const format = process.env.JPEG ? 'image/jpeg' : 'image/png';
    const shot={pose:{eye,yaw,pitch},rail,opt,format,warm:Number(process.env.WARM||24)};
    const data=await page.evaluate(shot=>window.capture4b(shot),shot);
    const file=name+(format==='image/png'?'.png':'.jpg');
    await writeFile(join(output,file),Buffer.from(data.split(',')[1],'base64'));
    result.views[name]=shot;
    console.log(file);
  }
  if(result.issues.length) process.exitCode=1;
} finally {
  await browser?.close();
  await server.close();
  await writeFile(join(output,'captures.json'),JSON.stringify(result,null,2));
}
