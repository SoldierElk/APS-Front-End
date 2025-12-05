// scripts.js - versão completa, compatível com main.py
const baseURL = "http://127.0.0.1:8000";

/* ----------------- Helpers ----------------- */
const getToken = () => localStorage.getItem("token");
const setToken = (t) => {
  if (t) localStorage.setItem("token", t);
};
const clearAuth = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
};

const authHeaders = (extra = {}) => {
  const token = getToken();
  const headers = { "Content-Type": "application/json", ...extra };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return headers;
};

async function request(url, options = {}) {
  try {
    const res = await fetch(url, options);
    // 204 No Content
    if (res.status === 204) return null;
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch (e) {
      // not json
      data = text;
    }
    if (!res.ok) {
      // try to standardize error
      const err = data || { detail: res.statusText || "Erro" };
      throw err;
    }
    return data;
  } catch (err) {
    // rethrow so callers can handle
    throw err;
  }
}

/* ----------------- Auth: signup / login / me ----------------- */
async function signup(payload) {
  return await request(`${baseURL}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function loginRequest(payload) {
  return await request(`${baseURL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function getMe() {
  return await request(`${baseURL}/auth/me`, {
    method: "GET",
    headers: authHeaders(),
  });
}

/* ----------------- Tasks CRUD ----------------- */
async function listTasks() {
  return await request(`${baseURL}/tasks`, {
    method: "GET",
    headers: authHeaders(),
  }); // returns { tasks: [...] }
}

async function createTask(payload) {
  return await request(`${baseURL}/tasks`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
}

async function getTaskById(id) {
  return await request(`${baseURL}/tasks/${id}`, {
    method: "GET",
    headers: authHeaders(),
  });
}

async function updateTask(id, payload) {
  return await request(`${baseURL}/tasks/${id}`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
}

async function deleteTaskRequest(id) {
  return await request(`${baseURL}/tasks/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
}

/* ----------------- Page wiring (forms & handlers) ----------------- */

/* Register page */
if (document.getElementById("registerForm")) {
  const form = document.getElementById("registerForm");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById("name").value.trim(),
      email: document.getElementById("email").value.trim(),
      password: document.getElementById("password").value,
    };
    try {
      const res = await signup(payload);
      // res has access_token, user
      setToken(res.access_token);
      localStorage.setItem("user", JSON.stringify(res.user));
      alert("Cadastro concluído. Redirecionando para tarefas...");
      window.location.href = "tasks.html";
    } catch (err) {
      console.error("Erro ao cadastrar:", err);
      const msg = (err && (err.detail || err.message)) || "Erro ao registrar";
      alert(msg);
    }
  });
}

/* Login page */
if (document.getElementById("loginForm")) {
  const form = document.getElementById("loginForm");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      email: document.getElementById("loginEmail").value.trim(),
      password: document.getElementById("loginPassword").value,
    };
    try {
      const res = await loginRequest(payload);
      setToken(res.access_token);
      localStorage.setItem("user", JSON.stringify(res.user));
      window.location.href = "tasks.html";
    } catch (err) {
      console.error("Erro ao autenticar:", err);
      const msg = (err && (err.detail || err.message)) || "Erro ao autenticar";
      alert(msg);
    }
  });
}

/* Tasks page (create, list, edit, delete) */
if (document.getElementById("createTaskForm")) {
  const tasksUl = document.getElementById("tasks");
  const userNameEl = document.getElementById("userName");
  const logoutBtn = document.getElementById("logoutBtn");

  // Protect route: redirect to login if token missing/invalid
  (async function protect() {
    const token = getToken();
    if (!token) {
      window.location.href = "login.html";
      return;
    }
    try {
      const me = await getMe();
      userNameEl.textContent = me.name || me.email || "Usuário";
      await refreshTasks();
    } catch (err) {
      console.error("Auth error", err);
      clearAuth();
      window.location.href = "login.html";
    }
  })();

  logoutBtn.addEventListener("click", () => {
    clearAuth();
    window.location.href = "login.html";
  });

  // Create
  const createForm = document.getElementById("createTaskForm");
  createForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      title: document.getElementById("taskTitle").value.trim(),
      description:
        document.getElementById("taskDescription").value.trim() || undefined,
    };
    try {
      await createTask(payload);
      createForm.reset();
      await refreshTasks();
    } catch (err) {
      console.error("Erro ao criar tarefa:", err);
      const msg =
        (err && (err.detail || err.message)) || "Erro ao criar tarefa";
      alert(msg);
    }
  });

  // Refresh list
  async function refreshTasks() {
    try {
      const data = await listTasks(); // expects { tasks: [...] }
      const tasks = data.tasks || [];
      tasksUl.innerHTML = "";
      if (tasks.length === 0) {
        tasksUl.innerHTML = '<li class="muted">Nenhuma tarefa encontrada</li>';
        return;
      }
      tasks.forEach((t) => {
        const li = document.createElement("li");
        li.innerHTML = `
          <div class="task-info">
            <div class="task-title">${escapeHtml(t.title)}</div>
            <div class="muted">${t.description ? escapeHtml(t.description) : ""}</div>
          </div>
          <div class="task-actions">
            <button class="outline" data-id="${t.id}" data-action="edit">Editar</button>
            <button class="outline" data-id="${t.id}" data-action="delete">Excluir</button>
          </div>
        `;
        tasksUl.appendChild(li);
      });
    } catch (err) {
      console.error("Erro ao obter tarefas:", err);
      alert("Erro ao obter tarefas. Verifique se você está autenticado.");
      // optional: redirect to login on auth error
    }
  }

  // Delegate clicks for edit/delete
  tasksUl.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("button");
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    if (action === "delete") {
      if (!confirm("Deseja realmente excluir esta tarefa?")) return;
      try {
        await deleteTaskRequest(id);
        await refreshTasks();
      } catch (err) {
        console.error("Erro ao excluir:", err);
        const msg =
          (err && (err.detail || err.message)) || "Erro ao excluir tarefa";
        alert(msg);
      }
    } else if (action === "edit") {
      openEditModal(id);
    }
  });

  /* --------------- Edit modal -------------- */
  const editModal = document.getElementById("editModal");
  const editForm = document.getElementById("editTaskForm");
  const editTitle = document.getElementById("editTitle");
  const editDescription = document.getElementById("editDescription");
  const editDone = document.getElementById("editDone");
  let editingId = null;

  document.getElementById("cancelEdit").addEventListener("click", () =>
    closeEditModal()
  );

  async function openEditModal(id) {
    try {
      const res = await getTaskById(id);
      editingId = res.id;
      editTitle.value = res.title || "";
      editDescription.value = res.description || "";
      editDone.checked = !!res.done;
      editModal.classList.remove("hidden");
    } catch (err) {
      console.error("Erro ao carregar tarefa:", err);
      alert("Erro ao carregar tarefa");
    }
  }

  function closeEditModal() {
    editingId = null;
    editForm.reset();
    editModal.classList.add("hidden");
  }

  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!editingId) return;
    const payload = {
      title: editTitle.value.trim(),
      description: editDescription.value.trim() || undefined,
      done: editDone.checked,
    };
    try {
      await updateTask(editingId, payload);
      closeEditModal();
      await refreshTasks();
    } catch (err) {
      console.error("Erro ao atualizar tarefa:", err);
      const msg =
        (err && (err.detail || err.message)) || "Erro ao atualizar tarefa";
      alert(msg);
    }
  });
}

/* ----------------- small utilities ----------------- */
function escapeHtml(str) {
  if (!str) return "";
  return String(str).replace(/[&<>\"'`]/g, function (s) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" }[s];
  });
}

// Compatibility: if an older index.html calls postUser(), keep that behavior
if (typeof postUser === "undefined") {
  window.postUser = async function () {
    const name = document.getElementById("user")?.value || "";
    const email = document.getElementById("email")?.value || "";
    const password = document.getElementById("password")?.value || "";
    try {
      const res = await signup({ name, email, password });
      setToken(res.access_token);
      localStorage.setItem("user", JSON.stringify(res.user));
      alert("Usuário criado e logado. Redirecionando...");
      window.location.href = "tasks.html";
    } catch (e) {
      console.error(e);
      const msg = (e && (e.detail || e.message)) || "Erro ao criar usuário";
      alert(msg);
    }
  };
}
