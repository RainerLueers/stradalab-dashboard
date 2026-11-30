(() => {
  const cfg = window.STRADALAB_CONFIG || {};

  // DOM-Referenzen
  const loginView = document.getElementById("login-view");
  const appView = document.getElementById("app-view");
  const authSubtitle = document.getElementById("auth-subtitle");
  const authModeLoginBtn = document.getElementById("auth-mode-login");
  const authModeJoinBtn = document.getElementById("auth-mode-join");

  const loginForm = document.getElementById("login-form");
  const loginEmail = document.getElementById("login-email");
  const loginPassword = document.getElementById("login-password");
  const loginBtn = document.getElementById("login-btn");
  const loginError = document.getElementById("login-error");
  const logoutBtn = document.getElementById("logout-btn");

  const joinForm = document.getElementById("join-form");
  const joinName = document.getElementById("join-name");
  const joinEmail = document.getElementById("join-email");
  const joinPassword = document.getElementById("join-password");
  const joinPasswordConfirm = document.getElementById("join-password-confirm");
  const joinNote = document.getElementById("join-note");
  const joinConsent = document.getElementById("join-consent");
  const joinWebsite = document.getElementById("join-website");
  const joinBtn = document.getElementById("join-btn");
  const joinMsg = document.getElementById("join-msg");

  const navAvatar = document.getElementById("nav-avatar");
  const navUsername = document.getElementById("nav-username");
  const navTabAdmin = document.getElementById("nav-tab-admin");
  const navTabs = document.querySelectorAll(".nav-tab");
  const tabPanels = {
    feed: document.getElementById("tab-feed"),
    stats: document.getElementById("tab-stats"),
    profile: document.getElementById("tab-profile"),
    admin: document.getElementById("tab-admin")
  };

  const profileForm = document.getElementById("profile-form");
  const profileName = document.getElementById("profile-name");
  const profileVisibility = document.getElementById("profile-visibility");
  const profileColor = document.getElementById("profile-color");
  const profilePreview = document.getElementById("profile-preview");
  const profileFtp = document.getElementById("profile-ftp");
  const profileMaxHr = document.getElementById("profile-max-hr");
  const profileRestingHr = document.getElementById("profile-resting-hr");
  const profileNotifyComments = document.getElementById("profile-notify-comments");
  const profileNotifyKudos = document.getElementById("profile-notify-kudos");
  const profileSaveBtn = document.getElementById("profile-save-btn");
  const profileMsg = document.getElementById("profile-msg");

  const passwordForm = document.getElementById("password-form");
  const newPasswordInput = document.getElementById("new-password");
  const confirmPasswordInput = document.getElementById("confirm-password");
  const passwordSaveBtn = document.getElementById("password-save-btn");
  const passwordMsg = document.getElementById("password-msg");

  const friendsList = document.getElementById("friends-list");
  const friendsMsg = document.getElementById("friends-msg");

  if (cfg.clubName) {
    document.getElementById("login-club-name").textContent = cfg.clubName;
    document.getElementById("nav-club-name").textContent = cfg.clubName;
    document.title = `${cfg.clubName} – Dashboard`;
  }

  if (cfg.appVersion) {
    document.querySelectorAll(".app-version").forEach((el) => {
      el.textContent = `v${cfg.appVersion}`;
    });
  }

  // Konfigurations-Prüfung
  const keyMissing =
    !cfg.supabaseUrl ||
    !cfg.supabaseKey ||
    cfg.supabaseKey.includes("HIER_DEINEN");

  if (keyMissing) {
    loginView.classList.remove("hidden");
    showMessage(
      loginError,
      "Bitte trage zuerst deinen Supabase Publishable Key in config.js ein.",
      "error"
    );
    loginBtn.disabled = true;
    return;
  }

  // detectSessionInUrl deaktivieren, damit Garmin-OAuth-Callbacks (?code=&state=)
  // nicht fälschlich von Supabase Auth abgefangen werden.
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: {
      detectSessionInUrl: false
    }
  });

  // Gemeinsamer App-Zustand für Feed & Admin
  const state = {
    sb,
    user: null,
    profile: null,
    members: [],
    friendIds: new Set(),
    reloadMembers: null
  };
  window.StradaApp = state;

  // Hilfsfunktionen
  function getInitials(name) {
    const clean = (name || "?").trim();
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  function toPublicMember(profileRow) {
    return {
      id: profileRow.id,
      display_name: profileRow.display_name,
      avatar_color: profileRow.avatar_color,
      is_admin: Boolean(profileRow.is_admin),
      is_approved: profileRow.is_approved !== false
    };
  }

  function showMessage(el, text, type) {
    if (!el) return;
    el.textContent = text;
    el.classList.remove("hidden", "msg-error", "msg-success");
    if (type === "error") el.classList.add("msg-error");
    if (type === "success") el.classList.add("msg-success");
  }

  function clearMessage(el) {
    if (!el) return;
    el.textContent = "";
    el.classList.add("hidden");
  }

  function updateAvatarPreview() {
    profilePreview.textContent = getInitials(profileName.value);
    profilePreview.style.backgroundColor = profileColor.value;
  }

  function switchAuthMode(mode) {
    const isJoin = mode === "join";
    if (authModeLoginBtn) authModeLoginBtn.classList.toggle("active", !isJoin);
    if (authModeJoinBtn) authModeJoinBtn.classList.toggle("active", isJoin);
    if (loginForm) loginForm.classList.toggle("hidden", isJoin);
    if (joinForm) joinForm.classList.toggle("hidden", !isJoin);
    if (authSubtitle) {
      authSubtitle.textContent = isJoin
        ? "Stelle eine Beitrittsanfrage. Nach kurzer Freigabe durch den Admin erhältst du eine E-Mail."
        : "Geschlossener Club-Bereich. Bitte mit deinen Zugangsdaten anmelden.";
    }
    clearMessage(loginError);
    clearMessage(joinMsg);
  }

  function switchTab(tabName) {
    if (tabName === "admin" && !state.profile?.is_admin) {
      tabName = "feed";
    }
    navTabs.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    Object.entries(tabPanels).forEach(([key, panel]) => {
      if (panel) {
        panel.classList.toggle("hidden", key !== tabName);
      }
    });
  }

  // Navigation & Auth-Umschalter
  if (authModeLoginBtn) {
    authModeLoginBtn.addEventListener("click", () => switchAuthMode("login"));
  }
  if (authModeJoinBtn) {
    authModeJoinBtn.addEventListener("click", () => switchAuthMode("join"));
  }

  navTabs.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  profileName.addEventListener("input", updateAvatarPreview);
  profileColor.addEventListener("input", updateAvatarPreview);

  // Login & Logout
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearMessage(loginError);
    loginBtn.disabled = true;
    loginBtn.textContent = "Anmeldung läuft…";

    const { error } = await sb.auth.signInWithPassword({
      email: loginEmail.value.trim(),
      password: loginPassword.value
    });

    loginBtn.disabled = false;
    loginBtn.textContent = "Anmelden";

    if (error) {
      const msg = (error.message || "").toLowerCase();
      if (msg.includes("email not confirmed")) {
        showMessage(
          loginError,
          "Dein Zugang wurde noch nicht freigeschaltet. Du erhältst eine E-Mail, sobald ein Admin deine Anfrage bestätigt.",
          "error"
        );
      } else {
        showMessage(loginError, "E-Mail oder Passwort nicht korrekt.", "error");
      }
    } else {
      loginPassword.value = "";
    }
  });

  // Club-Beitrittsanfrage absenden
  if (joinForm) {
    joinForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMessage(joinMsg);

      const displayName = joinName.value.trim();
      const email = joinEmail.value.trim();
      const password = joinPassword.value;
      const confirmPw = joinPasswordConfirm.value;
      const note = joinNote ? joinNote.value.trim() : "";
      const website = joinWebsite ? joinWebsite.value : "";

      if (displayName.length < 2) {
        showMessage(joinMsg, "Bitte gib einen Anzeigenamen ein.", "error");
        return;
      }

      if (password.length < 8) {
        showMessage(
          joinMsg,
          "Das Passwort muss mindestens 8 Zeichen lang sein.",
          "error"
        );
        return;
      }

      if (password !== confirmPw) {
        showMessage(
          joinMsg,
          "Die beiden Passwörter stimmen nicht überein.",
          "error"
        );
        return;
      }

      if (joinConsent && !joinConsent.checked) {
        showMessage(
          joinMsg,
          "Bitte bestätige die Datenschutzerklärung und die ausdrückliche Einwilligung zur Verarbeitung deiner Trainings- und Herzfrequenzdaten.",
          "error"
        );
        return;
      }

      joinBtn.disabled = true;
      joinBtn.textContent = "Sende Anfrage…";

      try {
        const res = await fetch(`${cfg.supabaseUrl}/functions/v1/join-request`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: cfg.supabaseKey
          },
          body: JSON.stringify({
            display_name: displayName,
            email,
            password,
            note,
            website
          })
        });

        let body = {};
        try {
          body = await res.json();
        } catch (_err) {
          body = {};
        }

        if (!res.ok) {
          throw new Error(body.error || `Serverfehler (${res.status})`);
        }

        joinForm.reset();
        showMessage(
          joinMsg,
          "Deine Beitrittsanfrage wurde übermittelt! Sobald der Admin deinen Zugang freigibt, bekommst du eine E-Mail und kannst dich anmelden.",
          "success"
        );
      } catch (err) {
        showMessage(
          joinMsg,
          err.message || "Anfrage konnte nicht gesendet werden.",
          "error"
        );
      } finally {
        joinBtn.disabled = false;
        joinBtn.textContent = "Beitritt anfragen";
      }
    });
  }

  logoutBtn.addEventListener("click", async () => {
    await sb.auth.signOut();
  });

  function parseOptionalInt(inputEl, min, max, label) {
    if (!inputEl) return { ok: true, value: null };
    const raw = inputEl.value.trim();
    if (!raw) return { ok: true, value: null };
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      return { ok: false, error: `${label} muss zwischen ${min} und ${max} liegen.` };
    }
    return { ok: true, value: n };
  }

  // Profil speichern (inkl. Leistungsdaten & Benachrichtigungs-Schalter)
  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearMessage(profileMsg);

    const displayName = profileName.value.trim();
    if (!displayName) {
      showMessage(profileMsg, "Bitte einen Anzeigenamen eingeben.", "error");
      return;
    }

    const ftpRes = parseOptionalInt(profileFtp, 50, 600, "FTP (Watt)");
    if (!ftpRes.ok) {
      showMessage(profileMsg, ftpRes.error, "error");
      return;
    }

    const maxHrRes = parseOptionalInt(profileMaxHr, 120, 230, "Max-HF");
    if (!maxHrRes.ok) {
      showMessage(profileMsg, maxHrRes.error, "error");
      return;
    }

    const restHrRes = parseOptionalInt(profileRestingHr, 30, 110, "Ruhepuls");
    if (!restHrRes.ok) {
      showMessage(profileMsg, restHrRes.error, "error");
      return;
    }

    if (
      restHrRes.value !== null &&
      maxHrRes.value !== null &&
      restHrRes.value >= maxHrRes.value - 15
    ) {
      showMessage(
        profileMsg,
        "Der Ruhepuls muss deutlich unter der maximalen Herzfrequenz liegen.",
        "error"
      );
      return;
    }

    profileSaveBtn.disabled = true;
    const { data, error } = await sb
      .from("profiles")
      .update({
        display_name: displayName,
        avatar_color: profileColor.value,
        default_visibility: profileVisibility.value,
        ftp_w: ftpRes.value,
        max_hr_bpm: maxHrRes.value,
        resting_hr_bpm: restHrRes.value,
        notify_comments: profileNotifyComments ? profileNotifyComments.checked : true,
        notify_kudos: profileNotifyKudos ? profileNotifyKudos.checked : true
      })
      .eq("id", state.user.id)
      .select()
      .single();

    profileSaveBtn.disabled = false;

    if (error) {
      showMessage(profileMsg, `Fehler beim Speichern: ${error.message}`, "error");
      return;
    }

    state.profile = data;
    const idx = state.members.findIndex((m) => m.id === data.id);
    if (idx >= 0) state.members[idx] = toPublicMember(data);
    window.dispatchEvent(new CustomEvent("strada:profile-updated"));
    renderHeader();
    showMessage(profileMsg, "Profil gespeichert.", "success");
  });

  // Passwort ändern
  if (passwordForm) {
    passwordForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMessage(passwordMsg);

      const newPassword = newPasswordInput.value;
      const confirmPassword = confirmPasswordInput.value;

      if (newPassword.length < 8) {
        showMessage(
          passwordMsg,
          "Das Passwort muss mindestens 8 Zeichen lang sein.",
          "error"
        );
        return;
      }

      if (newPassword !== confirmPassword) {
        showMessage(
          passwordMsg,
          "Die beiden Passwörter stimmen nicht überein.",
          "error"
        );
        return;
      }

      passwordSaveBtn.disabled = true;
      passwordSaveBtn.textContent = "Speichere…";

      const { error } = await sb.auth.updateUser({ password: newPassword });

      passwordSaveBtn.disabled = false;
      passwordSaveBtn.textContent = "Passwort ändern";

      if (error) {
        const msg = error.message
          .toLowerCase()
          .includes("different from the old password")
          ? "Das neue Passwort muss sich vom bisherigen unterscheiden."
          : `Passwort konnte nicht geändert werden: ${error.message}`;
        showMessage(passwordMsg, msg, "error");
        return;
      }

      passwordForm.reset();
      showMessage(passwordMsg, "Passwort erfolgreich geändert.", "success");
    });
  }

  // Rendering
  function renderHeader() {
    if (!state.profile) return;
    navUsername.textContent = state.profile.display_name;
    navAvatar.textContent = getInitials(state.profile.display_name);
    navAvatar.style.backgroundColor = state.profile.avatar_color;
  }

  function renderProfileForm() {
    if (!state.profile) return;
    profileName.value = state.profile.display_name;
    profileVisibility.value = state.profile.default_visibility;
    profileColor.value = state.profile.avatar_color;
    if (profileFtp) {
      profileFtp.value = state.profile.ftp_w ?? "";
    }
    if (profileMaxHr) {
      profileMaxHr.value = state.profile.max_hr_bpm ?? "";
    }
    if (profileRestingHr) {
      profileRestingHr.value = state.profile.resting_hr_bpm ?? "";
    }
    if (profileNotifyComments) {
      profileNotifyComments.checked = state.profile.notify_comments !== false;
    }
    if (profileNotifyKudos) {
      profileNotifyKudos.checked = state.profile.notify_kudos !== false;
    }
    updateAvatarPreview();
  }

  window.addEventListener("strada:profile-updated", () => {
    renderProfileForm();
  });

  function renderFriendsList() {
    friendsList.textContent = "";
    clearMessage(friendsMsg);

    const others = state.members.filter((m) => m.id !== state.user.id);
    if (others.length === 0) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "Noch keine weiteren Clubmitglieder vorhanden.";
      friendsList.appendChild(p);
      return;
    }

    others.forEach((member) => {
      const row = document.createElement("label");
      row.className = "friend-row";

      const info = document.createElement("div");
      info.className = "friend-info";

      const av = document.createElement("span");
      av.className = "avatar avatar-sm";
      av.textContent = getInitials(member.display_name);
      av.style.backgroundColor = member.avatar_color;

      const nameSpan = document.createElement("span");
      nameSpan.textContent = member.display_name;

      info.appendChild(av);
      info.appendChild(nameSpan);

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = state.friendIds.has(member.id);

      checkbox.addEventListener("change", async () => {
        clearMessage(friendsMsg);
        checkbox.disabled = true;
        const checked = checkbox.checked;

        let err = null;
        if (checked) {
          const { error } = await sb.from("friend_shares").insert({
            owner_id: state.user.id,
            friend_id: member.id
          });
          err = error;
        } else {
          const { error } = await sb
            .from("friend_shares")
            .delete()
            .eq("owner_id", state.user.id)
            .eq("friend_id", member.id);
          err = error;
        }

        checkbox.disabled = false;

        if (err) {
          checkbox.checked = !checked;
          showMessage(friendsMsg, `Änderung fehlgeschlagen: ${err.message}`, "error");
          return;
        }

        if (checked) {
          state.friendIds.add(member.id);
        } else {
          state.friendIds.delete(member.id);
        }
        showMessage(
          friendsMsg,
          checked
            ? `${member.display_name} wurde zur Freigabeliste hinzugefügt.`
            : `${member.display_name} wurde aus der Freigabeliste entfernt.`,
          "success"
        );
      });

      row.appendChild(info);
      row.appendChild(checkbox);
      friendsList.appendChild(row);
    });
  }

  // Mitgliederliste (datenminimiert über club_members) & Freigabeliste aktualisieren
  async function reloadMembers() {
    if (!state.user) return;
    const [profileRes, membersRes, sharesRes] = await Promise.all([
      sb.from("profiles").select("*").eq("id", state.user.id).maybeSingle(),
      sb
        .from("club_members")
        .select("id, display_name, avatar_color, is_admin, is_approved")
        .order("display_name", { ascending: true }),
      sb.from("friend_shares").select("friend_id").eq("owner_id", state.user.id)
    ]);

    if (profileRes.data) {
      state.profile = profileRes.data;
    }
    if (!membersRes.error) {
      state.members = (membersRes.data || []).filter((m) => m.is_approved !== false);
    }
    if (!sharesRes.error) {
      state.friendIds = new Set((sharesRes.data || []).map((r) => r.friend_id));
    }

    renderFriendsList();
    window.dispatchEvent(new CustomEvent("strada:profile-updated"));
  }
  state.reloadMembers = reloadMembers;

  let activeUserId = undefined;

  function showLoadFailure(message) {
    activeUserId = undefined;
    appView.classList.add("hidden");
    loginView.classList.remove("hidden");
    switchAuthMode("login");
    showMessage(loginError, message, "error");
  }

  // Daten nach Login laden (eigenes Profil aus profiles, Clubliste aus club_members)
  async function loadUserData(user) {
    state.user = user;

    try {
      const [profileRes, membersRes, sharesRes] = await Promise.all([
        sb.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        sb
          .from("club_members")
          .select("id, display_name, avatar_color, is_admin, is_approved")
          .order("display_name", { ascending: true }),
        sb.from("friend_shares").select("friend_id").eq("owner_id", user.id)
      ]);

      if (profileRes.error) {
        console.error("Profile-Fehler:", profileRes.error);
        showLoadFailure(
          "Profildaten konnten nicht geladen werden. Bitte Seite neu laden oder erneut anmelden."
        );
        return;
      }

      state.profile = profileRes.data || null;

      if (!state.profile) {
        await sb.auth.signOut();
        showLoadFailure(
          "Dein Benutzerprofil wurde nicht gefunden. Bitte wende dich an den Admin."
        );
        return;
      }

      // Zusätzliche Absicherung: unbestätigte Profile sofort wieder abmelden
      if (state.profile.is_approved === false) {
        await sb.auth.signOut();
        showLoadFailure(
          "Dein Zugang wurde noch nicht freigeschaltet. Du erhältst eine E-Mail, sobald ein Admin deine Anfrage bestätigt."
        );
        return;
      }

      if (membersRes.error) {
        console.error("Club-Mitglieder-Fehler:", membersRes.error);
        showLoadFailure(
          "Mitgliederliste konnte nicht geladen werden. Bitte Seite neu laden oder erneut anmelden."
        );
        return;
      }

      state.members = (membersRes.data || []).filter((m) => m.is_approved !== false);
      state.friendIds = new Set((sharesRes.data || []).map((r) => r.friend_id));

      const isAdmin = Boolean(state.profile.is_admin);
      if (navTabAdmin) {
        navTabAdmin.classList.toggle("hidden", !isAdmin);
      }
      if (!isAdmin) {
        switchTab("feed");
      }

      renderHeader();
      renderProfileForm();
      renderFriendsList();

      loginView.classList.add("hidden");
      appView.classList.remove("hidden");
      window.dispatchEvent(new CustomEvent("strada:ready"));
    } catch (err) {
      console.error("Unerwarteter Ladefehler:", err);
      showLoadFailure(
        "Verbindung zum Server fehlgeschlagen. Bitte prüfe deine Internetverbindung und lade die Seite neu."
      );
    }
  }

  function showLogin() {
    state.user = null;
    state.profile = null;
    state.members = [];
    state.friendIds.clear();
    clearMessage(profileMsg);
    if (passwordForm) passwordForm.reset();
    if (passwordMsg) clearMessage(passwordMsg);
    if (navTabAdmin) navTabAdmin.classList.add("hidden");
    switchTab("feed");
    appView.classList.add("hidden");
    loginView.classList.remove("hidden");
    window.dispatchEvent(new CustomEvent("strada:logout"));
  }

  // Auth-Status überwachen
  sb.auth.onAuthStateChange((_event, session) => {
    const uid = session?.user?.id || null;
    if (uid === activeUserId) return;
    activeUserId = uid;

    if (session?.user) {
      setTimeout(() => loadUserData(session.user), 0);
    } else {
      showLogin();
    }
  });
})();
