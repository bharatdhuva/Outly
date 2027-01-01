import { test, expect } from "@playwright/test";
import { preview } from "vite";
import { execFileSync } from "node:child_process";

test.use({channel:"chrome"});
let server: Awaited<ReturnType<typeof preview>>;
test.beforeAll(async()=>{server=await preview({preview:{host:"127.0.0.1",port:4198,strictPort:true}})});
test.afterAll(async()=>{await server?.close()});
for (const width of [1280,390]) test("PDF review at "+width,async({page})=>{
  const row=JSON.parse(execFileSync(process.env.REVIEW_PYTHON || "python",["-c",`
from app.services.pdf_review import *
with pdf.open() as doc:
    doc.new_page().insert_text((40, 50), "Built a Python application using MongoDB")
    source=base64.b64encode(doc.tobytes()).decode()
jd="Software development requires Python and MongoDB."
_, lines=inspect_pdf(source)
output, changes, _=render(source,lines,list(job_edits(lines,jd)),True)
assert changes and output != source
print(json.dumps(dict(source=source, pdf=output, jd=jd, name="Review fixture", status="ready",
    highlights=changes, keywords=keyword_marks(output,jd,["Python", "MongoDB"]))))
`],{cwd:"../python-ats"}).toString());
  await page.setViewportSize({width,height:850});
  await page.addInitScript(()=>localStorage.setItem("outly_token","fixture"));
  let failed=true, needsRefresh=true;
  await page.route("**/api/**",async route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith("/reviews"))return route.fulfill({json:[{_id:"fixture",name:row.name,createdAt:new Date().toISOString(),status:"ready"}]});
    if(url.pathname.endsWith("/formats"))return route.fulfill({json:{converter:false}});
    if(url.pathname.includes("/reviews/")){
      if(url.pathname.endsWith("/retry") && route.request().method()==="POST"){
        failed=false;
        return route.fulfill({status:202,json:{id:"fixture"}});
      }
      if(failed)return route.fulfill({json:{status:"failed",canRetry:true,name:row.name}});
      if(url.pathname.endsWith("/refresh")){
        needsRefresh=false;
        return route.fulfill({status:202,json:{ok:true}});
      }
      if(needsRefresh)return route.fulfill({json:{status:"refresh"}});
      return route.fulfill({json:url.search?{source:row.source}:row});
    }
    return route.fulfill({json:url.pathname.endsWith("/auth/me")?{user:{id:"fixture",email:"test@example.org",plan:"pro"}}:[]});
  });
  page.on("pageerror",err=>console.log(err.message));
  await page.goto("http://127.0.0.1:4198/resume-tailor");
  await page.getByText(/PDF review history/).click();
  await page.getByRole("button",{name:/Review fixture/}).click();
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await button("Retry PDF review").click();
  const right=page.getByRole("region",{name:"Tailored resume"});
  await expect(button("Job description")).toHaveAttribute("aria-pressed","true");
  await expect(right.locator("mark[data-edit]").first()).toBeVisible();
  await expect(right.locator("mark[data-keyword=python]")).toBeVisible();
  await button("Python").click();
  await expect(page.getByText(/Job match/)).toHaveCount(0);
  await button("Original").click();
  await expect(page.locator("canvas")).toHaveCount(2);
  await expect(page.getByRole("region",{name:"Reference"}).locator("mark")).toHaveCount(0);
  await expect(right.locator("mark[data-keyword=python]")).toBeHidden();
  await expect(right.locator("mark[data-edit]").first()).toBeVisible();
  await page.reload();
  await expect(button("Job description")).toHaveAttribute("aria-pressed","true");
  const download=page.waitForEvent("download");
  await button("Download tailored PDF").click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
});
