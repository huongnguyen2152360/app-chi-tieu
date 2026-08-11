export function mountSetup(root, { config, onDone }) {
  root.innerHTML = `
    <h1>Cấu hình lần đầu</h1>
    <p class="hero-sub">Dán vào URL ứng dụng web và chuỗi bí mật. Chỉ nhập một lần.</p>
    <label>URL ứng dụng web</label>
    <input class="entry" id="url" placeholder="https://script.google.com/.../exec" autocapitalize="off" autocorrect="off">
    <label style="display:block;margin-top:16px">Chuỗi bí mật</label>
    <input class="entry" id="secret" placeholder="SHARED_SECRET" autocapitalize="off" autocorrect="off">
    <p class="sync" id="err"></p>
    <button class="chip" id="save" style="margin-top:16px;padding:12px 20px">Lưu</button>
  `;

  const err = root.querySelector('#err');
  root.querySelector('#save').addEventListener('click', () => {
    try {
      config.set({
        url: root.querySelector('#url').value.trim(),
        secret: root.querySelector('#secret').value.trim(),
      });
      onDone();
    } catch (e) {
      err.textContent = e.message;
    }
  });
}
