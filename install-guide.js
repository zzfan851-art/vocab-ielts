// Keep installation available even when the browser never offers a native prompt.
export function setupInstallPrompt(){
  const button=document.getElementById("install-app-button");
  const standalone=window.matchMedia?.("(display-mode: standalone)");
  if(navigator.standalone || standalone?.matches) return;
  const ua=navigator.userAgent;
  const ios=/iphone|ipad|ipod/i.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  const embedded=/MicroMessenger|QQ\/|Weibo|DingTalk|BytedanceWebview|; wv\)|FBAN|Instagram/i.test(ua);
  const android=/Android/i.test(ua);
  const url="https://ielts.games/";
  let pending, busy=false, installed=false, panel;
  button.classList.remove("hidden");
  button.setAttribute("aria-label","安装 App");
  button.innerHTML="安装<span> App</span>";
  function guide(){
    if(installed||panel?.open)return;
    if(panel){panel.onclose=null;panel.remove();panel=null;}
    const instructions=ios
      ?"用 Safari 打开网址，轻点「分享」→「添加到主屏幕」→「添加」。"
      :android?"在浏览器菜单中选择「添加到主屏幕」或「安装应用」。找不到时，请复制网址到 Chrome 打开。"
      :"在 Chrome 或 Edge 的地址栏或菜单中选择安装。Mac 上也可用 Safari 的「文件」→「添加到程序坞」。";
    const tip=(embedded?"请先选择「在浏览器打开」，或复制下方网址。":"")+instructions;
    panel=document.createElement("dialog");
    if(!panel.showModal){
      panel=null;
      window.prompt(tip+" 可复制下方网址，也可以收藏网页。",url);
      return;
    }
    panel.id="install-guide";
    panel.setAttribute("aria-labelledby","install-heading");
    panel.innerHTML='<h2 id="install-heading">安装 Vocab IELTS</h2><p></p><input readonly aria-label="网站地址"><small role="status">也可以先收藏网页，稍后继续学习。</small><div><button type="button">关闭</button><button type="button">复制网址</button></div>';
    panel.querySelector("p").textContent=tip;
    const input=panel.querySelector("input"), status=panel.querySelector("small");
    input.value=url;
    const [close,copy]=panel.querySelectorAll("button");
    close.onclick=()=>panel.close();
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(url);status.textContent="网址已复制";}
      catch{input.focus();input.select();status.textContent="请长按或右键选中的网址，选择复制。";}
    };
    panel.onclose=()=>{panel.remove();panel=null;if(!installed)button.focus();};
    document.body.append(panel);
    panel.showModal();
  }
  window.addEventListener("beforeinstallprompt",event=>{
    if(installed)return;
    event.preventDefault();
    pending=event;
  });
  window.addEventListener("appinstalled",()=>{
    installed=true;
    pending=null;
    panel?.close();
    button.classList.add("hidden");
  });
  button.onclick=async()=>{
    if(busy||installed)return;
    if(!pending)return guide();
    const event=pending;
    pending=null;
    busy=true;
    try{await event.prompt();await event.userChoice;}
    catch{guide();}
    finally{busy=false;}
  };
}
