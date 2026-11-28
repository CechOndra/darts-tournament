import { createRequire } from "module";
const require = createRequire("/home/claude/pkg/");
const esbuild = require("esbuild"); import fs from "fs";
const r = await esbuild.build({ entryPoints:["main.js"], bundle:true, minify:true, write:false, outdir:"out", format:"iife",
  loader:{".woff2":"dataurl",".json":"json"}, nodePaths:["/home/claude/pkg/node_modules"], logLevel:"warning" });
let js="", css="";
for (const f of r.outputFiles) { if (f.path.endsWith(".js")) js=f.text; if (f.path.endsWith(".css")) css=f.text; }
const t = fs.readFileSync("page.html","utf8");
fs.writeFileSync("looks-preview.html", t.replace("/*CSS*/",()=>css).replace("/*JS*/",()=>js.replace(/<\/script/g,"<\\/script")));
console.log("ok", (fs.statSync("looks-preview.html").size/1e3).toFixed(0),"KB");
