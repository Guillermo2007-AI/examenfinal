/* ==========================================================================
   HydroSense — Lógica principal de index.html
   (Vistas, perfiles, registro/login, sesión y configuración del hogar/comunidad)
   Nota: el modo accesible, el asistente de voz y el menú hamburguesa viven en
   js/hydrosense-views.js, que se carga también en index.html (sin duplicados).
   ========================================================================== */

(() => {
  const STORAGE_KEYS = {
    profile: "hydrosense_profile",
    session: "hydrosense_session",
    accounts: "hydrosense_accounts",
    lastEmail: "hydrosense_last_email",
    credential: "hydrosense_webauthn_cred",
    settings: "hydrosense_settings",
    household: "hydrosense_household",
    members: "hydrosense_members"
  };

  /* ---------- Utilidades ---------- */
  const readJSON = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  };
  const writeJSON = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
  };
  const $ = (id) => document.getElementById(id);
  const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

  const hashPass = async (pass) => {
    try {
      if (window.crypto && crypto.subtle) {
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pass));
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
      }
    } catch (_) {}
    return "b64:" + btoa(unescape(encodeURIComponent(pass)));
  };

  /* ---------- Cuentas locales (demo sin backend) ---------- */
  const getAccounts = () => readJSON(STORAGE_KEYS.accounts, {});
  const saveAccounts = (acc) => writeJSON(STORAGE_KEYS.accounts, acc);

  const seedDemoAccounts = async () => {
    const acc = getAccounts();
    let changed = false;
    if (!acc["demo@hydrosense.pe"]) {
      acc["demo@hydrosense.pe"] = { hash: await hashPass("demo1234"), role: "hogar" };
      changed = true;
    }
    if (!acc["lider@hydrosense.pe"]) {
      acc["lider@hydrosense.pe"] = { hash: await hashPass("lider1234"), role: "lider" };
      changed = true;
    }
    if (changed) saveAccounts(acc);
  };
  seedDemoAccounts();

  /* ---------- 0. Gestor de vistas ---------- */
  const appViews = document.querySelectorAll(".app-view");
  const getDefaultPanelForRole = (roleKey) => (roleKey === "lider" ? "panel-lider" : "panel");
  const getStoredSession = () => readJSON(STORAGE_KEYS.session, null);

  const syncLiderBannerVisibility = (roleOverride) => {
    const banner = $("banner-retorno-lider");
    if (!banner) return;
    const activeRole = roleOverride || getStoredSession()?.role;
    const isLider = activeRole === "lider";
    banner.hidden = !isLider;
    banner.style.display = isLider ? "" : "none";
  };

  const showView = (viewName) => {
    if (appViews.length === 0) return;
    const session = getStoredSession();
    const isLider = session?.role === "lider";
    // Las vistas de panel requieren sesión; el panel del líder requiere rol líder.
    let safe = viewName;
    if ((safe === "panel" || safe === "panel-lider") && !session) safe = "acceso";
    if (safe === "panel-lider" && !isLider) safe = "panel";

    appViews.forEach((sec) => { sec.hidden = sec.dataset.view !== safe; });
    document.body.classList.toggle("is-panel-active", safe === "panel" || safe === "panel-lider");
    syncLiderBannerVisibility(session?.role);
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent("hs:viewchange", { detail: { view: safe } }));
  };

  document.querySelectorAll("[data-nav-view]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      if (el.classList.contains("brand")) {
        const session = getStoredSession();
        showView(session ? getDefaultPanelForRole(session.role) : "inicio");
      } else {
        showView(el.dataset.navView);
      }
    });
  });

  /* ---------- 2. Selección de perfil (HU-001, HU-003, HU-004) ---------- */
  const selectPerfilAcceso = $("select-perfil-acceso");
  const badgePerfilActivo = $("badge-perfil-activo");
  const hubPerfilTag = $("hub-perfil-tag");
  const panelDetallePerfil = $("panel-detalle-perfil");

  const getHouseholdCode = () => {
    let code = localStorage.getItem(STORAGE_KEYS.household);
    if (!code) {
      code = "HS-" + String(Math.floor(100000 + Math.random() * 900000));
      try { localStorage.setItem(STORAGE_KEYS.household, code); } catch (_) {}
    }
    return code;
  };

  const PERFILES_INFO = {
    hogar: {
      nombre: "Jefe de hogar",
      html: () => `
        <h3 style="margin:0 0 6px; font-size:1rem;">Configuración de hogar familiar</h3>
        <p class="helper-text" style="margin:0;">Controla el presupuesto mensual en soles y recibe alertas inmediatas ante fugas o sobrepaso de límite diario.</p>`
    },
    estudiante: {
      nombre: "Estudiante / Roommate",
      html: () => `
        <h3 style="margin:0 0 6px; font-size:1rem;">Departamento compartido (roommates)</h3>
        <p class="helper-text" style="margin:0;">Código de invitación de tu piso: <strong>${getHouseholdCode()}</strong>. Compártelo con tus roommates desde “Mi hogar” en el panel.</p>`
    },
    lider: {
      nombre: "Líder comunitario",
      html: () => `
        <h3 style="margin:0 0 6px; font-size:1rem;">Panel de local comunal / comedor popular</h3>
        <div class="form-group" style="margin:8px 0 0;">
          <label for="input-aforo-comunal">Aforo diario del local (personas)</label>
          <input type="number" id="input-aforo-comunal" min="1" value="65" />
          <small id="feedback-aforo" class="form-feedback" aria-live="polite"></small>
        </div>`
    }
  };

  let selectedProfileKey = localStorage.getItem(STORAGE_KEYS.profile) || "hogar";
  if (!PERFILES_INFO[selectedProfileKey]) selectedProfileKey = "hogar";

  const selectProfile = (key) => {
    if (!PERFILES_INFO[key]) return;
    selectedProfileKey = key;
    try { localStorage.setItem(STORAGE_KEYS.profile, key); } catch (_) {}
    if (selectPerfilAcceso) selectPerfilAcceso.value = key;
    if (badgePerfilActivo) badgePerfilActivo.textContent = PERFILES_INFO[key].nombre;
    if (hubPerfilTag) hubPerfilTag.textContent = PERFILES_INFO[key].nombre;

    if (panelDetallePerfil) {
      panelDetallePerfil.hidden = false;
      panelDetallePerfil.innerHTML = PERFILES_INFO[key].html();
      const inputAforo = $("input-aforo-comunal");
      const feedbackAforo = $("feedback-aforo");
      if (inputAforo && feedbackAforo) {
        const validate = () => {
          const val = Number(inputAforo.value);
          if (!Number.isFinite(val) || val <= 0) {
            feedbackAforo.style.color = "var(--color-error)";
            feedbackAforo.textContent = "El aforo debe ser mayor a 0 personas.";
          } else {
            feedbackAforo.style.color = "var(--color-teal)";
            feedbackAforo.textContent = `Aforo válido registrado: ${val} beneficiarios.`;
          }
        };
        inputAforo.addEventListener("input", validate);
      }
    }
  };
  selectProfile(selectedProfileKey);
  if (selectPerfilAcceso) {
    selectPerfilAcceso.addEventListener("change", () => selectProfile(selectPerfilAcceso.value));
  }

  /* ---------- Anillo de consumo diario (usa el límite configurado, HU-005) ---------- */
  const CONSUMO_HOY_L = 145;
  const getSettings = () => Object.assign(
    { dailyLimit: 200, monthlyBudget: 60, notif: { app: true, whatsapp: false, email: false, fuga: true, corte: true, limite: true, presion: true } },
    readJSON(STORAGE_KEYS.settings, {})
  );
  const refreshRing = () => {
    const limit = getSettings().dailyLimit || 200;
    const pct = Math.max(0, Math.min(100, Math.round((CONSUMO_HOY_L / limit) * 100)));
    const ring = $("ring-consumo-diario");
    const txt = $("texto-limite-diario");
    if (ring) {
      ring.style.setProperty("--ring-pct", `${pct}%`);
      ring.setAttribute("aria-label", `${CONSUMO_HOY_L} litros consumidos hoy, ${pct}% del límite diario de ${limit} litros`);
    }
    if (txt) txt.textContent = `${pct}% del límite diario alcanzado (${limit} L)`;
  };
  refreshRing();

  /* ---------- 5. Sesión ---------- */
  const extraerNombreDeCorreo = (email) => {
    if (!email || !email.includes("@")) return "";
    const base = email.split("@")[0].replace(/[._-]+/g, " ").trim();
    return base.split(/\s+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  };

  const aplicarSesionActiva = (email, roleKey) => {
    const isLider = roleKey === "lider";
    const perfilNombre = PERFILES_INFO[roleKey]?.nombre || "Jefe de hogar";
    const nombre = extraerNombreDeCorreo(email);
    const saludoPersonal = nombre ? `Hola, ${nombre}` : "Hola";
    const saludoLider = nombre ? `Hola, líder ${nombre}` : "Hola, líder";

    if ($("hub-saludo")) $("hub-saludo").textContent = saludoPersonal;
    if ($("lider-saludo")) $("lider-saludo").textContent = saludoLider;
    if (hubPerfilTag) hubPerfilTag.textContent = perfilNombre;
    if ($("btn-cerrar-sesion")) $("btn-cerrar-sesion").hidden = false;

    writeJSON(STORAGE_KEYS.session, { email, saludo: isLider ? saludoLider : saludoPersonal, role: roleKey });
    try { localStorage.setItem(STORAGE_KEYS.lastEmail, email); } catch (_) {}
    syncLiderBannerVisibility(roleKey);
    renderMembers();
    refreshBiometricVisibility();
  };

  const cerrarSesionGeneral = () => {
    try { localStorage.removeItem(STORAGE_KEYS.session); } catch (_) {}
    if ($("hub-saludo")) $("hub-saludo").textContent = "Hola";
    if ($("lider-saludo")) $("lider-saludo").textContent = "Hola, líder";
    if ($("btn-cerrar-sesion")) $("btn-cerrar-sesion").hidden = true;
    syncLiderBannerVisibility("hogar");
    showView("inicio");
  };
  $("btn-cerrar-sesion")?.addEventListener("click", cerrarSesionGeneral);
  $("btn-cerrar-sesion-lider")?.addEventListener("click", cerrarSesionGeneral);

  /* ---------- Registro en 2 pasos (HU-001) ---------- */
  const formRegistro = $("form-registro");
  const pasoDatosRegistro = $("paso-datos-registro");
  const pasoVerificarCodigo = $("paso-verificar-codigo");
  const textoCorreoEnviado = $("texto-correo-enviado");
  const inputCodigo = $("reg-codigo");

  let codigoGenerado = "";
  let correoPendiente = "";
  let passPendiente = "";

  formRegistro?.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = $("reg-email").value.trim().toLowerCase();
    const pass = $("reg-password").value;
    const errEmail = $("error-email");
    const errPass = $("error-password");
    const estadoReg = $("estado-registro");
    errEmail.textContent = "";
    errPass.textContent = "";
    estadoReg.textContent = "";

    const emailOk = EMAIL_RE.test(email);
    const passOk = pass.length >= 8 && /\d/.test(pass);
    if (!emailOk) errEmail.textContent = "Ingresa un correo electrónico válido (ejemplo: ana@correo.com).";
    else if (getAccounts()[email]) {
      errEmail.textContent = "Ya existe una cuenta con ese correo. Usa “Iniciar sesión”.";
      return;
    }
    if (!passOk) errPass.textContent = "La contraseña debe tener al menos 8 caracteres y 1 número.";
    if (!emailOk || !passOk) return;

    correoPendiente = email;
    passPendiente = pass;
    codigoGenerado = String(Math.floor(100000 + Math.random() * 900000));

    pasoDatosRegistro.hidden = true;
    pasoVerificarCodigo.hidden = false;
    if (textoCorreoEnviado) {
      // textContent + nodos: el correo nunca se interpreta como HTML
      textoCorreoEnviado.textContent = "";
      textoCorreoEnviado.append("Enviamos un código de 6 dígitos a ");
      const strong = document.createElement("strong");
      strong.textContent = email;
      textoCorreoEnviado.append(strong, ". ");
      const small = document.createElement("small");
      small.append("(Demo sin servidor de correo — código de prueba: ");
      const codeEl = document.createElement("strong");
      codeEl.textContent = codigoGenerado;
      small.append(codeEl, ")");
      textoCorreoEnviado.append(small);
    }
    if (inputCodigo) { inputCodigo.value = ""; inputCodigo.focus(); }
    estadoReg.style.color = "var(--color-primary)";
    estadoReg.textContent = "Ingresa el código de 6 dígitos para confirmar tu cuenta.";
  });

  $("btn-verificar-codigo")?.addEventListener("click", async () => {
    const errCodigo = $("error-codigo");
    const estadoReg = $("estado-registro");
    const valor = (inputCodigo ? inputCodigo.value : "").trim();
    if (errCodigo) errCodigo.textContent = "";

    if (!/^\d{6}$/.test(valor)) {
      if (errCodigo) errCodigo.textContent = "Ingresa el código numérico de 6 dígitos.";
      return;
    }
    if (valor !== codigoGenerado) {
      if (errCodigo) errCodigo.textContent = "El código no coincide. Revisa e inténtalo de nuevo.";
      return;
    }

    const activeRole = selectPerfilAcceso ? selectPerfilAcceso.value : selectedProfileKey;
    const acc = getAccounts();
    acc[correoPendiente] = { hash: await hashPass(passPendiente), role: activeRole };
    saveAccounts(acc);

    selectProfile(activeRole);
    const perfilNombre = PERFILES_INFO[activeRole].nombre;
    estadoReg.style.color = "var(--color-teal)";
    estadoReg.textContent = `✓ ¡Cuenta creada como ${perfilNombre}! Abriendo tu panel...`;
    aplicarSesionActiva(correoPendiente, activeRole);

    const toast = $("voice-toast");
    if (toast) {
      toast.hidden = false;
      toast.textContent = `✓ Cuenta verificada (${correoPendiente} · ${perfilNombre}). ¡Bienvenido a HydroSense!`;
    }
    passPendiente = "";
    setTimeout(() => {
      pasoVerificarCodigo.hidden = true;
      pasoDatosRegistro.hidden = false;
      formRegistro.reset();
      estadoReg.textContent = "";
      showView(getDefaultPanelForRole(activeRole));
      if (toast) setTimeout(() => { toast.hidden = true; }, 4500);
    }, 900);
  });

  $("btn-volver-registro")?.addEventListener("click", () => {
    pasoVerificarCodigo.hidden = true;
    pasoDatosRegistro.hidden = false;
    if ($("estado-registro")) $("estado-registro").textContent = "";
  });

  /* ---------- Pestañas, login y biometría ---------- */
  const authTabs = document.querySelectorAll(".auth-tab");
  const formLogin = $("form-login");

  const switchAuthTab = (tabName) => {
    authTabs.forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.authTab === tabName)));
    if (formRegistro && formLogin) {
      formRegistro.hidden = tabName !== "register";
      formLogin.hidden = tabName !== "login";
    }
  };
  authTabs.forEach((tab) => tab.addEventListener("click", () => switchAuthTab(tab.dataset.authTab)));
  document.querySelectorAll("[data-open-auth]").forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      switchAuthTab(trigger.dataset.openAuth || "login");
      showView("acceso");
    });
  });

  formLogin?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("login-email").value.trim().toLowerCase();
    const pass = $("login-password").value;
    const errEmail = $("error-login-email");
    const errPass = $("error-login-password");
    const estado = $("estado-login");
    errEmail.textContent = "";
    errPass.textContent = "";
    estado.textContent = "";

    const emailOk = EMAIL_RE.test(email);
    const passOk = pass.length >= 6;
    if (!emailOk) errEmail.textContent = "Ingresa un correo electrónico válido (ejemplo: ana@correo.com).";
    if (!passOk) errPass.textContent = "Ingresa tu contraseña (mínimo 6 caracteres).";
    if (!emailOk || !passOk) return;

    const account = getAccounts()[email];
    if (!account) {
      errEmail.textContent = "No existe una cuenta con ese correo. Crea una en “Crear cuenta”.";
      return;
    }
    if (account.hash !== (await hashPass(pass))) {
      errPass.textContent = "Contraseña incorrecta.";
      return;
    }

    const role = account.role || "hogar";
    selectProfile(role);
    estado.style.color = "var(--color-teal)";
    estado.textContent = `✓ ¡Bienvenido de nuevo (${email})! Redirigiendo a tu panel (${PERFILES_INFO[role].nombre})...`;
    aplicarSesionActiva(email, role);
    setTimeout(() => showView(getDefaultPanelForRole(role)), 700);
  });

  /* Biometría real con WebAuthn (autenticador de la plataforma).
     Solo se muestra si el dispositivo lo soporta y ya hubo un inicio de sesión. */
  const btnBiometria = $("btn-biometria");
  const biometricBox = btnBiometria ? btnBiometria.closest(".biometric-box") : null;
  let platformAuthAvailable = false;

  const refreshBiometricVisibility = () => {
    if (!biometricBox) return;
    const last = localStorage.getItem(STORAGE_KEYS.lastEmail);
    biometricBox.hidden = !(platformAuthAvailable && last && getAccounts()[last]);
  };

  if (biometricBox) {
    biometricBox.hidden = true;
    try {
      if (window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
        PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
          .then((ok) => { platformAuthAvailable = !!ok; refreshBiometricVisibility(); })
          .catch(() => {});
      }
    } catch (_) {}
  }

  const b64 = {
    enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))),
    dec: (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0))
  };

  btnBiometria?.addEventListener("click", async () => {
    const estado = $("estado-login");
    const last = localStorage.getItem(STORAGE_KEYS.lastEmail);
    const account = last ? getAccounts()[last] : null;
    if (!account) {
      estado.style.color = "var(--color-error)";
      estado.textContent = "Primero inicia sesión con tu correo y contraseña una vez.";
      return;
    }
    btnBiometria.disabled = true;
    estado.style.color = "var(--color-primary)";
    estado.textContent = "Verificando huella digital / Face ID...";
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const credMap = readJSON(STORAGE_KEYS.credential, {});
      if (credMap[last]) {
        await navigator.credentials.get({
          publicKey: {
            challenge,
            timeout: 60000,
            userVerification: "required",
            allowCredentials: [{ type: "public-key", id: b64.dec(credMap[last]) }]
          }
        });
      } else {
        const cred = await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: "HydroSense" },
            user: { id: new TextEncoder().encode(last), name: last, displayName: last },
            pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
            authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
            timeout: 60000
          }
        });
        credMap[last] = b64.enc(cred.rawId);
        writeJSON(STORAGE_KEYS.credential, credMap);
      }
      const role = account.role || "hogar";
      selectProfile(role);
      estado.style.color = "var(--color-teal)";
      estado.textContent = `✓ Identidad verificada (${PERFILES_INFO[role].nombre}). Abriendo tu panel...`;
      aplicarSesionActiva(last, role);
      setTimeout(() => showView(getDefaultPanelForRole(role)), 550);
    } catch (_) {
      estado.style.color = "var(--color-error)";
      estado.textContent = "No se pudo verificar tu identidad. Inicia sesión con tu contraseña.";
    } finally {
      btnBiometria.disabled = false;
    }
  });

  /* ---------- 5d. Navegación del panel de líder ---------- */
  $("btn-mi-consumo")?.addEventListener("click", () => showView("panel"));
  $("btn-volver-panel-lider")?.addEventListener("click", () => {
    if (getStoredSession()?.role === "lider") showView("panel-lider");
  });
  document.querySelectorAll("[data-lider-static]").forEach((link) => {
    link.addEventListener("click", (e) => { e.preventDefault(); showView("panel-lider"); });
  });

  /* ---------- 6. Configuración del hogar (HU-003, HU-005, HU-006) ---------- */
  const formNotif = $("form-notificaciones");
  const formLimites = $("form-limites");
  const formRoommate = $("form-roommate");

  const loadSettingsIntoForms = () => {
    const s = getSettings();
    if (formNotif) {
      Object.keys(s.notif).forEach((k) => {
        const cb = formNotif.querySelector(`[name="${k}"]`);
        if (cb) cb.checked = !!s.notif[k];
      });
    }
    if ($("cfg-limite-diario")) $("cfg-limite-diario").value = s.dailyLimit;
    if ($("cfg-presupuesto")) $("cfg-presupuesto").value = s.monthlyBudget;
  };
  loadSettingsIntoForms();

  formNotif?.addEventListener("submit", (e) => {
    e.preventDefault();
    const s = getSettings();
    Object.keys(s.notif).forEach((k) => {
      const cb = formNotif.querySelector(`[name="${k}"]`);
      if (cb) s.notif[k] = cb.checked;
    });
    const hasChannel = s.notif.app || s.notif.whatsapp || s.notif.email;
    const fb = $("estado-notificaciones");
    if (!hasChannel) {
      fb.style.color = "var(--color-error)";
      fb.textContent = "Elige al menos un canal para recibir alertas.";
      return;
    }
    writeJSON(STORAGE_KEYS.settings, s);
    fb.style.color = "var(--color-teal)";
    fb.textContent = "✓ Preferencias de notificación guardadas.";
  });

  formLimites?.addEventListener("submit", (e) => {
    e.preventDefault();
    const limit = Number($("cfg-limite-diario").value);
    const budget = Number($("cfg-presupuesto").value);
    const fb = $("estado-limites");
    if (!Number.isFinite(limit) || limit < 50 || limit > 2000) {
      fb.style.color = "var(--color-error)";
      fb.textContent = "El límite diario debe estar entre 50 y 2000 L.";
      return;
    }
    if (!Number.isFinite(budget) || budget <= 0) {
      fb.style.color = "var(--color-error)";
      fb.textContent = "Ingresa un presupuesto mensual mayor a S/ 0.";
      return;
    }
    const s = getSettings();
    s.dailyLimit = limit;
    s.monthlyBudget = budget;
    writeJSON(STORAGE_KEYS.settings, s);
    refreshRing();
    fb.style.color = "var(--color-teal)";
    fb.textContent = `✓ Límite diario de ${limit} L y presupuesto de S/ ${budget.toFixed(2)} guardados.`;
  });

  /* Hogar compartido / roommates y roles (HU-003, HU-027) */
  const ROLES = ["Administrador", "Miembro", "Invitado"];
  const getMembers = () => readJSON(STORAGE_KEYS.members, []);
  const saveMembers = (list) => writeJSON(STORAGE_KEYS.members, list);

  const renderMembers = () => {
    const lists = [$("lista-roommates"), $("lista-roles-lider")].filter(Boolean);
    const code = getHouseholdCode();
    if ($("codigo-invitacion")) $("codigo-invitacion").textContent = code;
    const session = getStoredSession();
    const owner = { name: extraerNombreDeCorreo(session?.email) || "Tú", email: session?.email || "", role: "Administrador", owner: true };
    const members = [owner, ...getMembers()];

    lists.forEach((ul) => {
      ul.textContent = "";
      members.forEach((m, idx) => {
        const li = document.createElement("li");
        li.className = "config-member";
        const info = document.createElement("span");
        const strong = document.createElement("strong");
        strong.textContent = m.name;
        info.append(strong);
        if (m.email) {
          const small = document.createElement("small");
          small.textContent = ` · ${m.email}`;
          info.append(small);
        }
        li.append(info);

        if (m.owner) {
          const badge = document.createElement("span");
          badge.className = "badge badge-teal";
          badge.textContent = m.role;
          li.append(badge);
        } else {
          const sel = document.createElement("select");
          sel.setAttribute("aria-label", `Rol de ${m.name}`);
          ROLES.forEach((r) => {
            const o = document.createElement("option");
            o.value = r; o.textContent = r; o.selected = r === m.role;
            sel.append(o);
          });
          sel.addEventListener("change", () => {
            const all = getMembers();
            all[idx - 1].role = sel.value;
            saveMembers(all);
            renderMembers();
          });
          const del = document.createElement("button");
          del.type = "button";
          del.className = "btn btn-outline btn-sm";
          del.textContent = "Quitar";
          del.setAttribute("aria-label", `Quitar a ${m.name}`);
          del.addEventListener("click", () => {
            const all = getMembers();
            all.splice(idx - 1, 1);
            saveMembers(all);
            renderMembers();
          });
          li.append(sel, del);
        }
        ul.append(li);
      });
    });
  };

  formRoommate?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("rm-nombre").value.trim();
    const email = $("rm-correo").value.trim().toLowerCase();
    const role = $("rm-rol") ? $("rm-rol").value : "Miembro";
    const fb = $("estado-roommate");
    if (!name) {
      fb.style.color = "var(--color-error)";
      fb.textContent = "Escribe el nombre de la persona.";
      return;
    }
    if (email && !EMAIL_RE.test(email)) {
      fb.style.color = "var(--color-error)";
      fb.textContent = "El correo no tiene un formato válido.";
      return;
    }
    const all = getMembers();
    if (all.length >= 6) {
      fb.style.color = "var(--color-error)";
      fb.textContent = "Máximo 6 integrantes por hogar.";
      return;
    }
    all.push({ name, email, role });
    saveMembers(all);
    formRoommate.reset();
    fb.style.color = "var(--color-teal)";
    fb.textContent = `✓ ${name} agregado al hogar.`;
    renderMembers();
  });

  $("btn-copiar-codigo")?.addEventListener("click", async () => {
    const fb = $("estado-roommate");
    const code = getHouseholdCode();
    try {
      await navigator.clipboard.writeText(code);
      fb.style.color = "var(--color-teal)";
      fb.textContent = `✓ Código ${code} copiado.`;
    } catch (_) {
      fb.style.color = "var(--color-teal)";
      fb.textContent = `Código de invitación: ${code}`;
    }
  });

  renderMembers();

  /* ---------- Estado inicial ---------- */
  const savedSession = getStoredSession();
  if (savedSession) {
    const role = savedSession.role || selectedProfileKey;
    selectProfile(role);
    aplicarSesionActiva(savedSession.email, role);
    showView(window.location.hash === "#funcionalidades" ? "panel" : getDefaultPanelForRole(role));
  } else {
    syncLiderBannerVisibility("hogar");
    showView(window.location.hash === "#acceso" ? "acceso" : "inicio");
  }
})();
