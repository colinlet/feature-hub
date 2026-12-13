(() => {
  const overlay = document.getElementById("newTaskOverlay");
  const form = document.getElementById("newTaskForm");
  const nameInput = document.getElementById("newTaskName");
  const templatesEl = document.getElementById("newTaskTemplates");
  const templateStatusEl = document.getElementById("newTaskTemplateStatus");
  const previewEl = document.getElementById("newTaskPreview");
  const errorEl = document.getElementById("newTaskError");
  const openBtn = document.getElementById("newTaskBtn");
  const closeBtn = document.getElementById("newTaskCloseBtn");
  const cancelBtn = document.getElementById("newTaskCancelBtn");
  const saveBtn = document.getElementById("newTaskSaveBtn");

  if (!overlay || !form || !nameInput || !openBtn || !templatesEl) return;

  let nextPrefix = "";
  let saving = false;
  /** @type {any[]} */
  let templates = [];
  /** @type {string} */
  let selectedTemplateId = "";

  function t(key, vars) {
    return window.FeatureHubI18n?.t?.(key, vars) ?? key;
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  async function api(url, options) {
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.payload = data;
      throw err;
    }
    return data;
  }

  function setError(message) {
    if (!errorEl) return;
    if (!message) {
      errorEl.hidden = true;
      errorEl.textContent = "";
      return;
    }
    errorEl.hidden = false;
    errorEl.textContent = message;
  }

  function selectedTemplate() {
    return templates.find((item) => item.id === selectedTemplateId) || null;
  }

  function updatePreview() {
    const title = nameInput.value.trim();
    if (!nextPrefix) {
      previewEl.textContent = t("newTask.preview");
      return;
    }
    previewEl.className = "field-status ok";
    previewEl.textContent = title
      ? t("newTask.previewNamed", { name: `${nextPrefix}-${title}` })
      : t("newTask.previewEmpty", { prefix: nextPrefix });
  }

  function formatPresetSummary(tmpl) {
    if (!tmpl?.presets) return "";
    const knowledge = tmpl.presets.knowledge || {};
    const includes = Array.isArray(knowledge.includes) ? knowledge.includes : [];
    const toolbox = Array.isArray(tmpl.presets.toolbox) ? tmpl.presets.toolbox : [];
    const repos = Array.isArray(tmpl.presets.repository) ? tmpl.presets.repository : [];
    const parts = [];
    if (includes.length) {
      parts.push(t("newTask.presetKnowledge", { count: includes.length }));
    }
    if (toolbox.length) {
      parts.push(t("newTask.presetToolbox", { count: toolbox.length }));
    }
    if (repos.length) {
      parts.push(t("newTask.presetRepos", { count: repos.length }));
    }
    return parts.join(" · ");
  }

  function syncTemplateStatus() {
    if (!templateStatusEl) return;
    const tmpl = selectedTemplate();
    if (!tmpl) {
      templateStatusEl.className = "field-status";
      templateStatusEl.textContent = templates.length
        ? t("newTask.needTemplate")
        : t("newTask.noTemplates");
      return;
    }
    const summary = formatPresetSummary(tmpl);
    templateStatusEl.className = "field-status ok";
    templateStatusEl.textContent = summary || t("newTask.templateSelected", { label: tmpl.label });
  }

  function renderTemplates() {
    templatesEl.innerHTML = "";
    if (!templates.length) {
      templatesEl.innerHTML = `<div class="repo-empty">${escapeHtml(t("newTask.noTemplates"))}</div>`;
      syncTemplateStatus();
      return;
    }
    for (const tmpl of templates) {
      const id = `newTaskTemplate-${tmpl.id}`;
      const card = document.createElement("label");
      card.className = "template-card";
      if (tmpl.id === selectedTemplateId) card.classList.add("is-selected");
      card.setAttribute("for", id);
      card.innerHTML = `
        <input
          type="radio"
          name="template"
          id="${escapeHtml(id)}"
          value="${escapeHtml(tmpl.id)}"
          ${tmpl.id === selectedTemplateId ? "checked" : ""}
        />
        <span class="template-card-body">
          <span class="template-card-title">${escapeHtml(tmpl.label || tmpl.id)}</span>
          <span class="template-card-desc">${escapeHtml(tmpl.description || "")}</span>
        </span>`;
      const input = card.querySelector("input");
      input?.addEventListener("change", () => {
        selectedTemplateId = tmpl.id;
        renderTemplates();
      });
      templatesEl.appendChild(card);
    }
    syncTemplateStatus();
  }

  async function refreshNextId() {
    const data = await api("/api/tasks/next-id");
    nextPrefix = data.nextPrefix || "";
    updatePreview();
  }

  async function loadTemplates() {
    const data = await api("/api/templates");
    templates = Array.isArray(data.templates) ? data.templates : [];
    if (!templates.some((item) => item.id === selectedTemplateId)) {
      selectedTemplateId = templates[0]?.id || "";
    }
    renderTemplates();
  }

  async function open() {
    setError("");
    nameInput.value = "";
    updatePreview();
    overlay.hidden = false;
    try {
      await Promise.all([refreshNextId(), loadTemplates()]);
      nameInput.focus();
    } catch (err) {
      setError(err.message || t("newTask.nextIdFailed"));
    }
  }

  function close() {
    overlay.hidden = true;
    setError("");
  }

  function isOpen() {
    return !overlay.hidden;
  }

  async function save(ev) {
    ev.preventDefault();
    if (saving) return;
    const title = nameInput.value.trim();
    if (!selectedTemplateId) {
      setError(t("newTask.needTemplate"));
      return;
    }
    if (!title) {
      setError(t("newTask.needTitle"));
      nameInput.focus();
      return;
    }
    saving = true;
    saveBtn.disabled = true;
    setError("");
    try {
      const data = await api("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, template: selectedTemplateId }),
      });
      window.dispatchEvent(
        new CustomEvent("featurehub:task-created", {
          detail: data.task,
        })
      );
      close();
    } catch (err) {
      setError(err.message || t("newTask.createFailed"));
    } finally {
      saving = false;
      saveBtn.disabled = false;
    }
  }

  openBtn.addEventListener("click", () => {
    if (isOpen()) close();
    else open();
  });
  closeBtn?.addEventListener("click", close);
  cancelBtn?.addEventListener("click", close);
  form.addEventListener("submit", save);
  nameInput.addEventListener("input", updatePreview);
  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay) close();
  });
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && isOpen() && !window.FeatureHubFsPicker?.isOpen?.()) {
      ev.preventDefault();
      close();
    }
  });
  window.addEventListener("featurehub:locale-changed", () => {
    updatePreview();
    renderTemplates();
  });

  window.FeatureHubNewTask = { open, close, isOpen };
})();
