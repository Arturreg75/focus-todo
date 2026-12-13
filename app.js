'use strict';

// One localStorage key keeps the app independent of a backend and easy to deploy.
const STORAGE_KEY = 'focus-tasks-v1';
const form = document.querySelector('#task-form');
const input = document.querySelector('#task-input');
const taskList = document.querySelector('#task-list');
const emptyState = document.querySelector('#empty-state');
const emptyTitle = document.querySelector('#empty-title');
const emptyDescription = document.querySelector('#empty-description');
const taskCount = document.querySelector('#task-count');
const progressMessage = document.querySelector('#progress-message');
const progressFraction = document.querySelector('#progress-fraction');
const progressBar = document.querySelector('#progress-bar');
const progressFill = document.querySelector('#progress-fill');
const storageWarning = document.querySelector('#storage-warning');
const filters = document.querySelector('.filters');
const toast = document.querySelector('#toast');
const undoButton = document.querySelector('#undo-button');

let tasks = loadTasks();
let activeFilter = 'all';
let deletedTask = null;
let toastTimer = null;

function loadTasks() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error('Invalid task list');
    return parsed.filter(task =>
      task && typeof task.id === 'string' &&
      typeof task.text === 'string' &&
      typeof task.completed === 'boolean'
    );
  } catch (error) {
    // Browsers can disable storage; the list still works during this session.
    storageWarning.hidden = false;
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    storageWarning.hidden = true;
  } catch (error) {
    storageWarning.hidden = false;
  }
}

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function makeIcon(path) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

function render() {
  const completed = tasks.filter(task => task.completed).length;
  const percent = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;

  taskCount.textContent = String(tasks.length);
  progressFraction.textContent = `${completed} / ${tasks.length}`;
  progressBar.setAttribute('aria-valuenow', String(percent));
  progressFill.style.width = `${percent}%`;
  progressMessage.textContent = tasks.length === 0
    ? 'Хорошее начало — уже половина дела'
    : completed === tasks.length
      ? 'Все задачи выполнены. Отличная работа!'
      : completed === 0
        ? 'Первый шаг — просто начать'
        : 'Так держать, ты движешься вперёд!';

  const visible = tasks.filter(task =>
    activeFilter === 'all' || (activeFilter === 'completed' ? task.completed : !task.completed)
  );
  const fragment = document.createDocumentFragment();

  for (const task of visible) {
    const item = document.createElement('li');
    item.className = `task-item${task.completed ? ' is-completed' : ''}`;

    const checkbox = document.createElement('button');
    checkbox.type = 'button';
    checkbox.className = 'task-checkbox';
    checkbox.dataset.action = 'toggle';
    checkbox.dataset.id = task.id;
    checkbox.setAttribute('role', 'checkbox');
    checkbox.setAttribute('aria-checked', String(task.completed));
    checkbox.setAttribute('aria-label', `${task.completed ? 'Отметить невыполненной' : 'Отметить выполненной'}: ${task.text}`);
    if (task.completed) checkbox.append(makeIcon('M4 12.5 9.5 18 20 6'));

    const label = document.createElement('span');
    label.className = 'task-text';
    label.textContent = task.text; // User text is never interpreted as HTML.

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'delete-button';
    remove.dataset.action = 'delete';
    remove.dataset.id = task.id;
    remove.setAttribute('aria-label', `Удалить задачу: ${task.text}`);
    remove.append(makeIcon('M4 7h16 M10 3h4 M6 7l1 14h10l1-14 M10 11v6 M14 11v6'));

    item.append(checkbox, label, remove);
    fragment.append(item);
  }
  taskList.replaceChildren(fragment);
  emptyState.hidden = visible.length > 0;
  if (activeFilter === 'active' && tasks.length > 0) {
    emptyTitle.textContent = 'Всё под контролем';
    emptyDescription.textContent = 'Задач в работе пока нет.';
  } else if (activeFilter === 'completed' && tasks.length > 0) {
    emptyTitle.textContent = 'Победы ещё впереди';
    emptyDescription.textContent = 'Выполненные задачи появятся здесь.';
  } else {
    emptyTitle.textContent = 'Здесь пока тихо';
    emptyDescription.textContent = 'Добавь первую задачу — и дело сдвинется с места.';
  }
}

function update() {
  saveTasks();
  render();
}

function hideToast() {
  clearTimeout(toastTimer);
  toast.hidden = true;
  deletedTask = null;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim().replace(/\s+/g, ' ');
  if (!text) {
    input.value = '';
    input.focus();
    return;
  }
  tasks.unshift({ id: makeId(), text: text.slice(0, 160), completed: false });
  input.value = '';
  update();
  input.focus();
});

taskList.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || !taskList.contains(button)) return;
  const index = tasks.findIndex(task => task.id === button.dataset.id);
  if (index < 0) return;

  if (button.dataset.action === 'toggle') {
    tasks[index].completed = !tasks[index].completed;
    update();
  } else if (button.dataset.action === 'delete') {
    clearTimeout(toastTimer);
    deletedTask = { task: tasks[index], index };
    tasks.splice(index, 1);
    update();
    toast.hidden = false;
    toastTimer = setTimeout(hideToast, 6000);
  }
});

undoButton.addEventListener('click', () => {
  if (!deletedTask) return;
  tasks.splice(Math.min(deletedTask.index, tasks.length), 0, deletedTask.task);
  hideToast();
  update();
});

filters.addEventListener('click', event => {
  const button = event.target.closest('button[data-filter]');
  if (!button || !filters.contains(button)) return;
  activeFilter = button.dataset.filter;
  filters.querySelectorAll('button').forEach(filter => {
    const selected = filter === button;
    filter.classList.toggle('is-active', selected);
    filter.setAttribute('aria-pressed', String(selected));
  });
  render();
});

// Date is cosmetic: task persistence does not depend on the clock.
document.querySelector('#today').textContent = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'long', year: 'numeric'
}).format(new Date());
render();
