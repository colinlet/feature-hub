(() => {
  const overlay = document.getElementById("settingsOverlay");
  const fieldsEl = document.getElementById("settingsFields");
  const form = document.getElementById("settingsForm");
  const errorEl = document.getElementById("settingsError");
  const saveBtn = document.getElementById("settingsSaveBtn");
  const openBtn = document.getElementById("settingsBtn");
  const closeBtn = document.getElementById("settingsCloseBtn");
  const cancelBtn = document.getElementById("settingsCancelBtn");

  if (!overlay || !fieldsEl || !form || !openBtn) return;

  /** @type {HTMLInputElement | null} */
  let workspaceInput = null;
  /** @type {HTMLElement | null} */
  let workspaceStatusEl = null;
  /** @type {HTMLElement | null} */
  let workspaceBox = null;
  /** @type {any} */
  let lastStatus = null;
  let validateTimer = null;
  let saving = false;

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

  function setStatus(kind, text) {
    if (!workspaceStatusEl || !workspaceBox) return;
    workspaceStatusEl.className = `field-status${kind ? ` ${kind}` : ""}`;
    workspaceStatusEl.textContent = text || "";
    workspaceBox.classList.toggle("is-invalid", kind === "err");
  }

  function applyFieldStatus(status) {
    lastStatus = status || null;
    if (!status) {
      setStatus("", "");
      return;
    }
    if (!status.ok) {
      setStatus("err", status.error || t("settings.pathInvalid"));
      return;
    }
    if (status.exists) {
      setStatus("ok", t("settings.pathOk", { path: status.resolved || "" }));
      return;
    }
    setStatus("warn", t("settings.pathWarn", { path: status.resolved || "" }));
  }

  function buildFields() {
    const kept = workspaceInput?.value || "";
    fieldsEl.innerHTML = "";
    const box = document.createElement("div");
    box.className = "settings-field";
    box.dataset.key = "workspace";
    box.innerHTML = `
      <label for="settings-workspace">${escapeHtml(t("settings.dir.workspace"))}</label>
      <div class="field-help">${escapeHtml(t("settings.dir.workspaceHelp"))}</div>
      <input id="settings-workspace" name="workspace" type="text" spellcheck="false" autocomplete="off" />
      <div class="field-status" data-status-for="workspace"></div>`;
    fieldsEl.appendChild(box);
    workspaceBox = box;
    workspaceInput = box.querySelector("input");
    workspaceStatusEl = box.querySelector(".field-status");
    if (workspaceInput) {
      workspaceInput.value = kept;
      workspaceInput.addEventListener("input", () => scheduleValidate());
      workspaceInput.addEventListener("blur", () => {
        validateWorkspace().catch(() => {});
      });
    }
    if (lastStatus) applyFieldStatus(lastStatus);
  }

  function scheduleValidate() {
    if (validateTimer) clearTimeout(validateTimer);
    validateTimer = setTimeout(() => {
      validateWorkspace().catch(() => {});
    }, 280);
  }

  async function validateWorkspace() {
    if (!workspaceInput) return null;
    const status = await api("/api/config/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "workspace", path: workspaceInput.value }),
    });
    applyFieldStatus(status);
    return status;
  }

  function fillFromConfig(cfg) {
    const dir = cfg.dirs?.workspace;
    if (workspaceInput) {
      workspaceInput.value = dir?.raw || cfg.workspace || "";
    }
    applyFieldStatus(dir || null);
  }

  function setFormError(message) {
    if (!errorEl) return;
    if (!message) {
      errorEl.hidden = true;
      errorEl.textContent = "";
      return;
    }
    errorEl.hidden = false;
    errorEl.textContent = message;
  }

  async function open() {
    setFormError("");
    overlay.hidden = false;
    openBtn.setAttribute("aria-expanded", "true");
    try {
      const cfg = await api("/api/config");
      fillFromConfig(cfg);
      workspaceInput?.focus();
      workspaceInput?.select();
    } catch (err) {
      setFormError(err.message || t("settings.loadFailed"));
    }
  }

  function close() {
    overlay.hidden = true;
    openBtn.setAttribute("aria-expanded", "false");
    setFormError("");
  }

  function isOpen() {
    return !overlay.hidden;
  }

  async function save(ev) {
    ev.preventDefault();
    if (saving || !workspaceInput) return;
    saving = true;
    saveBtn.disabled = true;
    setFormError("");
    try {
      const check = await validateWorkspace();
      if (!check?.ok) {
        setFormError(t("settings.fixInvalid"));
        return;
      }
      const cfg = await api("/api/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace: workspaceInput.value.trim() }),
      });
      fillFromConfig(cfg);
      window.dispatchEvent(
        new CustomEvent("featurehub:config-saved", {
          detail: cfg,
        })
      );
      close();
    } catch (err) {
      const fields = err.payload?.fields;
      if (fields?.workspace) applyFieldStatus(fields.workspace);
      setFormError(err.message || t("settings.saveFailed"));
    } finally {
      saving = false;
      saveBtn.disabled = false;
    }
  }

  buildFields();
  openBtn.addEventListener("click", () => {
    if (isOpen()) close();
    else open();
  });
  closeBtn?.addEventListener("click", close);
  cancelBtn?.addEventListener("click", close);
  form.addEventListener("submit", save);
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
    buildFields();
  });

  window.FeatureHubSettings = {
    open,
    close,
    isOpen,
  };
})();
