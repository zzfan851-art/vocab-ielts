import {execFileSync} from "node:child_process";
import {lstatSync,readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";

export function checkFile(root,path){
  if(/[\r\n*?[\]]|^-|(^|[\\/])(?:\.github-deploy-key[^/\\]*|\.env[^/\\]*|\.ssh|id_(?:rsa|ed25519|ecdsa).*|ops-state\.json|opsstatus\.json|OPS-STATUS\.md|logs|backups|.*\.(?:key|pem|p12|pfx|zip))($|[\\/])/i.test(path))
    throw Error("Unsafe package path: "+path);
  let file=root;
  for(const part of path.split(/[\\/]/)){
    file=join(file,part);
    if(lstatSync(file).isSymbolicLink())throw Error("Symlink: "+path);
  }
  if(!lstatSync(file).isFile()||/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(readFileSync(file,"latin1")))
    throw Error("Unsafe package file: "+path);
}
export function sourceFiles(root){
  const files=execFileSync("git",["ls-files","-z"],{cwd:root,encoding:"utf8"}).split("\0").filter(Boolean);
  for(const file of files)checkFile(root,file);
  return files;
}
export function checkDist(root,dir=""){
  for(const entry of readdirSync(join(root,dir),{withFileTypes:true})){
    const file=join(dir,entry.name);
    if(entry.isDirectory())checkDist(root,file);
    else checkFile(root,file);
  }
}
