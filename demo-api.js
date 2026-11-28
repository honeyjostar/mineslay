// Демо: сервера нет, ответы API имитируются в браузере. Голоса никуда не уходят.
(function(){
  var S=null, votes={}, me=null, joined=false, code="", mail="", users={}, reg=null;
  var real=window.fetch.bind(window);
  function ok(d,st){return Promise.resolve(new Response(JSON.stringify(d||{ok:true}),{status:st||200,headers:{"Content-Type":"application/json"}}));}
  function state(){var s=JSON.parse(JSON.stringify(S));s.me=me;s.myVotes=votes;if(s.giveaway)s.giveaway.joined=joined;return s;}
  window.fetch=function(url,opt){
    url=String(url); var m=(opt&&opt.method)||"GET", body={};
    try{body=opt&&opt.body?JSON.parse(opt.body):{};}catch(e){}
    if(url.indexOf("api/")<0)return real(url,opt);
    var load=S?Promise.resolve():real("state.json").then(function(r){return r.json();}).then(function(d){S=d;});
    return load.then(function(){
      if(/api\/state/.test(url))return ok(state());
      if(/api\/auth\/dev/.test(url)){var V={vk:"VK",google:"Google",yandex:"Яндекс",twitch:"Twitch",telegram:"Telegram"};var via=V[body.via]?body.via:"dev";var nm=body.name||(via!=="dev"?"Тест "+V[via]:"");if(!nm)return ok({error:"Введи ник"},400);me={name:String(nm).slice(0,32),via:via,tg:false,admin:false};return ok();}
      if(/api\/auth\/email\/start/.test(url)){if(!/^\S+@\S+\.\S+$/.test(body.email||""))return ok({error:"Проверь адрес почты"},400);code=String(Math.floor(Math.random()*1e6)).padStart(6,"0");mail=String(body.email).toLowerCase();return ok({ok:true,devCode:code});}
      if(/api\/auth\/email\/verify/.test(url)){if(!code||body.code!==code)return ok({error:"Неверный код"},400);me={name:mail.split("@")[0],via:"email",tg:false,admin:false};code="";return ok();}
      if(/api\/auth\/register\/start/.test(url)){var n=String(body.name||""),em=String(body.email||"").toLowerCase();if(!/^[A-Za-zА-Яа-яЁё0-9_]{3,24}$/.test(n))return ok({error:"Ник: 3–24 символа, буквы, цифры и _"},400);if(users[em])return ok({error:"Эта почта уже зарегистрирована"},409);for(var k in users)if(users[k].name.toLowerCase()===n.toLowerCase())return ok({error:"Такой ник уже занят"},409);code=String(Math.floor(Math.random()*1e6)).padStart(6,"0");reg={name:n,email:em,pass:String(body.password||"")};return ok({ok:true,devCode:code});}
      if(/api\/auth\/register\/verify/.test(url)){if(!reg||body.code!==code)return ok({error:"Неверный код"},400);users[reg.email]=reg;me={name:reg.name,via:"email",email:reg.email,pass:true,tg:false,admin:false};reg=null;code="";return ok();}
      if(/api\/auth\/password/.test(url)){var l=String(body.login||"").toLowerCase(),u=null;for(var k2 in users)if(k2===l||users[k2].name.toLowerCase()===l)u=users[k2];if(!u||u.pass!==body.password)return ok({error:"Неверная почта/ник или пароль"},400);me={name:u.name,via:"email",email:u.email,pass:true,tg:false,admin:false};return ok();}
      if(/api\/auth\/set-password/.test(url)){if(!me)return ok({error:"Сначала войди"},401);if(String(body.password||"").length<8)return ok({error:"Пароль — от 8 символов"},400);if(me.email&&users[me.email])users[me.email].pass=body.password;me.pass=true;return ok();}
      if(/api\/auth\/logout/.test(url)){me=null;votes={};return ok();}
      if(/api\/vote/.test(url)){if(!me)return ok({error:"Сначала войди"},401);votes[body.nominationId]=body.nomineeId;return ok();}
      if(/api\/suggest/.test(url)){if(!me)return ok({error:"Сначала войди"},401);return ok();}
      if(/api\/giveaway\/join/.test(url)){if(!me)return ok({error:"Сначала войди"},401);joined=true;return ok();}
      if(/api\/subs/.test(url))return ok({ok:true,channels:[]});
      return ok({error:"В демо недоступно"},404);
    });
  };
})();
