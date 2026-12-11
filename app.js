const $ = s => document.querySelector(s);
let me = null;

async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = n => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
function ago(ts) {
  const s = (Date.now() - new Date(ts.replace(' ', 'T') + 'Z')) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h';
  return Math.floor(s / 86400) + 'd';
}

// theme
try { document.documentElement.dataset.theme = localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch {}
$('#theme-toggle').onclick = () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch {}
};

// auth tabs
$('#tab-login').onclick = () => { $('#login-form').hidden = false; $('#register-form').hidden = true; $('#tab-login').classList.add('active'); $('#tab-register').classList.remove('active'); $('#auth-error').textContent = ''; };
$('#tab-register').onclick = () => { $('#login-form').hidden = true; $('#register-form').hidden = false; $('#tab-register').classList.add('active'); $('#tab-login').classList.remove('active'); $('#auth-error').textContent = ''; };

async function submitAuth(e, url) {
  e.preventDefault();
  $('#auth-error').textContent = '';
  try { await api(url, 'POST', Object.fromEntries(new FormData(e.target))); await boot(); }
  catch (err) { $('#auth-error').textContent = err.message; }
}
$('#login-form').onsubmit = e => submitAuth(e, '/api/login');
$('#register-form').onsubmit = e => submitAuth(e, '/api/register');
$('#logout').onclick = async () => { await api('/api/logout', 'POST'); me = null; show(); };

function show() {
  $('#auth-view').hidden = !!me;
  $('#app-view').hidden = !me;
  if (me) {
    $('#me-name').textContent = me.full_name;
    $('#me-card').innerHTML = `<div class="person"><span class="avatar">${esc(initials(me.full_name))}</span><div><b>${esc(me.full_name)}</b><div class="muted">@${esc(me.username)}</div></div></div>`;
    loadPosts();
  }
}

async function boot() { try { me = await api('/api/me'); } catch { me = null; } show(); }

$('#post-form').onsubmit = async e => {
  e.preventDefault();
  const ta = e.target.content;
  try { await api('/api/posts', 'POST', { content: ta.value }); ta.value = ''; loadPosts(); } catch (err) { alert(err.message); }
};

async function loadPosts() {
  const posts = await api('/api/posts');
  const open = new Set([...document.querySelectorAll('.post[data-open="1"]')].map(p => p.dataset.id));
  $('#posts').innerHTML = posts.length ? '' : '<p class="muted" style="text-align:center">No posts yet. Be the first to share something.</p>';
  for (const p of posts) $('#posts').appendChild(renderPost(p, open.has(String(p.id))));
}

function renderPost(p, open) {
  const el = document.createElement('article');
  el.className = 'card post'; el.dataset.id = p.id; el.dataset.open = open ? '1' : '0';
  const mine = p.user_id === me.id;
  el.innerHTML = `
    <div class="post-head">
      <div class="person"><span class="avatar">${esc(initials(p.full_name))}</span>
        <div><b>${esc(p.full_name)}</b><div class="muted">@${esc(p.username)} · ${ago(p.created_at)}${p.edited ? ' · edited' : ''}</div></div></div>
      ${mine ? '<div><button class="btn ghost edit">Edit</button><button class="btn ghost del">Delete</button></div>' : ''}
    </div>
    <div class="post-body">${esc(p.content)}</div>
    <div class="stats"><span class="lc">${p.like_count} like${p.like_count == 1 ? '' : 's'}</span><span>${p.comment_count} comment${p.comment_count == 1 ? '' : 's'}</span></div>
    <div class="actions"><button class="btn ghost like ${p.liked ? 'liked' : ''}">${p.liked ? '👍 Liked' : '👍 Like'}</button><button class="btn ghost cm">💬 Comment</button></div>
    <div class="comments" hidden></div>`;
  el.querySelector('.like').onclick = async () => { await api(`/api/posts/${p.id}/like`, 'POST'); loadPosts(); };
  el.querySelector('.cm').onclick = () => toggleComments(el, p.id);
  if (mine) {
    el.querySelector('.del').onclick = async () => { if (confirm('Delete this post?')) { await api(`/api/posts/${p.id}`, 'DELETE'); loadPosts(); } };
    el.querySelector('.edit').onclick = async () => {
      const c = prompt('Edit your post', p.content);
      if (c && c.trim()) { try { await api(`/api/posts/${p.id}`, 'PUT', { content: c }); loadPosts(); } catch (err) { alert(err.message); } }
    };
  }
  if (open) toggleComments(el, p.id, true);
  return el;
}

async function toggleComments(el, id, forceOpen) {
  const box = el.querySelector('.comments');
  if (!forceOpen && !box.hidden) { box.hidden = true; el.dataset.open = '0'; return; }
  box.hidden = false; el.dataset.open = '1';
  const list = await api(`/api/posts/${id}/comments`);
  box.innerHTML = list.map(c => `<div class="comment"><span class="avatar" style="width:32px;height:32px;font-size:.8rem">${esc(initials(c.full_name))}</span>
    <div class="bubble"><b>${esc(c.full_name)}</b> <span class="muted">${ago(c.created_at)}</span>${c.user_id === me.id ? ` <a href="#" data-del="${c.id}" class="muted">delete</a>` : ''}<div>${esc(c.content)}</div></div></div>`).join('') +
    `<form class="comment-form"><input placeholder="Write a comment..." required maxlength="1000"><button class="btn primary">Send</button></form>`;
  box.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    try { await api(`/api/posts/${id}/comments`, 'POST', { content: e.target.querySelector('input').value }); loadPosts(); } catch (err) { alert(err.message); }
  };
  box.querySelectorAll('[data-del]').forEach(a => a.onclick = async ev => { ev.preventDefault(); await api(`/api/comments/${a.dataset.del}`, 'DELETE'); loadPosts(); });
}

boot();
