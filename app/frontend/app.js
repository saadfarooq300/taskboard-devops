const $ = (id) => document.getElementById(id);
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
let session = JSON.parse(sessionStorage.getItem('session') ?? 'null');
let tasks = [];
let filter = 'all';
let editing = null;

function setSession(value) {
  session = value;
  if (value) sessionStorage.setItem('session', JSON.stringify(value));
  else sessionStorage.removeItem('session');
}

async function api(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (session) headers.Authorization = `Bearer ${session.token}`;
  const res = await fetch(`/api${path}`, { method, headers, body: body && JSON.stringify(body) }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (!res?.ok) {
    if (res?.status === 401 && session) {
      setSession(null);
      await render();
    }
    throw new Error(data?.error ?? 'The server is not responding. Please try again.');
  }
  return data;
}

// Dates are compared as YYYY-MM-DD text in the user's own time zone.
function dayText(offset = 0) {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  const pad = (number) => String(number).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}
const isLate = (task) => !task.done && task.due_date !== null && task.due_date < dayText();
const isToday = (task) => !task.done && task.due_date === dayText();

function dueText(task) {
  if (task.due_date === dayText()) return 'Due today';
  if (task.due_date === dayText(1)) return 'Due tomorrow';
  const date = new Date(`${task.due_date}T00:00:00`);
  const text = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return isLate(task) ? `Overdue: ${text}` : `Due ${text}`;
}

function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function actionButton(name, task, action) {
  const button = element('button', 'quiet', name);
  button.id = `${name.toLowerCase()}-${task.id}`;
  button.setAttribute('aria-label', `${name} ${task.title}`);
  button.onclick = action;
  return button;
}

function openEditor(task) {
  editing = task.id;
  $('edit-title').value = task.title;
  $('edit-priority').value = task.priority;
  $('edit-due').value = task.due_date ?? '';
  $('editor').showModal();
}

function taskItem(task) {
  const item = element('li', task.done ? 'done' : '');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = `task-${task.id}`;
  box.checked = task.done;
  box.onchange = () => run(() => api('PATCH', `/tasks/${task.id}`, { done: box.checked }));
  const label = element('label', '', task.title);
  label.htmlFor = box.id;
  const details = element('p', 'details');
  details.append(element('span', `tag ${task.priority}`, `${task.priority} priority`));
  if (task.due_date) details.append(element('span', isLate(task) ? 'due late' : 'due', dueText(task)));
  const text = element('div', 'text');
  text.append(label, details);
  item.append(
    box,
    text,
    actionButton('Edit', task, () => openEditor(task)),
    actionButton('Delete', task, () => run(() => api('DELETE', `/tasks/${task.id}`))),
  );
  return item;
}

const byNewest = (a, b) => b.id - a.id;
const byDue = (a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999');
const byPriority = (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
const SORTS = {
  newest: byNewest,
  due: (a, b) => byDue(a, b) || byPriority(a, b) || byNewest(a, b),
  priority: (a, b) => byPriority(a, b) || byDue(a, b) || byNewest(a, b),
};

function visibleTasks() {
  const words = $('search').value.trim().toLowerCase();
  return tasks
    .filter((task) => filter === 'all' || task.done === (filter === 'done'))
    .filter((task) => task.title.toLowerCase().includes(words))
    .sort((a, b) => a.done - b.done || SORTS[$('sort').value](a, b));
}

function showSummary() {
  const done = tasks.filter((task) => task.done).length;
  const late = tasks.filter(isLate).length;
  $('count-open').textContent = tasks.length - done;
  $('count-today').textContent = tasks.filter(isToday).length;
  $('count-late').textContent = late;
  $('late').className = late ? 'late' : '';
  $('count-done').textContent = `${done} of ${tasks.length}`;
  $('progress').max = tasks.length || 1;
  $('progress').value = done;
}

function showTasks() {
  const focused = document.activeElement?.id;
  const visible = visibleTasks();
  $('tasks').replaceChildren(...visible.map(taskItem));
  $('empty').hidden = visible.length > 0;
  $('empty').textContent = tasks.length
    ? 'No tasks match. Try another filter or search.'
    : 'No tasks yet. Add your first one above.';
  // The list was rebuilt, so put the keyboard focus back where it was.
  if (focused && document.activeElement?.id !== focused) ($(focused) ?? $('title')).focus();
}

async function render() {
  $('welcome').hidden = Boolean(session);
  $('board').hidden = !session;
  if (!session) {
    tasks = [];
    $('tasks').replaceChildren();
    if ($('editor').open) $('editor').close();
    return;
  }
  $('who').textContent = session.username;
  $('avatar').textContent = session.username[0].toUpperCase();
  $('today').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  tasks = await api('GET', '/tasks');
  showSummary();
  showTasks();
}

async function run(action) {
  $('message').textContent = '';
  try {
    await action();
    await render();
  } catch (err) {
    $('message').textContent = err.message;
    // Show the saved state again, for example an unticked checkbox.
    if (session) showTasks();
  }
}

function setFilter(value) {
  filter = value;
  for (const button of $('filters').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.value === value));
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
    await api('POST', '/tasks', {
      title: $('title').value,
      priority: $('priority').value,
      due_date: $('due').value || null,
    });
    $('add').reset();
    // Clear the filters, so the new task is always visible.
    $('search').value = '';
    setFilter('all');
    $('title').focus();
  });
};
$('edit').onsubmit = (event) => {
  event.preventDefault();
  $('editor').close();
  void run(() =>
    api('PATCH', `/tasks/${editing}`, {
      title: $('edit-title').value,
      priority: $('edit-priority').value,
      due_date: $('edit-due').value || null,
    }),
  );
};
$('cancel').onclick = () => $('editor').close();
$('filters').onclick = (event) => {
  if (!event.target.value) return;
  setFilter(event.target.value);
  showTasks();
};
$('search').oninput = showTasks;
$('sort').onchange = showTasks;
$('logout').onclick = () =>
  run(async () => {
    setSession(null);
    $('add').reset();
    $('search').value = '';
    setFilter('all');
  });

void run(async () => {});
