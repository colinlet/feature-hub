(() => {
  const overlay = document.getElementById("taskGitOverlay");
  const errorEl = document.getElementById("taskGitError");
  const closeBtn = document.getElementById("taskGitCloseBtn");
  const refreshBtn = document.getElementById("taskGitRefreshBtn");
  const workbenchEl = document.getElementById("taskGitWorkbench");
  const emptyStateEl = document.getElementById("taskGitEmptyState");
  const repoListEl = document.getElementById("taskGitRepoList");
  const branchListEl = document.getElementById("taskGitBranchList");
  const remoteListEl = document.getElementById("taskGitRemoteList");
  const historySplitEl = document.getElementById("taskGitHistorySplit");
  const historyWrapEl = document.getElementById("taskGitHistoryWrap");
  const historyHeadEl = document.getElementById("taskGitHistoryHead");
  const sidebarSplitterEl = document.getElementById("taskGitSidebarSplitter");
  const historySplitterEl = document.getElementById("taskGitHistorySplitter");
  const repoChipEl = document.getElementById("taskGitRepoChip");
  const branchPillEl = document.getElementById("taskGitBranchPill");
  const trackMetaEl = document.getElementById("taskGitTrackMeta");
  const workDetailEl = document.getElementById("taskGitWorkDetail");
  const fileListEl = document.getElementById("taskGitFileList");
  const diffLayoutEl = document.getElementById("taskGitDiffLayout");
  const splitterEl = document.getElementById("taskGitSplitter");
  const diffPathEl = document.getElementById("taskGitDiffPath");
  const diffScrollEl = document.getElementById("taskGitDiffScroll");
  const commitMsgEl = document.getElementById("taskGitCommitMsg");
  const commitBtn = document.getElementById("taskGitCommitBtn");
  const commitListEl = document.getElementById("taskGitCommitList");
  const commitDetailEl = document.getElementById("taskGitCommitDetail");
  const mainEl = document.getElementById("taskGitMain");
  const pullBtn = document.getElementById("taskGitPullBtn");
  const pushBtn = document.getElementById("taskGitPushBtn");
  const fetchBtn = document.getElementById("taskGitFetchBtn");
  const moreBtn = document.getElementById("taskGitMoreBtn");
  const moreMenu = document.getElementById("taskGitMoreMenu");
  const branchMenuEl = document.getElementById("taskGitBranchMenu");
  const createOverlay = document.getElementById("taskGitCreateOverlay");
  const createPanel = document.getElementById("taskGitCreatePanel");
  const createBaseEl = document.getElementById("taskGitCreateBase");
  const createNameEl = document.getElementById("taskGitCreateName");
  const createCheckoutEl = document.getElementById("taskGitCreateCheckout");
  const createCloseBtn = document.getElementById("taskGitCreateCloseBtn");
  const createCancelBtn = document.getElementById("taskGitCreateCancelBtn");
  const createConfirmBtn = document.getElementById("taskGitCreateConfirmBtn");
  const resetOverlay = document.getElementById("taskGitResetOverlay");
  const resetCloseBtn = document.getElementById("taskGitResetCloseBtn");
  const resetSummaryEl = document.getElementById("taskGitResetSummary");
  const resetCancelBtn = document.getElementById("taskGitResetCancelBtn");
  const resetConfirmBtn = document.getElementById("taskGitResetConfirmBtn");
  const rebaseOverlay = document.getElementById("taskGitRebaseOverlay");
  const rebaseCloseBtn = document.getElementById("taskGitRebaseCloseBtn");
  const rebaseOntoEl = document.getElementById("taskGitRebaseOnto");
  const rebaseCancelBtn = document.getElementById("taskGitRebaseCancelBtn");
  const rebaseConfirmBtn = document.getElementById("taskGitRebaseConfirmBtn");
  const rebaseBanner = document.getElementById("taskGitRebaseBanner");
  const rebaseBannerText = document.getElementById("taskGitRebaseBannerText");
  const rebaseAbortBtn = document.getElementById("taskGitRebaseAbortBtn");
  const rebaseContinueBtn = document.getElementById("taskGitRebaseContinueBtn");
  const toastEl = document.getElementById("taskGitToast");
  const RESET_ANCESTOR_MAX = 20;
  let toastTimer = null;

  if (!overlay || !workbenchEl || !diffScrollEl || !repoListEl || !commitListEl) return;

  const LEFT_WIDTH_KEY = "featurehub.taskGit.leftWidthPx";
  const LEFT_WIDTH_MIN = 160;
  const LEFT_WIDTH_MAX_RATIO = 0.42;
  const DIFF_PANE_MIN = 192;
  const SIDEBAR_WIDTH_KEY = "featurehub.taskGit.sidebarWidthPx";
  const SIDEBAR_WIDTH_MIN = 180;
  const SIDEBAR_WIDTH_MAX_RATIO = 0.45;
  const HISTORY_HEIGHT_KEY = "featurehub.taskGit.historyHeightPx";
  const HISTORY_HEIGHT_MIN = 120;
  const DETAIL_HEIGHT_MIN = 140;
  const COLLAPSED_SECTIONS_KEY = "featurehub.taskGit.collapsedSections";
  const COL_WIDTHS_KEY = "featurehub.taskGit.historyColWidths";
  const COL_VARS = ["--git-col-desc", "--git-col-commit", "--git-col-author", "--git-col-date"];
  const COL_MINS = [120, 64, 72, 88];
  const DEFAULT_COLLAPSED_SECTIONS = ["branches", "remotes"];

  let root = "";
  let kind = "workspace";
  let loading = false;
  let actionBusy = false;
  let changesLoading = false;
  let diffLoading = false;
  let diffSeq = 0;
  let viewSeq = 0;
  let changesSeq = 0;
  let contentPending = false;
  let contentPendingShown = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let contentPendingTimer = null;
  const PENDING_DELAY_MS = 120;

  /** @type {any[]} */
  let folders = [];
  /** @type {any | null} */
  let selectedRepo = null;
  /** @type {any[]} */
  let branchRows = [];
  /** @type {any[]} */
  let remoteGroups = [];
  /** @type {Set<string>} */
  let expandedPaths = new Set();
  /** @type {Set<string>} */
  let collapsedSections = new Set();
  /** @type {string} */
  let logRef = "HEAD";
  /** @type {boolean} */
  let viewingRemote = false;
  /** @type {string | null} */
  let selectedRemoteRef = null;
  /** @type {string | null} */
  let selectedLocalBranch = null;
  /** @type {any | null} */
  let branchMenuTarget = null;
  /** @type {"local" | "remote"} */
  let branchMenuKind = "local";
  /** @type {any[]} */
  let commits = [];
  /** @type {{ type: "uncommitted" } | { type: "commit", hash: string } | null} */
  let selection = null;
  /** @type {any[]} */
  let changeFiles = [];
  /** @type {string | null} */
  let uncommittedLatestMtime = null;
  /** @type {string | null} */
  let selectedFile = null;
  /** @type {Set<string>} */
  let checkedFiles = new Set();
  /** @type {any | null} */
  let currentDiff = null;
  /** @type {any | null} */
  let rebaseState = null;
  /** @type {null | "create" | "reset" | "rebase"} */
  let activePanel = null;

  function t(key, vars) {
    return window.FeatureHubI18n?.t?.(key, vars) ?? key;
  }

  function loadCollapsedSections() {
    try {
      const raw = localStorage.getItem(COLLAPSED_SECTIONS_KEY);
      if (!raw) return new Set(DEFAULT_COLLAPSED_SECTIONS);
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return new Set(DEFAULT_COLLAPSED_SECTIONS);
      return new Set(arr.map(String));
    } catch {
      return new Set(DEFAULT_COLLAPSED_SECTIONS);
    }
  }

  function saveCollapsedSections() {
    try {
      localStorage.setItem(COLLAPSED_SECTIONS_KEY, JSON.stringify([...collapsedSections]));
    } catch {
      /* ignore */
    }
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

  function folderKey(item) {
    return String(item?.resolved || item?.path || "");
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

  function busy() {
    return loading || actionBusy || changesLoading || diffLoading || contentPending;
  }

  function syncChromeDisabled() {
    if (refreshBtn) refreshBtn.disabled = busy();
    updateToolbar();
    updateCommitBar();
  }

  /** Clear actionBusy and refresh controls that may have rendered while busy (e.g. discard). */
  function clearActionBusy() {
    actionBusy = false;
    syncChromeDisabled();
    renderFileList();
  }

  function freshLocalBranchRow(row) {
    if (!row?.name) return row || null;
    return branchRows.find((r) => r.name === row.name) || row;
  }

  function applyContentPendingUi() {
    if (mainEl) {
      mainEl.classList.toggle("is-pending", contentPendingShown);
      mainEl.setAttribute("aria-busy", contentPendingShown ? "true" : "false");
    }
    if (commitListEl && !commits.length) renderHistoryList();
  }

  function beginViewLoad() {
    const seq = ++viewSeq;
    contentPending = true;
    syncChromeDisabled();
    if (contentPendingTimer) clearTimeout(contentPendingTimer);
    contentPendingTimer = setTimeout(() => {
      contentPendingTimer = null;
      if (seq !== viewSeq || !contentPending) return;
      contentPendingShown = true;
      applyContentPendingUi();
    }, PENDING_DELAY_MS);
    return seq;
  }

  function endViewLoad(seq) {
    if (seq !== viewSeq) return;
    contentPending = false;
    contentPendingShown = false;
    if (contentPendingTimer) {
      clearTimeout(contentPendingTimer);
      contentPendingTimer = null;
    }
    applyContentPendingUi();
    syncChromeDisabled();
    refreshScrollOverlays();
  }

  function isStaleView(seq) {
    return seq != null && seq !== viewSeq;
  }

  function hidePanels() {
    activePanel = null;
    if (createOverlay) createOverlay.hidden = true;
    if (resetOverlay) resetOverlay.hidden = true;
    if (rebaseOverlay) rebaseOverlay.hidden = true;
  }

  function applyI18nRoot(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(key);
    });
    rootEl.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (key) el.setAttribute("placeholder", t(key));
    });
    rootEl.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const key = el.getAttribute("data-i18n-title");
      if (key) el.setAttribute("title", t(key));
    });
    rootEl.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      const key = el.getAttribute("data-i18n-aria");
      if (key) el.setAttribute("aria-label", t(key));
    });
  }

  function hideToast() {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (!toastEl) return;
    toastEl.classList.remove("is-show", "is-ok", "is-error", "is-info");
    toastEl.hidden = true;
  }

  function showToast(message, { sticky = false, tone = "info" } = {}) {
    if (!toastEl || !message) return;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastEl.textContent = message;
    toastEl.className = `task-git-toast is-${tone} is-show`;
    toastEl.hidden = false;
    if (!sticky) {
      toastTimer = setTimeout(() => hideToast(), 2400);
    }
  }

  function softResetTarget() {
    if (!viewingCurrentLocalBranch()) return null;
    if (selection?.type !== "commit") return null;
    const idx = commits.findIndex(
      (c) => c.hash === selection.hash || c.short === selection.hash
    );
    if (idx < 1 || idx > RESET_ANCESTOR_MAX) return null;
    return { commit: commits[idx], index: idx };
  }

  function closeMoreMenu() {
    if (moreMenu) moreMenu.hidden = true;
  }

  function isDirty() {
    return !!(selectedRepo?.dirty || changeFiles.length);
  }

  function isUncommittedSelected() {
    return selection?.type === "uncommitted";
  }

  function selectedCommit() {
    if (selection?.type !== "commit") return null;
    return (
      commits.find((c) => c.hash === selection.hash || c.short === selection.hash) || null
    );
  }

  function formatDate(iso, { long = false } = {}) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
    try {
      if (long) {
        return new Intl.DateTimeFormat(undefined, {
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
          timeZoneName: "short",
        }).format(d);
      }
      return new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(d);
    } catch {
      return d.toLocaleString(undefined, { hour12: false });
    }
  }

  function trackingLabel(folder) {
    if (!folder?.upstream) return t("taskGit.trackingNone");
    return t("taskGit.trackingLine", {
      upstream: folder.upstream,
      ahead: folder.ahead ?? 0,
      behind: folder.behind ?? 0,
    });
  }

  function currentHeadBranchRow() {
    const name = selectedRepo?.branch || "";
    if (!name) return null;
    return branchRows.find((r) => r.name === name) || null;
  }

  function trackingLabelForBranch(row, folder) {
    if (row?.upstream) {
      return t("taskGit.trackingLine", {
        upstream: row.upstream,
        ahead: row.ahead ?? 0,
        behind: row.behind ?? 0,
      });
    }
    if (row?.remoteRef) {
      return t("taskGit.trackingRemoteOnly", { remoteRef: row.remoteRef });
    }
    if (!row && folder) return trackingLabel(folder);
    return t("taskGit.trackingNone");
  }

  function updateHeader() {
    if (!selectedRepo) {
      if (repoChipEl) repoChipEl.textContent = "—";
      if (branchPillEl) branchPillEl.textContent = "—";
      if (trackMetaEl) trackMetaEl.textContent = "";
      return;
    }
    if (repoChipEl) repoChipEl.textContent = selectedRepo.name || selectedRepo.path || "—";
    // Top chrome always reflects checked-out HEAD — not sidebar view selection.
    const headName = selectedRepo.branch || "—";
    if (branchPillEl) {
      branchPillEl.textContent = selectedRepo.detached
        ? `${headName} · ${t("taskGit.detached")}`
        : headName;
    }
    if (trackMetaEl) {
      const headRow = currentHeadBranchRow();
      const tracking = trackingLabelForBranch(headRow, selectedRepo);
      let viewingHint = "";
      if (viewingRemote && selectedRemoteRef) {
        viewingHint = t("taskGit.viewingRef", { ref: selectedRemoteRef });
      } else if (selectedLocalBranch && selectedLocalBranch !== headName) {
        viewingHint = t("taskGit.viewingRef", { ref: selectedLocalBranch });
      }
      trackMetaEl.textContent = viewingHint ? `${tracking} · ${viewingHint}` : tracking;
    }
  }

  function updateToolbar() {
    const dirty = isDirty();
    const detached = !!selectedRepo?.detached;
    const hasUpstream = !!selectedRepo?.upstream;
    const ahead = Number(selectedRepo?.ahead ?? 0) || 0;
    const behind = Number(selectedRepo?.behind ?? 0) || 0;
    const rebaseBusy = !!rebaseState?.inProgress;
    // Pull/push always target HEAD; browsing another ref must not block sync.
    const disableNet = actionBusy || dirty || detached || rebaseBusy || !selectedRepo;
    if (pullBtn) {
      pullBtn.textContent =
        hasUpstream && behind > 0 ? t("taskGit.pullCount", { count: behind }) : t("taskGit.pull");
      pullBtn.disabled = disableNet || !hasUpstream;
    }
    if (pushBtn) {
      pushBtn.textContent =
        hasUpstream && ahead > 0 ? t("taskGit.pushCount", { count: ahead }) : t("taskGit.push");
      pushBtn.disabled = disableNet || !hasUpstream;
    }
    if (fetchBtn) {
      fetchBtn.textContent = t("taskGit.fetch");
      fetchBtn.disabled = actionBusy || !selectedRepo || rebaseBusy;
    }
    if (moreBtn) {
      moreBtn.textContent = t("taskGit.more");
      moreBtn.disabled = !selectedRepo || actionBusy;
    }
    if (rebaseBanner) rebaseBanner.hidden = !rebaseBusy;
    if (rebaseBannerText) rebaseBannerText.textContent = t("taskGit.rebaseConflict");
    if (rebaseAbortBtn) rebaseAbortBtn.textContent = t("taskGit.rebaseAbort");
    if (rebaseContinueBtn) rebaseContinueBtn.textContent = t("taskGit.rebaseContinue");
    if (createConfirmBtn) createConfirmBtn.textContent = t("taskGit.createConfirm");
    if (createCancelBtn) createCancelBtn.textContent = t("taskGit.createCancel");
    if (resetConfirmBtn) resetConfirmBtn.textContent = t("taskGit.resetConfirmBtn");
    if (resetCancelBtn) resetCancelBtn.textContent = t("taskGit.createCancel");
    if (rebaseConfirmBtn) rebaseConfirmBtn.textContent = t("taskGit.rebaseStart");
    if (rebaseCancelBtn) rebaseCancelBtn.textContent = t("taskGit.createCancel");
  }

  function updateCommitBar() {
    const count = checkedFiles.size;
    if (commitMsgEl) {
      commitMsgEl.placeholder = t("taskGit.commitPlaceholder");
      commitMsgEl.disabled = actionBusy || !selectedRepo || !isUncommittedSelected();
    }
    if (commitBtn) {
      commitBtn.textContent = actionBusy ? t("taskGit.committing") : t("taskGit.commit");
      commitBtn.disabled =
        actionBusy || !isUncommittedSelected() || count === 0 || !selectedRepo;
    }
  }

  function updateDetailPane() {
    const showWork = isUncommittedSelected();
    if (workDetailEl) workDetailEl.hidden = !showWork;
    if (commitDetailEl) commitDetailEl.hidden = showWork;
    if (showWork) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => restoreLeftWidth());
      });
      updateCommitBar();
      return;
    }
    const commit = selectedCommit();
    if (!commitDetailEl) return;
    if (!commit) {
      commitDetailEl.textContent = t("taskGit.historyHint");
      return;
    }
    const fullHash = commit.hash || commit.short || "";
    const shortHash = commit.short || (fullHash ? fullHash.slice(0, 7) : "");
    const authorName = commit.author || "—";
    const authorEmail = commit.email ? ` <${commit.email}>` : "";
    const hashLine = shortHash
      ? `${fullHash} [${shortHash}]`
      : fullHash || "—";
    commitDetailEl.innerHTML = `
      <div class="task-git-commit-detail-card">
        <div class="task-git-commit-detail-subject">${escapeHtml(commit.subject || "—")}</div>
        <div class="task-git-commit-detail-grid">
          <div class="task-git-commit-detail-label">${escapeHtml(t("taskGit.detail.commit"))}</div>
          <div class="task-git-commit-detail-hash" title="${escapeHtml(fullHash)}">${escapeHtml(
            hashLine
          )}</div>
          <div class="task-git-commit-detail-label">${escapeHtml(t("taskGit.detail.author"))}</div>
          <div class="task-git-commit-detail-value">${escapeHtml(authorName)}${escapeHtml(
            authorEmail
          )}</div>
          <div class="task-git-commit-detail-label">${escapeHtml(t("taskGit.detail.date"))}</div>
          <div class="task-git-commit-detail-value">${escapeHtml(
            formatDate(commit.date, { long: true })
          )}</div>
        </div>
      </div>`;
  }

  function setSelection(next, { render = true } = {}) {
    selection = next;
    if (render) {
      renderHistoryList();
      updateDetailPane();
      updateCommitBar();
    }
  }

  function defaultSelectionAfterLoad() {
    if (!viewingRemote && isDirty()) {
      setSelection({ type: "uncommitted" });
      return;
    }
    if (commits[0]) {
      setSelection({ type: "commit", hash: commits[0].hash });
      return;
    }
    setSelection(null);
  }

  function statusLetter(status) {
    switch (status) {
      case "added":
        return "A";
      case "deleted":
        return "D";
      case "renamed":
        return "R";
      case "copied":
        return "C";
      case "untracked":
        return "?";
      case "unmerged":
        return "U";
      case "directory":
        return "/";
      default:
        return "M";
    }
  }

  function statusLabel(status) {
    const key = `taskGit.status.${status || "modified"}`;
    const label = t(key);
    return label === key ? String(status || "modified") : label;
  }

  function selectableFiles() {
    return changeFiles.filter((f) => !f.isDir && f.status !== "unmerged");
  }

  function renderRepoList() {
    if (!repoListEl) return;
    repoListEl.innerHTML = "";
    for (const item of folders) {
      const key = folderKey(item);
      const selected = selectedRepo && folderKey(selectedRepo) === key;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `task-git-side-item${selected ? " is-selected" : ""}`;
      const dirty = !!item.dirty;
      const badge = dirty
        ? `<span class="task-git-side-badge is-dirty">${escapeHtml(
            String(item.dirtyCount ?? t("taskGit.dirty"))
          )}</span>`
        : `<span class="task-git-side-badge is-clean">${escapeHtml(t("taskGit.clean"))}</span>`;
      btn.innerHTML = `
        <div class="task-git-side-item-main">
          <span class="task-git-side-name">${escapeHtml(item.name || item.path || "")}</span>
          <span class="task-git-side-meta">${escapeHtml(item.path || "")}</span>
        </div>
        ${badge}`;
      btn.addEventListener("click", () => selectRepo(item));
      repoListEl.appendChild(btn);
    }
    refreshScrollOverlays();
  }

  /**
   * @param {{ name: string, fullPath?: string, data?: any }[]} entries
   * @returns {{ folders: Map<string, any>, leaves: any[] }}
   */
  function buildPathTree(entries) {
    const rootNode = { folders: new Map(), leaves: [] };
    for (const entry of entries) {
      const parts = String(entry.name || "")
        .split("/")
        .filter(Boolean);
      if (!parts.length) continue;
      let node = rootNode;
      let path = "";
      for (let i = 0; i < parts.length; i += 1) {
        const part = parts[i];
        const isLeaf = i === parts.length - 1;
        path = path ? `${path}/${part}` : part;
        if (isLeaf) {
          node.leaves.push({
            label: part,
            fullName: entry.name,
            fullPath: entry.fullPath || path,
            data: entry.data,
          });
        } else {
          if (!node.folders.has(part)) {
            node.folders.set(part, { name: part, fullPath: path, folders: new Map(), leaves: [] });
          }
          node = node.folders.get(part);
        }
      }
    }
    return rootNode;
  }

  function toggleExpandedPath(path) {
    if (expandedPaths.has(path)) expandedPaths.delete(path);
    else expandedPaths.add(path);
  }

  function ensurePathExpanded(path) {
    if (!path) return;
    const parts = String(path).split("/").filter(Boolean);
    let cur = "";
    for (let i = 0; i < parts.length - 1; i += 1) {
      cur = cur ? `${cur}/${parts[i]}` : parts[i];
      expandedPaths.add(cur);
    }
  }

  function renderTreeNode(parentEl, node, opts) {
    const folderNames = [...node.folders.keys()].sort((a, b) => a.localeCompare(b));
    for (const name of folderNames) {
      const folder = node.folders.get(name);
      const pathKey = opts.pathPrefix
        ? `${opts.pathPrefix}/${folder.fullPath}`
        : folder.fullPath;
      const open = expandedPaths.has(pathKey);
      const wrap = document.createElement("div");
      wrap.className = "task-git-tree-group";
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "task-git-tree-folder";
      toggle.innerHTML = `<span>${open ? "▾" : "▸"}</span><span>${escapeHtml(folder.name)}/</span>`;
      if (opts.folderTitle) toggle.title = opts.folderTitle(folder, pathKey) || "";
      toggle.addEventListener("click", () => {
        toggleExpandedPath(pathKey);
        opts.onRerender();
      });
      wrap.appendChild(toggle);
      const children = document.createElement("div");
      children.className = "task-git-tree-children";
      children.hidden = !open;
      if (open) renderTreeNode(children, folder, opts);
      wrap.appendChild(children);
      parentEl.appendChild(wrap);
    }
    const leaves = [...node.leaves].sort((a, b) =>
      String(a.fullName).localeCompare(String(b.fullName))
    );
    for (const leaf of leaves) {
      opts.renderLeaf(parentEl, leaf);
    }
  }

  function closeBranchMenu() {
    branchMenuTarget = null;
    branchMenuKind = "local";
    if (!branchMenuEl) return;
    branchMenuEl.hidden = true;
    branchMenuEl.style.left = "";
    branchMenuEl.style.top = "";
    branchMenuEl.style.pointerEvents = "none";
  }

  function openBranchMenu(row, anchorEl, clientX, clientY, kind = "local") {
    if (!branchMenuEl || !row) return;
    branchMenuKind = kind === "remote" ? "remote" : "local";
    const menuRow =
      branchMenuKind === "local" ? freshLocalBranchRow(row) || row : row;
    branchMenuTarget = menuRow;
    closeMoreMenu();
    if (branchMenuEl.parentElement !== document.body) {
      document.body.appendChild(branchMenuEl);
    }
    branchMenuEl.hidden = false;
    branchMenuEl.style.pointerEvents = "auto";
    applyI18nDom();
    // Local: 检出 / 变基… / 重命名 / 删除（当前检出分支隐藏检出、删除置灰）
    // Remote: 仅检出
    // Note: sidebar select only changes view; delete is gated on git HEAD (row.current).
    branchMenuEl.querySelectorAll("button[data-act]").forEach((btn) => {
      if (!(btn instanceof HTMLButtonElement)) return;
      const act = btn.getAttribute("data-act");
      if (branchMenuKind === "remote") {
        btn.hidden = act !== "checkout";
        btn.disabled = false;
        btn.classList.remove("is-blocked");
        btn.setAttribute("aria-disabled", "false");
        btn.removeAttribute("title");
      } else {
        const isHead = !!menuRow.current;
        btn.hidden = act === "checkout" && isHead;
        const blockDelete = act === "delete" && isHead;
        // Keep clickable when blocked so we can toast why delete is unavailable.
        btn.disabled = false;
        btn.classList.toggle("is-blocked", blockDelete);
        btn.setAttribute("aria-disabled", blockDelete ? "true" : "false");
        if (blockDelete) btn.title = t("taskGit.branchAct.deleteCurrentBlocked");
        else btn.removeAttribute("title");
      }
    });
    const place = () => {
      const rect = branchMenuEl.getBoundingClientRect();
      const pad = 6;
      let left = clientX;
      let top = clientY;
      if (anchorEl) {
        const a = anchorEl.getBoundingClientRect();
        left = a.right - rect.width;
        top = a.bottom + 4;
      }
      left = Math.max(pad, Math.min(left, window.innerWidth - rect.width - pad));
      top = Math.max(pad, Math.min(top, window.innerHeight - rect.height - pad));
      branchMenuEl.style.left = `${Math.round(left)}px`;
      branchMenuEl.style.top = `${Math.round(top)}px`;
    };
    place();
    requestAnimationFrame(place);
  }

  function branchLeafHoverTitle(row) {
    const parts = [row.name];
    if (row.current) parts.push(t("taskGit.current"));
    if (row.hasRemoteSame || row.remoteRef) {
      parts.push(
        t("taskGit.remoteMapped", {
          remoteRef: row.remoteRef || `origin/${row.name}`,
        })
      );
    } else {
      parts.push(t("taskGit.localOnly"));
    }
    if (row.upstream) {
      parts.push(t("taskGit.aheadBehind", { ahead: row.ahead ?? 0, behind: row.behind ?? 0 }));
    }
    parts.push(t("taskGit.branchAct.contextHintLocal"));
    return parts.filter(Boolean).join(" · ");
  }

  function appendBranchLeaf(parent, leaf) {
    const row = leaf.data;
    const selected =
      !viewingRemote &&
      (selectedLocalBranch ? selectedLocalBranch === row.name : !!row.current);
    const isHead = !!row.current;
    const wrap = document.createElement("div");
    wrap.className = `task-git-side-item is-tree-leaf${selected ? " is-selected" : ""}${
      isHead ? " is-current" : ""
    }`;
    const hit = document.createElement("button");
    hit.type = "button";
    hit.className = "task-git-side-item-hit";
    hit.title = branchLeafHoverTitle(row);
    const currentTag = isHead
      ? `<span class="task-git-side-current-tag">${escapeHtml(t("taskGit.current"))}</span>`
      : "";
    hit.innerHTML = `
      <div class="task-git-side-item-main">
        <span class="task-git-side-name">${escapeHtml(leaf.label)}${currentTag}</span>
      </div>`;
    hit.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      selectLocalBranch(row);
    });
    wrap.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      openBranchMenu(row, null, ev.clientX, ev.clientY);
    });
    wrap.appendChild(hit);
    parent.appendChild(wrap);
  }

  function appendRemoteLeaf(parent, leaf) {
    const branch = leaf.data;
    const ref = String(branch.ref || "");
    const localName = String(branch.name || leaf.label || "");
    const wrap = document.createElement("div");
    wrap.className = "task-git-side-item is-tree-leaf";
    const hit = document.createElement("button");
    hit.type = "button";
    hit.className = "task-git-side-item-hit";
    const baseTitle = ref || leaf.fullName || "";
    hit.title = baseTitle
      ? `${baseTitle} · ${t("taskGit.branchAct.contextHintRemote")}`
      : t("taskGit.branchAct.contextHintRemote");
    hit.innerHTML = `
      <div class="task-git-side-item-main">
        <span class="task-git-side-name">${escapeHtml(leaf.label)}</span>
      </div>`;
    // Remote leaves are not selectable; actions via context menu only.
    hit.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    const menuRow = { name: ref || localName, ref, localName, isRemote: true };
    wrap.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      if (!ref) return;
      openBranchMenu(menuRow, null, ev.clientX, ev.clientY, "remote");
    });
    wrap.appendChild(hit);
    parent.appendChild(wrap);
  }

  function selectLocalBranch(row) {
    if (!row?.name) return;
    if (
      !viewingRemote &&
      selectedLocalBranch === row.name &&
      contentPending
    ) {
      return;
    }
    viewingRemote = false;
    selectedRemoteRef = null;
    selectedLocalBranch = row.name;
    logRef = row.name;
    closeBranchMenu();
    renderBranchList();
    updateHeader();
    updateToolbar();
    const seq = beginViewLoad();
    loadBranches(row.name, { seq }).then(() => {
      if (isStaleView(seq)) return;
      updateHeader();
      updateToolbar();
      if (row.current) defaultSelectionAfterLoad();
      else if (commits[0]) setSelection({ type: "commit", hash: commits[0].hash });
      else setSelection(null);
    }).finally(() => endViewLoad(seq));
  }

  function renderBranchList() {
    if (!branchListEl) return;
    if (!branchRows.length) {
      branchListEl.innerHTML = `<div class="task-git-empty">${escapeHtml(t("taskGit.branchesEmpty"))}</div>`;
      refreshScrollOverlays();
      return;
    }
    if (!selectedLocalBranch && !viewingRemote) {
      const cur = branchRows.find((r) => r.current);
      if (cur?.name) selectedLocalBranch = cur.name;
    }
    branchListEl.innerHTML = "";
    const tree = buildPathTree(
      branchRows.map((row) => ({ name: row.name, data: row }))
    );
    renderTreeNode(branchListEl, tree, {
      pathPrefix: "",
      onRerender: renderBranchList,
      renderLeaf: appendBranchLeaf,
    });
    refreshScrollOverlays();
  }

  function renderRemoteList() {
    if (!remoteListEl) return;
    if (!remoteGroups.length) {
      remoteListEl.innerHTML = `<div class="task-git-empty">${escapeHtml(t("taskGit.noRemotes"))}</div>`;
      refreshScrollOverlays();
      return;
    }
    if (selectedRemoteRef) {
      const hit = remoteGroups.find((r) =>
        (r.branches || []).some((b) => b.ref === selectedRemoteRef)
      );
      if (hit) {
        const branch = (hit.branches || []).find((b) => b.ref === selectedRemoteRef);
        const branchName = branch?.name || "";
        expandedPaths.add(String(hit.name));
        if (branchName) ensurePathExpanded(`${hit.name}/${branchName}`);
      }
    }
    remoteListEl.innerHTML = "";
    for (const remote of remoteGroups) {
      const name = String(remote.name || "");
      const open = expandedPaths.has(name);
      const wrap = document.createElement("div");
      wrap.className = "task-git-tree-group";
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "task-git-tree-folder";
      toggle.innerHTML = `<span>${open ? "▾" : "▸"}</span><span>${escapeHtml(name)}</span>`;
      toggle.title = remote.url || name;
      toggle.addEventListener("click", () => {
        toggleExpandedPath(name);
        renderRemoteList();
      });
      wrap.appendChild(toggle);
      const children = document.createElement("div");
      children.className = "task-git-tree-children";
      children.hidden = !open;
      if (open) {
        const tree = buildPathTree(
          (remote.branches || []).map((b) => ({
            name: b.name || b.ref || "",
            data: b,
          }))
        );
        renderTreeNode(children, tree, {
          pathPrefix: name,
          onRerender: renderRemoteList,
          renderLeaf: appendRemoteLeaf,
        });
      }
      wrap.appendChild(children);
      remoteListEl.appendChild(wrap);
    }
    refreshScrollOverlays();
  }

  function applySectionCollapse() {
    overlay.querySelectorAll(".task-git-side-section[data-section]").forEach((section) => {
      const id = section.getAttribute("data-section");
      if (!id) return;
      const collapsed = collapsedSections.has(id);
      section.classList.toggle("is-collapsed", collapsed);
      const caret = section.querySelector("[data-caret]");
      if (caret) caret.textContent = collapsed ? "▸" : "▾";
    });
    refreshScrollOverlays();
  }

  function bindSectionToggles() {
    overlay.querySelectorAll("[data-section-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-section-toggle");
        if (!id) return;
        if (collapsedSections.has(id)) collapsedSections.delete(id);
        else collapsedSections.add(id);
        saveCollapsedSections();
        applySectionCollapse();
      });
    });
  }

  function viewingCurrentLocalBranch() {
    if (viewingRemote || !selectedRepo) return false;
    const current = selectedRepo.branch || "";
    if (!selectedLocalBranch) return true;
    return selectedLocalBranch === current;
  }

  function renderHistoryList() {
    if (!commitListEl) return;
    const rows = [];
    if (viewingCurrentLocalBranch() && isDirty()) {
      rows.push({ kind: "uncommitted" });
    }
    for (const c of commits) rows.push({ kind: "commit", commit: c });
    if (!rows.length) {
      const emptyMsg =
        contentPending || contentPendingShown
          ? t("taskGit.switching")
          : t("taskGit.commitsEmpty");
      commitListEl.innerHTML = `<div class="task-git-empty">${escapeHtml(emptyMsg)}</div>`;
      refreshScrollOverlays();
      return;
    }
    commitListEl.innerHTML = "";
    for (const row of rows) {
      const btn = document.createElement("button");
      btn.type = "button";
      if (row.kind === "uncommitted") {
        const selected = isUncommittedSelected();
        const touched = uncommittedLatestMtime
          ? formatDate(uncommittedLatestMtime)
          : "—";
        btn.className = `task-git-commit-row is-uncommitted${selected ? " is-selected" : ""}`;
        btn.innerHTML = `
          <span class="task-git-commit-desc">${escapeHtml(t("taskGit.uncommitted"))}</span>
          <span class="task-git-commit-hash">*</span>
          <span class="task-git-commit-author">*</span>
          <span class="task-git-commit-date">${escapeHtml(touched)}</span>`;
        btn.addEventListener("click", () => setSelection({ type: "uncommitted" }));
      } else {
        const c = row.commit;
        const selected =
          selection?.type === "commit" &&
          (selection.hash === c.hash || selection.hash === c.short);
        btn.className = `task-git-commit-row${selected ? " is-selected" : ""}`;
        btn.innerHTML = `
          <span class="task-git-commit-desc" title="${escapeHtml(c.subject || "")}">${escapeHtml(
            c.subject || ""
          )}</span>
          <span class="task-git-commit-hash">${escapeHtml(c.short || c.hash || "")}</span>
          <span class="task-git-commit-author" title="${escapeHtml(c.author || "")}">${escapeHtml(
            c.author || "—"
          )}</span>
          <span class="task-git-commit-date">${escapeHtml(formatDate(c.date))}</span>`;
        btn.addEventListener("click", () => setSelection({ type: "commit", hash: c.hash }));
      }
      commitListEl.appendChild(btn);
    }
    refreshScrollOverlays();
  }

  function renderFileList() {
    if (!fileListEl) return;
    if (changesLoading && !changeFiles.length) {
      fileListEl.innerHTML = `<div class="task-git-empty">${escapeHtml(t("taskGit.changesLoading"))}</div>`;
      refreshScrollOverlays();
      return;
    }
    if (!changeFiles.length) {
      fileListEl.innerHTML = `<div class="task-git-empty">${escapeHtml(t("taskGit.workClean"))}</div>`;
      refreshScrollOverlays();
      return;
    }
    fileListEl.innerHTML = "";
    const selectable = selectableFiles();
    const selectedCount = selectable.filter((f) => checkedFiles.has(f.path)).length;
    const toolbar = document.createElement("div");
    toolbar.className = "task-git-file-toolbar";
    const allCheck = document.createElement("input");
    allCheck.type = "checkbox";
    allCheck.className = "task-git-file-check";
    allCheck.checked = selectable.length > 0 && selectedCount === selectable.length;
    allCheck.indeterminate = selectedCount > 0 && selectedCount < selectable.length;
    allCheck.disabled = selectable.length === 0 || actionBusy;
    allCheck.addEventListener("change", () => {
      if (allCheck.checked) for (const f of selectable) checkedFiles.add(f.path);
      else for (const f of selectable) checkedFiles.delete(f.path);
      renderFileList();
      updateCommitBar();
    });
    const allLabel = document.createElement("label");
    allLabel.appendChild(allCheck);
    const allText = document.createElement("span");
    allText.textContent =
      selectedCount === selectable.length && selectable.length > 0
        ? t("taskGit.selectNone")
        : t("taskGit.selectAll");
    allLabel.appendChild(allText);
    toolbar.appendChild(allLabel);
    const selCount = document.createElement("span");
    selCount.className = "task-git-file-sel-count";
    selCount.textContent = t("taskGit.filesSelected", { count: selectedCount });
    toolbar.appendChild(selCount);
    const discardAllBtn = document.createElement("button");
    discardAllBtn.type = "button";
    discardAllBtn.className = "task-git-file-discard-all";
    discardAllBtn.textContent = t("taskGit.discardSelected");
    discardAllBtn.disabled = selectedCount === 0 || actionBusy;
    discardAllBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      discardCheckedFiles();
    });
    toolbar.appendChild(discardAllBtn);
    fileListEl.appendChild(toolbar);

    const rows = document.createElement("div");
    rows.className = "task-git-file-rows";
    for (const file of changeFiles) {
      const path = String(file.path || "");
      const row = document.createElement("div");
      row.className = `task-git-file-item${selectedFile === path ? " is-selected" : ""}${
        file.isDir ? " is-dir" : ""
      }`;
      const main = document.createElement("button");
      main.type = "button";
      main.className = "task-git-file-main";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "task-git-file-check";
      check.disabled = !!file.isDir || file.status === "unmerged" || actionBusy;
      check.checked = checkedFiles.has(path);
      check.addEventListener("click", (ev) => ev.stopPropagation());
      check.addEventListener("change", () => {
        if (check.checked) checkedFiles.add(path);
        else checkedFiles.delete(path);
        renderFileList();
        updateCommitBar();
      });
      const code = document.createElement("span");
      code.className = `task-git-file-code is-${file.status || "modified"}`;
      code.textContent = statusLetter(file.status);
      const pathWrap = document.createElement("span");
      pathWrap.className = "task-git-file-path";
      const fullPathTitle =
        file.oldPath && file.status === "renamed" ? `${file.oldPath} → ${path}` : path;
      pathWrap.title = fullPathTitle;
      if (file.oldPath && file.status === "renamed") {
        const ren = document.createElement("span");
        ren.className = "task-git-file-rename";
        ren.textContent = `${file.oldPath} →`;
        pathWrap.appendChild(ren);
      }
      const pathSpan = document.createElement("span");
      pathSpan.textContent = path;
      pathWrap.appendChild(pathSpan);
      const st = document.createElement("span");
      st.className = "task-git-file-status";
      st.textContent = statusLabel(file.status);
      main.appendChild(check);
      main.appendChild(code);
      main.appendChild(pathWrap);
      main.appendChild(st);
      main.addEventListener("click", (ev) => {
        if (ev.target === check) return;
        if (selectedFile === path) return;
        selectedFile = path;
        if (!isUncommittedSelected()) setSelection({ type: "uncommitted" });
        renderFileList();
        loadDiff(path);
      });
      const actions = document.createElement("div");
      actions.className = "task-git-file-actions";
      const discardBtnEl = document.createElement("button");
      discardBtnEl.type = "button";
      discardBtnEl.className = "task-git-file-discard";
      discardBtnEl.textContent = t("taskGit.discardFile");
      discardBtnEl.disabled = file.status === "unmerged" || actionBusy;
      discardBtnEl.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        discardFile(file);
      });
      actions.appendChild(discardBtnEl);
      row.appendChild(main);
      row.appendChild(actions);
      rows.appendChild(row);
    }
    fileListEl.appendChild(rows);
    refreshScrollOverlays();
  }

  function parseDiff(diffText) {
    const lines = String(diffText || "").split("\n");
    if (lines.length && lines[lines.length - 1] === "") lines.pop();
    const blocks = [];
    let metaBuf = [];
    let hunk = null;
    let oldLn = 0;
    let newLn = 0;
    const flushMeta = () => {
      if (!metaBuf.length) return;
      blocks.push({ type: "meta", lines: metaBuf });
      metaBuf = [];
    };
    const flushHunk = () => {
      if (!hunk) return;
      hunk.raw = [hunk.header, ...hunk.rows.map((r) => r.text)].join("\n");
      blocks.push(hunk);
      hunk = null;
    };
    for (const line of lines) {
      if (line.startsWith("@@")) {
        flushMeta();
        flushHunk();
        const m = line.match(/^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s@@/);
        oldLn = m ? Number(m[1]) : 0;
        newLn = m ? Number(m[2]) : 0;
        hunk = { type: "hunk", header: line, raw: "", rows: [] };
        continue;
      }
      if (!hunk) {
        metaBuf.push(line);
        continue;
      }
      if (line.startsWith("+") && !line.startsWith("+++")) {
        hunk.rows.push({ kind: "add", oldNo: "", newNo: String(newLn), text: line });
        newLn += 1;
      } else if (line.startsWith("-") && !line.startsWith("---")) {
        hunk.rows.push({ kind: "del", oldNo: String(oldLn), newNo: "", text: line });
        oldLn += 1;
      } else if (line.startsWith("\\")) {
        hunk.rows.push({ kind: "meta", oldNo: "", newNo: "", text: line });
      } else {
        hunk.rows.push({
          kind: "ctx",
          oldNo: String(oldLn),
          newNo: String(newLn),
          text: line.startsWith(" ") ? line : ` ${line}`,
        });
        oldLn += 1;
        newLn += 1;
      }
    }
    flushMeta();
    flushHunk();
    return blocks;
  }

  function renderDiffPath(payload) {
    if (!diffPathEl) return;
    if (!payload?.file) {
      diffPathEl.hidden = true;
      diffPathEl.textContent = "";
      return;
    }
    diffPathEl.hidden = false;
    if (payload.oldPath && payload.status === "renamed") {
      diffPathEl.innerHTML = `<span class="task-git-diff-path-old">${escapeHtml(
        payload.oldPath
      )}</span> → ${escapeHtml(payload.file)}`;
    } else {
      diffPathEl.textContent = payload.file;
    }
  }

  function renderHunkBlocks(payload) {
    const blocks = parseDiff(payload.diff);
    if (!blocks.length) {
      return `<div class="task-git-empty">${escapeHtml(t("taskGit.diffEmpty"))}</div>`;
    }
    const canDiscard = payload.status !== "unmerged" && !payload.binary;
    const parts = [];
    blocks.forEach((block, idx) => {
      if (block.type === "meta") {
        const text = block.lines.join("\n").trim();
        if (!text) return;
        parts.push(`<div class="task-git-diff-meta-block">${escapeHtml(text)}</div>`);
        return;
      }
      const rows = block.rows
        .map((r) => {
          const cls =
            r.kind === "add" ? "diff-add" : r.kind === "del" ? "diff-del" : "diff-ctx";
          const sign =
            r.kind === "add" ? "+" : r.kind === "del" ? "-" : r.text.startsWith(" ") ? " " : "";
          const body = r.text.length ? r.text.slice(1) : "";
          return `<tr class="${cls}">
            <td class="diff-ln">${escapeHtml(r.oldNo)}</td>
            <td class="diff-ln">${escapeHtml(r.newNo)}</td>
            <td class="diff-sign">${escapeHtml(sign)}</td>
            <td>${escapeHtml(body) || " "}</td>
          </tr>`;
        })
        .join("");
      const discardBtn = canDiscard
        ? `<button type="button" class="task-git-hunk-discard" data-hunk-idx="${idx}">${escapeHtml(
            t("taskGit.discardHunk")
          )}</button>`
        : "";
      parts.push(`
        <section class="task-git-hunk" data-hunk-idx="${idx}">
          <div class="task-git-hunk-head">
            <div class="task-git-hunk-meta" title="${escapeHtml(block.header)}">${escapeHtml(
              block.header
            )}</div>
            ${discardBtn}
          </div>
          <table class="task-git-diff-table"><tbody>${rows}</tbody></table>
        </section>`);
    });
    return parts.join("");
  }

  function bindHunkActions(payload) {
    const blocks = parseDiff(payload.diff);
    diffScrollEl.querySelectorAll("[data-hunk-idx]").forEach((btn) => {
      if (!(btn instanceof HTMLButtonElement)) return;
      if (!btn.classList.contains("task-git-hunk-discard")) return;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const idx = Number(btn.getAttribute("data-hunk-idx"));
        const block = blocks[idx];
        if (!block || block.type !== "hunk" || actionBusy) return;
        if (!window.confirm(t("taskGit.discardConfirm"))) return;
        await discardHunk(block.raw);
      });
    });
  }

  function syncDiffViewportWidth() {
    if (!diffScrollEl) return;
    const vw = Math.max(0, Math.ceil(diffScrollEl.clientWidth || 0));
    if (vw > 0) {
      diffScrollEl.style.setProperty("--git-diff-viewport-w", `${vw}px`);
    } else {
      diffScrollEl.style.removeProperty("--git-diff-viewport-w");
    }
  }

  function syncDiffBlockWidths() {
    const inner = diffScrollEl.querySelector(".task-git-diff-scroll-inner");
    syncDiffViewportWidth();
    if (!inner) return;
    inner.style.width = "";
    const tables = [...inner.querySelectorAll(".task-git-diff-table")];
    for (const table of tables) table.style.width = "max-content";
    let width = Math.ceil(inner.getBoundingClientRect().width);
    for (const table of tables) width = Math.max(width, Math.ceil(table.scrollWidth));
    width = Math.max(width, Math.ceil(diffScrollEl.clientWidth || 0));
    inner.style.width = `${width}px`;
    for (const table of tables) table.style.width = "100%";
    syncDiffViewportWidth();
  }

  function renderDiffPane(payload, errMessage) {
    renderDiffPath(payload && !errMessage ? payload : null);
    if (errMessage) {
      currentDiff = null;
      diffScrollEl.innerHTML = `<div class="task-git-empty">${escapeHtml(errMessage)}</div>`;
      refreshScrollOverlays();
      return;
    }
    if (payload == null && diffLoading) {
      currentDiff = null;
      diffScrollEl.innerHTML = `<div class="task-git-empty">${escapeHtml(t("taskGit.diffLoading"))}</div>`;
      refreshScrollOverlays();
      return;
    }
    if (!payload) {
      currentDiff = null;
      diffScrollEl.innerHTML = `<div class="task-git-empty">${escapeHtml(
        changeFiles.length ? t("taskGit.diffEmpty") : t("taskGit.workClean")
      )}</div>`;
      refreshScrollOverlays();
      return;
    }
    if (payload.error === "directory" || payload.status === "directory") {
      currentDiff = payload;
      diffScrollEl.innerHTML = `<div class="task-git-empty">${escapeHtml(t("taskGit.diffDirectory"))}</div>`;
      refreshScrollOverlays();
      return;
    }
    if (payload.binary) {
      currentDiff = payload;
      diffScrollEl.innerHTML = `<div class="task-git-empty">${escapeHtml(t("taskGit.diffBinary"))}</div>`;
      refreshScrollOverlays();
      return;
    }
    currentDiff = payload;
    const notes = payload.truncated ? [t("taskGit.diffTruncated")] : [];
    const noteHtml = notes.length
      ? `<div class="task-git-diff-note">${escapeHtml(notes.join(" · "))}</div>`
      : "";
    diffScrollEl.innerHTML = `<div class="task-git-diff-scroll-inner">${noteHtml}${renderHunkBlocks(
      payload
    )}</div>`;
    bindHunkActions(payload);
    syncDiffBlockWidths();
    refreshScrollOverlays();
  }

  function applyChangesPayload(data, { keepSelection = true } = {}) {
    changeFiles = Array.isArray(data?.files) ? data.files : [];
    uncommittedLatestMtime =
      typeof data?.latestMtime === "string" && data.latestMtime ? data.latestMtime : null;
    if (selectedRepo) {
      if (data?.branch) selectedRepo = { ...selectedRepo, branch: data.branch };
      if (typeof data?.dirtyCount === "number") {
        selectedRepo = {
          ...selectedRepo,
          dirtyCount: data.dirtyCount,
          dirty: data.dirtyCount > 0,
        };
      }
      const key = folderKey(selectedRepo);
      folders = folders.map((f) => (folderKey(f) === key ? { ...f, ...selectedRepo } : f));
    }
    const valid = new Set(changeFiles.filter((f) => !f.isDir).map((f) => f.path));
    checkedFiles = new Set([...checkedFiles].filter((p) => valid.has(p)));
    if (!(keepSelection && selectedFile && valid.has(selectedFile))) {
      selectedFile = changeFiles.find((f) => !f.isDir)?.path || changeFiles[0]?.path || null;
    }
    updateHeader();
    renderRepoList();
    renderHistoryList();
    renderFileList();
    updateDetailPane();
    updateCommitBar();
  }

  function applyBranchesPayload(data) {
    if (data?.folder && selectedRepo) {
      selectedRepo = { ...selectedRepo, ...data.folder };
      const key = folderKey(selectedRepo);
      folders = folders.map((f) => (folderKey(f) === key ? { ...f, ...data.folder } : f));
    }
    branchRows = Array.isArray(data?.branches) ? data.branches : [];
    remoteGroups = Array.isArray(data?.remotes) ? data.remotes : [];
    commits = Array.isArray(data?.commits) ? data.commits : [];
    rebaseState = data?.rebase || null;
    if (data?.ref) logRef = String(data.ref);
    if (
      selection?.type === "commit" &&
      !commits.some((c) => c.hash === selection.hash || c.short === selection.hash)
    ) {
      selection = commits[0] ? { type: "commit", hash: commits[0].hash } : null;
    }
    if (selection?.type === "uncommitted" && (!viewingCurrentLocalBranch() || !isDirty())) {
      selection = commits[0] ? { type: "commit", hash: commits[0].hash } : null;
    }
    updateHeader();
    updateToolbar();
    renderRepoList();
    renderBranchList();
    renderRemoteList();
    renderHistoryList();
    updateDetailPane();
    fillBranchSelects();
    if (activePanel === "reset") syncResetPanel();
  }

  function fillBranchSelects() {
    const names = branchRows.map((b) => b.name).filter(Boolean);
    const current = selectedRepo?.branch || names[0] || "";
    const fill = (el, preferred) => {
      if (!el) return;
      const prev = el.value;
      el.innerHTML = names
        .map(
          (n) =>
            `<option value="${escapeHtml(n)}"${n === (prev || preferred) ? " selected" : ""}>${escapeHtml(
              n
            )}</option>`
        )
        .join("");
      if (!el.value && preferred) el.value = preferred;
    };
    fill(createBaseEl, current);
    fill(rebaseOntoEl, names.find((n) => n !== current) || names[0] || "");
  }

  async function loadChanges({ seq } = {}) {
    if (!selectedRepo) return;
    const cseq = ++changesSeq;
    changesLoading = true;
    syncChromeDisabled();
    renderFileList();
    try {
      const q = new URLSearchParams({
        root,
        kind,
        path: String(selectedRepo.path || ""),
      });
      const data = await api(`/api/task/git-changes?${q}`);
      if (cseq !== changesSeq || isStaleView(seq)) return;
      applyChangesPayload(data, { keepSelection: false });
      if (selectedFile) await loadDiff(selectedFile);
      else renderDiffPane(null);
    } catch (err) {
      if (cseq !== changesSeq || isStaleView(seq)) return;
      setError(err.message || t("taskGit.changesFailed"));
      changeFiles = [];
      uncommittedLatestMtime = null;
      renderFileList();
      renderDiffPane(null);
    } finally {
      if (cseq === changesSeq) {
        changesLoading = false;
        syncChromeDisabled();
        if (!isStaleView(seq)) {
          renderHistoryList();
          updateDetailPane();
        }
      }
    }
  }

  async function loadBranches(ref, { seq } = {}) {
    if (!selectedRepo) return;
    try {
      const q = new URLSearchParams({
        root,
        kind,
        path: String(selectedRepo.path || ""),
      });
      if (ref) q.set("ref", ref);
      const data = await api(`/api/task/git-branches?${q}`);
      if (isStaleView(seq)) return;
      applyBranchesPayload(data);
    } catch (err) {
      if (isStaleView(seq)) return;
      setError(err.message || t("taskGit.branchesFailed"));
    }
  }

  async function loadDiff(filePath) {
    if (!selectedRepo || !filePath) return;
    const seq = ++diffSeq;
    diffLoading = true;
    syncChromeDisabled();
    renderDiffPane(null);
    try {
      const q = new URLSearchParams({
        root,
        kind,
        path: String(selectedRepo.path || ""),
        file: filePath,
      });
      const data = await api(`/api/task/git-diff?${q}`);
      if (seq !== diffSeq) return;
      diffLoading = false;
      renderDiffPane(data);
    } catch (err) {
      if (seq !== diffSeq) return;
      diffLoading = false;
      renderDiffPane(null, err.message || t("taskGit.diffFailed"));
    } finally {
      if (seq === diffSeq) {
        diffLoading = false;
        syncChromeDisabled();
      }
    }
  }

  async function selectRemoteRef(ref) {
    if (!selectedRepo || !ref) return;
    viewingRemote = true;
    selectedRemoteRef = ref;
    selectedLocalBranch = null;
    logRef = ref;
    setError("");
    closeBranchMenu();
    renderBranchList();
    renderRemoteList();
    updateHeader();
    await loadBranches(ref);
    defaultSelectionAfterLoad();
  }

  async function selectRepo(item) {
    if (!item) return;
    const same = selectedRepo && folderKey(selectedRepo) === folderKey(item);
    if (same && !viewingRemote && contentPending) return;
    selectedRepo = item;
    viewingRemote = false;
    selectedRemoteRef = null;
    selectedLocalBranch = item.branch || null;
    logRef = item.branch || "HEAD";
    selectedFile = null;
    checkedFiles = new Set();
    currentDiff = null;
    selection = null;
    hidePanels();
    closeMoreMenu();
    closeBranchMenu();
    setError("");
    renderRepoList();
    updateHeader();
    updateToolbar();
    if (!same) {
      branchRows = [];
      remoteGroups = [];
      commits = [];
      changeFiles = [];
      uncommittedLatestMtime = null;
      renderBranchList();
      renderRemoteList();
      renderHistoryList();
      renderFileList();
      renderDiffPane(null);
      updateDetailPane();
    }
    const seq = beginViewLoad();
    try {
      await Promise.all([loadBranches(logRef, { seq }), loadChanges({ seq })]);
      if (isStaleView(seq)) return;
      defaultSelectionAfterLoad();
    } finally {
      endViewLoad(seq);
    }
  }

  async function loadRepos({ quiet = false } = {}) {
    if (!root) return;
    if (!quiet) setError("");
    loading = true;
    syncChromeDisabled();
    try {
      const data = await api(
        `/api/task/git-status?root=${encodeURIComponent(root)}&kind=${encodeURIComponent(kind)}`
      );
      folders = Array.isArray(data.folders) ? data.folders : [];
      const empty = folders.length === 0;
      if (emptyStateEl) emptyStateEl.hidden = !empty;
      if (workbenchEl) workbenchEl.hidden = empty;
      if (empty) {
        selectedRepo = null;
        updateHeader();
        updateToolbar();
        return;
      }
      const prevKey = selectedRepo ? folderKey(selectedRepo) : "";
      const next =
        folders.find((f) => folderKey(f) === prevKey) ||
        folders.find((f) => f.dirty) ||
        folders[0];
      await selectRepo(next);
    } catch (err) {
      if (!quiet) setError(err.message || t("taskGit.loadFailed"));
      folders = [];
      if (emptyStateEl) emptyStateEl.hidden = false;
      if (workbenchEl) workbenchEl.hidden = true;
    } finally {
      loading = false;
      syncChromeDisabled();
    }
  }

  async function refreshCurrent() {
    setError("");
    actionBusy = true;
    syncChromeDisabled();
    try {
      await loadRepos({ quiet: true });
    } finally {
      clearActionBusy();
    }
  }

  async function checkoutBranch(branch) {
    if (!selectedRepo || actionBusy || !branch) return;
    if (isDirty()) {
      setError(t("taskGit.switchBlocked"));
      return;
    }
    const seq = beginViewLoad();
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    try {
      const data = await api("/api/task/git-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ root, kind, path: selectedRepo.path, branch }),
      });
      if (isStaleView(seq)) return;
      if (data.folder) {
        selectedRepo = { ...selectedRepo, ...data.folder };
        const key = folderKey(selectedRepo);
        folders = folders.map((f) => (folderKey(f) === key ? { ...f, ...data.folder } : f));
      }
      viewingRemote = false;
      selectedRemoteRef = null;
      const localName = selectedRepo.branch || String(branch).split("/").slice(1).join("/") || branch;
      selectedLocalBranch = localName;
      logRef = localName;
      renderBranchList();
      updateHeader();
      await Promise.all([loadBranches(localName, { seq }), loadChanges({ seq })]);
      if (isStaleView(seq)) return;
      defaultSelectionAfterLoad();
      updateHeader();
      updateToolbar();
    } catch (err) {
      if (!isStaleView(seq)) setError(err.message || t("taskGit.switchFailed"));
    } finally {
      if (!isStaleView(seq)) clearActionBusy();
      endViewLoad(seq);
    }
  }

  async function deleteBranch(row) {
    const target = freshLocalBranchRow(row);
    if (!selectedRepo || !target?.name || actionBusy || target.current) return;
    row = target;
    const remoteHint = row.hasRemoteSame
      ? t("taskGit.deleteRemoteHintYes", { remoteRef: row.remoteRef || `origin/${row.name}` })
      : t("taskGit.deleteRemoteHintNo");
    if (!window.confirm(t("taskGit.deleteLocalConfirm", { branch: row.name, remoteHint }))) {
      return;
    }
    let deleteRemote = false;
    if (row.hasRemoteSame) {
      deleteRemote = window.confirm(
        t("taskGit.deleteRemoteConfirm", {
          remoteRef: row.remoteRef || `origin/${row.name}`,
        })
      );
    }
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    try {
      const data = await api("/api/task/git-branch-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          root,
          kind,
          path: selectedRepo.path,
          name: row.name,
          deleteRemote,
        }),
      });
      if (selectedLocalBranch === row.name) {
        selectedLocalBranch = selectedRepo?.branch || null;
        logRef = selectedLocalBranch || "HEAD";
      }
      applyBranchesPayload(data);
      defaultSelectionAfterLoad();
    } catch (err) {
      setError(err.message || t("taskGit.deleteFailed"));
      await loadBranches(logRef);
    } finally {
      clearActionBusy();
    }
  }

  function openCreatePanel() {
    if (!selectedRepo) {
      setError(t("taskGit.createNeedRepo"));
      return;
    }
    activePanel = "create";
    if (resetOverlay) resetOverlay.hidden = true;
    if (rebaseOverlay) rebaseOverlay.hidden = true;
    fillBranchSelects();
    if (createNameEl) {
      createNameEl.value = "";
      createNameEl.placeholder = t("taskGit.createNamePlaceholder");
    }
    if (createCheckoutEl) createCheckoutEl.checked = true;
    applyI18nRoot(createOverlay);
    if (createOverlay) createOverlay.hidden = false;
    requestAnimationFrame(() => createNameEl?.focus());
  }

  function syncResetPanel() {
    const target = softResetTarget();
    if (!resetSummaryEl) return;
    if (!target) {
      resetSummaryEl.textContent = t("taskGit.resetPick");
      return;
    }
    resetSummaryEl.textContent = t("taskGit.resetSummary", {
      short: target.commit.short || target.commit.hash,
      subject: target.commit.subject || "",
      count: String(target.index),
    });
  }

  function openResetPanel() {
    if (!viewingCurrentLocalBranch()) {
      showToast(t("taskGit.resetNeedCurrent"), { tone: "error" });
      return;
    }
    if (selection?.type !== "commit") {
      showToast(t("taskGit.resetPick"), { tone: "error" });
      return;
    }
    const target = softResetTarget();
    if (!target) {
      showToast(t("taskGit.resetNeedAncestor", { max: String(RESET_ANCESTOR_MAX) }), {
        tone: "error",
      });
      return;
    }
    activePanel = "reset";
    if (createOverlay) createOverlay.hidden = true;
    if (rebaseOverlay) rebaseOverlay.hidden = true;
    syncResetPanel();
    applyI18nRoot(resetOverlay);
    if (resetOverlay) resetOverlay.hidden = false;
  }

  function openRebasePanel(ontoPrefill) {
    if (!selectedRepo) {
      setError(t("taskGit.createNeedRepo"));
      return;
    }
    activePanel = "rebase";
    if (createOverlay) createOverlay.hidden = true;
    if (resetOverlay) resetOverlay.hidden = true;
    fillBranchSelects();
    if (rebaseOntoEl && ontoPrefill) {
      const exists = [...rebaseOntoEl.options].some((o) => o.value === ontoPrefill);
      if (exists) rebaseOntoEl.value = ontoPrefill;
    }
    applyI18nRoot(rebaseOverlay);
    if (rebaseOverlay) rebaseOverlay.hidden = false;
  }

  async function renameBranch(row) {
    if (!selectedRepo || !row?.name || actionBusy) return;
    const next = window.prompt(t("taskGit.renamePrompt", { branch: row.name }), row.name);
    if (next == null) return;
    const name = String(next).trim();
    if (!name || name === row.name) return;
    if (!window.confirm(t("taskGit.renameConfirm", { from: row.name, to: name }))) return;
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    try {
      const data = await api("/api/task/git-branch-rename", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          root,
          kind,
          path: selectedRepo.path,
          oldName: row.name,
          newName: name,
        }),
      });
      if (selectedLocalBranch === row.name) selectedLocalBranch = name;
      if (logRef === row.name) logRef = name;
      applyBranchesPayload(data);
      defaultSelectionAfterLoad();
    } catch (err) {
      setError(err.message || t("taskGit.renameFailed"));
      await loadBranches(logRef);
    } finally {
      clearActionBusy();
    }
  }

  async function fetchRemote() {
    if (!selectedRepo || actionBusy) return;
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    try {
      const data = await api("/api/task/git-fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ root, kind, path: selectedRepo.path }),
      });
      applyBranchesPayload(data);
    } catch (err) {
      setError(err.message || t("taskGit.fetchFailed"));
    } finally {
      clearActionBusy();
    }
  }

  async function createBranch() {
    if (!selectedRepo || actionBusy) return;
    const name = String(createNameEl?.value || "").trim();
    const base = String(createBaseEl?.value || "").trim();
    const checkout = !!createCheckoutEl?.checked;
    if (!name) {
      setError(t("taskGit.createFailed"));
      createNameEl?.focus();
      return;
    }
    if (checkout && isDirty()) {
      setError(t("taskGit.busyBlocked"));
      return;
    }
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    try {
      const data = await api("/api/task/git-branch-create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          root,
          kind,
          path: selectedRepo.path,
          name,
          base: base || undefined,
          checkout,
        }),
      });
      hidePanels();
      viewingRemote = false;
      selectedRemoteRef = null;
      applyBranchesPayload(data);
      if (checkout) {
        logRef = name;
        await loadChanges();
      }
      defaultSelectionAfterLoad();
    } catch (err) {
      setError(err.message || t("taskGit.createFailed"));
    } finally {
      clearActionBusy();
    }
  }

  async function pullBranch() {
    if (!selectedRepo || actionBusy) return;
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    try {
      const data = await api("/api/task/git-pull", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ root, kind, path: selectedRepo.path }),
      });
      applyBranchesPayload(data);
      await loadChanges();
      defaultSelectionAfterLoad();
    } catch (err) {
      setError(err.message || t("taskGit.pullFailed"));
    } finally {
      clearActionBusy();
    }
  }

  async function pushBranch({ force = false } = {}) {
    if (!selectedRepo || actionBusy) return;
    if (!selectedRepo.upstream) {
      showToast(t("taskGit.forcePushNoUpstream"), { tone: "error" });
      return;
    }
    if (force) {
      const ok = window.confirm(
        t("taskGit.forcePushConfirm", {
          branch: selectedRepo.branch || "",
          upstream: selectedRepo.upstream,
          ahead: selectedRepo.ahead ?? 0,
          behind: selectedRepo.behind ?? 0,
        })
      );
      if (!ok) return;
    }
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    showToast(force ? t("taskGit.pushingForce") : t("taskGit.pushing"), {
      sticky: true,
      tone: "info",
    });
    try {
      const data = await api("/api/task/git-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ root, kind, path: selectedRepo.path, force }),
      });
      applyBranchesPayload(data);
      showToast(force ? t("taskGit.forcePushDone") : t("taskGit.pushDone"), { tone: "ok" });
    } catch (err) {
      const msg = err.message || (force ? t("taskGit.forcePushFailed") : t("taskGit.pushFailed"));
      showToast(msg, { tone: "error" });
    } finally {
      clearActionBusy();
    }
  }

  async function confirmReset() {
    if (!selectedRepo || actionBusy) return;
    const target = softResetTarget();
    if (!target) {
      showToast(t("taskGit.resetNeedAncestor", { max: String(RESET_ANCESTOR_MAX) }), {
        tone: "error",
      });
      return;
    }
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    showToast(t("taskGit.resetting"), { sticky: true, tone: "info" });
    try {
      const data = await api("/api/task/git-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          root,
          kind,
          path: selectedRepo.path,
          commit: target.commit.hash,
          mode: "soft",
        }),
      });
      hidePanels();
      applyBranchesPayload(data);
      await loadChanges();
      defaultSelectionAfterLoad();
      showToast(t("taskGit.resetDone"), { tone: "ok" });
    } catch (err) {
      showToast(err.message || t("taskGit.resetFailed"), { tone: "error" });
    } finally {
      clearActionBusy();
    }
  }

  async function confirmRebase() {
    if (!selectedRepo || actionBusy) return;
    const onto = String(rebaseOntoEl?.value || "").trim();
    if (!onto) return;
    if (!window.confirm(t("taskGit.rebaseConfirm", { onto }))) return;
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    try {
      const data = await api("/api/task/git-rebase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          root,
          kind,
          path: selectedRepo.path,
          onto,
          action: "start",
        }),
      });
      hidePanels();
      if (data.conflict || data.rebase?.inProgress) {
        setError(data.error || t("taskGit.rebaseConflict"));
      }
      applyBranchesPayload(data);
      await loadChanges();
      defaultSelectionAfterLoad();
    } catch (err) {
      setError(err.message || t("taskGit.rebaseFailed"));
      await loadBranches(logRef);
    } finally {
      clearActionBusy();
    }
  }

  async function rebaseAction(action) {
    if (!selectedRepo || actionBusy) return;
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    try {
      const data = await api("/api/task/git-rebase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ root, kind, path: selectedRepo.path, action }),
      });
      if (data.conflict || data.rebase?.inProgress) {
        setError(data.error || t("taskGit.rebaseConflict"));
      } else {
        setError("");
      }
      applyBranchesPayload(data);
      await loadChanges();
      defaultSelectionAfterLoad();
    } catch (err) {
      setError(err.message || t("taskGit.rebaseFailed"));
      await loadBranches(logRef);
    } finally {
      clearActionBusy();
    }
  }

  async function afterDiscardRefresh(preferredPath) {
    if (preferredPath && changeFiles.some((f) => f.path === preferredPath)) {
      selectedFile = preferredPath;
      renderFileList();
      await loadDiff(preferredPath);
      return;
    }
    selectedFile = changeFiles.find((f) => !f.isDir)?.path || changeFiles[0]?.path || null;
    renderFileList();
    if (selectedFile) await loadDiff(selectedFile);
    else renderDiffPane(null);
  }

  async function discardHunk(hunkRaw) {
    if (!selectedRepo || !selectedFile || actionBusy) return;
    actionBusy = true;
    syncChromeDisabled();
    renderFileList();
    setError("");
    try {
      const data = await api("/api/task/git-discard-hunk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          root,
          kind,
          path: selectedRepo.path,
          file: selectedFile,
          hunk: hunkRaw,
        }),
      });
      applyChangesPayload(data.changes, { keepSelection: true });
      await afterDiscardRefresh(selectedFile);
      await loadRepos({ quiet: true });
    } catch (err) {
      setError(err.message || t("taskGit.discardFailed"));
    } finally {
      clearActionBusy();
    }
  }

  async function discardFile(file) {
    if (!selectedRepo || !file || actionBusy) return;
    const path = String(file.path || "");
    if (!path || file.status === "unmerged") return;
    const confirmKey =
      file.status === "untracked"
        ? "taskGit.discardUntrackedConfirm"
        : "taskGit.discardFileConfirm";
    if (!window.confirm(t(confirmKey, { path }))) return;
    actionBusy = true;
    syncChromeDisabled();
    renderFileList();
    setError("");
    const wasSelected = selectedFile === path;
    try {
      const data = await api("/api/task/git-discard-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          root,
          kind,
          path: selectedRepo.path,
          file: path,
        }),
      });
      checkedFiles.delete(path);
      applyChangesPayload(data.changes, { keepSelection: !wasSelected });
      await afterDiscardRefresh(wasSelected ? null : selectedFile);
      await loadRepos({ quiet: true });
    } catch (err) {
      setError(err.message || t("taskGit.discardFailed"));
    } finally {
      clearActionBusy();
    }
  }

  async function discardCheckedFiles() {
    if (!selectedRepo || actionBusy) return;
    const files = selectableFiles().filter((f) => checkedFiles.has(String(f.path || "")));
    if (!files.length) {
      showToast(t("taskGit.discardSelectedNeed"), { tone: "error" });
      return;
    }
    if (!window.confirm(t("taskGit.discardSelectedConfirm", { count: files.length }))) {
      return;
    }
    actionBusy = true;
    syncChromeDisabled();
    renderFileList();
    setError("");
    showToast(t("taskGit.discarding"), { sticky: true, tone: "info" });
    let lastChanges = null;
    let failed = null;
    try {
      for (const file of files) {
        const path = String(file.path || "");
        if (!path) continue;
        try {
          const data = await api("/api/task/git-discard-file", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              root,
              kind,
              path: selectedRepo.path,
              file: path,
            }),
          });
          checkedFiles.delete(path);
          if (data?.changes) lastChanges = data.changes;
        } catch (err) {
          failed = err.message || t("taskGit.discardFailed");
          break;
        }
      }
      if (lastChanges) {
        applyChangesPayload(lastChanges, { keepSelection: false });
      } else {
        await loadChanges();
      }
      await afterDiscardRefresh(selectedFile);
      await loadRepos({ quiet: true });
      if (failed) showToast(failed, { tone: "error" });
      else showToast(t("taskGit.discardSelectedDone"), { tone: "ok" });
    } catch (err) {
      showToast(err.message || t("taskGit.discardFailed"), { tone: "error" });
    } finally {
      clearActionBusy();
    }
  }

  async function commitSelected() {
    if (!selectedRepo || actionBusy || !isUncommittedSelected()) return;
    const files = [...checkedFiles];
    if (!files.length) {
      setError(t("taskGit.commitNeedFiles"));
      return;
    }
    const message = String(commitMsgEl?.value || "").trim();
    if (!message) {
      setError(t("taskGit.commitNeedMessage"));
      commitMsgEl?.focus();
      return;
    }
    if (!window.confirm(t("taskGit.commitConfirm", { count: files.length }))) return;
    actionBusy = true;
    syncChromeDisabled();
    setError("");
    try {
      const data = await api("/api/task/git-commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          root,
          kind,
          path: selectedRepo.path,
          files,
          message,
        }),
      });
      if (commitMsgEl) commitMsgEl.value = "";
      checkedFiles = new Set();
      applyChangesPayload(data.changes, { keepSelection: false });
      await Promise.all([loadRepos({ quiet: true }), loadBranches(logRef)]);
      defaultSelectionAfterLoad();
      if (selectedFile) await loadDiff(selectedFile);
      else renderDiffPane(null);
    } catch (err) {
      setError(err.message || t("taskGit.commitFailed"));
    } finally {
      clearActionBusy();
    }
  }

  /**
   * @param {{
   *   el: HTMLElement | null,
   *   layout: HTMLElement | null,
   *   cssVar: string,
   *   storageKey: string,
   *   axis: "x" | "y",
   *   min: number,
   *   maxRatio?: number,
   *   maxPad?: number,
   *   getStartSize: () => number,
   *   getLayoutSize: () => number,
   * }} opts
   */
  function bindPaneSplitter(opts) {
    const { el, layout, cssVar, storageKey, axis, min, maxRatio, maxPad, getStartSize, getLayoutSize } =
      opts;
    if (!el || !layout) return;

    const clamp = (px) => {
      const layoutSize = getLayoutSize() || (axis === "x" ? window.innerWidth : window.innerHeight);
      let max = layoutSize - (maxPad || min);
      if (maxRatio != null) max = Math.min(max, Math.floor(layoutSize * maxRatio));
      max = Math.max(min, max);
      return Math.min(max, Math.max(min, Math.round(px)));
    };

    const apply = (px) => {
      const next = clamp(px);
      layout.style.setProperty(cssVar, `${next}px`);
      el.setAttribute("aria-valuenow", String(next));
      return next;
    };

    try {
      const raw = localStorage.getItem(storageKey);
      const px = raw ? Number(raw) : NaN;
      if (Number.isFinite(px) && px > 0) apply(px);
      else layout.style.removeProperty(cssVar);
    } catch {
      layout.style.removeProperty(cssVar);
    }

    let dragging = false;
    let startPos = 0;
    let startSize = 0;
    const onMove = (ev) => {
      if (!dragging) return;
      const delta = axis === "x" ? ev.clientX - startPos : ev.clientY - startPos;
      apply(startSize + delta);
    };
    const onUp = (ev) => {
      if (!dragging) return;
      dragging = false;
      el.classList.remove("is-dragging");
      layout.classList.remove("is-resizing");
      try {
        el.releasePointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
      const raw = getComputedStyle(layout).getPropertyValue(cssVar).trim();
      const px = Number.parseFloat(raw);
      if (Number.isFinite(px)) {
        try {
          localStorage.setItem(storageKey, String(Math.round(px)));
        } catch {
          /* ignore */
        }
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    el.addEventListener("pointerdown", (ev) => {
      if (ev.button != null && ev.button !== 0) return;
      ev.preventDefault();
      dragging = true;
      startPos = axis === "x" ? ev.clientX : ev.clientY;
      startSize = getStartSize() || min;
      el.classList.add("is-dragging");
      layout.classList.add("is-resizing");
      try {
        el.setPointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    });
  }

  function clampFilesPaneWidth(px, layoutWidth) {
    const maxByRatio = Math.floor(layoutWidth * LEFT_WIDTH_MAX_RATIO);
    const maxByDiffMin = Math.floor(layoutWidth - DIFF_PANE_MIN - 6);
    const max = Math.max(LEFT_WIDTH_MIN, Math.min(maxByRatio, maxByDiffMin));
    return Math.min(max, Math.max(LEFT_WIDTH_MIN, Math.round(px)));
  }

  function restoreLeftWidth() {
    if (!diffLayoutEl) return;
    const layoutW = diffLayoutEl.getBoundingClientRect().width;
    if (!layoutW || layoutW < LEFT_WIDTH_MIN + DIFF_PANE_MIN) return;
    try {
      const raw = localStorage.getItem(LEFT_WIDTH_KEY);
      const px = raw ? Number(raw) : NaN;
      if (Number.isFinite(px) && px > 0) {
        const next = clampFilesPaneWidth(px, layoutW);
        diffLayoutEl.style.setProperty("--git-left-w", `${next}px`);
        requestAnimationFrame(() => syncDiffBlockWidths());
        return;
      }
    } catch {
      /* ignore */
    }
    diffLayoutEl.style.removeProperty("--git-left-w");
    requestAnimationFrame(() => syncDiffBlockWidths());
  }

  function applyHistoryColWidths(widths) {
    if (!historyWrapEl || !Array.isArray(widths) || widths.length !== 4) return;
    let next = widths.map((w, i) => {
      const px = Math.round(Number(w));
      if (!Number.isFinite(px)) return COL_MINS[i];
      return Math.max(COL_MINS[i], px);
    });
    const avail =
      historyWrapEl.getBoundingClientRect().width ||
      historyHeadEl?.getBoundingClientRect().width ||
      0;
    if (avail > 0) {
      const gap = 3 * 8; // approx column gaps
      const pad = 24;
      const budget = Math.max(sumCols(COL_MINS), Math.floor(avail - gap - pad));
      let total = sumCols(next);
      if (total > budget) {
        const scale = budget / total;
        next = next.map((w, i) => Math.max(COL_MINS[i], Math.floor(w * scale)));
        total = sumCols(next);
        let overflow = total - budget;
        for (let i = 0; overflow > 0 && i < 4; i += 1) {
          const canCut = next[i] - COL_MINS[i];
          const cut = Math.min(canCut, overflow);
          next[i] -= cut;
          overflow -= cut;
        }
      }
    }
    for (let i = 0; i < 4; i += 1) {
      historyWrapEl.style.setProperty(COL_VARS[i], `minmax(0, ${next[i]}px)`);
    }
  }

  function sumCols(widths) {
    return widths.reduce((a, b) => a + b, 0);
  }

  function restoreHistoryColWidths() {
    if (!historyWrapEl) return;
    try {
      const raw = localStorage.getItem(COL_WIDTHS_KEY);
      if (!raw) return;
      const widths = JSON.parse(raw);
      applyHistoryColWidths(widths);
    } catch {
      /* ignore */
    }
  }

  function bindColumnResizers() {
    if (!historyHeadEl || !historyWrapEl) return;
    const cols = () => [...historyHeadEl.querySelectorAll(":scope > .task-git-col")];
    historyHeadEl.querySelectorAll(".task-git-col-resizer").forEach((handle) => {
      let dragging = false;
      let startX = 0;
      /** @type {number[]} */
      let startWidths = [];
      let colIndex = 0;
      const onMove = (ev) => {
        if (!dragging) return;
        const delta = ev.clientX - startX;
        const next = startWidths.map((w) => w);
        const minLeft = COL_MINS[colIndex];
        const minRight = COL_MINS[colIndex + 1] ?? COL_MINS[3];
        let left = startWidths[colIndex] + delta;
        let right = startWidths[colIndex + 1] - delta;
        if (left < minLeft) {
          right -= minLeft - left;
          left = minLeft;
        }
        if (right < minRight) {
          left -= minRight - right;
          right = minRight;
        }
        if (left < minLeft) return;
        next[colIndex] = left;
        next[colIndex + 1] = right;
        applyHistoryColWidths(next);
      };
      const onUp = (ev) => {
        if (!dragging) return;
        dragging = false;
        handle.classList.remove("is-dragging");
        historyWrapEl.classList.remove("is-col-resizing");
        try {
          handle.releasePointerCapture(ev.pointerId);
        } catch {
          /* ignore */
        }
        const measured = cols().map((el) => el.getBoundingClientRect().width);
        if (measured.length === 4) {
          applyHistoryColWidths(measured);
          try {
            localStorage.setItem(COL_WIDTHS_KEY, JSON.stringify(measured.map((n) => Math.round(n))));
          } catch {
            /* ignore */
          }
        }
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      };
      handle.addEventListener("pointerdown", (ev) => {
        if (ev.button != null && ev.button !== 0) return;
        const idx = Number(handle.getAttribute("data-col"));
        if (!Number.isFinite(idx) || idx < 0 || idx > 2) return;
        const measured = cols().map((el) => el.getBoundingClientRect().width);
        if (measured.length !== 4) return;
        ev.preventDefault();
        ev.stopPropagation();
        dragging = true;
        colIndex = idx;
        startX = ev.clientX;
        startWidths = measured;
        applyHistoryColWidths(measured);
        handle.classList.add("is-dragging");
        historyWrapEl.classList.add("is-col-resizing");
        try {
          handle.setPointerCapture(ev.pointerId);
        } catch {
          /* ignore */
        }
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      });
    });
  }

  /** @type {WeakMap<HTMLElement, ReturnType<typeof setTimeout>>} */
  const scrollHideTimers = new WeakMap();

  function scrollOverlayEls() {
    return [
      overlay.querySelector(".task-git-side-scroll"),
      commitListEl,
      fileListEl,
      diffScrollEl,
    ].filter((el) => el instanceof HTMLElement);
  }

  function setScrollingState(el, host, on) {
    el.classList.toggle("is-scrolling", on);
    host.classList.toggle("is-scrolling", on);
  }

  function bindOverlayThumbDrag(el, host, rail, axis) {
    const thumb = rail.querySelector(".task-git-sb-thumb");
    if (!(thumb instanceof HTMLElement) || thumb.dataset.sbBound === "1") return;
    thumb.dataset.sbBound = "1";
    thumb.addEventListener("pointerdown", (ev) => {
      if (ev.button != null && ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      rail.classList.add("is-dragging");
      setScrollingState(el, host, true);
      const startPtr = axis === "y" ? ev.clientY : ev.clientX;
      const startScroll = axis === "y" ? el.scrollTop : el.scrollLeft;
      const onMove = (e) => {
        const delta = (axis === "y" ? e.clientY : e.clientX) - startPtr;
        const client = axis === "y" ? el.clientHeight : el.clientWidth;
        const scrollSize = axis === "y" ? el.scrollHeight : el.scrollWidth;
        const thumbSize = axis === "y" ? thumb.offsetHeight : thumb.offsetWidth;
        const track = Math.max(0, client - 6);
        const maxScroll = Math.max(0, scrollSize - client);
        const maxThumb = Math.max(1, track - thumbSize);
        const next = startScroll + (delta / maxThumb) * maxScroll;
        if (axis === "y") el.scrollTop = next;
        else el.scrollLeft = next;
      };
      const onUp = () => {
        rail.classList.remove("is-dragging");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        const prev = scrollHideTimers.get(el);
        if (prev) clearTimeout(prev);
        const t = setTimeout(() => {
          if (!rail.classList.contains("is-dragging")) setScrollingState(el, host, false);
        }, 800);
        scrollHideTimers.set(el, t);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    });
  }

  function ensureOverlayChrome(el) {
    el.classList.add("task-git-scroll");
    // Migrate: rails must not live inside the scrolling element.
    el.querySelectorAll(":scope > .task-git-sb").forEach((n) => n.remove());

    let host = el.parentElement;
    if (!(host instanceof HTMLElement) || !host.classList.contains("task-git-scroll-host")) {
      const parent = el.parentElement;
      if (!parent) {
        return { host: el, railY: null, railX: null };
      }
      host = document.createElement("div");
      host.className = "task-git-scroll-host";
      parent.insertBefore(host, el);
      host.appendChild(el);
    }

    /** @type {HTMLElement | null} */
    let railY = host.querySelector(":scope > .task-git-sb-y");
    if (!railY) {
      railY = document.createElement("div");
      railY.className = "task-git-sb task-git-sb-y";
      railY.setAttribute("aria-hidden", "true");
      railY.innerHTML = `<div class="task-git-sb-thumb"></div>`;
      host.appendChild(railY);
      bindOverlayThumbDrag(el, host, railY, "y");
    }
    /** @type {HTMLElement | null} */
    let railX = host.querySelector(":scope > .task-git-sb-x");
    if (!railX) {
      railX = document.createElement("div");
      railX.className = "task-git-sb task-git-sb-x";
      railX.setAttribute("aria-hidden", "true");
      railX.innerHTML = `<div class="task-git-sb-thumb"></div>`;
      host.appendChild(railX);
      bindOverlayThumbDrag(el, host, railX, "x");
    }
    return { host, railY, railX };
  }

  function measureScrollOverlay(el) {
    if (!(el instanceof HTMLElement)) return;
    const { host, railY, railX } = ensureOverlayChrome(el);
    if (!railY || !railX) return;
    const canY = el.scrollHeight > el.clientHeight + 1;
    const canX = el.scrollWidth > el.clientWidth + 1;
    host.classList.toggle("is-scrollable", canY || canX);
    host.classList.toggle("is-scrollable-y", canY);
    host.classList.toggle("is-scrollable-x", canX);
    el.classList.toggle("is-scrollable", canY || canX);
    el.classList.toggle("is-scrollable-y", canY);
    el.classList.toggle("is-scrollable-x", canX);

    const thumbY = railY.querySelector(".task-git-sb-thumb");
    if (thumbY instanceof HTMLElement) {
      railY.hidden = !canY;
      if (canY) {
        const track = Math.max(0, el.clientHeight - (canX ? 10 : 0));
        const thumbH = Math.max(32, (el.clientHeight / el.scrollHeight) * track);
        const maxTop = Math.max(0, track - thumbH);
        const range = Math.max(1, el.scrollHeight - el.clientHeight);
        const top = (el.scrollTop / range) * maxTop;
        thumbY.style.height = `${Math.round(thumbH)}px`;
        thumbY.style.transform = `translateY(${Math.round(top)}px)`;
      }
    }

    const thumbX = railX.querySelector(".task-git-sb-thumb");
    if (thumbX instanceof HTMLElement) {
      railX.hidden = !canX;
      if (canX) {
        const track = Math.max(0, el.clientWidth - (canY ? 10 : 0));
        const thumbW = Math.max(32, (el.clientWidth / el.scrollWidth) * track);
        const maxLeft = Math.max(0, track - thumbW);
        const range = Math.max(1, el.scrollWidth - el.clientWidth);
        const left = (el.scrollLeft / range) * maxLeft;
        thumbX.style.width = `${Math.round(thumbW)}px`;
        thumbX.style.transform = `translateX(${Math.round(left)}px)`;
      }
    }
  }

  function refreshScrollOverlays() {
    requestAnimationFrame(() => {
      for (const el of scrollOverlayEls()) measureScrollOverlay(el);
    });
  }

  function bindScrollOverlays() {
    for (const el of scrollOverlayEls()) {
      const chrome = ensureOverlayChrome(el);
      el.addEventListener(
        "scroll",
        () => {
          const { host } = ensureOverlayChrome(el);
          setScrollingState(el, host, true);
          const prev = scrollHideTimers.get(el);
          if (prev) clearTimeout(prev);
          const t = setTimeout(() => {
            const latest = ensureOverlayChrome(el);
            setScrollingState(el, latest.host, false);
          }, 800);
          scrollHideTimers.set(el, t);
          measureScrollOverlay(el);
        },
        { passive: true }
      );
      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(() => measureScrollOverlay(el));
        ro.observe(el);
        if (chrome.host) ro.observe(chrome.host);
      }
    }
    refreshScrollOverlays();
  }

  function bindSplitters() {
    bindPaneSplitter({
      el: sidebarSplitterEl,
      layout: workbenchEl,
      cssVar: "--git-sidebar-w",
      storageKey: SIDEBAR_WIDTH_KEY,
      axis: "x",
      min: SIDEBAR_WIDTH_MIN,
      maxRatio: SIDEBAR_WIDTH_MAX_RATIO,
      getStartSize: () =>
        document.getElementById("taskGitSidebar")?.getBoundingClientRect().width ||
        SIDEBAR_WIDTH_MIN,
      getLayoutSize: () => workbenchEl.getBoundingClientRect().width,
    });
    bindPaneSplitter({
      el: historySplitterEl,
      layout: historySplitEl,
      cssVar: "--git-history-h",
      storageKey: HISTORY_HEIGHT_KEY,
      axis: "y",
      min: HISTORY_HEIGHT_MIN,
      maxPad: DETAIL_HEIGHT_MIN + 1,
      getStartSize: () => historyWrapEl?.getBoundingClientRect().height || HISTORY_HEIGHT_MIN,
      getLayoutSize: () => historySplitEl?.getBoundingClientRect().height || 0,
    });
    bindPaneSplitter({
      el: splitterEl,
      layout: diffLayoutEl,
      cssVar: "--git-left-w",
      storageKey: LEFT_WIDTH_KEY,
      axis: "x",
      min: LEFT_WIDTH_MIN,
      maxRatio: LEFT_WIDTH_MAX_RATIO,
      maxPad: DIFF_PANE_MIN + 6,
      getStartSize: () => {
        const host = fileListEl?.parentElement?.classList.contains("task-git-scroll-host")
          ? fileListEl.parentElement
          : fileListEl;
        return host?.getBoundingClientRect().width || LEFT_WIDTH_MIN;
      },
      getLayoutSize: () => diffLayoutEl?.getBoundingClientRect().width || 0,
    });
  }

  function bindDiffLayoutObservers() {
    if (!diffScrollEl && !diffLayoutEl) return;
    const sync = () => {
      if (!isOpen() || !isUncommittedSelected()) return;
      syncDiffBlockWidths();
    };
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => sync());
      if (diffScrollEl) ro.observe(diffScrollEl);
      if (diffLayoutEl) ro.observe(diffLayoutEl);
    }
    window.addEventListener("resize", sync);
  }

  function applyI18nDom() {
    overlay.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(key);
    });
    overlay.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (key) el.setAttribute("placeholder", t(key));
    });
    overlay.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const key = el.getAttribute("data-i18n-title");
      if (key) el.setAttribute("title", t(key));
    });
    overlay.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      const key = el.getAttribute("data-i18n-aria");
      if (key) el.setAttribute("aria-label", t(key));
    });
  }

  async function open(opts = {}) {
    root = String(opts.root || "");
    kind = "workspace";
    folders = [];
    selectedRepo = null;
    viewingRemote = false;
    selectedRemoteRef = null;
    selectedLocalBranch = null;
    selection = null;
    hidePanels();
    closeMoreMenu();
    closeBranchMenu();
    setError("");
    overlay.hidden = false;
    applyI18nDom();
    applySectionCollapse();
    if (emptyStateEl) emptyStateEl.hidden = true;
    if (workbenchEl) workbenchEl.hidden = false;
    await loadRepos();
  }

  function close() {
    overlay.hidden = true;
    hidePanels();
    hideToast();
    closeMoreMenu();
    closeBranchMenu();
    setError("");
    selectedRepo = null;
    selectedLocalBranch = null;
    folders = [];
  }

  function isOpen() {
    return !overlay.hidden;
  }

  collapsedSections = loadCollapsedSections();
  applySectionCollapse();
  bindSectionToggles();
  restoreHistoryColWidths();
  bindColumnResizers();
  bindSplitters();
  bindScrollOverlays();
  bindDiffLayoutObservers();

  closeBtn?.addEventListener("click", close);
  refreshBtn?.addEventListener("click", () => {
    if (!busy()) refreshCurrent();
  });
  pullBtn?.addEventListener("click", () => pullBranch());
  pushBtn?.addEventListener("click", () => pushBranch({ force: false }));
  fetchBtn?.addEventListener("click", () => fetchRemote());
  moreBtn?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    closeBranchMenu();
    if (!moreMenu) return;
    moreMenu.hidden = !moreMenu.hidden;
  });
  moreMenu?.addEventListener("click", (ev) => {
    const act = ev.target.closest("button")?.getAttribute("data-act");
    if (!act) return;
    ev.preventDefault();
    ev.stopPropagation();
    closeMoreMenu();
    if (act === "create") openCreatePanel();
    else if (act === "reset") openResetPanel();
    else if (act === "rebase") openRebasePanel();
    else if (act === "force") pushBranch({ force: true });
  });
  branchMenuEl?.addEventListener("click", (ev) => {
    const act = ev.target.closest("button")?.getAttribute("data-act");
    const row = branchMenuTarget;
    const kind = branchMenuKind;
    closeBranchMenu();
    if (!act || !row) return;
    if (act === "checkout") {
      const target = kind === "remote" ? row.ref || row.name : row.name;
      if (
        kind === "remote" &&
        !window.confirm(t("taskGit.checkoutRemoteConfirm", { ref: target }))
      ) {
        return;
      }
      checkoutBranch(target);
      return;
    }
    if (kind === "remote") return;
    const localRow = freshLocalBranchRow(row) || row;
    if (act === "rebase") openRebasePanel(localRow.name);
    else if (act === "rename") renameBranch(localRow);
    else if (act === "delete") {
      if (localRow.current) {
        showToast(t("taskGit.branchAct.deleteCurrentBlocked"), { tone: "error" });
        return;
      }
      deleteBranch(localRow);
    }
  });
  createCloseBtn?.addEventListener("click", () => hidePanels());
  createCancelBtn?.addEventListener("click", () => hidePanels());
  createConfirmBtn?.addEventListener("click", () => createBranch());
  createOverlay?.addEventListener("click", (ev) => {
    if (ev.target === createOverlay) hidePanels();
  });
  createNameEl?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      createBranch();
    }
  });
  resetCloseBtn?.addEventListener("click", () => hidePanels());
  resetCancelBtn?.addEventListener("click", () => hidePanels());
  resetConfirmBtn?.addEventListener("click", () => confirmReset());
  resetOverlay?.addEventListener("click", (ev) => {
    if (ev.target === resetOverlay) hidePanels();
  });
  rebaseCloseBtn?.addEventListener("click", () => hidePanels());
  rebaseCancelBtn?.addEventListener("click", () => hidePanels());
  rebaseConfirmBtn?.addEventListener("click", () => confirmRebase());
  rebaseOverlay?.addEventListener("click", (ev) => {
    if (ev.target === rebaseOverlay) hidePanels();
  });
  rebaseAbortBtn?.addEventListener("click", () => rebaseAction("abort"));
  rebaseContinueBtn?.addEventListener("click", () => rebaseAction("continue"));
  commitBtn?.addEventListener("click", () => commitSelected());
  commitMsgEl?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      commitSelected();
    }
  });

  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay) close();
  });
  document.addEventListener("click", (ev) => {
    if (!isOpen()) return;
    if (moreMenu && !moreMenu.hidden && !ev.target.closest?.(".task-git-more-wrap")) {
      closeMoreMenu();
    }
    if (branchMenuEl && !branchMenuEl.hidden && !ev.target.closest?.("#taskGitBranchMenu")) {
      closeBranchMenu();
    }
  });
  window.addEventListener("keydown", (ev) => {
    if (!isOpen()) return;
    if (ev.key === "Escape") {
      if (window.FeatureHubFsPicker?.isOpen?.()) return;
      if (window.FeatureHubTaskWorkspace?.isOpen?.()) return;
      ev.preventDefault();
      if (activePanel) {
        hidePanels();
        return;
      }
      if (moreMenu && !moreMenu.hidden) {
        closeMoreMenu();
        return;
      }
      if (branchMenuEl && !branchMenuEl.hidden) {
        closeBranchMenu();
        return;
      }
      close();
      return;
    }
    if (
      isUncommittedSelected() &&
      changeFiles.length &&
      (ev.key === "ArrowDown" || ev.key === "ArrowUp") &&
      !(ev.target instanceof HTMLInputElement) &&
      !(ev.target instanceof HTMLSelectElement)
    ) {
      const idx = changeFiles.findIndex((f) => f.path === selectedFile);
      if (idx < 0) return;
      const next = ev.key === "ArrowDown" ? idx + 1 : idx - 1;
      if (next < 0 || next >= changeFiles.length) return;
      ev.preventDefault();
      selectedFile = changeFiles[next].path;
      renderFileList();
      loadDiff(selectedFile);
      fileListEl?.querySelector(".task-git-file-item.is-selected")?.scrollIntoView({
        block: "nearest",
      });
    }
  });
  window.addEventListener("featurehub:locale-changed", () => {
    if (!isOpen()) return;
    applyI18nDom();
    applyI18nRoot(createOverlay);
    applyI18nRoot(resetOverlay);
    applyI18nRoot(rebaseOverlay);
    if (activePanel === "reset") syncResetPanel();
    updateHeader();
    updateToolbar();
    updateCommitBar();
    renderRepoList();
    renderBranchList();
    renderRemoteList();
    renderHistoryList();
    renderFileList();
    updateDetailPane();
    if (currentDiff) renderDiffPane(currentDiff);
  });

  window.FeatureHubTaskGit = { open, close, isOpen };
})();
