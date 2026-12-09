(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const REC = window.__REC;
  if (!REC) return JSON.stringify({ ok: false, error: "no __REC" });

  const fire = (el, type) =>
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, button: 0 }));
  const clickEl = (el) => {
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true }));
    fire(el, "mousedown");
    el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true }));
    fire(el, "mouseup");
    fire(el, "click");
  };
  const setVal = (el, v) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const btnByText = (txt) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === txt);
  const findRow = () => document.querySelector("tr.tr__masterrow");

  for (let attempt = 0; attempt < 3; attempt++) {
    if (!findRow()) {
      const add = btnByText("添加记录");
      if (!add) return JSON.stringify({ ok: false, error: "找不到添加记录按钮" });
      clickEl(add);
      await sleep(800);
    }
    const row = findRow();
    if (!row) continue;

    const current = (row.querySelector(".app-cns-console-dropdown__value")?.textContent || "").trim();
    if (current !== REC.type) {
      const header = row.querySelector(".app-cns-console-dropdown__header");
      clickEl(header);
      await sleep(700);
      const candidates = [...document.querySelectorAll("*")].filter((el) => {
        const t = el.textContent.trim();
        if (t !== REC.type) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (!candidates.length) {
        // 关掉可能打开的下拉，重试
        document.body.click();
        await sleep(400);
        continue;
      }
      // 选最深层（无子节点优先）
      const target = candidates.sort((a, b) => a.children.length - b.children.length)[0];
      clickEl(target);
      await sleep(600);
    }

    const row2 = findRow();
    const typeNow = (row2?.querySelector(".app-cns-console-dropdown__value")?.textContent || "").trim();
    if (typeNow !== REC.type) continue; // 重试

    const nameInput = row2.querySelector('input[name="Name"]');
    const valueInput = row2.querySelector('input[name="Value"]');
    if (!nameInput || !valueInput) return JSON.stringify({ ok: false, error: "找不到 Name/Value" });
    nameInput.focus();
    setVal(nameInput, REC.name);
    valueInput.focus();
    setVal(valueInput, REC.value);
    await sleep(200);
    if (REC.type === "MX") {
      const mx = row2.querySelector('input[name="MX"]');
      if (mx) {
        mx.focus();
        setVal(mx, String(REC.mx ?? 10));
        await sleep(200);
      }
    }
    const confirm = btnByText("确认");
    if (!confirm) return JSON.stringify({ ok: false, error: "找不到确认按钮" });
    clickEl(confirm);
    await sleep(1500);
    const toasts = [...document.querySelectorAll("*")]
      .filter((el) => el.children.length === 0 && /添加成功|失败|错误|请输入/.test(el.textContent || ""))
      .map((el) => el.textContent.trim())
      .filter((t) => t.length < 60)
      .slice(-3);
    return JSON.stringify({ ok: true, type: REC.type, name: REC.name, toasts, stillAddRow: !!findRow() });
  }
  return JSON.stringify({ ok: false, error: "重试后仍未完成" });
})()
