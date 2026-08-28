const firebaseConfig = {
  apiKey: "AIzaSyBuNH2r8XeuWtTABq9M_jLcOFevBIPURlQ",
  authDomain: "hackathon-teams-8fa48.firebaseapp.com",
  projectId: "hackathon-teams-8fa48",
  storageBucket: "hackathon-teams-8fa48.firebasestorage.app",
  messagingSenderId: "399287656211"
};

firebase.initializeApp(firebaseConfig);

const db = firebase.firestore();
const storage = firebase.storage();
const contentRef = db.collection("app").doc("content");
const membersRef = db.collection("members");

const schools = ["ISY", "Thalun"];
const socialPlatforms = ["Instagram", "Discord", "Snapchat", "TikTok"];
const testerAdminUsername = "admin";
const testerAdminPassword = "a.Mik18.[4]-18_v0!d-$%NYY";
const studentSessionKey = "hackathonPortalStudentSession";
const studentAccessKey = "hackathonPortalStudentAccess";
const adminAccessKey = "hackathonPortalAdminAccess";

const state = {
  content: { teams: [], resources: [], settings: {} },
  memberProfiles: [],
  adminDraft: null,
  collapsedTeams: {},
  autosaveTimer: null,
  autosaveStatusElement: null
};

document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page;

  if (page === "login") initLoginPage();
  if (page === "admin-login") initAdminLoginPage();
  if (page === "home") initHomePage();
  if (page === "control") initControlPage();
});

