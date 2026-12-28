const $ = (id) => document.getElementById(id);
let session = JSON.parse(sessionStorage.getItem('session') ?? 'null');

function setSession(value) {
  session = value;
  if (value) sessionStorage.setItem('session', JSON.stringify(value));
  else sessionStorage.removeItem('session');
}

async function api(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (session) headers.Authorization = `Bearer ${session.token}`;
  const res = await fetch(`/api${path}`, { method, headers, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && session) {
      setSession(null);
      await render();
    }
    throw new Error(data?.error ?? 'The server is not responding. Please try again.');
  }
  return data;
}

function taskItem(task) {
  const item = document.createElement('li');
  item.className = task.done ? 'done' : '';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = `task-${task.id}`;
  box.checked = task.done;
  box.onchange = () => run(() => api('PATCH', `/tasks/${task.id}`, { done: box.checked }));
  const label = document.createElement('label');
  label.htmlFor = box.id;
  label.textContent = task.title;
  const remove = document.createElement('button');
  remove.className = 'secondary delete';
  remove.textContent = 'Delete';
  remove.setAttribute('aria-label', `Delete ${task.title}`);
  remove.onclick = () => run(() => api('DELETE', `/tasks/${task.id}`));
  item.append(box, label, remove);
  return item;
}

async function render() {
  $('auth').hidden = Boolean(session);
  $('board').hidden = !session;
  if (!session) return;
  $('who').textContent = session.username;
  const tasks = await api('GET', '/tasks');
  $('tasks').replaceChildren(...tasks.map(taskItem));
  $('empty').hidden = tasks.length > 0;
}

async function run(action) {
  $('message').textContent = '';
  try {
    await action();
    await render();
  } catch (err) {
    $('message').textContent = err.message;
  }
}

$('auth').onsubmit = (event) => {
  event.preventDefault();
  const action = event.submitter?.value ?? 'login';
  void run(async () => {
    setSession(await api('POST', `/${action}`, { username: $('username').value, password: $('password').value }));
    $('auth').reset();
  });
};
$('add').onsubmit = (event) => {
  event.preventDefault();
  void run(async () => {
    await api('POST', '/tasks', { title: $('title').value });
    $('add').reset();
  });
};
$('logout').onclick = () => run(async () => setSession(null));

void run(async () => {});
