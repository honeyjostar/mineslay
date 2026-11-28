// Демо-админка для GitHub Pages: сервера нет, данные — снимок настоящей админки. Только просмотр.
(function(){
  var real=window.fetch.bind(window), S=null, logged=false;
  try{logged=sessionStorage.getItem("ms-demo-admin")==="1";}catch(e){}
  function res(d,st){return Promise.resolve(new Response(JSON.stringify(d),{status:st||200,headers:{"Content-Type":"application/json"}}));}
  var RO={error:"Демо-админка только для просмотра. В настоящей версии на сервере это сохранится."};
  window.fetch=function(url,opt){
    url=String(url); var m=(opt&&opt.method)||"GET", body={};
    if(url.indexOf("api/")<0)return real(url,opt);
    try{body=opt&&opt.body?JSON.parse(opt.body):{};}catch(e){}
    var load=S?Promise.resolve():real("admin-state.json").then(function(r){return r.json();}).then(function(d){S=d;});
    return load.then(function(){
      if(/admin\/login/.test(url)){
        if(body.password!=="demo")return res({error:"Неверный пароль. В демо пароль: demo"},403);
        logged=true;try{sessionStorage.setItem("ms-demo-admin","1");}catch(e){}return res({ok:true});
      }
      if(/auth\/logout/.test(url)){logged=false;try{sessionStorage.removeItem("ms-demo-admin");}catch(e){}return res({ok:true});}
      if(!logged)return res({error:"Только для админа"},403);
      if(m==="GET"&&/admin\/overview/.test(url))return res(S.overview);
      if(m==="GET"&&/admin\/users/.test(url))return res(S.users);
      if(m==="GET"&&/admin\/fraud/.test(url))return res(S.fraud);
      if(m==="GET"&&/admin\/backups/.test(url))return res(S.backups);
      return res(RO,403);
    });
  };
  // плашка «демо» и ссылки на скачивание (CSV, копии базы) — в демо их нет
  document.addEventListener("DOMContentLoaded",function(){
    var b=document.createElement("div");
    b.style.cssText="position:fixed;left:0;right:0;bottom:0;z-index:99;padding:8px 14px;text-align:center;font:500 14px Onest,sans-serif;color:#1a0f2e;background:#ffd34d";
    b.textContent="Демо-админка: данные для примера, изменения не сохраняются. Пароль для входа: demo";
    document.body.appendChild(b);
  });
  document.addEventListener("click",function(e){
    var a=e.target.closest&&e.target.closest('a[href^="/api/"]');
    if(a){e.preventDefault();var t=document.getElementById("toast");if(t){t.textContent="В демо скачивания нет — в настоящей версии здесь скачается файл";t.classList.add("on");setTimeout(function(){t.classList.remove("on");},2600);}}
  },true);
})();
