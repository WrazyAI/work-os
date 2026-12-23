/** Serves a filming build, with the made-up data service beside it. Local only. */
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {speechLines} from './otto-fixtures.mjs';

const TYPES={'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.wasm':'application/wasm','.html':'text/html','.mp3':'audio/mpeg'};
/** The otto filming build is compiled to call exactly this address. */
export const FILM_API_PORT=1455;

export async function startFilmServer({appRoot,api=()=>null,port=0,saveDelay=350,slow=()=>1,onRequest=()=>{},onError=()=>{}}){
 const root=resolve(appRoot);
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://film.local');
   if(url.pathname.startsWith('/api/')){
    const service=api();if(!service)throw Error('This film has no data service: '+req.url);
    let raw='';for await(const chunk of req)raw+=chunk;
    const body=raw?JSON.parse(raw):{};onRequest({method:req.method,path:req.url});
    if(url.pathname==='/api/work-os/voice/recap'){
     res.writeHead(200,{'Content-Type':'audio/mpeg','x-work-os-recap-lines':encodeURIComponent(JSON.stringify(speechLines)),'x-work-os-recap-revision':'1','x-work-os-recap-stale':'0'});
     res.end(readFileSync(resolve(root,'voices/warm.mp3')));return;
    }
    const result=service.handle(req.method,req.url,body);
    // Saves take a moment for real, and the app is built around that moment.
    if(req.method!=='GET')await new Promise(r=>setTimeout(r,saveDelay*slow()));
    if(typeof result?.streamText==='string'){
     res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','X-Work-OS-Summary-Source':'otto','Access-Control-Expose-Headers':'X-Work-OS-Summary-Source'});
     for(const word of result.streamText.match(/\S+\s*/g)){res.write(word);await new Promise(r=>setTimeout(r,(result.pace??70)*slow()));}
     res.end();return;
    }
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));return;
   }
   const name=resolve(root,'.'+decodeURIComponent(url.pathname));
   if(name!==root&&!name.startsWith(root+'/')){res.writeHead(403).end();return;}
   const file=extname(name)?name:resolve(root,'index.html');let bytes;
   try{bytes=readFileSync(file);}catch{res.writeHead(404).end();return;}
   res.writeHead(200,{'Content-Type':TYPES[extname(file)]||'application/octet-stream'});res.end(bytes);
  }catch(error){onError(error.message);if(!res.headersSent)res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:error.message}));}
 });
 await new Promise((ok,no)=>{server.once('error',error=>no(error.code==='EADDRINUSE'?Error(`Another capture is already using 127.0.0.1:${port}; stop it before retrying`):error));server.listen(port,'127.0.0.1',ok);});
 return {server,base:`http://127.0.0.1:${server.address().port}`,close:()=>new Promise(ok=>{server.close(ok);server.closeAllConnections?.();})};
}
