import http from "node:http";

const PORT = Number(process.env.PORT || 10000);
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "https://sheru-ai-video-power.onrender.com";
const agents = [
 {department:"Research & Strategy",members:["Topic Researcher","Trend Analyst","Audience Planner","Competitor Researcher","Fact Checker"],task:"Research the subject from general knowledge, identify audience needs, suggest a compelling angle, list factual claims that need verification, and avoid inventing statistics or sources."},
 {department:"Script & Story",members:["Hook Writer","Script Writer","Story Architect","Dialogue Editor","SEO Planner"],task:"Create a compelling opening, a complete narration script appropriate to the requested duration and language, a clear story arc, natural spoken wording, and topic keywords."},
 {department:"Video Production",members:["Scene Planner","Visual Prompt Designer","Video Generation Operator","Voiceover Director","Sound Designer"],task:"Turn the script into a sequence of visual scenes with detailed text-to-video prompts, camera/motion guidance, voice direction and sound design notes. Keep each scene visually producible."},
 {department:"Editing & Design",members:["Video Editor","Caption Creator","Thumbnail Designer","Brand Designer","Quality Reviewer"],task:"Give a practical edit plan, caption treatment, thumbnail concept and on-screen text, consistent visual branding, and a quality/safety review checklist."},
 {department:"YouTube Growth",members:["Title Optimizer","Description Writer","Hashtag Planner","Publishing Scheduler","Channel Analyst"],task:"Create a truthful clickable title, description, relevant hashtags, suggested upload checklist and audience-retention suggestions. Do not promise views or earnings."}
];

function send(res,status,data){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(data));}
function readBody(req){return new Promise((resolve,reject)=>{let body="";req.on("data",c=>{body+=c;if(body.length>12000){reject(new Error("Request too large"));req.destroy();}});req.on("end",()=>{try{resolve(JSON.parse(body||"{}"));}catch{reject(new Error("Invalid JSON"));}});req.on("error",reject);});}
async function callGemini(prompt){
 const url="https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(MODEL)+":generateContent";
 const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":API_KEY},body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",temperature:0.7}}),signal:AbortSignal.timeout(90000)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok){const message=data?.error?.message||"Gemini request failed ("+response.status+")";throw new Error(message);}
 const text=data?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("\n")||"";
 if(!text)throw new Error("Gemini returned an empty response.");
 try{return JSON.parse(text);}catch{const cleaned=text.replace(/^\s*```json\s*/i,"").replace(/\s*```\s*$/,"");return JSON.parse(cleaned);}
}
async function main(req,res){
 const origin=req.headers.origin||"";
 if(origin && origin!==ALLOWED_ORIGIN){send(res,403,{error:"This website origin is not allowed."});return;}
 res.setHeader("Access-Control-Allow-Origin",ALLOWED_ORIGIN);
 res.setHeader("Vary","Origin");
 res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");
 res.setHeader("Access-Control-Allow-Headers","Content-Type");
 if(req.method==="OPTIONS"){res.writeHead(204);res.end();return;}
 const path=new URL(req.url,"http://localhost").pathname;
 if(req.method==="GET" && path==="/api/health"){send(res,200,{ok:true,service:"SHERU AI VIDEO ENGINE",geminiConfigured:Boolean(API_KEY),model:MODEL,departments:5,agents:25});return;}
 if(req.method!=="POST" || path!=="/api/create-plan"){send(res,404,{error:"Route not found"});return;}
 if(!API_KEY){send(res,503,{error:"Gemini is not connected yet. Add GEMINI_API_KEY in the Render web-service environment settings."});return;}
 let input;try{input=await readBody(req);}catch(e){send(res,400,{error:e.message});return;}
 const topic=String(input.topic||"").trim().slice(0,1200);
 if(topic.length<3){send(res,400,{error:"Enter a video subject with at least 3 characters."});return;}
 const brief={topic,format:String(input.format||"YouTube Short · 9:16").slice(0,60),duration:String(input.duration||"30–60 seconds").slice(0,40),language:String(input.language||"English").slice(0,40),style:String(input.style||"Cinematic realistic").slice(0,60),audience:String(input.audience||"General viewers").slice(0,120)};
 const outputs=[];
 try{
   for(const team of agents){
     const prompt="You are a coordinated department of five specialist AI agents inside SHERU AI VIDEO POWER. Each named specialist must make a distinct contribution; do not merely repeat the same answer.\nSUBJECT BRIEF: "+JSON.stringify(brief)+"\nDEPARTMENT: "+team.department+"\nFIVE SPECIALISTS: "+team.members.join(", ")+"\nDEPARTMENT MISSION: "+team.task+"\nReturn ONLY valid JSON with this exact shape: {\"department\":string,\"contributions\":[{\"agent\":string,\"output\":string}],\"deliverable\":string}. Include exactly five contributions, one per specialist, and a useful detailed department deliverable. Respect the requested language for the actual script and viewer-facing text. Do not fabricate sources, data, or real-world claims; mark facts needing verification.";
     const result=await callGemini(prompt);
     outputs.push({department:team.department,contributions:Array.isArray(result.contributions)?result.contributions:[],deliverable:String(result.deliverable||""),agentCount:5});
   }
   send(res,200,{ok:true,brief,agentCount:25,departments:outputs,notice:"AI production plan generated by five coordinated Gemini department runs. This creates scripts and production instructions, not a rendered MP4. Video rendering and YouTube upload require separate integrations."});
 }catch(e){send(res,502,{error:"AI team could not finish: "+e.message,completedDepartments:outputs.map(x=>x.department)});}
}
http.createServer((req,res)=>main(req,res).catch(e=>send(res,500,{error:"Server error: "+e.message}))).listen(PORT,"0.0.0.0",()=>console.log("SHERU AI VIDEO ENGINE listening on "+PORT));
