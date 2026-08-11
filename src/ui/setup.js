export function mountSetup(root, { config, onDone }) {
  root.innerHTML = `
    <h1>First-time setup</h1>
    <p class="hero-sub">Paste in the web app URL and the shared secret. You only need to do this once.</p>
    <div class="card">
      <label>Web app URL</label>
      <input class="entry" id="url" placeholder="https://script.google.com/.../exec" autocapitalize="off" autocorrect="off">
      <label style="display:block;margin-top:16px">Shared secret</label>
      <input class="entry" id="secret" placeholder="SHARED_SECRET" autocapitalize="off" autocorrect="off">
      <p class="sync" id="err"></p>
      <button class="btn-primary" id="save" style="margin-top:16px">Save</button>
    </div>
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