function initLoginPage() {
  const form = document.getElementById("studentLoginForm");
  const status = document.getElementById("studentLoginStatus");
  const loginButton = document.getElementById("studentLoginButton");
  if (!form || !status || !loginButton) return;

  subscribePortalData({
    onReady: () => {
      status.textContent = state.memberProfiles.length
        ? "Profiles loaded from Firebase. Enter your exact name and school."
        : "No student profiles exist yet. Save teams from the admin page first.";
    },
    onError: (error) => {
      status.textContent = `Could not load Firebase data: ${error.message}`;
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const credentials = {
      name: String(formData.get("name") || "").trim(),
      school: String(formData.get("school") || "").trim()
    };

    const match = findStudentProfile(credentials);
    if (!match) {
      status.textContent = "No matching saved profile was found. Check the exact name and school.";
      return;
    }

    saveStudentSession(credentials);
    sessionStorage.setItem(studentAccessKey, "true");
    window.location.href = "home.html";
  });
}

function initAdminLoginPage() {
  const form = document.getElementById("adminLoginForm");
  const status = document.getElementById("adminLoginStatus");
  const passwordInput = document.getElementById("adminPassword");
  const showPassword = document.getElementById("showAdminPassword");

  if (!form || !status || !passwordInput || !showPassword) return;

  showPassword.addEventListener("click", () => {
    const showing = passwordInput.type === "text";
    passwordInput.type = showing ? "password" : "text";
    showPassword.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    showPassword.classList.toggle("active", !showing);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const username = String(formData.get("username") || "").trim();
    const password = String(formData.get("password") || "");

    if (username !== testerAdminUsername || password !== testerAdminPassword) {
      status.textContent = "Those admin credentials are incorrect.";
      return;
    }

    sessionStorage.setItem(adminAccessKey, "true");
    window.location.href = "control.html";
  });
}

function initHomePage() {
  const session = loadStudentSession();
  const hasStudentAccess = sessionStorage.getItem(studentAccessKey) === "true";
  const logoutButton = document.getElementById("studentLogoutButton");
  const welcomeTitle = document.getElementById("studentWelcomeTitle");
  const welcomeText = document.getElementById("studentWelcomeText");
  const teamNamePill = document.getElementById("teamNamePill");
  const missionText = document.getElementById("studentMissionText");
  const teamIntroText = document.getElementById("studentTeamIntroText");
  const membersGrid = document.getElementById("studentMembersGrid");
  const resourcesGrid = document.getElementById("studentResourcesGrid");
  const status = document.getElementById("homeStatus");

  if (!session || !hasStudentAccess) {
    window.location.replace("index.html");
    return;
  }

  logoutButton?.addEventListener("click", () => {
    clearStudentSession();
    sessionStorage.removeItem(studentAccessKey);
    window.location.replace("index.html");
  });

  subscribePortalData({
    onReady: () => {
      const match = findStudentProfile(session);
      if (!match) {
        clearStudentSession();
        window.location.replace("index.html");
        return;
      }

      welcomeTitle.textContent = `Welcome, ${match.member.name}`;
      welcomeText.textContent = `You've officially met your 2026 hackathon team. This space is here to help you learn who's in your group and start collaborating right away.`;
      teamNamePill.textContent = match.team.name;
      const themeTitle = state.content.settings.themeTitle || "Tech for a Better School";
      document.getElementById("themeTitle").textContent = themeTitle;
      document.getElementById("themeDescription").textContent = state.content.settings.themeDescription || "Welcome to 2026 Hackathon.";
      document.getElementById("contactInfo").textContent = state.content.settings.contactInfo || "27lua@isyedu.org, 27minb@isyedu.org, 27subramaniana@isyedu.or";
      missionText.textContent = `Your challenge theme is "${themeTitle}". Start by learning each teammate's background, then think about a school problem your group genuinely wants to improve.`;
      teamIntroText.innerHTML = `Install GitHub Desktop and follow this tutorial to get set up: <a href="https://docs.github.com/en/desktop/installing-and-authenticating-to-github-desktop/installing-github-desktop" target="_blank" rel="noreferrer">GitHub Desktop install guide</a>.`;
      status.textContent = "Live profile data connected.";
      renderMembers(membersGrid, match);
      renderResources(resourcesGrid, state.content.resources);
    },
    onError: (error) => {
      status.textContent = `Could not load dashboard data: ${error.message}`;
    }
  });
}

function initControlPage() {
  const allowed = sessionStorage.getItem(adminAccessKey) === "true";
  if (!allowed) {
    window.location.replace("admin.html");
    return;
  }

  const status = document.getElementById("adminSaveStatus");
  const profilesEditor = document.getElementById("profilesEditor");
  const teamsEditor = document.getElementById("teamsEditor");
  const resourcesEditor = document.getElementById("resourcesEditor");
  const settingsEditor = document.getElementById("settingsEditor");
  const addTeamButton = document.getElementById("addTeamButton");
  const addResourceButton = document.getElementById("addResourceButton");
  const logoutButton = document.getElementById("adminLogoutButton");
  state.autosaveStatusElement = status;

  subscribePortalData({
    onReady: () => {
      state.adminDraft = contentToDraft(state.content);
      syncCollapsedTeams();
      renderControlEditors(settingsEditor, profilesEditor, teamsEditor, resourcesEditor);
      status.textContent = "Live Firestore data loaded.";
    },
    onError: (error) => {
      status.textContent = `Could not load Firestore data: ${error.message}`;
    }
  });

  addTeamButton.addEventListener("click", () => {
    ensureDraft();
    const teamId = uid();
    state.adminDraft.teams.push({
      id: teamId,
      name: `Team ${state.adminDraft.teams.length + 1}`,
      status: "Free",
      members: [createEmptyMember(teamId, ""), createEmptyMember(teamId, ""), createEmptyMember(teamId, "")]
    });
    state.collapsedTeams[teamId] = false;
    renderControlEditors(settingsEditor, profilesEditor, teamsEditor, resourcesEditor);
    queueAutosave();
  });

  addResourceButton.addEventListener("click", () => {
    ensureDraft();
    state.adminDraft.resources.push({ id: uid(), tag: "", title: "", description: "", url: "", imageUrl: "" });
    renderControlEditors(settingsEditor, profilesEditor, teamsEditor, resourcesEditor);
    queueAutosave();
  });

  logoutButton.addEventListener("click", () => {
    sessionStorage.removeItem(adminAccessKey);
    window.location.replace("admin.html");
  });
}

function subscribePortalData({ onReady, onError }) {
  let contentReady = false;
  let membersReady = false;

  const tryReady = () => {
    if (contentReady && membersReady) onReady();
  };

  contentRef.onSnapshot(
    (snapshot) => {
      const data = snapshot.exists ? snapshot.data() : { teams: [], resources: [] };
      state.content = normalizeContent(data);
      contentReady = true;
      tryReady();
    },
    onError
  );

  membersRef.onSnapshot(
    (snapshot) => {
      state.memberProfiles = snapshot.docs.map((doc) => normalizeMemberProfile(doc.id, doc.data()));
      membersReady = true;
      tryReady();
    },
    onError
  );
}

function renderControlEditors(settingsEditor, profilesEditor, teamsEditor, resourcesEditor) {
  renderSettingsEditor(settingsEditor);
  renderProfilesEditor(profilesEditor);
  renderTeamsEditor(teamsEditor);
  renderResourcesEditor(resourcesEditor);
}

function refreshAdminEditors() {
  const settingsEditor = document.getElementById("settingsEditor");
  const profilesEditor = document.getElementById("profilesEditor");
  const teamsEditor = document.getElementById("teamsEditor");
  const resourcesEditor = document.getElementById("resourcesEditor");
  if (!settingsEditor || !profilesEditor || !teamsEditor || !resourcesEditor) return;
  renderControlEditors(settingsEditor, profilesEditor, teamsEditor, resourcesEditor);
}

function renderSettingsEditor(container) {
  if (!container) return;
  ensureDraft();
  container.innerHTML = `
    <div class="field">
      <label>Theme title</label>
      <input type="text" value="${escapeAttribute(state.adminDraft.settings.themeTitle)}" data-settings="themeTitle">
    </div>
    <div class="field">
      <label>Theme explanation</label>
      <textarea data-settings="themeDescription">${escapeHtml(state.adminDraft.settings.themeDescription)}</textarea>
    </div>
    <div class="field">
      <label>Questions and concerns contact</label>
      <textarea data-settings="contactInfo">${escapeHtml(state.adminDraft.settings.contactInfo)}</textarea>
    </div>
  `;

  container.querySelectorAll("[data-settings]").forEach((input) => {
    input.addEventListener("input", (event) => {
      state.adminDraft.settings[event.target.dataset.settings] = event.target.value;
      queueAutosave();
    });
  });
}

function renderProfilesEditor(container) {
  container.innerHTML = "";
  ensureDraft();

  const createdProfiles = state.adminDraft.teams.flatMap((team) =>
    team.members.filter((member) => member.profileEnabled).map((member) => ({
      teamName: team.name,
      member
    }))
  );

  if (!createdProfiles.length) {
    container.innerHTML = '<div class="summary-box">No student profiles have been created yet.</div>';
    return;
  }

  createdProfiles.forEach((entry) => {
    const pill = document.createElement("div");
    pill.className = "profile-pill";
    pill.innerHTML = `
      <strong>${escapeHtml(entry.member.name || "Unnamed profile")}</strong>
      <div class="team-size-note">${escapeHtml(entry.teamName || "Untitled team")} • ${escapeHtml(entry.member.school)}</div>
    `;
    container.appendChild(pill);
  });
}

function renderTeamsEditor(container) {
  container.innerHTML = "";
  ensureDraft();

  if (!state.adminDraft.teams.length) {
    container.innerHTML = '<div class="summary-box">No teams yet. Add one to begin.</div>';
    return;
  }

  state.adminDraft.teams.forEach((team) => {
    const isCollapsed = state.collapsedTeams[team.id] !== false;
    const isAssigned = team.status === "Assigned";
    const card = document.createElement("article");
    card.className = "admin-team-card";
    card.innerHTML = `
      <div class="member-editor-header">
        <div class="team-title-row">
          <button class="team-toggle ${isCollapsed ? "collapsed" : ""}" type="button" data-toggle-team="${team.id}">v</button>
          <h4>${escapeHtml(team.name || "Untitled team")}</h4>
        </div>
        <button class="danger-button" type="button" data-remove-team="${team.id}">Delete team</button>
      </div>
      <div class="team-editor-body ${isCollapsed ? "hidden" : ""}" id="team-body-${team.id}">
        <div class="field">
          <label>Team name</label>
          <input type="text" value="${escapeAttribute(team.name)}" data-team="${team.id}" data-key="name">
        </div>
        <div class="field">
          <label>Team status</label>
          <select data-team="${team.id}" data-key="status">
            <option value="Free" ${team.status === "Free" ? "selected" : ""}>Free</option>
            <option value="Assigned" ${team.status === "Assigned" ? "selected" : ""}>Assigned</option>
          </select>
        </div>
        <div class="member-editor-header">
          <div>
            <strong>Members</strong>
            <div class="team-size-note">Current size: ${team.members.length}. Teams must have 3-6 members.</div>
          </div>
          <button class="secondary-button" type="button" data-add-member="${team.id}">Add member</button>
        </div>
        <div class="admin-team-members" id="members-${team.id}"></div>
      </div>
    `;
    container.appendChild(card);

    if (!isCollapsed) {
      const membersBox = card.querySelector(`#members-${CSS.escape(team.id)}`);
      team.members.forEach((member) => {
        const socialEnabled = Boolean(member.social?.enabled);
        const memberCard = document.createElement("div");
        memberCard.className = "member-editor-card";
        memberCard.innerHTML = `
          <div class="member-editor-header">
            <strong>${escapeHtml(member.name || "New member")}</strong>
            <div class="section-actions">
              <button class="ghost-button" type="button" data-toggle-profile="${team.id}:${member.id}">${member.profileEnabled ? "Remove profile" : "Create profile"}</button>
              <button class="danger-button" type="button" data-remove-member="${team.id}:${member.id}">Remove</button>
            </div>
          </div>
          <div class="editor-grid">
            <div class="field">
              <label>Name</label>
              <input type="text" value="${escapeAttribute(member.name)}" data-member="${team.id}:${member.id}" data-key="name">
            </div>
            <div class="field">
              <label>School</label>
              <select data-member="${team.id}:${member.id}" data-key="school">
                ${schools.map((school) => `<option value="${escapeAttribute(school)}" ${school === member.school ? "selected" : ""}>${escapeHtml(school)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="inline-member-row">
            <div class="field">
              <label>Email</label>
              <input type="email" value="${escapeAttribute(member.email)}" data-member="${team.id}:${member.id}" data-key="email" placeholder="Required email">
            </div>
            <label class="social-toggle-row">
              <input type="checkbox" ${socialEnabled ? "checked" : ""} data-member-toggle-social="${team.id}:${member.id}">
              <span>Social</span>
            </label>
          </div>
          <div class="social-fields ${socialEnabled ? "" : "hidden"}" id="social-${team.id}-${member.id}">
            <div class="editor-grid">
              <div class="field">
                <label>Platform</label>
                <select data-member-social="${team.id}:${member.id}" data-key="platform">
                  ${socialPlatforms.map((platform) => `<option value="${escapeAttribute(platform)}" ${platform === member.social.platform ? "selected" : ""}>${escapeHtml(platform)}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label>Username</label>
                <input type="text" value="${escapeAttribute(member.social.username)}" data-member-social="${team.id}:${member.id}" data-key="username" placeholder="Enter handle">
              </div>
            </div>
          </div>
          ${isAssigned ? `
          <div class="field">
            <label>Bio (up to 50 words)</label>
            <textarea data-member="${team.id}:${member.id}" data-key="bio" placeholder="Introduce this student to their new teammates.">${escapeHtml(member.bio)}</textarea>
          </div>
          ` : ""}
        `;
        membersBox.appendChild(memberCard);
      });
    }
  });

  bindTeamEditor(container);
}

function renderResourcesEditor(container) {
  container.innerHTML = "";
  ensureDraft();

  if (!state.adminDraft.resources.length) {
    container.innerHTML = '<div class="summary-box">No links yet. Add one to begin.</div>';
    return;
  }

  state.adminDraft.resources.forEach((resource) => {
    const card = document.createElement("article");
    card.className = "resource-editor-card";
    card.innerHTML = `
      <div class="resource-editor-header">
        <strong>${escapeHtml(resource.title || "Untitled link")}</strong>
        <button class="danger-button" type="button" data-remove-resource="${resource.id}">Delete link</button>
      </div>
      <div class="resource-editor-grid">
        <div class="field">
          <label>Tag</label>
          <input type="text" value="${escapeAttribute(resource.tag)}" data-resource="${resource.id}" data-key="tag">
        </div>
        <div class="field">
          <label>Title</label>
          <input type="text" value="${escapeAttribute(resource.title)}" data-resource="${resource.id}" data-key="title">
        </div>
        <div class="field">
          <label>Description</label>
          <input type="text" value="${escapeAttribute(resource.description)}" data-resource="${resource.id}" data-key="description">
        </div>
        <div class="field">
          <label>URL</label>
          <input type="url" value="${escapeAttribute(resource.url)}" data-resource="${resource.id}" data-key="url">
        </div>
        <div class="field">
          <label for="resource-image-${resource.id}">Image (optional, max 5 MB)</label>
          <input id="resource-image-${resource.id}" type="file" accept="image/*" data-resource-image="${resource.id}">
          <span class="helper-copy" data-upload-status="${resource.id}">${resource.imageUrl ? "Image uploaded." : "Choose an image to upload."}</span>
        </div>
      </div>
      ${resource.imageUrl ? `<img class="resource-image-preview" src="${escapeAttribute(resource.imageUrl)}" alt="Preview for ${escapeAttribute(resource.title || "resource")}">` : ""}
    `;
    container.appendChild(card);
  });

  bindResourceEditor(container);
}

function bindTeamEditor(container) {
  container.querySelectorAll("[data-toggle-team]").forEach((button) => {
    button.addEventListener("click", () => {
      const teamId = button.dataset.toggleTeam;
      state.collapsedTeams[teamId] = !(state.collapsedTeams[teamId] !== false);
      renderTeamsEditor(container);
    });
  });

  container.querySelectorAll("[data-team]").forEach((input) => {
    input.addEventListener("input", (event) => {
      const team = state.adminDraft.teams.find((item) => item.id === event.target.dataset.team);
      if (team) team[event.target.dataset.key] = event.target.value;
      renderProfilesEditor(document.getElementById("profilesEditor"));
      queueAutosave();
    });
  });

  container.querySelectorAll("[data-member]").forEach((input) => {
    const handler = (event) => {
      const member = getDraftMemberByToken(event.target.dataset.member);
      if (!member) return;
      member[event.target.dataset.key] = event.target.value;
      renderProfilesEditor(document.getElementById("profilesEditor"));
      queueAutosave();
    };
    input.addEventListener("input", handler);
    input.addEventListener("change", handler);
  });

  container.querySelectorAll("[data-member-toggle-social]").forEach((checkbox) => {
    checkbox.addEventListener("change", (event) => {
      const member = getDraftMemberByToken(event.target.dataset.memberToggleSocial);
      if (!member) return;
      member.social.enabled = event.target.checked;
      if (!event.target.checked) member.social.username = "";
      refreshAdminEditors();
      queueAutosave();
    });
  });

  container.querySelectorAll("[data-member-social]").forEach((input) => {
    const handler = (event) => {
      const member = getDraftMemberByToken(event.target.dataset.memberSocial);
      if (!member) return;
      member.social[event.target.dataset.key] = event.target.value;
      queueAutosave();
    };
    input.addEventListener("input", handler);
    input.addEventListener("change", handler);
  });

  container.querySelectorAll("[data-add-member]").forEach((button) => {
    button.addEventListener("click", () => {
      const team = state.adminDraft.teams.find((item) => item.id === button.dataset.addMember);
      if (!team) return;
      team.members.push(createEmptyMember(team.id, team.name));
      state.collapsedTeams[team.id] = false;
      refreshAdminEditors();
      queueAutosave();
    });
  });

  container.querySelectorAll("[data-remove-team]").forEach((button) => {
    button.addEventListener("click", async () => {
      const team = state.adminDraft.teams.find((item) => item.id === button.dataset.removeTeam);
      const confirmed = await showConfirmModal({
        title: "Delete team?",
        message: `This will remove ${team?.name || "this team"} and all of its saved student profiles from Firebase.`,
        confirmLabel: "Delete team"
      });
      if (!confirmed) return;
      state.adminDraft.teams = state.adminDraft.teams.filter((item) => item.id !== button.dataset.removeTeam);
      delete state.collapsedTeams[button.dataset.removeTeam];
      refreshAdminEditors();
      queueAutosave();
    });
  });

  container.querySelectorAll("[data-remove-member]").forEach((button) => {
    button.addEventListener("click", async () => {
      const [teamId, memberId] = button.dataset.removeMember.split(":");
      const team = state.adminDraft.teams.find((item) => item.id === teamId);
      if (!team) return;
      const member = team.members.find((item) => item.id === memberId);
      const confirmed = await showConfirmModal({
        title: "Remove member?",
        message: `This will remove ${member?.name || "this member"} and delete their saved Firebase profile when you save.`,
        confirmLabel: "Remove member"
      });
      if (!confirmed) return;
      team.members = team.members.filter((item) => item.id !== memberId);
      refreshAdminEditors();
      queueAutosave();
    });
  });

  container.querySelectorAll("[data-toggle-profile]").forEach((button) => {
    button.addEventListener("click", () => {
      const member = getDraftMemberByToken(button.dataset.toggleProfile);
      if (!member) return;
      member.profileEnabled = !member.profileEnabled;
      refreshAdminEditors();
      queueAutosave();
    });
  });
}

function bindResourceEditor(container) {
  container.querySelectorAll("[data-resource]").forEach((input) => {
    input.addEventListener("input", (event) => {
      const resource = state.adminDraft.resources.find((item) => item.id === event.target.dataset.resource);
      if (!resource) return;
      resource[event.target.dataset.key] = event.target.value;
      queueAutosave();
    });
  });

  container.querySelectorAll("[data-resource-image]").forEach((input) => {
    input.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      const resource = state.adminDraft.resources.find((item) => item.id === event.target.dataset.resourceImage);
      const uploadStatus = container.querySelector(`[data-upload-status="${CSS.escape(event.target.dataset.resourceImage)}"]`);
      if (!file || !resource || !uploadStatus) return;
      if (!file.type.startsWith("image/")) {
        uploadStatus.textContent = "Please choose an image file.";
        event.target.value = "";
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        uploadStatus.textContent = "Images must be 5 MB or smaller.";
        event.target.value = "";
        return;
      }

      uploadStatus.textContent = "Uploading image...";
      try {
        const path = `resource-images/${resource.id}/${Date.now()}-${safeFileName(file.name)}`;
        const snapshot = await storage.ref(path).put(file, { contentType: file.type });
        resource.imageUrl = await snapshot.ref.getDownloadURL();
        uploadStatus.textContent = "Image uploaded. Saving resource...";
        queueAutosave();
        renderResourcesEditor(container);
      } catch (error) {
        uploadStatus.textContent = `Image upload failed: ${error.message}`;
      }
    });
  });

  container.querySelectorAll("[data-remove-resource]").forEach((button) => {
    button.addEventListener("click", async () => {
      const resource = state.adminDraft.resources.find((item) => item.id === button.dataset.removeResource);
      const confirmed = await showConfirmModal({
        title: "Delete link?",
        message: `This will remove ${resource?.title || "this link"} from the student dashboard when you save.`,
        confirmLabel: "Delete link"
      });
      if (!confirmed) return;
      state.adminDraft.resources = state.adminDraft.resources.filter((item) => item.id !== button.dataset.removeResource);
      renderResourcesEditor(container);
      queueAutosave();
    });
  });
}

function queueAutosave() {
  if (!state.autosaveStatusElement) return;
  state.autosaveStatusElement.textContent = "Changes detected. Saving soon...";
  if (state.autosaveTimer) clearTimeout(state.autosaveTimer);
  state.autosaveTimer = setTimeout(() => {
    state.autosaveTimer = null;
    saveAdminDraft(state.autosaveStatusElement, { silentSuccess: true });
  }, 900);
}

async function saveAdminDraft(statusElement, options = {}) {
  ensureDraft();
  const validation = validateDraft(state.adminDraft);
  if (!validation.ok) {
    statusElement.textContent = validation.message;
    return;
  }

  const payload = sanitizeDraft(state.adminDraft);
  const memberDocs = flattenMemberDocs(payload);
  statusElement.textContent = "Saving teams, links, and member profiles to Firebase...";

  try {
    const existingSnapshot = await membersRef.get();
    const batch = db.batch();

    batch.set(contentRef, {
      teams: payload.teams,
      resources: payload.resources,
      settings: payload.settings,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    const nextIds = new Set(memberDocs.map((member) => member.id));
    memberDocs.forEach((member) => {
      batch.set(membersRef.doc(member.id), {
        ...member,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    });

    existingSnapshot.docs.forEach((doc) => {
      if (!nextIds.has(doc.id)) batch.delete(doc.ref);
    });

    await batch.commit();
    statusElement.textContent = "Autosaved to Firebase.";
    if (!options.silentSuccess) {
      showSuccessModal({
        title: "Saved successfully",
        message: `Your teams, links, and ${memberDocs.length} student profile${memberDocs.length === 1 ? "" : "s"} were saved to Firebase.`
      });
    }
  } catch (error) {
    statusElement.textContent = `Save failed: ${error.message}`;
  }
}

function renderMembers(container, match) {
  container.innerHTML = "";
  const showBios = match.team.status === "Assigned";
  match.team.members.forEach((member) => {
    const youBadge = member.id === match.member.id ? '<span class="badge">You</span>' : "";
    const emailBadge = member.email ? `<span class="badge">${escapeHtml(member.email)}</span>` : "";
    const socialBadge = member.social?.enabled && member.social?.username
      ? `<span class="badge">${escapeHtml(member.social.platform)}: ${escapeHtml(member.social.username)}</span>`
      : "";
    const card = document.createElement("article");
    card.className = `member-card ${member.id === match.member.id ? "current-user" : ""}`.trim();
    card.innerHTML = `
      <div class="member-avatar">${getInitials(member.name)}</div>
      <h4>${escapeHtml(member.name)}</h4>
      <p class="member-meta">${escapeHtml(member.school)}</p>
      ${showBios && member.bio ? `<p class="member-meta">${escapeHtml(member.bio)}</p>` : ""}
      <div class="badge-row">
        ${emailBadge}
        ${socialBadge}
        ${youBadge}
      </div>
    `;
    container.appendChild(card);
  });
}

function renderResources(container, resources) {
  container.innerHTML = "";
  if (!resources.length) {
    container.innerHTML = '<div class="summary-box">No essential links have been added yet.</div>';
    return;
  }

  resources.forEach((resource) => {
    const safeUrl = normalizeUrl(resource.url || "#");
    const card = document.createElement("article");
    card.className = "resource-card";
    card.innerHTML = `
      ${resource.imageUrl ? `<img class="resource-image" src="${escapeAttribute(resource.imageUrl)}" alt="${escapeAttribute(resource.title || "Resource image")}">` : ""}
      <span class="resource-tag">${escapeHtml(resource.tag || "Resource")}</span>
      <h4>${escapeHtml(resource.title || "Untitled link")}</h4>
      <p>${escapeHtml(resource.description || "No description yet.")}</p>
      <a class="resource-link" href="${escapeAttribute(safeUrl)}" target="_blank" rel="noreferrer">Open link</a>
    `;
    container.appendChild(card);
  });
}

function findStudentProfile(credentials) {
  const targetName = normalizeLookup(credentials.name);
  const targetSchool = normalizeLookup(credentials.school);

  const member = state.memberProfiles.find((profile) =>
    profile.nameKey === targetName
    && profile.schoolKey === targetSchool
  );

  if (!member) return null;

  const team = state.content.teams.find((item) => item.id === member.teamId);
  if (!team) return null;

  const detailedMember = team.members.find((item) => item.id === member.id) || member;
  return { team, member: detailedMember };
}

function normalizeContent(data) {
  return {
    teams: Array.isArray(data.teams) ? data.teams.map(normalizeTeam) : [],
    resources: Array.isArray(data.resources) ? data.resources.map(normalizeResource) : [],
    settings: normalizeSettings(data.settings)
  };
}

function normalizeTeam(team) {
  return {
    id: team.id || uid(),
    name: String(team.name || "").trim(),
    status: String(team.status || "Free").trim(),
    members: Array.isArray(team.members) ? team.members.map((member) => normalizeMember(member, team.id, team.name)) : []
  };
}

function normalizeMember(member, teamId = "", teamName = "") {
  return {
    id: member.id || uid(),
    teamId: String(member.teamId || teamId || "").trim(),
    teamName: String(member.teamName || teamName || "").trim(),
    name: String(member.name || "").trim(),
    school: String(member.school || "").trim(),
    dob: String(member.dob || "").trim(),
    email: String(member.email || "").trim(),
    bio: String(member.bio || "").trim(),
    profileEnabled: Boolean(member.profileEnabled),
    social: normalizeSocial(member.social)
  };
}

function normalizeSettings(settings) {
  return {
    themeTitle: String(settings?.themeTitle || "Tech for a Better School").trim(),
    themeDescription: String(settings?.themeDescription || "Welcome to 2026 Hackathon.").trim(),
    contactInfo: String(settings?.contactInfo || "27lua@isyedu.org, 27minb@isyedu.org, 27subramaniana@isyedu.or").trim()
  };
}

function normalizeSocial(social) {
  return {
    enabled: Boolean(social?.enabled),
    platform: String(social?.platform || socialPlatforms[0]).trim(),
    username: String(social?.username || "").trim()
  };
}

function normalizeMemberProfile(id, data) {
  const normalized = normalizeMember({ ...data, id }, data.teamId, data.teamName);
  return {
    ...normalized,
    nameKey: normalizeLookup(normalized.name),
    dobKey: normalizeLookup(normalized.dob),
    schoolKey: normalizeLookup(normalized.school)
  };
}

function normalizeResource(resource) {
  return {
    id: resource.id || uid(),
    tag: String(resource.tag || "").trim(),
    title: String(resource.title || "").trim(),
    description: String(resource.description || "").trim(),
    url: String(resource.url || "").trim(),
    imageUrl: String(resource.imageUrl || "").trim()
  };
}

function validateDraft(draft) {
  if (!draft.teams.length) return { ok: false, message: "Add at least one team before saving." };

  for (const team of draft.teams) {
    if (!String(team.name || "").trim()) {
      return { ok: false, message: "Every team needs a name before saving." };
    }

    if (team.members.length < 3 || team.members.length > 6) {
      return { ok: false, message: `Team "${team.name}" must have between 3 and 6 members.` };
    }

    for (const member of team.members) {
      if (!String(member.name || "").trim() || !String(member.school || "").trim()) {
        return { ok: false, message: `Every member in "${team.name}" needs a name and school.` };
      }
      if (member.profileEnabled && !String(member.email || "").trim()) {
        return { ok: false, message: `${member.name} needs an email before you can create a student profile.` };
      }
      if (member.profileEnabled && !looksLikeEmail(member.email)) {
        return { ok: false, message: `The email for ${member.name} does not look valid.` };
      }
      if (member.profileEnabled && member.social?.enabled && !String(member.social.username || "").trim()) {
        return { ok: false, message: `Add a social username for ${member.name}, or turn off social media for that profile.` };
      }
      if (team.status === "Assigned" && countWords(member.bio) > 50) {
        return { ok: false, message: `${member.name}'s bio must stay within 50 words.` };
      }
    }
  }

  for (const resource of draft.resources) {
    const hasAnyValue = resource.tag || resource.title || resource.description || resource.url;
    if (hasAnyValue && (!String(resource.title || "").trim() || !String(resource.url || "").trim())) {
      return { ok: false, message: "Every essential link needs at least a title and URL." };
    }
  }

  return { ok: true };
}

function sanitizeDraft(draft) {
  return {
    teams: draft.teams.map((team) => ({
      id: team.id,
      name: String(team.name || "").trim(),
      status: String(team.status || "Free").trim(),
      members: team.members.map((member) => ({
        id: member.id,
        teamId: team.id,
        teamName: String(team.name || "").trim(),
        name: String(member.name || "").trim(),
        school: String(member.school || "").trim(),
        dob: String(member.dob || "").trim(),
        email: String(member.email || "").trim(),
        bio: team.status === "Assigned" ? String(member.bio || "").trim() : "",
        profileEnabled: Boolean(member.profileEnabled),
        social: {
          enabled: Boolean(member.social?.enabled),
          platform: String(member.social?.platform || socialPlatforms[0]).trim(),
          username: Boolean(member.social?.enabled) ? String(member.social?.username || "").trim() : ""
        }
      }))
    })),
    resources: draft.resources
      .filter((resource) => String(resource.title || "").trim() && String(resource.url || "").trim())
      .map((resource) => ({
        id: resource.id,
        tag: String(resource.tag || "").trim(),
        title: String(resource.title || "").trim(),
        description: String(resource.description || "").trim(),
        url: String(resource.url || "").trim(),
        imageUrl: String(resource.imageUrl || "").trim()
      })),
    settings: {
      themeTitle: String(draft.settings.themeTitle || "").trim(),
      themeDescription: String(draft.settings.themeDescription || "").trim(),
      contactInfo: String(draft.settings.contactInfo || "").trim()
    }
  };
}

function flattenMemberDocs(payload) {
  return payload.teams.flatMap((team) =>
    team.members
      .filter((member) => member.profileEnabled)
      .map((member) => ({
      id: member.id,
      teamId: team.id,
      teamName: team.name,
      name: member.name,
      nameKey: normalizeLookup(member.name),
      school: member.school,
      schoolKey: normalizeLookup(member.school),
      dob: member.dob,
      dobKey: normalizeLookup(member.dob),
      email: member.email,
      bio: member.bio,
      social: member.social
    }))
  );
}

function ensureDraft() {
  if (!state.adminDraft) state.adminDraft = contentToDraft(state.content);
}

function contentToDraft(content) {
  return {
    teams: content.teams.map((team) => ({
      id: team.id,
      name: team.name,
      status: team.status || "Free",
      members: team.members.map((member) => normalizeMember(member, team.id, team.name))
    })),
    resources: content.resources.map((resource) => ({ ...resource })),
    settings: normalizeSettings(content.settings)
  };
}

function createEmptyMember(teamId, teamName) {
  return {
    id: uid(),
    teamId,
    teamName,
    name: "",
    school: schools[0],
    dob: "",
    email: "",
    bio: "",
    profileEnabled: false,
    social: {
      enabled: false,
      platform: socialPlatforms[0],
      username: ""
    }
  };
}

function countWords(value) {
  const words = String(value || "").trim().split(/\s+/).filter(Boolean);
  return words.length;
}

function getDraftMemberByToken(token) {
  const [teamId, memberId] = token.split(":");
  const team = state.adminDraft.teams.find((item) => item.id === teamId);
  return team ? team.members.find((item) => item.id === memberId) : null;
}

function syncCollapsedTeams() {
  ensureDraft();
  const nextCollapsed = {};
  state.adminDraft.teams.forEach((team) => {
    nextCollapsed[team.id] = state.collapsedTeams[team.id] ?? true;
  });
  state.collapsedTeams = nextCollapsed;
}

function saveStudentSession(session) {
  localStorage.setItem(studentSessionKey, JSON.stringify(session));
}

function loadStudentSession() {
  try {
    return JSON.parse(localStorage.getItem(studentSessionKey));
  } catch (error) {
    localStorage.removeItem(studentSessionKey);
    return null;
  }
}

function clearStudentSession() {
  localStorage.removeItem(studentSessionKey);
}

function normalizeLookup(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeUrl(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "#";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function safeFileName(value) {
  return String(value || "image")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "image";
}

function looksLikeEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function uid() {
  return `id-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
}

function getInitials(name) {
  return String(name || "")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "TM";
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}

function showConfirmModal({ title, message, confirmLabel }) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "confirm-overlay";
    overlay.innerHTML = `
      <div class="confirm-card" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
        <div class="eyebrow">Please Confirm</div>
        <h3 id="confirmTitle">${escapeHtml(title)}</h3>
        <p>${escapeHtml(message)}</p>
        <div class="confirm-actions">
          <button class="ghost-button" type="button" data-confirm-cancel>Cancel</button>
          <button class="primary-button" type="button" data-confirm-accept>${escapeHtml(confirmLabel)}</button>
        </div>
      </div>
    `;

    const cleanup = (result) => {
      overlay.remove();
      resolve(result);
    };

    overlay.querySelector("[data-confirm-cancel]").addEventListener("click", () => cleanup(false));
    overlay.querySelector("[data-confirm-accept]").addEventListener("click", () => cleanup(true));
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) cleanup(false);
    });

    document.body.appendChild(overlay);
  });
}

function showSuccessModal({ title, message }) {
  const overlay = document.createElement("div");
  overlay.className = "success-overlay";
  overlay.innerHTML = `
    <div class="success-card" role="dialog" aria-modal="true" aria-labelledby="successTitle">
      <div class="success-icon">OK</div>
      <h3 id="successTitle">${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <div class="confirm-actions">
        <button class="primary-button" type="button" data-success-close>Nice</button>
      </div>
    </div>
  `;

  const close = () => overlay.remove();
  overlay.querySelector("[data-success-close]").addEventListener("click", close);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });

  document.body.appendChild(overlay);
}
