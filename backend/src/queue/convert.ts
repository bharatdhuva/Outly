import { execFile } from "node:child_process";

// Only fixed arguments reach the container runtime. The document is stdin.
export function convert(source:string, kind:string): Promise<string> {
  if (process.env.PDF_CONVERTER !== "true" || !["docx","tex","ocr"].includes(kind))
    throw new Error("Converter disabled");
  return new Promise((resolve,reject)=>{
    const child=execFile("docker",["run","--rm","--pull=never","-i","--network=none",
      "--read-only","--tmpfs","/tmp:rw,noexec,nosuid,size=128m,mode=1777",
      "--cap-drop=ALL","--security-opt=no-new-privileges","--pids-limit=90",
      "--memory=512m","--cpus=1","--user=65534:65534","outly-converter:1",kind],
      {timeout:30000,maxBuffer:3145728,encoding:"buffer",windowsHide:true},(error,out)=>{
        if(error || out.subarray(0,5).toString()!=="%PDF-") reject(new Error("Conversion failed"));
        else resolve(out.toString("base64"));
      });
    child.stdin?.on("error",reject);
    child.stdin?.end(Buffer.from(source,"base64"));
  });
}
