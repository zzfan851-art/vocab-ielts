import { readFileSync } from "node:fs";

// Only read fields from the known template. Never execute the old config file.
export function readCloudConfig(filename) {
  const input=readFileSync(filename,"utf8");
  function read(name) {
    const match=input.match(new RegExp(`^\\s*${name}\\s*:\\s*(["'])([^"'\\r\\n]*)\\1`,"m"));
    return match?.[2]?.trim()||"";
  }
  const url=read("url"),anonKey=read("anonKey");
  let parsed;
  try{parsed=new URL(url);}catch{throw new Error("项目地址未填写或无效。请使用旧项目中已配置的 supabase-config.js。");}
  if(parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.search||parsed.hash)throw new Error("项目地址必须是无凭据的 HTTPS URL。");
  let isPublic=/^sb_publishable_[A-Za-z0-9_-]+$/.test(anonKey);
  if(!isPublic&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(anonKey)){
    try{isPublic=JSON.parse(Buffer.from(anonKey.split(".")[1],"base64url").toString("utf8")).role==="anon";}catch{}
  }
  if(!isPublic)throw new Error("只允许 Supabase anon 或 publishable key；请勿使用 service_role 或 secret key。");
  return {url,anonKey};
}
