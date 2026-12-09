import http from "node:http";

const PORT = Number(process.env.PORT || 10000);
const API_KEY = process.env.GEMINI_API_KEY;
const MAGIC_HOUR_API_KEY = process.env.MAGIC_HOUR_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "https://sheru-ai-video-power.onrender.com";

function send(res, status, data) {
  res.writeHead(status, {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((resolve,reject)=>{
    let body="";
    req.on("data", chunk=>{ body+=chunk; if(body.length>16000){ reject(new Error("Request too large")); req.destroy(); }});
    req.on("end",()=>{ try { resolve(JSON.parse(body||"{}")); } catch { reject(new Error("Invalid JSON")); }});
    req.on("error",reject);
  });
}
async function callGemini(prompt) {
  const url = "https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(MODEL)+":generateContent";
  const response = await fetch(url,{
    method:"POST",
    headers:{"Content-Type":"application/json","x-goog-api-key":API_KEY},
    body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",temperature:0.7}}),
    signal:AbortSignal.timeout(90000)
  });
  const data = await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data?.error?.message || "Gemini request failed ("+response.status+")");
  const text = data?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("\n") || "";
  if(!text) throw new Error("Gemini returned an empty response.");
  try { return JSON.parse(text); }
  catch { return JSON.parse(text.replace(/^\s*```json\s*/i,"").replace(/\s*```\s*$/,"")); }
}
async function main(req,res) {
  const origin=req.headers.origin||"";
  if(origin && origin!==ALLOWED_ORIGIN){ send(res,403,{error:"This website origin is not allowed."}); return; }
  res.setHeader("Access-Control-Allow-Origin",ALLOWED_ORIGIN);
  res.setHeader("Vary","Origin");
  res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","Content-Type");
  if(req.method==="OPTIONS"){ res.writeHead(204); res.end(); return; }
  const path=new URL(req.url,"http://localhost").pathname;
  if(req.method==="GET" && path==="/api/health"){
    send(res,200,{ok:true,service:"SHERU AI VIDEO STUDIO",geminiConfigured:Boolean(API_KEY),videoConfigured:Boolean(MAGIC_HOUR_API_KEY),model:MODEL,agents:1});
    return;
  }
  if(req.method==="POST" && path==="/api/create-ai-video"){
    if(!MAGIC_HOUR_API_KEY){ send(res,503,{error:"Magic Hour is not connected. Add MAGIC_HOUR_API_KEY in Render Environment settings."}); return; }
    let input;
    try { input=await readBody(req); } catch(e) { send(res,400,{error:e.message}); return; }
    const prompt=String(input.prompt||"").trim().slice(0,1800);
    if(prompt.length<10){ send(res,400,{error:"A detailed video prompt is required."}); return; }
    const seconds=Math.min(10,Math.max(3,Number(input.seconds)||5));
    const aspect=String(input.aspect_ratio||"9:16")==="16:9"?"16:9":"9:16";
    try {
      const response=await fetch("https://api.magichour.ai/v1/text-to-video",{
        method:"POST",
        headers:{"Authorization":"Bearer "+MAGIC_HOUR_API_KEY,"Content-Type":"application/json","Accept":"application/json"},
        body:JSON.stringify({end_seconds:seconds,aspect_ratio:aspect,style:{prompt},name:"SHERU AI generated video",model:"ltx-2.5",resolution:"480p",audio:true}),
        signal:AbortSignal.timeout(60000)
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(data?.message||data?.error?.message||("Magic Hour request failed ("+response.status+"). Check API credits and key permissions."));
      if(!data.id) throw new Error("Magic Hour did not return a video project ID.");
      send(res,202,{ok:true,id:data.id,status:"queued",credits_charged:data.credits_charged??null,message:"Video generation queued."});
    } catch(e) { send(res,502,{error:"Video generation could not start: "+e.message}); }
    return;
  }
  if(req.method==="GET" && path.startsWith("/api/ai-video-status/")){
    if(!MAGIC_HOUR_API_KEY){ send(res,503,{error:"Magic Hour is not connected."}); return; }
    const id=path.slice("/api/ai-video-status/".length);
    if(!/^[A-Za-z0-9_-]{5,100}$/.test(id)){ send(res,400,{error:"Invalid video project ID."}); return; }
    try {
      const response=await fetch("https://api.magichour.ai/v1/video-projects/"+encodeURIComponent(id),{
        headers:{"Authorization":"Bearer "+MAGIC_HOUR_API_KEY,"Accept":"application/json"},
        signal:AbortSignal.timeout(30000)
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(data?.message||data?.error?.message||("Status check failed ("+response.status+")."));
      const downloads=Array.isArray(data.downloads)?data.downloads:[];
      const download=data.download?.url||downloads[0]?.url||null;
      send(res,200,{ok:true,id:data.id,status:data.status||"queued",download,error:data.error?.message||null,credits_charged:data.credits_charged??null});
    } catch(e) { send(res,502,{error:"Could not check video status: "+e.message}); }
    return;
  }
  if(req.method!=="POST" || path!=="/api/create-video-plan"){ send(res,404,{error:"Route not found"}); return; }
  if(!API_KEY){ send(res,503,{error:"Gemini is not connected. Add GEMINI_API_KEY in Render Environment settings."}); return; }
  let input;
  try { input=await readBody(req); } catch(e) { send(res,400,{error:e.message}); return; }
  const topic=String(input.topic||"").trim().slice(0,1200);
  if(topic.length<3){ send(res,400,{error:"Enter a video topic with at least 3 characters."}); return; }
  const brief={
    topic,
    format:String(input.format||"YouTube Short · 9:16").slice(0,60),
    duration:String(input.duration||"30–60 seconds").slice(0,40),
    language:String(input.language||"English").slice(0,40),
    style:String(input.style||"Cinematic").slice(0,60),
    audience:String(input.audience||"General viewers").slice(0,120)
  };
  const prompt = `You are SHERU AI, one expert video-creator agent. Create a practical, ready-to-produce YouTube video package from this brief: ${JSON.stringify(brief)}.
Return ONLY valid JSON with this schema:
{
 "concept":"short concept",
 "hook":"opening hook",
 "script":"complete narration in requested language",
 "scenes":[{"time":"time range","visual":"what viewers see","voiceover":"spoken line","caption":"short on-screen caption","video_prompt":"detailed visual generation prompt"}],
 "title":"YouTube title",
 "description":"YouTube description",
 "hashtags":["#tag1","#tag2"],
 "thumbnail":"thumbnail design prompt",
 "production_notes":["note1","note2"],
 "fact_check":["claims to verify before publishing"]
}
Make scene count and script length suitable for requested duration. Use clear, natural language. Keep facts cautious and do not invent sources, statistics, quotes, or claims. The output is a production plan, not an MP4 file.`;
  try {
    const result=await callGemini(prompt);
    send(res,200,{ok:true,brief,result,notice:"SHERU AI completed your video plan. This is a script and production package; MP4 rendering and YouTube upload are separate steps."});
  } catch(e) {
    send(res,502,{error:"SHERU AI could not finish: "+e.message});
  }
}
http.createServer((req,res)=>main(req,res).catch(e=>send(res,500,{error:"Server error: "+e.message}))).listen(PORT,"0.0.0.0",()=>console.log("SHERU AI VIDEO STUDIO listening on "+PORT));
